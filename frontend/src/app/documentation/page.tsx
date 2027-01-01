import Link from "next/link";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { InfoPage, InfoSection } from "@/components/InfoPage";

export const metadata = { title: "How it works — Patent Prior-Art Search" };

const CURL = `# 1. Sign in; ?bearer=true returns a token for scripts (the browser uses a cookie instead)
curl -s -X POST "https://<host>/api/v1/auth/login?bearer=true" \\
  -H "Content-Type: application/json" \\
  -d '{"email": "<you@example.com>", "password": "<password>"}'

# 2. Search
curl -s -X POST "https://<host>/api/v1/search" \\
  -H "Authorization: Bearer <access_token>" \\
  -H "Content-Type: application/json" \\
  -d '{"claim": "1. A lithium secondary battery comprising ...", "top_k": 10,
       "filters": {"prior_art_cutoff": "2015-06-30"}}'`;

const STAGES = [
  ["Claim splitting", "The claim is split into a preamble and limitations with character offsets into the original text. Rules by default; a language model only if allowed, and its output is kept only if every limitation matches the claim verbatim."],
  ["Lexical retrieval", "Field-weighted BM25 (title ×3, abstract ×2, claims ×2, description ×1) for the whole claim and for each limitation."],
  ["Semantic retrieval", "Each limitation is embedded with a local model (BAAI/bge-small-en-v1.5) and matched against abstract and claim passages in Qdrant, with the same date and classification filters."],
  ["Fusion", "Reciprocal Rank Fusion (k=60) over all lists, then one result per patent family. An optional cross-encoder reranker exists but is off by default because it did not improve the benchmark."],
  ["Evidence", "For every result and limitation, the best passage and the best one- or two-sentence window in it are chosen. The quote is re-checked verbatim against the stored text; numeric ranges in the claim are compared with values in the passage."],
  ["Review", "Each evidence cell can be accepted, partly accepted, rejected or flagged, with notes. Every decision is kept in a history. Exports carry the review state."],
];

const ENDPOINTS = [
  ["POST", "/api/v1/search", "Standard search"],
  ["POST", "/api/v1/search/iterative", "Search plus follow-up queries for limitations without a partial match"],
  ["POST", "/api/v1/claim-map", "Map up to 10 claims against up to 10 named documents"],
  ["GET", "/api/v1/searches/{id}", "A saved search with its evidence ledger and annotations"],
  ["POST", "/api/v1/evidence/{id}/review", "Record a review decision"],
  ["GET", "/api/v1/searches/{id}/export", "Claim chart as json, csv, md or html"],
  ["GET", "/api/v1/documents/{id}", "Full text, provenance and citations of one document"],
  ["GET", "/api/v1/privacy/manifest", "What this deployment sends outside, from live configuration"],
];

export default function DocumentationPage() {
  return (
    <InfoPage
      eyebrow="How it works"
      title="From a claim to reviewable evidence"
      intro={
        <>
          The workbench searches a corpus of 573 European patent publications in battery technology (IPC H01M), parsed from
          the EPO publication server. Results are leads for a professional to review, not legal conclusions.
        </>
      }
    >
      <InfoSection title="The pipeline">
        <ol className="space-y-3">
          {STAGES.map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[28px_1fr] gap-2">
              <span className="font-mono text-[12px] font-bold text-[#9C2E14]">{String(i + 1).padStart(2, "0")}</span>
              <span>
                <strong className="text-[#161412]">{t}.</strong> {d}
              </span>
            </li>
          ))}
        </ol>
      </InfoSection>
      <InfoSection title="Measured quality">
        <p>
          On 124 query documents from the corpus, with their EPO examiner citations as the answer key (prior-art date cutoff
          applied, own family excluded), the fused search finds at least one cited document in the top 20 for 105 queries, and
          81% of cited documents overall (Recall@20 0.814, versus 0.739 for BM25 alone). Precision@5 is 0.13. The full table is in
          the repository at <code className="font-mono text-[13px]">eval/results/epo_h01m_benchmark.md</code>.
        </p>
        <p>Match levels are lexical signals. They are not calibrated probabilities.</p>
      </InfoSection>
      <InfoSection title="API">
        <p>
          Interactive reference at <code className="font-mono text-[13px]">/docs</code> on the backend. Main endpoints:
        </p>
        <table className="w-full text-left text-[13px]">
          <tbody>
            {ENDPOINTS.map(([m, p, d]) => (
              <tr key={p + m} className="border-t border-[#EFE7D8] align-top">
                <td className="py-1.5 pr-3 font-mono text-[12px] font-bold text-[#9C2E14]">{m}</td>
                <td className="py-1.5 pr-3 font-mono text-[12px]">{p}</td>
                <td className="py-1.5">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="relative mt-3">
          <pre tabIndex={0} aria-label="Example API calls" className="overflow-x-auto rounded-[6px] bg-[#172030] p-4 font-mono text-[12px] leading-relaxed text-[#F7F3EA]">{CURL}</pre>
          <div className="absolute right-2 top-2">
            <CopyCodeButton text={CURL} />
          </div>
        </div>
      </InfoSection>
      <InfoSection title="Limits">
        <ul className="list-disc space-y-1 pl-5">
          <li>One technical field (EP, H01M) and English text only. No US or WIPO documents, no non-patent literature.</li>
          <li>Semantic search covers abstracts and claims; descriptions are searched lexically only.</li>
          <li>Family grouping uses the identifiers present in EPO records and can miss relationships.</li>
        </ul>
        <p>
          See <Link href="/security" className="font-semibold text-[#1D4ED8] underline">security</Link> for how claim text is protected.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
