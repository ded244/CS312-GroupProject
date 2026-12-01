import React, { useEffect, useState } from "react";
import "./StatementsPage.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function accountKey(account) {
  return `${account.account_number}|${account.routing_number}`;
}

async function readApiResponse(response, fallback) {
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(fallback);
  }
  if (!response.ok) throw new Error(result.error || fallback);
  return result;
}

function transactionDescription(transaction) {
  if (transaction.location_of_purchase) return transaction.location_of_purchase;
  if (transaction.transaction_type === "deposit") return "Deposit";
  if (transaction.transaction_type === "transfer") return "Transfer";
  return "Withdrawal";
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export default function StatementsPage() {
  const [accounts, setAccounts] = useState([]);
  const [accountFilter, setAccountFilter] = useState("");
  const [period, setPeriod] = useState("all");
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadAccounts() {
      try {
        const response = await fetch("/api/accounts", {
          credentials: "include",
          signal: controller.signal,
        });
        const result = await readApiResponse(response, "Could not load your accounts.");
        setAccounts(result.accounts);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message || "Could not load your accounts.");
      }
    }

    loadAccounts();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStatement() {
      setLoading(true);
      setError("");
      const query = new URLSearchParams();
      if (period !== "all") query.set("days", period);
      if (accountFilter) {
        const [account, routing] = accountFilter.split("|");
        query.set("account", account);
        query.set("routing", routing);
      }

      try {
        const response = await fetch(`/api/statements?${query.toString()}`, {
          credentials: "include",
          signal: controller.signal,
        });
        const result = await readApiResponse(response, "Could not load your statements.");
        setTransactions(result.transactions);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Could not load your statements.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadStatement();
    return () => controller.abort();
  }, [accountFilter, period]);

  function downloadCsv() {
    const header = ["Date", "Account", "Account number", "Type", "Description", "Category", "Amount"];
    const rows = transactions.map((transaction) => {
      const date = transaction.transaction_date
        ? new Date(transaction.transaction_date).toLocaleDateString("en-US")
        : "Date unavailable";
      const isCredit = transaction.transaction_type === "deposit";
      const amount = `${isCredit ? "" : "-"}${Number(transaction.amount).toFixed(2)}`;
      return [
        date,
        transaction.account_name,
        transaction.account_number,
        transaction.transaction_type,
        transactionDescription(transaction),
        transaction.category || "",
        amount,
      ];
    });
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "account-statement.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="statements-page">
      <div className="statements-page__heading">
        <div>
          <h1>Statements</h1>
          <p>Review and download your account activity.</p>
        </div>
        <button
          type="button"
          className="statements-page__download"
          onClick={downloadCsv}
          disabled={loading || error || transactions.length === 0}
        >
          Download CSV
        </button>
      </div>

      <section className="statements-page__card" aria-label="Statement filters">
        <div className="statements-page__filters">
          <div className="statements-page__field">
            <label htmlFor="statement-account">Account</label>
            <select
              id="statement-account"
              value={accountFilter}
              onChange={(event) => setAccountFilter(event.target.value)}
            >
              <option value="">All accounts</option>
              {accounts.map((account) => (
                <option key={accountKey(account)} value={accountKey(account)}>
                  {account.account_name} (••{account.account_number.slice(-4)})
                </option>
              ))}
            </select>
          </div>
          <div className="statements-page__field">
            <label htmlFor="statement-period">Time period</label>
            <select id="statement-period" value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last year</option>
              <option value="all">All activity</option>
            </select>
          </div>
        </div>
      </section>

      <section className="statements-page__card statements-page__activity" aria-labelledby="statement-activity">
        <h2 id="statement-activity">Account activity</h2>
        {loading && <p role="status">Loading statement...</p>}
        {error && <p className="statements-page__error" role="alert">{error}</p>}
        {!loading && !error && transactions.length === 0 && (
          <p>No transactions found for this account and time period.</p>
        )}
        {!loading && !error && transactions.length > 0 && (
          <div className="statements-page__table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th scope="col">Account</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="statements-page__amount">Amount</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => {
                  const isCredit = transaction.transaction_type === "deposit";
                  return (
                    <tr key={transaction.transaction_id}>
                      <td>
                        {transaction.transaction_date
                          ? new Date(transaction.transaction_date).toLocaleDateString("en-US")
                          : "Date unavailable"}
                      </td>
                      <td>{transactionDescription(transaction)}</td>
                      <td>{transaction.account_name} · ••{transaction.account_number.slice(-4)}</td>
                      <td className="statements-page__category">{transaction.category || "—"}</td>
                      <td className={`statements-page__amount${isCredit ? " is-credit" : ""}`}>
                        {isCredit ? "+" : "−"}{money.format(Number(transaction.amount))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
