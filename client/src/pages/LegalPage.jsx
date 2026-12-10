import { Link } from 'react-router-dom';

const updated = '10 December 2026';

function LegalLayout({ title, intro, children }) {
  return (
    <div className="min-h-screen bg-paper px-5 py-10 sm:px-8">
      <div className="mx-auto w-full max-w-2xl">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900 text-sm font-bold text-brand-400">
            S
          </span>
          <span>
            <span className="block text-sm font-semibold tracking-tight text-ink-900">
              StudioBook
            </span>
            <span className="block text-[11px] text-ink-500">
              Class booking &amp; studio operations
            </span>
          </span>
        </Link>

        <article className="mt-8 rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
          <p className="mt-1 text-xs text-ink-400">Last updated {updated}</p>

          <p className="mt-5 text-sm leading-6 text-ink-600">{intro}</p>

          <div className="mt-6 space-y-6">{children}</div>
        </article>

        <div className="mt-6 flex items-center justify-between text-xs text-ink-500">
          <Link to="/login" className="underline-offset-2 hover:underline">
            Back to sign in
          </Link>
          <span className="flex gap-3">
            <Link to="/privacy" className="underline-offset-2 hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="underline-offset-2 hover:underline">
              Terms
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <h2 className="text-sm font-semibold text-ink-900">{title}</h2>
      <div className="mt-1.5 space-y-2 text-sm leading-6 text-ink-600">{children}</div>
    </section>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy policy"
      intro="StudioBook is a demonstration class-booking system built for an assignment. This page explains, plainly, what it stores and why. It is not a commercial service."
    >
      <Section title="What is collected">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Account details: name, email address and, for password accounts, a bcrypt password
            hash. Passwords are never stored or returned in plain text.
          </li>
          <li>
            Google sign-in details: when you choose Google, Google shares your verified email
            address and basic profile name. StudioBook does not request Gmail, Drive, Calendar or
            contacts access.
          </li>
          <li>
            Studio records entered by staff: classes, sessions, rooms, members, membership expiry
            dates, bookings and their history.
          </li>
        </ul>
      </Section>

      <Section title="How it is used">
        <p>
          Data is used only to operate the demo: to authenticate you, show the pages your role is
          allowed to see, and record bookings and attendance. It is not sold, profiled or used for
          advertising.
        </p>
      </Section>

      <Section title="Where it is stored">
        <p>
          Data is stored in a PostgreSQL database hosted by Render. A signed-in browser keeps a
          JSON Web Token in <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">localStorage</code>{' '}
          for up to 12 hours so the session survives a refresh. No advertising or analytics cookies
          are set.
        </p>
      </Section>

      <Section title="Sharing">
        <p>
          Google is contacted only when you choose Google sign-in, to verify your identity. Render
          hosts the application and database. No other third party receives your data. The source
          code is public in the assignment repository.
        </p>
      </Section>

      <Section title="Retention and your choices">
        <p>
          This is seeded demo data that is reset when the deployment is rebuilt. Accounts created
          during a review can be removed by the owner. You can stop using the demo at any time; sign
          out to discard the browser token.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions or removal requests: open an issue at{' '}
          <a
            href="https://github.com/AnnapurnaAdhikari/StudioBook"
            className="font-medium text-ink-900 underline-offset-2 hover:underline"
          >
            github.com/AnnapurnaAdhikari/StudioBook
          </a>
          .
        </p>
      </Section>
    </LegalLayout>
  );
}

export function TermsPage() {
  return (
    <LegalLayout
      title="Terms of use"
      intro="StudioBook is provided as a reviewable demonstration, not a production service. By using it you accept the practical limits below."
    >
      <Section title="Evaluation use">
        <p>
          The application and its seeded data exist to demonstrate the assignment requirements.
          They may be changed, reset or taken offline at any time without notice.
        </p>
      </Section>

      <Section title="No warranty">
        <p>
          The demo is provided “as is”, without warranties of availability, accuracy or fitness for
          a particular purpose. Booking rules, reminders and membership alerts are illustrative and
          must not be relied on for a real studio.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p>
          Do not enter real personal, medical or payment data. Do not attempt to disrupt the
          service, probe accounts that are not yours, or use the demo for commercial activity.
          Accounts created for testing may be removed.
        </p>
      </Section>

      <Section title="Accounts and access">
        <p>
          Public registration creates an instructor account. Studio staff accounts are
          staff-managed. Access may be limited or withdrawn to protect the demo. You are responsible
          for keeping your own password confidential.
        </p>
      </Section>

      <Section title="Intellectual property">
        <p>
          The source code is published in the assignment repository for review. Product names and
          third-party marks belong to their respective owners.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about these terms: open an issue at{' '}
          <a
            href="https://github.com/AnnapurnaAdhikari/StudioBook"
            className="font-medium text-ink-900 underline-offset-2 hover:underline"
          >
            github.com/AnnapurnaAdhikari/StudioBook
          </a>
          .
        </p>
      </Section>
    </LegalLayout>
  );
}
