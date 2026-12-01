"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AuditRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/app/settings?tab=audit");
  }, [router]);

  return (
    <div className="p-12 text-center text-xs font-mono text-[#6E6659]">
      Opening Compliance Audit inside Workspace Governance…
    </div>
  );
}
