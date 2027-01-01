import Link from "next/link";
import { InfoPage, InfoSection } from "@/components/InfoPage";

export const metadata = { title: "Security — Patent Prior-Art Search" };

export default function SecurityPage() {
  return (
    <InfoPage
      eyebrow="Security"
      title="How the workbench protects claim text"
      intro="What is implemented and tested in this codebase, and what is not. This is a portfolio-grade system, not a certified service."
    >
      <InfoSection title="Accounts and sessions">
        <ul className="list-disc space-y-1 pl-5">
          <li>Passwords are hashed with bcrypt. There are no default production accounts; demo accounts exist only when the server runs in demo mode, and production refuses to start with demo mode on.</li>
          <li>Sessions are httpOnly, SameSite=Lax cookies (Secure in production). State-changing requests also need a CSRF token (double-submit). No token is ever stored in browser storage.</li>
          <li>Password-reset and invitation tokens are single-use, stored only as SHA-256 hashes, expire, and are delivered by email in the URL fragment. They are never returned by the API.</li>
          <li>Changing or resetting a password, or suspending a member, revokes all of that user’s sessions.</li>
          <li>Login, password and search endpoints are rate-limited; request bodies are size-limited.</li>
        </ul>
      </InfoSection>
      <InfoSection title="Workspaces, roles and ethical walls">
        <ul className="list-disc space-y-1 pl-5">
          <li>Every request is checked on the server against the member’s workspace role (viewer, reviewer, researcher, admin, owner).</li>
          <li>On PostgreSQL, workspace data is isolated with forced row-level security. The application connects as a role without BYPASSRLS, and the tenant setting is transaction-local so it cannot leak between pooled connections. Tests cover both.</li>
          <li>Confidential matters are visible by name only; their searches, evidence and references are limited to the matter team and workspace admins.</li>
          <li>Security-relevant actions are written to an audit log. Claim text is never logged; searches are recorded by a SHA-256 of the claim.</li>
        </ul>
      </InfoSection>
      <InfoSection title="Confidential mode and unsaved searches">
        <p>These are two separate controls.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Confidential mode</strong> (a per-tab switch, or automatic inside a confidential matter): no claim-derived text is sent to any external AI provider. Every provider call passes a gate that refuses before any network I/O, and tests assert zero outbound calls.</li>
          <li><strong>Don’t save</strong> (per search): the search, its results and its evidence are not written to the database.</li>
        </ul>
        <p>
          The live configuration is published by the server at <code className="font-mono text-[13px]">/api/v1/privacy/manifest</code> and
          shown under Settings &amp; privacy.
        </p>
      </InfoSection>
      <InfoSection title="Not provided">
        <ul className="list-disc space-y-1 pl-5">
          <li>No SSO/SAML, no third-party security audit or certification, no encryption at rest beyond what the database host provides.</li>
          <li>Backups of a PostgreSQL deployment need a dedicated role with BYPASSRLS; see the deployment guide.</li>
        </ul>
        <p>
          Read the <Link href="/privacy" className="font-semibold text-[#1D4ED8] underline">privacy notice</Link> for what is stored.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
