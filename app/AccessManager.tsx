"use client";

import { useState } from "react";

export function AccessManager({ preview }: { preview: boolean }) {
  const [accounts, setAccounts] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  async function update(method: "GET" | "POST" | "DELETE", address?: string) {
    setBusy(true);
    setError("");
    try {
      if (preview) {
        const entry = address?.trim().toLowerCase();
        if (entry) setAccounts(old => method === "POST" ? [...new Set([...old, entry])] : old.filter(item => item !== entry));
      } else {
        const response = await fetch("/api/access", {
          method, cache: "no-store",
          headers: { "content-type": "application/json" },
          body: address ? JSON.stringify({ email: address }) : undefined,
        });
        const data = await response.json() as { accounts?: string[]; error?: string };
        if (!response.ok || !data.accounts) throw new Error(data.error || "Could not load access settings.");
        setAccounts(data.accounts);
      }
      if (method === "POST") setEmail("");
      setLoaded(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update access.");
    } finally {
      setBusy(false);
    }
  }

  return <details className="access-panel" onToggle={event => {
    if (event.currentTarget.open && !busy && !loaded) void update("GET");
  }}>
    <summary>Manage access</summary>
    <p>{preview ? "Local demo only. Changes reset on reload." : "Only approved Google accounts can connect. Site invitations are managed separately."}</p>
    <form onSubmit={event => { event.preventDefault(); void update("POST", email); }}>
      <input aria-label="Google email address" type="email" required maxLength={254} placeholder="name@example.com"
        value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      <button disabled={busy || !loaded}>Add account</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Updating…</p>}
    {loaded && accounts.length === 0 && <p>Only your owner account has access.</p>}
    {accounts.map(address => <div key={address}><span>{address}</span>
      <button disabled={busy} onClick={() => {
        if (window.confirm("Remove " + address + " and disconnect all their devices?")) void update("DELETE", address);
      }}>Remove</button>
    </div>)}
  </details>;
}
