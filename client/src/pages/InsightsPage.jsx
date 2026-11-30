import React, { useEffect, useState } from "react";
import "./InsightsPage.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const PERIODS = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last 12 months" },
  { value: "", label: "All time" },
];

function titleCase(text) {
  return String(text).replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function monthLabel(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

// horizontal bars: one row per category, sorted largest first
function CategoryChart({ categories }) {
  const max = Math.max(...categories.map((c) => c.total));
  return (
    <ul className="category-chart">
      {categories.map((c) => (
        <li
          key={c.category}
          className="category-chart__row"
          title={`${titleCase(c.category)}: ${money.format(c.total)} (${Math.round(c.share * 100)}% of spending, ${c.count} purchases)`}
        >
          <span>{titleCase(c.category)}</span>
          <span className="category-chart__track">
            <span className="category-chart__bar" style={{ width: `${(c.total / max) * 100}%` }} />
          </span>
          <span className="category-chart__value">{money.format(c.total)}</span>
        </li>
      ))}
    </ul>
  );
}

// vertical columns: total spending per month
function MonthlyChart({ monthly }) {
  const max = Math.max(...monthly.map((m) => m.total));
  return (
    <div className="monthly-chart">
      {monthly.map((m) => (
        <div key={m.month} className="monthly-chart__column" title={`${monthLabel(m.month)}: ${money.format(m.total)}`}>
          <span className="monthly-chart__value">{money.format(m.total)}</span>
          <span className="monthly-chart__bar" style={{ height: `${(m.total / max) * 85}%` }} />
          <span className="monthly-chart__label">{monthLabel(m.month)}</span>
        </div>
      ))}
    </div>
  );
}

export default function InsightsPage() {
  // the account details page links here with ?account=...&routing=...
  const params = new URLSearchParams(window.location.search);
  const initialAccount = params.get("account") ? `${params.get("account")}|${params.get("routing")}` : "";

  const [accounts, setAccounts] = useState([]);
  const [accountKey, setAccountKey] = useState(initialAccount);
  const [period, setPeriod] = useState("365");
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/accounts", { credentials: "include" })
      .then((response) => response.json())
      .then((result) => setAccounts(result.accounts || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const query = new URLSearchParams();
    if (period) query.set("days", period);
    if (accountKey) {
      const [account, routing] = accountKey.split("|");
      query.set("account", account);
      query.set("routing", routing);
    }

    setError("");
    fetch(`/api/insights?${query}`, { credentials: "include" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load your insights.");
        setInsights(result);
      })
      .catch((err) => setError(err.message || "Could not load your insights."));
  }, [period, accountKey]);

  const topCategory = insights?.categories[0];

  return (
    <main className="insights-page">
      <h1>Spending Insights</h1>

      <div className="insights-filters">
        <label>
          Account
          <select value={accountKey} onChange={(e) => setAccountKey(e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((account) => (
              <option key={account.account_number} value={`${account.account_number}|${account.routing_number}`}>
                {account.account_name} (••{account.account_number.slice(-4)})
              </option>
            ))}
          </select>
        </label>
        <label>
          Period
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((option) => (
              <option key={option.label} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="insights-page__error" role="alert">{error}</p>}
      {!insights && !error && <p role="status">Loading insights...</p>}

      {insights && (
        <>
          <section className="insights-stats" aria-label="Summary">
            <div className="insights-stat">
              <span>Total spending</span>
              <strong>{money.format(insights.totals.spending)}</strong>
            </div>
            <div className="insights-stat">
              <span>Income</span>
              <strong>{money.format(insights.totals.income)}</strong>
            </div>
            <div className="insights-stat">
              <span>Top category</span>
              <strong>{topCategory ? titleCase(topCategory.category) : "—"}</strong>
            </div>
            <div className="insights-stat">
              <span>Purchases</span>
              <strong>{insights.totals.purchases}</strong>
            </div>
          </section>

          {insights.categories.length === 0 ? (
            <p>No purchases in this period.</p>
          ) : (
            <div className="insights-charts">
              <section className="insights-card">
                <h2>Spending by category</h2>
                <p className="insights-card__subtitle">Categorized from each place of purchase</p>
                <CategoryChart categories={insights.categories} />
              </section>
              <section className="insights-card">
                <h2>Spending by month</h2>
                <p className="insights-card__subtitle">Total purchases each month</p>
                <MonthlyChart monthly={insights.monthly} />
              </section>
            </div>
          )}
        </>
      )}
    </main>
  );
}
