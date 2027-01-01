"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Result<T> = { key: string; data: T | null; error: unknown };

/**
 * Minimal data-loading hook. `deps` are serialised into a request key; a result is only accepted for
 * the key that requested it, so a slow stale response can never overwrite a newer one.
 *
 * `loading` is true only while there is no data yet (first load, or after an error); `refreshing` is
 * true during any request, so pages keep showing the previous data while reloading.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [nonce, setNonce] = useState(0);
  const key = `${JSON.stringify(deps)}#${nonce}`;
  const [result, setResult] = useState<Result<T>>({ key: "", data: null, error: null });
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    let live = true;
    fnRef.current().then(
      (data) => live && setResult({ key, data, error: null }),
      (error) => live && setResult((r) => ({ key, data: r.data, error })),
    );
    return () => {
      live = false;
    };
  }, [key]);

  const pending = result.key !== key;
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((data: T) => setResult((r) => ({ ...r, data })), []);
  return {
    data: result.data,
    error: pending ? null : result.error,
    loading: pending && result.data === null,
    refreshing: pending,
    reload,
    setData,
  };
}
