import { InfoPage, InfoSection } from "@/components/InfoPage";

export const metadata = { title: "Privacy — Patent Prior-Art Search" };

export default function PrivacyPage() {
  return (
    <InfoPage eyebrow="Privacy" title="What is stored and what leaves the server">
      <InfoSection title="Stored in your deployment’s database">
        <ul className="list-disc space-y-1 pl-5">
          <li>Account details: name, email, bcrypt password hash, workspace memberships and roles.</li>
          <li>Saved searches: the claim text, its limitations, the ranked results, evidence cells and their review history, unless you tick “Don’t save”.</li>
          <li>Matters, saved references, relevance annotations and the audit log (which records a hash of the claim, never the text).</li>
        </ul>
      </InfoSection>
      <InfoSection title="Sent outside the deployment">
        <p>
          By default nothing. If the operator configures a Google Gemini or Cohere API key and the platform policy allows it,
          claim and limitation text may be sent to that provider for claim splitting, query expansion or reranking. Confidential
          mode and confidential matters switch this off per request. Embeddings and reranking otherwise run on local models inside
          the server.
        </p>
      </InfoSection>
      <InfoSection title="Your controls">
        <ul className="list-disc space-y-1 pl-5">
          <li>Download a JSON copy of your account data from Settings &amp; privacy.</li>
          <li>Delete your account: your personal workspace is removed and your name and email are anonymised in shared records.</li>
          <li>Delete any search you ran; admins can delete any search in their workspace.</li>
        </ul>
      </InfoSection>
      <InfoSection title="Cookies">
        <p>Two first-party cookies: the session cookie (httpOnly) and a CSRF token. No analytics or advertising cookies.</p>
      </InfoSection>
    </InfoPage>
  );
}
