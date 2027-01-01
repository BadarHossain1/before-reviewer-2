import { runChecks, type Report } from "@/lib/checks";
import type { CheckResult } from "@/lib/checks/types";
import type { Paper } from "@/lib/paper";
import { readPaper } from "@/lib/readers";

/** Read a file and run every check. All of it happens on this device. */
export async function checkPaper(file: File, onResult: (result: CheckResult) => void): Promise<Report> {
  const paper = await readPaper(file);
  if (typeof Worker === "undefined") return runChecks(paper, undefined, onResult);
  return inWorker(paper, onResult).catch(() => runChecks(paper));
}

function inWorker(paper: Paper, onResult: (result: CheckResult) => void): Promise<Report> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL("./check-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ result?: CheckResult; report?: Report }>) => {
      if (data.result) onResult(data.result);
      if (!data.report) return;
      worker.terminate();
      done(data.report);
    };
    worker.onerror = (e) => {
      worker.terminate();
      fail(new Error(e.message));
    };
    worker.postMessage(paper);
  });
}
