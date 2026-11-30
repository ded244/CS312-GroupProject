import assert from "node:assert/strict";
import { test } from "node:test";
import app from "./app.js";
import db from "./db.js";

// in-memory stand-in for the accounts/transactions tables used by /api/transfers
function fakeBank() {
  const accounts = [
    { account_number: "0000000001", routing_number: "000000001", user_id: "admin", account_name: "Checking", balance: 100 },
    { account_number: "0000000002", routing_number: "000000001", user_id: "admin", account_name: "Savings", balance: 50 },
    { account_number: "0000000003", routing_number: "000000001", user_id: "john.doe", account_name: "Main Checking", balance: 10 },
  ];
  const transactions = [];
  const log = [];
  const find = (number, routing) =>
    accounts.find((a) => a.account_number === number && a.routing_number === routing);

  const query = async (sql, params = []) => {
    log.push(sql.trim().split(/\s+/)[0]);
    if (sql.includes("FROM users")) {
      return { rows: params[1] === "password" ? [{ user_id: params[0] }] : [] };
    }
    if (sql.includes("FOR UPDATE")) {
      return { rows: [find(params[0], params[1]), find(params[2], params[3])].filter(Boolean).map((a) => ({ ...a })) };
    }
    if (sql.includes("balance = balance - $1")) {
      const account = find(params[1], params[2]);
      if (!account || account.balance < Number(params[0])) return { rows: [] };
      account.balance = Math.round((account.balance - Number(params[0])) * 100) / 100;
      return { rows: [{ balance: account.balance.toFixed(2) }] };
    }
    if (sql.includes("balance = balance + $1")) {
      const account = find(params[1], params[2]);
      account.balance = Math.round((account.balance + Number(params[0])) * 100) / 100;
      return { rows: [] };
    }
    if (sql.includes("INSERT INTO transactions")) {
      transactions.push({ sql, params });
      return { rows: [{ transaction_id: transactions.length, transaction_date: new Date().toISOString() }] };
    }
    return { rows: [] }; // BEGIN / COMMIT / ROLLBACK
  };

  return { accounts, transactions, log, find, query };
}

async function startServer(t, bank) {
  const originalQuery = db.query;
  const originalConnect = db.connect;
  db.query = bank.query;
  db.connect = async () => ({ query: bank.query, release() {} });
  const server = app.listen(0);
  t.after(async () => {
    db.query = originalQuery;
    db.connect = originalConnect;
    await new Promise((resolve) => server.close(resolve));
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function signIn(base, userId) {
  const login = await fetch(base + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, password: "password" }),
  });
  assert.equal(login.status, 200);
  return login.headers.get("set-cookie").split(";")[0];
}

function transfer(base, cookie, body) {
  return fetch(base + "/api/transfers", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify({ from_routing_number: "000000001", to_routing_number: "000000001", ...body }),
  });
}

test("transfers move money between accounts and record both sides", async (t) => {
  const bank = fakeBank();
  const base = await startServer(t, bank);

  assert.equal((await transfer(base, null, { from_account_number: "0000000001", to_account_number: "0000000002", amount: "5" })).status, 401);

  const cookie = await signIn(base, "admin");

  // own account to own account
  const own = await transfer(base, cookie, { from_account_number: "0000000001", to_account_number: "0000000002", amount: "25.50" });
  assert.equal(own.status, 201);
  const ownResult = await own.json();
  assert.equal(ownResult.transfer.description, "Transfer to Savings");
  assert.equal(bank.find("0000000001", "000000001").balance, 74.5);
  assert.equal(bank.find("0000000002", "000000001").balance, 75.5);
  assert.equal(bank.transactions.length, 2);
  assert.ok(bank.log.includes("COMMIT"));

  // to another user's account; their name is not revealed
  const other = await transfer(base, cookie, { from_account_number: "0000000001", to_account_number: "0000000003", amount: "4.50" });
  assert.equal(other.status, 201);
  assert.equal((await other.json()).transfer.description, "Transfer to ••0003");
  assert.equal(bank.find("0000000003", "000000001").balance, 14.5);
});

test("transfers reject bad input, other users' source accounts, and overdrafts", async (t) => {
  const bank = fakeBank();
  const base = await startServer(t, bank);
  const cookie = await signIn(base, "admin");

  const cases = [
    [{ from_account_number: "0000000001", to_account_number: "0000000002", amount: "0" }, 400],
    [{ from_account_number: "0000000001", to_account_number: "0000000002", amount: "-5" }, 400],
    [{ from_account_number: "0000000001", to_account_number: "0000000002", amount: "1.234" }, 400],
    [{ from_account_number: "0000000001", to_account_number: "0000000002", amount: "abc" }, 400],
    [{ from_account_number: "0000000001", to_account_number: "0000000001", amount: "5" }, 400],
    [{ from_account_number: "0000000001", to_account_number: "9999999999", amount: "5" }, 404],
    [{ from_account_number: "0000000003", to_account_number: "0000000001", amount: "5" }, 404],
    [{ from_account_number: "0000000002", to_account_number: "0000000001", amount: "50.01" }, 400],
  ];

  for (const [body, status] of cases) {
    const response = await transfer(base, cookie, body);
    assert.equal(response.status, status, JSON.stringify(body));
  }

  assert.deepEqual(bank.accounts.map((a) => a.balance), [100, 50, 10]);
  assert.equal(bank.transactions.length, 0);
});
