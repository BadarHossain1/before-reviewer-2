import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy", description: "Your paper never leaves your device." };

export default function Privacy() {
  return (
    <article className="text-page">
      <h1>Your paper never leaves your device</h1>
      <p>When you drop a paper here, your own browser opens it and checks it. We do not get the file, its title, its text or the results.</p>
      <h2>How you can test this</h2>
      <ol>
        <li>Open this site and wait until the last line says &ldquo;Ready to use without internet&rdquo;.</li>
        <li>Turn on airplane mode, or pull out the network cable.</li>
        <li>Check a paper. It works the same.</li>
      </ol>
      <h2>What stops it from being sent</h2>
      <p>The page carries a rule that your browser follows: it may only connect to this site, not to any other. This site has no program that could receive a paper. It is only a set of files.</p>
      <h2>What we do know</h2>
      <p>Like every website, the company that hosts these files sees normal visit data, such as your network address and which page was opened. We use no cookies, no ads and no tracking scripts.</p>
      <h2>What is kept on your device</h2>
      <p>Your browser keeps a copy of this site, so that it opens without internet. Your papers and results are not kept. They are gone when you close the page.</p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load also works without internet */}
      <p><a href="/">Back to Last Look</a></p>
    </article>
  );
}
