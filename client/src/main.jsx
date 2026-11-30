import React from "react";
import { createRoot } from "react-dom/client";
import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import AccountPage from "./pages/AccountPage.jsx";
import AccountOverview from "./pages/AccountOverview.jsx";
import TransferPage from "./pages/TransferPage.jsx";
import InsightsPage from "./pages/InsightsPage.jsx";
import "./style.css";

const PUBLIC_PATHS = ["/", "/login", "/register"];

/* header */
function Header() {
  const path = window.location.pathname;
  const showNavigation = !PUBLIC_PATHS.includes(path);
  const brandHref = showNavigation ? "/accounts" : "/";

  return (
    <header className="site-header">
      <a href={brandHref} className="site-header__brand" aria-label="Home">
        <img src="/bank.png" alt="" />
      </a>
      {showNavigation && (
        <nav className="site-header__nav" aria-label="Main navigation">
          <a href="/accounts" aria-current={path === "/accounts" ? "page" : undefined}>
            Accounts
          </a>
          <a href="/transfers" aria-current={path === "/transfers" ? "page" : undefined}>
            Transfers
          </a>
          <span>Statements</span>
          <a href="/insights" aria-current={path === "/insights" ? "page" : undefined}>
            Insights
          </a>
          <span>Settings</span>
          <a href="/login">Logout</a>
        </nav>
      )}
    </header>
  );
}

function App() {
  return (
    <>
      <Header />
      <AppContent />
    </>
  );
}

function AppContent() {
  const path = window.location.pathname;

  if (path === "/") {
    return <HomePage />;
  }
  if (path === "/login") {
    return <LoginPage />;
  }
  if (path === "/register") {
    return <RegisterPage />;
  }
  if (path === "/accounts") {
    return <AccountOverview />;
  }
  if (path === "/transfers") {
    return <TransferPage />;
  }
  if (path === "/insights") {
    return <InsightsPage />;
  }

  const accountPath = path.match(/^\/accounts\/([^/]+)\/([^/]+)\/?$/);
  if (accountPath) {
    return (
      <AccountPage
        accountNumber={decodeURIComponent(accountPath[1])}
        routingNumber={decodeURIComponent(accountPath[2])}
      />
    );
  }

  return (
    <main>
      <h1>Page not found</h1>
      <a href="/">Return to home</a>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);