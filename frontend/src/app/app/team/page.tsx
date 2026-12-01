"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function TeamRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/app/settings?tab=team");
  }, [router]);

  return (
    <div className="p-12 text-center text-xs font-mono text-[#6E6659]">
      Opening Team &amp; Seats inside Workspace Governance…
    </div>
  );
}
