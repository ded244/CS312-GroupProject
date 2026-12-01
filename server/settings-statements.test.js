import assert from "node:assert/strict";
import { test } from "node:test";
import app from "./app.js";
import db from "./db.js";

test("settings and statements are authenticated and scoped to the signed-in user", async (t) => {
  const originalQuery = db.query;
  let savedProfile = { user_id: "admin", first_name: "Ada", last_name: "Lovelace" };
  let savedPassword = "password";
  db.query = async (sql, params) => {
    if (sql.includes("FROM users") && sql.includes('"password" = $2')) {
      return {
        rows: params[1] === savedPassword && params[0] === "admin"
          ? [{ user_id: "admin" }]
          : [],
      };
    }
    if (sql.includes("SELECT user_id, first_name, last_name")) {
      return { rows: [savedProfile] };
    }
    if (sql.includes("UPDATE users") && sql.includes("first_name = $1")) {
      savedProfile = { user_id: params[2], first_name: params[0], last_name: params[1] };
      return { rows: [savedProfile] };
    }
    if (sql.includes("UPDATE users") && sql.includes('"password" = $1')) {
      savedPassword = params[0];
      return { rows: [{ user_id: params[1] }] };
    }
    if (sql.includes("FROM transactions t")) {
      assert.deepEqual(params, ["admin", "0000000001", "000000001", 30]);
      assert.match(sql, /a\.user_id = \$1/);
      return {
        rows: [{
          transaction_id: 7,
          transaction_type: "withdrawal",
          amount: "12.50",
          location_of_purchase: "Cafe",
          category: null,
          account_number: "0000000001",
          routing_number: "000000001",
          account_name: "Checking",
        }],
      };
    }
    throw new Error(`Unexpected query: ${sql}`);
  };

  const server = app.listen(0);
  t.after(async () => {
    db.query = originalQuery;
    await new Promise((resolve) => server.close(resolve));
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + "/api/settings")).status, 401);
  assert.equal((await fetch(base + "/api/statements")).status, 401);

  const login = await fetch(base + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: "admin", password: "password" }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const options = { headers: { Cookie: cookie, "Content-Type": "application/json" } };

  const settings = await fetch(base + "/api/settings", options);
  assert.equal((await settings.json()).profile.first_name, "Ada");

  const profileUpdate = await fetch(base + "/api/settings/profile", {
    ...options,
    method: "PATCH",
    body: JSON.stringify({ first_name: "Augusta", last_name: "King" }),
  });
  assert.equal(profileUpdate.status, 200);
  assert.equal((await profileUpdate.json()).profile.first_name, "Augusta");

  const wrongPassword = await fetch(base + "/api/settings/password", {
    ...options,
    method: "PATCH",
    body: JSON.stringify({ current_password: "wrongpass", new_password: "newpassword" }),
  });
  assert.equal(wrongPassword.status, 400);

  const passwordUpdate = await fetch(base + "/api/settings/password", {
    ...options,
    method: "PATCH",
    body: JSON.stringify({ current_password: "password", new_password: "newpassword" }),
  });
  assert.equal(passwordUpdate.status, 200);

  const statement = await fetch(
    base + "/api/statements?account=0000000001&routing=000000001&days=30",
    options
  );
  assert.equal(statement.status, 200);
  const statementData = await statement.json();
  assert.equal(statementData.transactions.length, 1);
  assert.equal(statementData.transactions[0].category, "dining");
});
