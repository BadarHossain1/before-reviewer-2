import { useEffect, useRef, useState } from "react";
import type { Report } from "@/lib/checks";
import type { CheckResult } from "@/lib/checks/types";
import { CHECK_NAMES } from "@/lib/check-names";
import { inOrder, reportText } from "@/lib/report-text";
import { FindingCard } from "./finding-card";
import { ShareDialog } from "./share-dialog";

interface Props { name: string; seconds: number; report: Report; isSample: boolean; onAgain: () => void }

export function Results({ name, seconds, report, isSample, onAgain }: Props) {
  const all = inOrder(report.results.flatMap((r) => r.findings));
  const [ignored, setIgnored] = useState<ReadonlySet<number>>(new Set());
  const [said, setSaid] = useState("");
  const [sharing, setSharing] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  const shown = all.map((finding, id) => ({ finding, id })).filter(({ id }) => !ignored.has(id));
  const findings = shown.map(({ finding }) => finding);
  const fix = findings.filter((f) => f.level === "fix").length;
  const skipped = report.results.filter((r) => r.skipped).length;

  const copy = () => navigator.clipboard.writeText(reportText(findings)).then(() => setSaid("List copied."), () => setSaid("Your browser did not allow copying. Save the report instead."));
  const save = () => {
    const url = URL.createObjectURL(new Blob([reportText(findings)], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "last-look-report.txt" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setSaid("Report saved.");
  };

  return (
    <section className="results" aria-labelledby="results-title">
      <div className="summary">
        <h1 id="results-title" ref={title} tabIndex={-1}>
          {findings.length === 0 ? <>No slips {ignored.size > 0 ? "left" : "found"}. Your move, Reviewer&nbsp;2.</> : (
            <>
              {fix > 0 && <span className="count fix">{fix} to fix</span>}
              {fix > 0 && fix < findings.length && ", "}
              {fix < findings.length && <span className="count check">{findings.length - fix} to check</span>}
            </>
          )}
        </h1>
        <p className="file">{name}, checked on this device in {seconds < 1 ? "under a second" : `${Math.round(seconds)} ${Math.round(seconds) === 1 ? "second" : "seconds"}`}.</p>
        {report.notices.map((n) => <p key={n} className="notice">{n}</p>)}
        {findings.length === 0 && (
          <p className="notice">
            {skipped > 0 ? `${skipped} of the 8 checks could not run. See why below. ` : "All 8 checks ran. "}
            Last Look can miss things, and it does not judge your science.
          </p>
        )}
        <div className="buttons">
          {findings.length > 0 && <button type="button" className="button" onClick={copy}>Copy the list</button>}
          {findings.length > 0 && <button type="button" className="button quiet" onClick={save}>Save the report</button>}
          <button type="button" className={findings.length > 0 ? "button quiet" : "button"} onClick={() => setSharing(true)}>Share</button>
          <button type="button" className="text-button" onClick={onAgain}>{isSample ? "Now check your own paper" : "Check another paper"}</button>
        </div>
        <p role="status" className="said">{said}</p>
      </div>

      <div className="sheet list">
        {shown.map(({ finding, id }) => (
          <FindingCard key={id} finding={finding} onIgnore={() => { setIgnored(new Set([...ignored, id])); setSaid("Ignored."); title.current?.focus({ preventScroll: true }); }} />
        ))}
        {ignored.size > 0 && (
          <p className="ignored">{ignored.size} ignored. <button type="button" className="text-button" onClick={() => { setIgnored(new Set()); setSaid("All results are back."); }}>Bring {ignored.size === 1 ? "it" : "them"} back</button></p>
        )}
        <h2>What we checked</h2>
        <ul className="looked">{report.results.map((r) => <Looked key={r.check} result={r} />)}</ul>
      </div>
      {sharing && <ShareDialog found={findings.length} onClose={() => setSharing(false)} />}
    </section>
  );
}

/** One check, with what it compared. A check that did not run is never called clean. */
export function Looked({ result }: { result: CheckResult }) {
  const { check, findings, looked, skipped } = result;
  const state = skipped ? "Not checked" : findings.length === 0 ? "Clean" : `${findings.length} found`;
  return (
    <li className={skipped ? "skipped" : findings.length === 0 ? "clean" : "found"}>
      <strong>{CHECK_NAMES[check].name}</strong> <span className="state">{state}</span>
      <span className="detail">{skipped ?? looked}</span>
    </li>
  );
}
