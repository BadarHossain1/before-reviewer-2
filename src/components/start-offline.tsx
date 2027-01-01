"use client";

import { useEffect, useState } from "react";

/** Keeps a copy of the site on the device, and says when that is done. Only on the built site. */
export function StartOffline() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !navigator.serviceWorker) return;
    navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => setReady(true), () => {});
  }, []);
  return ready && <p>Ready to use without internet.</p>;
}
