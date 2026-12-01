import React, { useEffect, useState } from "react";
import "./SettingsPage.css";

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

export default function SettingsPage() {
  const [profile, setProfile] = useState({ first_name: "", last_name: "" });
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [profileSubmitting, setProfileSubmitting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      try {
        const response = await fetch("/api/settings", {
          credentials: "include",
          signal: controller.signal,
        });
        const result = await readApiResponse(response, "Could not load your settings.");
        setProfile({
          first_name: result.profile.first_name,
          last_name: result.profile.last_name,
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          setProfileLoadError(err.message || "Could not load your settings.");
        }
      } finally {
        if (!controller.signal.aborted) setProfileLoading(false);
      }
    }

    loadProfile();
    return () => controller.abort();
  }, []);

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileError("");
    setProfileMessage("");
    setProfileSubmitting(true);

    try {
      const response = await fetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(profile),
      });
      const result = await readApiResponse(response, "Could not update your name.");
      setProfile({
        first_name: result.profile.first_name,
        last_name: result.profile.last_name,
      });
      setProfileMessage("Your name has been updated.");
    } catch {
      setProfileError("Network error. Please try again.");
    } finally {
      setProfileSubmitting(false);
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");

    if (newPassword !== confirmPassword) {
      setPasswordError("Your new passwords do not match.");
      return;
    }

    setPasswordSubmitting(true);
    try {
      const response = await fetch("/api/settings/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      await readApiResponse(response, "Could not update your password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Your password has been updated.");
    } catch {
      setPasswordError("Network error. Please try again.");
    } finally {
      setPasswordSubmitting(false);
    }
  }

  return (
    <main className="settings-page">
      <h1>Settings</h1>
      {profileLoading && <p role="status">Loading your settings...</p>}
      {profileLoadError && <p className="settings-page__error" role="alert">{profileLoadError}</p>}

      {!profileLoading && !profileLoadError && (
        <div className="settings-page__layout">
          <form className="settings-page__card settings-form" onSubmit={handleProfileSubmit}>
            <h2>Personal information</h2>
            <p className="settings-form__intro">Update the name associated with your account.</p>

            <div className="settings-form__field">
              <label htmlFor="settings-first-name">First name</label>
              <input
                id="settings-first-name"
                name="first_name"
                autoComplete="given-name"
                maxLength={50}
                required
                value={profile.first_name}
                onChange={(event) => setProfile({ ...profile, first_name: event.target.value })}
              />
            </div>
            <div className="settings-form__field">
              <label htmlFor="settings-last-name">Last name</label>
              <input
                id="settings-last-name"
                name="last_name"
                autoComplete="family-name"
                maxLength={50}
                required
                value={profile.last_name}
                onChange={(event) => setProfile({ ...profile, last_name: event.target.value })}
              />
            </div>

            {profileError && <p className="settings-page__error" role="alert">{profileError}</p>}
            {profileMessage && <p className="settings-page__success" role="status">{profileMessage}</p>}
            <button type="submit" disabled={profileSubmitting}>
              {profileSubmitting ? "Saving..." : "Save name"}
            </button>
          </form>

          <form className="settings-page__card settings-form" onSubmit={handlePasswordSubmit}>
            <h2>Change password</h2>
            <p className="settings-form__intro">Choose a new password with at least 8 characters.</p>

            <div className="settings-form__field">
              <label htmlFor="settings-current-password">Current password</label>
              <input
                id="settings-current-password"
                name="current_password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </div>
            <div className="settings-form__field">
              <label htmlFor="settings-new-password">New password</label>
              <input
                id="settings-new-password"
                name="new_password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={255}
                required
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </div>
            <div className="settings-form__field">
              <label htmlFor="settings-confirm-password">Confirm new password</label>
              <input
                id="settings-confirm-password"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={255}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </div>

            {passwordError && <p className="settings-page__error" role="alert">{passwordError}</p>}
            {passwordMessage && <p className="settings-page__success" role="status">{passwordMessage}</p>}
            <button type="submit" disabled={passwordSubmitting}>
              {passwordSubmitting ? "Updating..." : "Update password"}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
