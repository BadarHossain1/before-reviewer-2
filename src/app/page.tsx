import { LastLook } from "@/components/last-look";
import { Marked } from "@/components/pencil";
import { CHECK_NAMES } from "@/lib/check-names";
import { SAMPLE_SLIPS, TAGLINE } from "@/lib/site";

export default function Home() {
  return <LastLook intro={<Intro />} below={<Below />} />;
}

function Intro() {
  return (
    <div className="intro">
      {/* The slip in this line is on purpose. Screen readers get the right words. */}
      <h1 aria-label={TAGLINE}>
        <span aria-hidden="true">
          Catch the slips <span className="word">bef<span className="swap">ro
            <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path pathLength="1" d="M0 46C-2 -6 44 -10 46 30S100 112 100 50" /></svg>
          </span>e</span> Reviewer&nbsp;2 does.
        </span>
      </h1>
      <p className="lead">
        Last Look reads your research paper and shows you the small mistakes: a number in the abstract that does not match the results,
        a table that is not there, a note you forgot to delete.
      </p>
      <p className="facts">Free. No account. No AI.</p>
    </div>
  );
}

function Below() {
  return (
    <>
      <section className="kinds" aria-labelledby="kinds-title">
        <h2 id="kinds-title">Eight kinds of slips it looks for</h2>
        <dl>
          {Object.entries(CHECK_NAMES).map(([id, { name, example, about }]) => {
            const [before, slip, after] = example.split("|");
            return (
              <div key={id}>
                <dt>{name}</dt>
                <dd><span className="from-paper">{before}<Marked>{slip}</Marked>{after}</span> <span className="about">{about}</span></dd>
              </div>
            );
          })}
        </dl>
        <p className="limits">It does not read pictures, equations or scanned pages, and it does not judge your science. It is made for papers in English.</p>
      </section>

      <section className="why-not" aria-labelledby="why-title">
        <h2 id="why-title">Why not just ask ChatGPT or Gemini?</h2>
        <p className="lead">Do that too. Use AI for your ideas and your English. Use Last Look for the slips.</p>
        <ul>
          <li><strong>Your paper is not uploaded.</strong> The checks run in your browser. It even works with your internet turned off.</li>
          <li><strong>You see what was checked.</strong> It compares every number in your abstract with the rest of the paper, and tells you how many it looked at.</li>
          <li><strong>Same paper, same answer.</strong> These are fixed rules, so the result does not change when you ask again.</li>
        </ul>
        <div className="challenge">
          <h3>Try us both</h3>
          <p>Our sample paper has {SAMPLE_SLIPS} slips in it. Ask your chatbot to find them all. Then drop the same file here and compare.</p>
          <a className="button quiet" href="/sample-paper.docx" download>Download the sample</a>
        </div>
      </section>
    </>
  );
}
