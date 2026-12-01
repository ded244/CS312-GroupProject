import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import db from "./db.js";
import { categorizeTransaction } from "./categories.js";

const app = express();
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const clientDirectory = path.join(serverDirectory, "../client");
const clientBuildDirectory = path.join(clientDirectory, "dist");

app.use(session({
  secret: process.env.SESSION_SECRET || 'development-only-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000
  }
}));

// json request body parser
app.use(express.json());
app.use(express.static(clientBuildDirectory));

// API routes for banking operations

// handle new user registration
app.post("/api/register", async (req, res) => {
  try {
    const userId = String(req.body.user_id ?? "").trim();
    const password = String(req.body.password ?? "");
    const firstName = String(req.body.first_name ?? "").trim();
    const lastName = String(req.body.last_name ?? "").trim();

    if (!userId || !password || !firstName || !lastName) {
      return res.status(400).json({ error: "Enter your user ID, first name, last name, and password." });
    }

    const existingUser = await db.query(
      "SELECT user_id FROM users WHERE user_id = $1",
      [userId]
    );

    if (existingUser.rows[0]) {
      return res.status(409).json({ error: "That user ID is already taken." });
    }

    const { rows } = await db.query(
      `INSERT INTO users (user_id, "password", first_name, last_name)
       VALUES ($1, $2, $3, $4)
       RETURNING user_id`,
      [userId, password, firstName, lastName]
    );

    req.session.userId = rows[0].user_id;
    return res.status(201).json({ success: true, redirect: "/accounts" });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "That user ID is already taken." });
    }
    console.error(err);
    return res.status(500).json({ error: "Server Error" });
  }
});

// handle sign in
app.post("/api/login", async (req, res) => {
  try {
    const userId = String(req.body.user_id ?? "").trim();
    const password = String(req.body.password ?? "");

    if (!userId || !password) {
      return res.status(400).json({ error: "Enter both your user ID and password." });
    }

    const { rows } = await db.query(
      'SELECT user_id FROM users WHERE user_id = $1 AND "password" = $2',
      [userId, password]
    );

    if (rows[0]) {
      req.session.userId = rows[0].user_id;
      return res.json({ success: true, redirect: "/accounts" });
    }

    return res.status(401).json({ error: "Invalid user ID or password. Please try again." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server Error" });
  }
});

app.get("/api/settings", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to view your settings." });
  }

  try {
    const { rows } = await db.query(
      `SELECT user_id, first_name, last_name
       FROM users
       WHERE user_id = $1`,
      [req.session.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: "User not found." });
    return res.json({ profile: rows[0] });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load your settings." });
  }
});

app.patch("/api/settings/profile", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to update your settings." });
  }

  const firstName = String(req.body.first_name ?? "").trim();
  const lastName = String(req.body.last_name ?? "").trim();
  if (!firstName || !lastName || firstName.length > 50 || lastName.length > 50) {
    return res.status(400).json({ error: "Enter a first and last name, each 50 characters or fewer." });
  }

  try {
    const { rows } = await db.query(
      `UPDATE users
       SET first_name = $1, last_name = $2
       WHERE user_id = $3
       RETURNING user_id, first_name, last_name`,
      [firstName, lastName, req.session.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: "User not found." });
    return res.json({ success: true, profile: rows[0] });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not update your name." });
  }
});

app.patch("/api/settings/password", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to update your password." });
  }

  const currentPassword = String(req.body.current_password ?? "");
  const newPassword = String(req.body.new_password ?? "");
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "Enter your current and new password." });
  }
  if (newPassword.length < 8 || newPassword.length > 255) {
    return res.status(400).json({ error: "Your new password must be between 8 and 255 characters." });
  }

  try {
    const currentUser = await db.query(
      `SELECT user_id
       FROM users
       WHERE user_id = $1 AND "password" = $2`,
      [req.session.userId, currentPassword]
    );
    if (!currentUser.rows[0]) {
      return res.status(400).json({ error: "Your current password is incorrect." });
    }

    await db.query(
      `UPDATE users
       SET "password" = $1
       WHERE user_id = $2`,
      [newPassword, req.session.userId]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not update your password." });
  }
});

// helper function to generate a random 10-digit account number
function generateAccountNumber() {
  let digits = "";
  for (let i = 0; i < 10; i += 1) {
    digits += Math.floor(Math.random() * 10);
  }
  return digits;
}

// get all accounts for the signed-in user
app.get("/api/accounts", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to view your accounts." });
  }

  try {
    const { rows } = await db.query(
      `SELECT account_number, routing_number, account_name, account_type, balance
       FROM accounts
       WHERE user_id = $1
       ORDER BY account_type, account_name, account_number, routing_number`,
      [req.session.userId]
    );
    return res.json({ accounts: rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load your accounts." });
  }
});

// create new account
app.post("/api/accounts", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to create an account." });
  }

  try {
    const accountName = String(req.body.account_name ?? "").trim();
    const accountType = String(req.body.account_type ?? "").trim().toLowerCase();
    const rawBalance = req.body.balance ?? 0;
    const balance = Number(rawBalance);
    const routingNumber = String(process.env.BANK_ROUTING_NUMBER || "000000001");
    const allowedTypes = ["checking", "savings"];

    if (!accountName) {
      return res.status(400).json({ error: "Enter an account name." });
    }

    if (!allowedTypes.includes(accountType)) {
      return res.status(400).json({ error: "Select a valid account type (checking or savings)." });
    }

    if (!Number.isFinite(balance) || balance < 0) {
      return res.status(400).json({ error: "Initial balance must be 0 or greater." });
    }

    const formattedBalance = balance.toFixed(2);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const accountNumber = generateAccountNumber();
      try {
        const { rows } = await db.query(
          `INSERT INTO accounts (
             account_number,
             routing_number,
             user_id,
             account_name,
             account_type,
             balance
           )
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING account_number, routing_number, account_name, account_type, balance`,
          [
            accountNumber,
            routingNumber,
            req.session.userId,
            accountName,
            accountType,
            formattedBalance,
          ]
        );

        return res.status(201).json({ account: rows[0] });
      } catch (err) {
        if (err.code === "23505") {
          continue;
        }
        throw err;
      }
    }

    return res.status(500).json({ error: "Could not generate a unique account number." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not create account." });
  }
});

app.get("/api/accounts/:accountNumber/:routingNumber", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to view your account." });
  }

  try {
    const { accountNumber, routingNumber } = req.params;
    const accountResult = await db.query(
      `SELECT account_number, routing_number, account_name, account_type, balance
       FROM accounts
       WHERE account_number = $1 AND routing_number = $2 AND user_id = $3`,
      [accountNumber, routingNumber, req.session.userId]
    );

    if (!accountResult.rows[0]) {
      return res.status(404).json({ error: "Account not found." });
    }

    const transactionsResult = await db.query(
      `SELECT transaction_id, transaction_type, amount, location_of_purchase,
              category, transaction_date
       FROM transactions
       WHERE account_number = $1 AND routing_number = $2
       ORDER BY transaction_date DESC NULLS LAST, transaction_id DESC`,
      [accountNumber, routingNumber]
    );

    const transactions = transactionsResult.rows.map((transaction) => ({
      ...transaction,
      category: categorizeTransaction(transaction),
    }));

    return res.json({ account: accountResult.rows[0], transactions });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load this account." });
  }
});

// ---------- money transfers ----------

const MAX_TRANSFER = 1000000;

// parse a dollar amount like "25" or "25.50"; returns cents-safe string or null
function parseAmount(raw) {
  const text = String(raw ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  if (!(value > 0) || value > MAX_TRANSFER) return null;
  return value.toFixed(2);
}

function lastFour(accountNumber) {
  return `••${String(accountNumber).slice(-4)}`;
}

// transfer money from one of the signed-in user's accounts to any account in the system
app.post("/api/transfers", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to transfer money." });
  }

  const fromAccount = String(req.body.from_account_number ?? "").trim();
  const fromRouting = String(req.body.from_routing_number ?? "").trim();
  const toAccount = String(req.body.to_account_number ?? "").trim();
  const toRouting = String(req.body.to_routing_number ?? "").trim();
  const amount = parseAmount(req.body.amount);

  if (!fromAccount || !fromRouting) {
    return res.status(400).json({ error: "Choose the account to transfer from." });
  }
  if (!/^\d{1,20}$/.test(toAccount) || !/^\d{9}$/.test(toRouting)) {
    return res.status(400).json({ error: "Enter a valid recipient account number and 9-digit routing number." });
  }
  if (fromAccount === toAccount && fromRouting === toRouting) {
    return res.status(400).json({ error: "Choose two different accounts." });
  }
  if (!amount) {
    return res.status(400).json({ error: `Enter an amount between $0.01 and $${MAX_TRANSFER.toLocaleString("en-US")}.` });
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");

    // lock both accounts in a consistent order so concurrent transfers can't deadlock
    const locked = await client.query(
      `SELECT account_number, routing_number, user_id, account_name, balance
       FROM accounts
       WHERE (account_number = $1 AND routing_number = $2)
          OR (account_number = $3 AND routing_number = $4)
       ORDER BY account_number, routing_number
       FOR UPDATE`,
      [fromAccount, fromRouting, toAccount, toRouting]
    );

    const source = locked.rows.find(
      (row) => row.account_number === fromAccount && row.routing_number === fromRouting
    );
    const destination = locked.rows.find(
      (row) => row.account_number === toAccount && row.routing_number === toRouting
    );

    if (!source || source.user_id !== req.session.userId) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Source account not found." });
    }
    if (!destination) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Recipient account not found. Check the account and routing numbers." });
    }

    const debit = await client.query(
      `UPDATE accounts SET balance = balance - $1
       WHERE account_number = $2 AND routing_number = $3 AND balance >= $1
       RETURNING balance`,
      [amount, fromAccount, fromRouting]
    );
    if (!debit.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Insufficient funds for this transfer." });
    }

    await client.query(
      `UPDATE accounts SET balance = balance + $1
       WHERE account_number = $2 AND routing_number = $3`,
      [amount, toAccount, toRouting]
    );

    const ownTransfer = destination.user_id === req.session.userId;
    const outgoingLabel = ownTransfer
      ? `Transfer to ${destination.account_name}`
      : `Transfer to ${lastFour(toAccount)}`;
    const incomingLabel = ownTransfer
      ? `Transfer from ${source.account_name}`
      : `Transfer from ${lastFour(fromAccount)}`;

    const outgoing = await client.query(
      `INSERT INTO transactions (account_number, routing_number, transaction_type, amount,
                                 location_of_purchase, category, transfer_destination_account)
       VALUES ($1, $2, 'transfer', $3, $4, 'transfer', $5)
       RETURNING transaction_id, transaction_date`,
      [fromAccount, fromRouting, amount, outgoingLabel, toAccount]
    );
    await client.query(
      `INSERT INTO transactions (account_number, routing_number, transaction_type, amount,
                                 location_of_purchase, category)
       VALUES ($1, $2, 'deposit', $3, $4, 'transfer')`,
      [toAccount, toRouting, amount, incomingLabel]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      transfer: {
        transaction_id: outgoing.rows[0].transaction_id,
        transaction_date: outgoing.rows[0].transaction_date,
        amount,
        from_account_number: fromAccount,
        to_account_number: toAccount,
        description: outgoingLabel,
      },
      from_balance: debit.rows[0].balance,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(err);
    return res.status(500).json({ error: "Could not complete the transfer." });
  } finally {
    client.release();
  }
});

// recent transfers sent from the signed-in user's accounts
app.get("/api/transfers", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to view your transfers." });
  }

  try {
    const { rows } = await db.query(
      `SELECT t.transaction_id, t.account_number, a.account_name, t.amount,
              t.location_of_purchase AS description, t.transfer_destination_account,
              t.transaction_date
       FROM transactions t
       JOIN accounts a
         ON a.account_number = t.account_number AND a.routing_number = t.routing_number
       WHERE a.user_id = $1 AND t.transaction_type = 'transfer'
       ORDER BY t.transaction_date DESC NULLS LAST, t.transaction_id DESC
       LIMIT 20`,
      [req.session.userId]
    );
    return res.json({ transfers: rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load your transfers." });
  }
});

app.get("/api/statements", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to view your statements." });
  }

  const days = req.query.days ? Number(req.query.days) : null;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650)) {
    return res.status(400).json({ error: "Choose a valid statement period." });
  }
  const account = req.query.account ? String(req.query.account) : null;
  const routing = req.query.routing ? String(req.query.routing) : null;
  if ((account && !routing) || (!account && routing)) {
    return res.status(400).json({ error: "Provide both account and routing numbers." });
  }

  try {
    const params = [req.session.userId];
    let filters = "";
    if (account) {
      params.push(account, routing);
      filters += ` AND t.account_number = $${params.length - 1} AND t.routing_number = $${params.length}`;
    }
    if (days) {
      params.push(days);
      filters += ` AND t.transaction_date >= CURRENT_TIMESTAMP - make_interval(days => $${params.length})`;
    }

    const { rows } = await db.query(
      `SELECT t.transaction_id, t.transaction_type, t.amount, t.location_of_purchase,
              t.category, t.transaction_date, t.account_number, t.routing_number,
              a.account_name
       FROM transactions t
       JOIN accounts a
         ON a.account_number = t.account_number AND a.routing_number = t.routing_number
       WHERE a.user_id = $1${filters}
       ORDER BY t.transaction_date DESC NULLS LAST, t.transaction_id DESC`,
      params
    );
    const transactions = rows.map((transaction) => ({
      ...transaction,
      category: categorizeTransaction(transaction),
    }));
    return res.json({ transactions });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load your statements." });
  }
});

// ---------- transaction categories and spending insights ----------

// spending grouped by category (based on place of purchase) and by month
// query: ?days=30|90|365 (omit for all time) &account=&routing= (omit for all accounts)
app.get("/api/insights", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Sign in to view your insights." });
  }

  const days = req.query.days ? Number(req.query.days) : null;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650)) {
    return res.status(400).json({ error: "Choose a valid time period." });
  }
  const account = req.query.account ? String(req.query.account) : null;
  const routing = req.query.routing ? String(req.query.routing) : null;
  if ((account && !routing) || (!account && routing)) {
    return res.status(400).json({ error: "Provide both account and routing numbers." });
  }

  try {
    const params = [req.session.userId];
    let filters = "";
    if (account) {
      params.push(account, routing);
      filters += ` AND t.account_number = $${params.length - 1} AND t.routing_number = $${params.length}`;
    }
    if (days) {
      params.push(days);
      filters += ` AND t.transaction_date >= CURRENT_TIMESTAMP - make_interval(days => $${params.length})`;
    }

    const { rows } = await db.query(
      `SELECT t.transaction_type, t.amount, t.location_of_purchase, t.category, t.transaction_date
       FROM transactions t
       JOIN accounts a
         ON a.account_number = t.account_number AND a.routing_number = t.routing_number
       WHERE a.user_id = $1${filters}`,
      params
    );

    const byCategory = new Map();
    const byMonth = new Map();
    let spending = 0;
    let income = 0;

    for (const row of rows) {
      const amount = Number(row.amount);
      if (row.transaction_type === "deposit") {
        if (row.category !== "transfer") income += amount;
        continue;
      }
      if (row.transaction_type !== "withdrawal") continue; // transfers are not spending

      const category = categorizeTransaction(row);
      spending += amount;

      const cat = byCategory.get(category) ?? { category, total: 0, count: 0 };
      cat.total += amount;
      cat.count += 1;
      byCategory.set(category, cat);

      if (row.transaction_date) {
        const month = new Date(row.transaction_date).toISOString().slice(0, 7);
        byMonth.set(month, (byMonth.get(month) ?? 0) + amount);
      }
    }

    const round = (n) => Math.round(n * 100) / 100;
    const categories = [...byCategory.values()]
      .map((c) => ({ ...c, total: round(c.total), share: spending ? round(c.total / spending) : 0 }))
      .sort((a, b) => b.total - a.total);
    const monthly = [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, total]) => ({ month, total: round(total) }));

    return res.json({
      totals: { spending: round(spending), income: round(income), purchases: categories.reduce((n, c) => n + c.count, 0) },
      categories,
      monthly,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load your insights." });
  }
});

// serve react app
const sendReactApp = (req, res) => {
  res.sendFile(path.join(clientBuildDirectory, "index.html"));
};

app.get(
  [
    "/",
    "/banking",
    "/login",
    "/register",
    "/accounts",
    "/accounts/overview",
    "/transfers",
    "/statements",
    "/settings",
    "/insights",
    "/accounts/:accountNumber/:routingNumber",
  ],
  sendReactApp
);

export default app;
