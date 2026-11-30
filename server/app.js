import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import db from "./db.js";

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

    return res.json({ account: accountResult.rows[0], transactions: transactionsResult.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not load this account." });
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
    "/accounts/:accountNumber/:routingNumber",
  ],
  sendReactApp
);

export default app;
