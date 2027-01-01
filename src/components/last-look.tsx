"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Report } from "@/lib/checks";
import type { CheckResult } from "@/lib/checks/types";
import { CHECK_NAMES } from "@/lib/check-names";
import { checkPaper } from "@/lib/check-paper";
import { ReadError } from "@/lib/readers/errors";
import { Looked, Results } from "./results";

type State =
  | { step: "start"; error?: string }
  | { step: "working"; name: string; done: CheckResult[] }
  | { step: "results"; name: string; seconds: number; report: Report; run: number; isSample: boolean };

const SAMPLE = "sample-paper.docx";

/** The whole tool. `intro` stands beside the sheet, and `below` under it, until a paper is being checked. */
export function LastLook({ intro, below }: { intro: ReactNode; below: ReactNode }) {
  const [state, setState] = useState<State>({ step: "start" });
  const [over, setOver] = useState(false);
  const run = useRef(0); // only the newest file may change the screen
  const input = useRef<HTMLInputElement>(null);

  const check = useCallback(async (getFile: () => Promise<File> | File, name: string, isSample = false) => {
    const mine = ++run.current;
    const isNewest = () => mine === run.current;
    const start = performance.now();
    setState({ step: "working", name, done: [] });
    window.scrollTo({ top: 0 });
    try {
      const report = await checkPaper(await getFile(), (result) => {
        if (isNewest()) setState((s) => (s.step === "working" ? { ...s, done: [...s.done, result] } : s));
      });
      if (isNewest()) setState({ step: "results", name, seconds: (performance.now() - start) / 1000, report, run: mine, isSample });
    } catch (e) {
      if (isNewest()) setState({ step: "start", error: e instanceof ReadError ? e.message : "Something went wrong on our side. Reload the page and try again." });
    }
  }, []);

  const open = useCallback((files: FileList | null | undefined) => {
    const file = files?.[0];
    if (file) void check(() => file, file.name);
  }, [check]);

  const sample = () => check(async () => {
    const answer = await fetch(`/${SAMPLE}`);
    if (!answer.ok) throw new Error("no sample");
    return new File([await answer.blob()], SAMPLE);
  }, SAMPLE, true);

  // A paper can be dropped anywhere. Without this, the browser would leave the page and open the file.
  useEffect(() => {
    const isFile = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    const drag = (e: DragEvent) => { if (isFile(e)) { e.preventDefault(); setOver(true); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const drop = (e: DragEvent) => { if (isFile(e)) { e.preventDefault(); setOver(false); open(e.dataTransfer?.files); } };
    window.addEventListener("dragover", drag);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", drag);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [open]);

  if (state.step === "results") {
    return (
      <div className={over ? "drop-over" : undefined}>
        <Results key={state.run} {...state} onAgain={() => { run.current++; setState({ step: "start" }); window.scrollTo({ top: 0 }); }} />
      </div>
    );
  }

  const working = state.step === "working";
  return (
    <>
      <div className="opening">
        {intro}
        <div className={`sheet drop${over ? " drop-over" : ""}`}>
          {working ? <Working name={state.name} done={state.done} /> : (
            <>
              {state.error && <p role="alert" className="error">{state.error}</p>}
              <p className="drop-title"><span className="with-mouse">Drop your paper here</span><span className="with-finger">Check your paper</span></p>
              <input ref={input} id="paper" type="file" className="visually-hidden" tabIndex={-1} aria-label="Your paper"
                accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => { open(e.target.files); e.target.value = ""; }} />
              <div className="buttons">
                <button type="button" className="button" onClick={() => input.current?.click()}>Choose a file</button>
                <button type="button" className="button quiet" onClick={sample}>Try a sample paper</button>
              </div>
              <p className="drop-note">Word (.docx) or PDF. The file stays on this device. Nothing is uploaded.</p>
            </>
          )}
        </div>
      </div>
      {!working && below}
    </>
  );
}

function Working({ name, done }: { name: string; done: CheckResult[] }) {
  const waiting = Object.entries(CHECK_NAMES).slice(done.length);
  return (
    <div className="working">
      <p role="status" className="drop-title">{done.length === 0 ? "Reading your paper" : "Checking your paper"}</p>
      <p className="file">{name}</p>
      <ul className="looked">
        {done.map((r) => <Looked key={r.check} result={r} />)}
        {waiting.map(([id, { name: check }]) => <li key={id} className="waiting"><strong>{check}</strong></li>)}
      </ul>
    </div>
  );
}
