import { useState } from "react";
import type { Finding } from "@/lib/checks/types";
import { excerpt } from "@/lib/excerpt";
import { placeName } from "@/lib/report-text";
import { Marked } from "./pencil";

const SHOWN = 3;

/** One result. All words from the paper are shown as plain text. */
export function FindingCard({ finding, onIgnore }: { finding: Finding; onIgnore?: () => void }) {
  const [all, setAll] = useState(false);
  const { level, message, why } = finding;
  // The same paragraph is shown once, even if the slip is in it more than once.
  const quotes = finding.quotes.filter((q, i, all) => all.findIndex((o) => o.text === q.text) === i);
  const hidden = quotes.length - SHOWN;
  return (
    <article className={`finding ${level}`}>
      <p className="level">{level === "fix" ? "Fix" : "Check"}</p>
      <div className="finding-body">
        <h3>{message}</h3>
        <p className="why">{why}</p>
        {(all ? quotes : quotes.slice(0, SHOWN)).map((quote, i) => {
          const { before, slip, after } = excerpt(quote);
          return (
            <figure key={i}>
              <blockquote>{before}<Marked level={level}>{slip}</Marked>{after}</blockquote>
              <figcaption>{placeName(quote.place)}</figcaption>
            </figure>
          );
        })}
        {hidden > 0 && !all && <button type="button" className="text-button" onClick={() => setAll(true)}>Show {hidden} more</button>}
      </div>
      {onIgnore && <button type="button" className="text-button ignore" onClick={onIgnore} aria-label={`Ignore: ${message}`}>Ignore</button>}
    </article>
  );
}
