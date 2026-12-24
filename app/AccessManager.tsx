"use client";

import { useEffect, useState } from "react";

async function accountsRequest(method: "GET" | "POST" | "DELETE", email?: string) {
  const response = await fetch("/api/access", {
    method, cache: "no-store",
    headers: { "content-type": "application/json" },
    body: email ? JSON.stringify({ email }) : undefined,
  });
  const data = await response.json() as { accounts?: string[]; error?: string };
  if (!response.ok || !data.accounts) throw new Error(data.error || "Could not load approved accounts.");
  return data.accounts;
}

export function AccessManager({ ownerEmail }: { ownerEmail: string }) {
  const [accounts, setAccounts] = useState<string[] | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    accountsRequest("GET").then(
      rows => { if (active) setAccounts(rows); },
      () => { if (active) setError("Could not load accounts. Reopen the Owner tab to retry."); },
    );
    return () => { active = false; };
  }, []);

  async function update(method: "POST" | "DELETE", address: string) {
    setMessage("");
    setError("");
    if (method === "POST" && (address === ownerEmail || accounts?.includes(address))) {
      setError("This account already has access.");
      return;
    }
    setBusy(true);
    try {
      setAccounts(await accountsRequest(method, address));
      if (method === "POST") setEmail("");
      setMessage(method === "POST" ? "Added " + address : "Deleted " + address + " and disconnected all their devices.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update access.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="access-panel" aria-labelledby="access-heading">
    <p className="kicker">OWNER</p>
    <h1 id="access-heading">Manage access</h1>
    <p className="owner-record">Signed in as {ownerEmail}</p>
    <p>Add an approved Google account to let someone connect to Forge. This won’t send an invitation.</p>
    <form onSubmit={event => { event.preventDefault(); void update("POST", email.trim().toLowerCase()); }}>
      <input aria-label="Google email address" type="email" required maxLength={254} placeholder="name@example.com"
        value={email} onChange={event => setEmail(event.target.value)} disabled={busy || !accounts} />
      <button disabled={busy || !accounts}>Add email</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <p role="status">{busy ? "Updating…" : !accounts && !error ? "Loading accounts…" : message}</p>
    {accounts && <h2>Approved guests ({accounts.length})</h2>}
    {accounts?.length === 0 && <p>Only your owner account has access.</p>}
    {accounts?.map(address => <div key={address}><span>{address}</span>
      <button disabled={busy} aria-label={"Delete " + address} onClick={() => {
        if (window.confirm("Delete " + address + " from approved guests and disconnect all their devices?")) void update("DELETE", address);
      }}>Delete</button>
    </div>)}
  </section>;
}
