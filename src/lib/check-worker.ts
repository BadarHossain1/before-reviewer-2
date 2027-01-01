import { runChecks } from "@/lib/checks";
import type { Paper } from "@/lib/paper";

// Runs beside the page, so the page does not freeze on a long paper.
self.onmessage = ({ data }: MessageEvent<Paper>) => {
  const report = runChecks(data, undefined, (result) => self.postMessage({ result }));
  self.postMessage({ report });
};
