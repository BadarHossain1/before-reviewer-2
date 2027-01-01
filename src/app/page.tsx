import { LastLook } from "@/components/last-look";
import { Marked } from "@/components/pencil";
import { CHECK_NAMES, GROUPS } from "@/lib/check-names";
import { TAGLINE } from "@/lib/site";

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
      <p className="facts">Free. No extra cost. No account.</p>
    </div>
  );
}

function Below() {
  return (
    <>
      <section className="kinds" aria-labelledby="kinds-title">
        <h2 id="kinds-title">The common slips it looks for</h2>
        <p className="lead">
          You have read your paper so many times that you no longer see these. Last Look shows you the exact words, where they are, and why they look wrong.
        </p>
        <div className="sheet marked-page">
          {GROUPS.map(({ title, checks }) => (
            <div className="group" key={title}>
              <h3>{title}</h3>
              <dl>
                {checks.map((id) => {
                  const { name, example, about } = CHECK_NAMES[id];
                  const [before, slip, after] = example.split("|");
                  return (
                    <div key={id}>
                      <dt>{name}</dt>
                      <dd className="from-paper">{before}<Marked>{slip}</Marked>{after}</dd>
                      <dd className="about">{about}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          ))}
        </div>
        <p className="limits">
          When we are sure, it says &ldquo;Fix&rdquo;. When it needs your eye, it says &ldquo;Check&rdquo;. It can miss things. It does not read pictures, equations or scanned pages,
          and it does not judge your science. It is made for papers in English.
        </p>
      </section>

      <section className="why-not sheet" aria-labelledby="why-title">
        <h2 id="why-title">Why not just ask ChatGPT?</h2>
        <p className="lead">
          Do ask it, or any other chatbot, about your ideas and your English. Small slips are a different job: page after page, one number against another, and then pointing at the exact place.
          That is the only job Last Look does. The same paper gets the same answer every time, and your paper stays with you.
        </p>
        <p className="facts">It is free. No extra cost, no account, no limit on papers.</p>
        <a className="button" href="#start">Check your paper</a>
      </section>
    </>
  );
}
