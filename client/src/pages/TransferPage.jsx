import React, { useEffect, useState } from "react";
import "./TransferPage.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const DEFAULT_ROUTING = "000000001";

function accountKey(account) {
  return `${account.account_number}|${account.routing_number}`;
}

export default function TransferPage() {
  const [accounts, setAccounts] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [fromKey, setFromKey] = useState("");
  const [recipientType, setRecipientType] = useState("own");
  const [toKey, setToKey] = useState("");
  const [toAccountNumber, setToAccountNumber] = useState("");
  const [toRoutingNumber, setToRoutingNumber] = useState(DEFAULT_ROUTING);
  const [amount, setAmount] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadData(signal) {
    const [accountsResponse, transfersResponse] = await Promise.all([
      fetch("/api/accounts", { credentials: "include", signal }),
      fetch("/api/transfers", { credentials: "include", signal }),
    ]);
    const accountsResult = await accountsResponse.json();
    const transfersResult = await transfersResponse.json();

    if (!accountsResponse.ok) throw new Error(accountsResult.error || "Could not load your accounts.");
    if (!transfersResponse.ok) throw new Error(transfersResult.error || "Could not load your transfers.");

    setAccounts(accountsResult.accounts);
    setTransfers(transfersResult.transfers);
    return accountsResult.accounts;
  }

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal)
      .then((loaded) => {
        if (loaded.length > 0) setFromKey(accountKey(loaded[0]));
        if (loaded.length > 1) setToKey(accountKey(loaded[1]));
      })
      .catch((err) => {
        if (err.name !== "AbortError") setLoadError(err.message || "Could not load your accounts.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const fromAccount = accounts.find((account) => accountKey(account) === fromKey);
  const ownDestinations = accounts.filter((account) => accountKey(account) !== fromKey);

  function handleFromChange(event) {
    const next = event.target.value;
    setFromKey(next);
    if (toKey === next) {
      const other = accounts.find((account) => accountKey(account) !== next);
      setToKey(other ? accountKey(other) : "");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!fromAccount) {
      setError("Choose the account to transfer from.");
      return;
    }

    let destination;
    if (recipientType === "own") {
      destination = accounts.find((account) => accountKey(account) === toKey);
      if (!destination) {
        setError("Choose the account to transfer to.");
        return;
      }
    } else {
      destination = {
        account_number: toAccountNumber.trim(),
        routing_number: toRoutingNumber.trim(),
      };
      if (!/^\d{1,20}$/.test(destination.account_number) || !/^\d{9}$/.test(destination.routing_number)) {
        setError("Enter a valid recipient account number and 9-digit routing number.");
        return;
      }
    }

    const trimmedAmount = amount.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmedAmount) || Number(trimmedAmount) <= 0) {
      setError("Enter an amount greater than $0.00.");
      return;
    }
    if (Number(trimmedAmount) > Number(fromAccount.balance)) {
      setError("Insufficient funds for this transfer.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          from_account_number: fromAccount.account_number,
          from_routing_number: fromAccount.routing_number,
          to_account_number: destination.account_number,
          to_routing_number: destination.routing_number,
          amount: trimmedAmount,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Could not complete the transfer.");
        return;
      }

      setSuccess(`Sent ${money.format(Number(result.transfer.amount))} — ${result.transfer.description}.`);
      setAmount("");
      setToAccountNumber("");
      await loadData();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="transfer-page">
      <h1>Transfer Money</h1>

      {loading && <p role="status">Loading accounts...</p>}
      {loadError && <p className="transfer-page__error" role="alert">{loadError}</p>}
      {!loading && !loadError && accounts.length === 0 && (
        <p>You need an account before you can transfer money. <a href="/accounts">Open one</a>.</p>
      )}

      {!loading && !loadError && accounts.length > 0 && (
        <div className="transfer-page__layout">
          <form className="transfer-page__card transfer-form" onSubmit={handleSubmit} noValidate>
            <div className="transfer-form__field">
              <label htmlFor="from-account">From</label>
              <select id="from-account" value={fromKey} onChange={handleFromChange}>
                {accounts.map((account) => (
                  <option key={accountKey(account)} value={accountKey(account)}>
                    {account.account_name} (••{account.account_number.slice(-4)}) — {money.format(Number(account.balance))}
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="transfer-form__field transfer-form__recipient">
              <legend>To</legend>
              <div className="transfer-form__toggle" role="radiogroup" aria-label="Recipient type">
                <button
                  type="button"
                  role="radio"
                  aria-checked={recipientType === "own"}
                  className={recipientType === "own" ? "is-active" : ""}
                  onClick={() => setRecipientType("own")}
                >
                  My account
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={recipientType === "other"}
                  className={recipientType === "other" ? "is-active" : ""}
                  onClick={() => setRecipientType("other")}
                >
                  Another person
                </button>
              </div>

              {recipientType === "own" ? (
                ownDestinations.length === 0 ? (
                  <p className="transfer-form__hint">
                    You only have one account. <a href="/accounts">Open another account</a> or send to another person.
                  </p>
                ) : (
                  <select aria-label="Destination account" value={toKey} onChange={(e) => setToKey(e.target.value)}>
                    {ownDestinations.map((account) => (
                      <option key={accountKey(account)} value={accountKey(account)}>
                        {account.account_name} (••{account.account_number.slice(-4)})
                      </option>
                    ))}
                  </select>
                )
              ) : (
                <div className="transfer-form__grid">
                  <div className="transfer-form__field">
                    <label htmlFor="to-account-number">Account number</label>
                    <input
                      id="to-account-number"
                      inputMode="numeric"
                      autoComplete="off"
                      value={toAccountNumber}
                      onChange={(e) => setToAccountNumber(e.target.value)}
                      placeholder="e.g. 0000000003"
                    />
                  </div>
                  <div className="transfer-form__field">
                    <label htmlFor="to-routing-number">Routing number</label>
                    <input
                      id="to-routing-number"
                      inputMode="numeric"
                      autoComplete="off"
                      value={toRoutingNumber}
                      onChange={(e) => setToRoutingNumber(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </fieldset>

            <div className="transfer-form__field">
              <label htmlFor="transfer-amount">Amount</label>
              <div className="transfer-form__currency">
                <span aria-hidden="true">$</span>
                <input
                  id="transfer-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              {fromAccount && (
                <small className="transfer-form__hint">
                  Available: {money.format(Number(fromAccount.balance))}
                </small>
              )}
            </div>

            {error && <p className="transfer-page__error" role="alert">{error}</p>}
            {success && <p className="transfer-page__success" role="status">{success}</p>}

            <button type="submit" className="transfer-form__submit" disabled={submitting}>
              {submitting ? "Sending..." : "Transfer"}
            </button>
          </form>

          <section className="transfer-page__card transfer-history" aria-labelledby="transfer-history-heading">
            <h2 id="transfer-history-heading">Recent Transfers</h2>
            {transfers.length === 0 ? (
              <p>No transfers yet.</p>
            ) : (
              <ul>
                {transfers.map((transfer) => (
                  <li key={transfer.transaction_id}>
                    <div>
                      <strong>{transfer.description || `Transfer to ••${String(transfer.transfer_destination_account).slice(-4)}`}</strong>
                      <small>
                        From {transfer.account_name} ·{" "}
                        {transfer.transaction_date
                          ? new Date(transfer.transaction_date).toLocaleDateString("en-US")
                          : "Date unavailable"}
                      </small>
                    </div>
                    <span>−{money.format(Number(transfer.amount))}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
