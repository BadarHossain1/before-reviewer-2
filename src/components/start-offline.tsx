"use client";

import { useEffect } from "react";

/** Keeps a copy of the site on the device, so it opens without internet. Shows nothing. Only on the built site. */
export function StartOffline() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
