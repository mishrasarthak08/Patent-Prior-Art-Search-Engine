"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function CompareRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    const qs = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const params = new URLSearchParams();
    params.set("tab", "compare");
    if (qs?.get("a")) params.set("a", qs.get("a")!);
    if (qs?.get("b")) params.set("b", qs.get("b")!);
    router.replace(`/app/explorer?${params.toString()}`);
  }, [router]);

  return (
    <div className="p-12 text-center text-xs font-mono text-[#6E6659]">
      Opening Side-by-Side Comparison inside Patent Explorer…
    </div>
  );
}
