import React, { useState } from "react";
import "./CreateAccountForm.css";

export default function CreateAccountForm({ onAccountCreated }) {
  const [isOpen, setIsOpen] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState("checking");
  const [initialBalance, setInitialBalance] = useState("0.00");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleToggle() {
    setIsOpen((prev) => !prev);
    setError("");
    setSuccessMessage("");
  }

  function handleNameChange(event) {
    setAccountName(event.target.value);
  }

  function handleBalanceChange(event) {
    setInitialBalance(event.target.value);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    const trimmedName = accountName.trim();
    const parsedBalance = Number(initialBalance);

    if (!trimmedName) {
      setError("Enter an account name.");
      return;
    }

    if (!Number.isFinite(parsedBalance) || parsedBalance < 0) {
      setError("Initial balance must be $0.00 or greater.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          account_name: trimmedName,
          account_type: accountType,
          balance: parsedBalance,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not create account.");
        return;
      }

      setAccountName("");
      setAccountType("checking");
      setInitialBalance("0.00");
      setSuccessMessage(`Opened "${data.account.account_name}" (${data.account.account_type}).`);

      if (typeof onAccountCreated === "function") {
        onAccountCreated(data.account);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="create-account" aria-label="Open a new bank account">
      <div className="create-account__header">
        <div>
          <h2 className="create-account__title">Open a New Account</h2>
          <p className="create-account__subtitle">
            Add a checking or savings account with instant routing setup.
          </p>
        </div>

        <button
          type="button"
          className="create-account__toggle-btn"
          onClick={handleToggle}
          aria-expanded={isOpen}
        >
          {isOpen ? "Close" : "+ New Account"}
        </button>
      </div>

      {isOpen && (
        <form className="create-account__form" onSubmit={handleSubmit} noValidate>
          <div className="create-account__grid">
            <div className="create-account__field">
              <label className="create-account__label" htmlFor="account-name">
                Account Name
              </label>
              <input
                id="account-name"
                className="create-account__input"
                name="account_name"
                type="text"
                placeholder="e.g. Everyday Checking or Emergency Fund"
                value={accountName}
                onChange={handleNameChange}
                required
              />
            </div>

            <div className="create-account__field">
              <label className="create-account__label" htmlFor="initial-balance">
                Initial Deposit
              </label>
              <div className="create-account__currency-wrapper">
                <span className="create-account__currency-symbol" aria-hidden="true">
                  $
                </span>
                <input
                  id="initial-balance"
                  className="create-account__input create-account__input--currency"
                  name="balance"
                  type="number"
                  step="0.01"
                  min="0"
                  value={initialBalance}
                  onChange={handleBalanceChange}
                />
              </div>
            </div>
          </div>

          <div className="create-account__field">
            <span className="create-account__label" id="account-type-label">
              Account Type
            </span>
            <div
              className="create-account__type-group"
              role="radiogroup"
              aria-labelledby="account-type-label"
            >
              <button
                type="button"
                role="radio"
                aria-checked={accountType === "checking"}
                className={`create-account__type-option ${
                  accountType === "checking" ? "create-account__type-option--active" : ""
                }`}
                onClick={() => setAccountType("checking")}
              >
                <span className="create-account__type-name">Checking</span>
                <span className="create-account__type-desc">
                  Daily spending, bills &amp; transfers
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={accountType === "savings"}
                className={`create-account__type-option ${
                  accountType === "savings" ? "create-account__type-option--active" : ""
                }`}
                onClick={() => setAccountType("savings")}
              >
                <span className="create-account__type-name">Savings</span>
                <span className="create-account__type-desc">
                  Set aside money for goals
                </span>
              </button>
            </div>
          </div>

          {error && (
            <p className="create-account__message create-account__message--error" role="alert">
              {error}
            </p>
          )}

          {successMessage && (
            <p className="create-account__message create-account__message--success" role="status">
              {successMessage}
            </p>
          )}

          <div className="create-account__actions">
            <button
              type="button"
              className="create-account__cancel-btn"
              onClick={handleToggle}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="create-account__submit-btn"
              disabled={submitting}
            >
              {submitting ? "Opening Account..." : "Create Account"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}