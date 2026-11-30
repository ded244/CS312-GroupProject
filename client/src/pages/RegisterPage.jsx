import React, { useState } from "react";
import "./LoginPage.css";

export default function RegisterPage() {
  const [userId, setUserId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleUserIdChange(event) {
    setUserId(event.target.value);
  }

  function handleFirstNameChange(event) {
    setFirstName(event.target.value);
  }

  function handleLastNameChange(event) {
    setLastName(event.target.value);
  }

  function handlePasswordChange(event) {
    setPassword(event.target.value);
  }

  function handleConfirmPasswordChange(event) {
    setConfirmPassword(event.target.value);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const trimmedId = userId.trim();
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();

    if (!trimmedId || !trimmedFirst || !trimmedLast || !password) {
      setError("Enter your user ID, first name, last name, and password.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          user_id: trimmedId,
          first_name: trimmedFirst,
          last_name: trimmedLast,
          password,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not create account.");
        return;
      }

      window.location.assign(data.redirect || "/accounts");
    } 
    catch {
      setError("Network error. Please try again.");
    } 
    finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <img src="/logo.png" alt="Bank logo" />
      <p>Create your banking account</p>

      <div className="form-group">
        <label htmlFor="user-id">User ID</label>
        <input
          id="user-id"
          name="user_id"
          type="text"
          autoComplete="username"
          value={userId}
          onChange={handleUserIdChange}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="first-name">First Name</label>
        <input
          id="first-name"
          name="first_name"
          type="text"
          autoComplete="given-name"
          value={firstName}
          onChange={handleFirstNameChange}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="last-name">Last Name</label>
        <input
          id="last-name"
          name="last_name"
          type="text"
          autoComplete="family-name"
          value={lastName}
          onChange={handleLastNameChange}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={handlePasswordChange}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="confirm-password">Confirm Password</label>
        <input
          id="confirm-password"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={handleConfirmPasswordChange}
          required
        />
      </div>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={submitting}>
        {submitting ? "Creating account..." : "Sign Up"}
      </button>

      <p>
        Already have an account? <a href="/login">Sign in</a>
      </p>
    </form>
  );
}