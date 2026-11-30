import assert from "node:assert/strict";
import { test } from "node:test";
import app from "./app.js";
import db from "./db.js";
import { categorizeLocation, categorizeTransaction } from "./categories.js";

test("places of purchase map to categories", () => {
  assert.equal(categorizeLocation("Safeway"), "groceries");
  assert.equal(categorizeLocation("Sample Grocery Store"), "groceries");
  assert.equal(categorizeLocation("Starbucks"), "dining");
  assert.equal(categorizeLocation("Shell Gas Station"), "gas");
  assert.equal(categorizeLocation("Netflix"), "entertainment");
  assert.equal(categorizeLocation("Amazon"), "shopping");
  assert.equal(categorizeLocation("Someplace Unknown"), "other");
  assert.equal(categorizeLocation(null), "other");

  // a stored category wins over the location
  assert.equal(categorizeTransaction({ transaction_type: "withdrawal", category: "Dining", location_of_purchase: "Safeway" }), "dining");
  assert.equal(categorizeTransaction({ transaction_type: "deposit" }), "income");
  assert.equal(categorizeTransaction({ transaction_type: "transfer" }), "transfer");
});

test("insights group the signed-in user's purchases by category and month", async (t) => {
  const originalQuery = db.query;
  const server = app.listen(0);
  t.after(async () => {
    db.query = originalQuery;
    await new Promise((resolve) => server.close(resolve));
  });

  let insightsParams;
  db.query = async (sql, params) => {
    if (sql.includes("FROM users")) {
      return { rows: params[1] === "password" ? [{ user_id: "admin" }] : [] };
    }
    if (sql.includes("FROM transactions")) {
      insightsParams = params;
      return {
        rows: [
          { transaction_type: "withdrawal", amount: "40.00", location_of_purchase: "Safeway", category: null, transaction_date: "2026-10-03T14:30:00Z" },
          { transaction_type: "withdrawal", amount: "10.00", location_of_purchase: "Kroger", category: null, transaction_date: "2026-11-03T14:30:00Z" },
          { transaction_type: "withdrawal", amount: "25.00", location_of_purchase: "Starbucks", category: null, transaction_date: "2026-11-05T14:30:00Z" },
          { transaction_type: "withdrawal", amount: "5.00", location_of_purchase: "Safeway", category: null, transaction_date: "2026-11-06T14:30:00Z" },
          { transaction_type: "deposit", amount: "1500.00", location_of_purchase: null, category: "payroll", transaction_date: "2026-11-01T09:00:00Z" },
          { transaction_type: "deposit", amount: "30.00", location_of_purchase: "Transfer from Checking", category: "transfer", transaction_date: "2026-11-02T09:00:00Z" },
          { transaction_type: "transfer", amount: "30.00", location_of_purchase: "Transfer to Savings", category: "transfer", transaction_date: "2026-11-02T09:00:00Z" },
        ],
      };
    }
    throw new Error("Unexpected query");
  };

  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + "/api/insights")).status, 401);

  const login = await fetch(base + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: "admin", password: "password" }),
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];

  assert.equal((await fetch(base + "/api/insights?days=abc", { headers: { Cookie: cookie } })).status, 400);
  assert.equal((await fetch(base + "/api/insights?account=0000000001", { headers: { Cookie: cookie } })).status, 400);

  const response = await fetch(base + "/api/insights?days=90&account=0000000001&routing=000000001", {
    headers: { Cookie: cookie },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(insightsParams, ["admin", "0000000001", "000000001", 90]);

  const insights = await response.json();
  assert.deepEqual(insights.totals, { spending: 80, income: 1500, purchases: 4 });
  assert.deepEqual(
    insights.categories.map((c) => [c.category, c.total, c.count]),
    [["groceries", 55, 3], ["dining", 25, 1]]
  );
  assert.deepEqual(insights.monthly, [{ month: "2026-10", total: 40 }, { month: "2026-11", total: 40 }]);
});
