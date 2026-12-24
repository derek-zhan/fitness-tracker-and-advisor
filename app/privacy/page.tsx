import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Forge",
  description: "How Forge handles Google account and workout data.",
};

export default function PrivacyPage() {
  return (
    <main className="legal-shell">
      <header className="legal-header">
        <Link className="wordmark" href="/" aria-label="Back to Forge">
          <span className="mark" aria-hidden="true"/><span>FORGE</span>
        </Link>
        <Link href="/">Back to workouts</Link>
      </header>

      <article className="legal-card">
        <p className="kicker">PRIVACY POLICY</p>
        <h1>Your workout data stays yours.</h1>
        <p className="legal-updated">Effective December 22, 2026</p>

        <section>
          <h2>What Forge accesses</h2>
          <p>When you connect Google, Forge requests your verified Google account email address, permission to view and update Google Sheets, read-only access to file names and locations in Google Drive, and permission to create or update files you choose or Forge creates. Access to Forge is controlled by the Site’s visitor permissions. Forge uses this access to find or create your Forge folder, save source workout PDFs, generate workout Sheets and Plan Notes, and keep workout logs synchronized.</p>
        </section>

        <section>
          <h2>What Forge stores</h2>
          <p>Forge stores your Google account email address, an encrypted Google authorization token, a one-way hash identifying this browser or device, selected workout sheet IDs, and workout-session information needed to keep your workout log in sync. Source PDFs and generated plans are stored in your Google Drive rather than Forge storage. The raw device identifier stays in a secure HttpOnly cookie. Forge does not store your Google password.</p>
        </section>

        <section>
          <h2>How information is used</h2>
          <p>Your information is used only to provide the workout features you request. When you import a PDF, Forge sends that document to OpenAI to extract a structured workout plan. The conversion can be incomplete or inaccurate, so Forge records warnings in Plan Notes and asks you to review the generated files in Google Drive. Forge does not sell your information, use it for advertising, or share it except with service providers required to operate the app or when required by law.</p>
        </section>

        <section>
          <h2>Retention and deletion</h2>
          <p>Each browser or device connects separately. Using Disconnect removes that device’s stored Google connection. PDFs and generated Sheets remain in your Google Drive until you delete them there. You can also revoke Forge’s access from your Google Account permissions. To request deletion of server-side workout data, contact the developer at <a href="mailto:zhanhangsky@gmail.com">zhanhangsky@gmail.com</a>.</p>
        </section>

        <section>
          <h2>Google API data</h2>
          <p>Forge’s use and transfer of information received from Google APIs complies with the Google API Services User Data Policy, including the Limited Use requirements.</p>
        </section>

        <section>
          <h2>Security and changes</h2>
          <p>Forge uses reasonable safeguards, including encryption of stored Google authorization tokens. This policy may be updated as the app changes; the effective date above will be revised when that happens.</p>
        </section>
      </article>
    </main>
  );
}
