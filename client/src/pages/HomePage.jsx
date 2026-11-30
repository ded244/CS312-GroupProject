import React from "react";
import "./HomePage.css";

export default function HomePage() {
  return (
    <main className="home-page">
      <section className="home-hero">
        <img src="/bank.png" alt="Bank logo" className="home-hero__logo" />
        <h1>Everyday Banking, Clear and Simple</h1>
        <p>
          Check balances, review recent transactions, and manage your accounts in one place.
        </p>
        <div className="home-actions">
          <a href="/login" className="btn btn-primary">
            Sign In
          </a>
          <a href="/register" className="btn btn-secondary">
            Create an Account
          </a>
        </div>
      </section>

      <section className="home-features" aria-label="Key features">
        <article className="home-feature">
          <h2>Account Overview</h2>
          <p>View checking, savings, and other accounts with routing and account numbers at a glance.</p>
        </article>
        <article className="home-feature">
          <h2>Transaction History</h2>
          <p>Inspect posted dates, amounts, categories, and purchase locations for every account.</p>
        </article>
        <article className="home-feature">
          <h2>Session Management</h2>
          <p>Protected sign-in with HTTP-only session cookies and instant account creation.</p>
        </article>
      </section>
    </main>
  );
}