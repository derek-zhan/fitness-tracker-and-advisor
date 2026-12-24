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
        <p className="kicker">FORGE WORKOUT LOG</p>
        <h1>Privacy Policy</h1>
        <p className="legal-updated">Updated December 24, 2026</p>

        <section>
          <h2>Who can sign in</h2>
          <p>Forge is an invite-only workout tracker operated by Derek Zhan. The owner manages a list of approved Google email addresses. Forge first asks Google for your verified email to check that list. If your address isn’t approved, sign-in stops before Forge requests access to your files. Forge never receives your Google password.</p>
        </section>

        <section>
          <h2>How Forge uses Google Drive</h2>
          <p>Google’s metadata permission covers your whole Drive. Forge uses read-only access to spreadsheet file names, IDs, locations, file types, shortcuts, links and modification dates to find your Forge folder and workout files, including Workout Monday through Workout Sunday. Forge does not keep a copy of your Drive file list.</p>
          <p>The separate file permission lets Forge manage files it creates or you share with the app. Forge uses it to create folders, save source workout PDFs and generate workout spreadsheets and Plan Notes. A fingerprint of the PDF in the folder metadata helps detect duplicate imports.</p>
        </section>

        <section>
          <h2>What Forge reads and writes in Google Sheets</h2>
          <p>Google’s Sheets permission allows broad access to your spreadsheets. Forge uses it for workout and check-in sheets. It reads exercise names, targets, instructions, video links and previous results to display your plan. It creates weekly tabs and records dates, sets, reps, loads, cardio and notes as you train. If you track your weight or complete a check-in, Forge reads and saves those entries in Sheets to show your progress.</p>
        </section>

        <section>
          <h2>What happens when you import a PDF</h2>
          <p>When you upload a new workout PDF, Forge sends that document to OpenAI along with its filename to extract the plan. This includes any personal information in the PDF. Remove anything you don’t want processed before uploading. The conversion request disables response storage and does not include your Google credentials, Drive listing or workout history from Sheets. Check the generated sheets and Plan Notes for errors.</p>
        </section>

        <section>
          <h2>Who receives your information</h2>
          <p>Google handles authorization and stores your files. Forge uses OpenAI’s hosting and Cloudflare’s infrastructure to run the app and store connection and workout records. Loading an embedded exercise video connects your browser to YouTube. Anyone with access to a shared spreadsheet may see entries saved there.</p>
          <p>Forge uses Google data only to provide these features. Forge does not sell it, use it for advertising or use it to train AI models. Other disclosures are limited to legal requirements. Forge’s use and transfer of Google API data follow the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
        </section>

        <section>
          <h2>Storage and security</h2>
          <p>Forge uses HTTPS and encrypts Google refresh tokens before storing them with your email and connection dates. A secure HttpOnly cookie identifies this browser for up to one year. Forge stores a one-way hash of that identifier and checks approval on protected requests. Sign-in challenges expire after ten minutes.</p>
          <p>To resume workouts and synchronize sets, Forge stores the device hash, sheet ID and tab, session date, status, duration, exercises, sets, reps and loads. Your browser also keeps unfinished workout and check-in drafts until you finish, disconnect or clear site data.</p>
        </section>

        <section>
          <h2>Retention, disconnection and deletion</h2>
          <p>Choose <strong>Disconnect</strong> to delete this browser’s saved Google connection and clear its current drafts. Repeat on each device. The owner keeps your approved address until they remove it, which also deletes your saved connections across devices. You can revoke Google access in <a href="https://myaccount.google.com/connections">Google Account connections</a>.</p>
          <p>Disconnecting or revoking access does not erase workout records. Forge has no automatic deletion schedule for session and set records. PDFs and generated Sheets remain in your Google Drive until you delete them there.</p>
          <p>To request deletion of stored connections, your approved email or workout records, email <a href="mailto:zhanhangsky@gmail.com">zhanhangsky@gmail.com</a> from the connected address. Include the records and dates you want removed. You can also use this address for privacy questions.</p>
        </section>
      </article>
    </main>
  );
}
