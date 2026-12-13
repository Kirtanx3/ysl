import Link from "next/link";

export const metadata = {
  title: "Privacy — YSL AI",
  description: "How YSL AI stores and handles your data.",
};

export default function PrivacyPage() {
  return (
    <main className="atlas legal">
      <p className="folio">YSL AI / PRIVACY POLICY</p>
      <h1>Privacy</h1>
      <p className="legal-date">Effective 12 December 2026</p>

      <section>
        <h2>What this is</h2>
        <p>
          YSL AI is a private AI workspace. This policy explains what the app
          stores when you sign in and use the studio.
        </p>
      </section>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account details</strong> from your sign-in provider (Google or
            LinkedIn): name, email address and profile picture.
          </li>
          <li>
            <strong>Your content</strong>: chat threads, messages and titles you
            create in the workspace.
          </li>
          <li>
            <strong>Basic metadata</strong>: timestamps of account and chat
            activity.
          </li>
        </ul>
        <p>We do not collect passwords, payment details or location data.</p>
      </section>

      <section>
        <h2>How it is used</h2>
        <p>
          Your account details are used only to authenticate you and show who is
          signed in. Your messages are sent to the configured AI model (Google
          Gemini via the Google AI Studio API) to generate replies, and are
          stored so your threads persist between visits.
        </p>
      </section>

      <section>
        <h2>Where it lives</h2>
        <p>
          Account and chat data are stored in Supabase (Postgres, Singapore
          region) with row-level security so each account can only read its own
          rows. The site is hosted on Vercel. Authentication sessions use
          first-party cookies; no advertising or analytics cookies are set.
        </p>
      </section>

      <section>
        <h2>Sharing</h2>
        <p>
          Data is not sold, rented or shared for advertising. It is processed
          only by the service providers listed above (Supabase, Google, LinkedIn,
          Vercel) to operate the app.
        </p>
      </section>

      <section>
        <h2>Your choices</h2>
        <p>
          You can sign out at any time. To delete your account and chats, contact
          the workspace owner through the{" "}
          <a href="https://github.com/Kirtanx3/ysl" rel="noreferrer">
            project repository
          </a>
          .
        </p>
      </section>

      <p className="legal-back">
        <Link href="/login">← Back to sign in</Link>
      </p>
    </main>
  );
}
