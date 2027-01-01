"""Fetch open-access CC BY papers for testing.

Europe PMC finds them (it can filter by licence) and NCBI sends the full text
in batches, because Europe PMC's own full-text service is often very slow.

Saves each one as JSON ({id, title, field, items}) in tests/papers/real/,
where items has the same shape as RawItem in src/lib/paper.ts.
The papers are ignored by git. Only the Python standard library is used.

Two sets: "tune" is for improving the checks, "final" is only for the last score.
Usage: python scripts/real-papers/fetch.py [tune|final] [papers per field]
       python scripts/real-papers/fetch.py [tune|final] refresh     the same papers again
"""
import json, re, sys, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

API = "https://www.ebi.ac.uk/europepmc/webservices/rest"
FULL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id="
ROOT = Path(__file__).resolve().parents[2] / "tests" / "papers" / "real"
DATES = {"tune": "2025-01-01 TO 2026-06-30", "final": "2023-01-01 TO 2024-12-31"}
FIELDS = {
    "medicine": 'ABSTRACT:"patients" AND METHODS:"randomized"',
    "social": 'ABSTRACT:"respondents" AND METHODS:"questionnaire"',
    "computing": 'ABSTRACT:"deep learning" AND ABSTRACT:"accuracy"',
    "biology": 'ABSTRACT:"expression" AND METHODS:"mice"',
}
FLOATS = ("table-wrap", "fig")
SKIP = {"xref-group", "graphic", "media", "object-id", "tex-math", "alternatives", *FLOATS}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "paper-check-test/0.1"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read()


def raised(before, sup):
    """Raised text: a power after a digit or unit, otherwise a citation. Word files get the same rule."""
    if not re.fullmatch(r"[\d\s,;\u2010-\u2015-]*\d[\d\s,;\u2010-\u2015-]*", sup):
        return sup
    if re.search(r"(\d|\b(k?m|cm|mm|R|r|I|χ|η|s|h)|\))$", before) and re.fullmatch(r"\s*[\u2010-\u2015\u2212-]?\d\s*", sup):
        return "^" + sup.strip()
    return f" [{sup.strip()}]"


def text(el):
    """All text inside an element, with single spaces."""
    def walk(e, before=""):
        if e.tag in SKIP:
            return
        if e.tag == "sup":
            yield raised(before, "".join(e.itertext()))
            return
        yield e.text or ""
        last = e.text or ""
        for c in e:
            yield from walk(c, last)
            last = c.tail or ""
            if c.tag in ("p", "title", "label", "break", "td", "th"):
                yield " "
            yield c.tail or ""
    joined = re.sub(r"\s+", " ", "".join(walk(el))).strip()
    return re.sub(r"(?<=\d)\] ?([,;\u2010-\u2015-]) ?\[(?=\d)", r"\1", joined)  # "[3] , [4]" is "[3,4]"


def rows(table):
    return [[text(c) for c in tr if c.tag in ("td", "th")] for tr in table.iter("tr")]


def items_from(root):
    out = []

    def add(kind, value):
        if value:
            out.append({"type": kind, "text": value})

    def add_float(c):
        label = text(c.find("label")) if c.find("label") is not None else ""
        cap = text(c.find("caption")) if c.find("caption") is not None else ""
        add("paragraph", f"{label.rstrip('.')}. {cap}" if label else cap)
        for t in c.iter("table"):
            out.append({"type": "table", "rows": rows(t)})
        for foot in c.iter("table-wrap-foot"):
            add("footnote", text(foot))

    def walk(el):
        for c in el:
            if c.tag == "title":
                add("heading", text(c))
            elif c.tag in FLOATS:
                add_float(c)
            elif c.tag in ("p", "disp-quote", "disp-formula"):
                add("paragraph", text(c))
                for x in c.iter():
                    if x.tag in FLOATS:
                        add_float(x)
            elif c.tag == "list":
                for li in c.iter("list-item"):
                    add("paragraph", text(li))
            elif c.tag not in SKIP:
                walk(c)

    abstract = next((a for a in root.iter("abstract") if not a.get("abstract-type")), None)
    if abstract is None:
        return None
    add("heading", "Abstract")
    for p in abstract.iter("p"):
        add("paragraph", text(p))
    body = root.find(".//body")
    if body is None:
        return None
    first = body.find("sec/title")
    if first is None:
        add("heading", "Introduction")
    walk(body)
    for group in root.iter("floats-group"):
        walk(group)
    refs = [text(r) for r in root.iter("ref")]
    if refs:
        add("heading", "References")
        for r in refs:
            add("paragraph", r)
    return out


def fetch(batch):
    """One request for a batch of papers from the same field."""
    field, papers = batch
    done = []
    try:
        tree = ET.fromstring(get(FULL + ",".join(i.removeprefix("PMC") for i, _ in papers)))
    except Exception as e:
        return [f"failed batch: {type(e).__name__}"] * len(papers)
    articles = list(tree.iter("article"))
    for art in articles:
        ids = [e.text or "" for e in art.iter("article-id") if e.get("pub-id-type") in ("pmc", "pmcid")]
        pmcid = next(("PMC" + i.removeprefix("PMC") for i in ids), None)
        items = items_from(art)
        if not pmcid or not items or not any(i["type"] == "table" for i in items):
            done.append("skipped: no abstract, body or table")
            continue
        data = {"id": pmcid, "title": dict(papers).get(pmcid, ""), "field": field, "items": items}
        (OUT / f"{field}-{pmcid}.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        done.append("saved")
    return done + ["not returned"] * (len(papers) - len(articles))


def again(field):
    """The papers we already have, so that results stay comparable."""
    saved = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(OUT.glob(f"{field}-*.json"))]
    return field, [(d["id"], d["title"]) for d in saved]


def jobs(field, query, n):
    q = f'{query} AND OPEN_ACCESS:Y AND LICENSE:"CC BY" AND IN_EPMC:Y AND FIRST_PDATE:[{DATES[NAME]}]'
    url = f"{API}/search?" + urllib.parse.urlencode({"query": q, "format": "json", "pageSize": n})
    found = json.loads(get(url))["resultList"]["result"]
    return field, [(r["pmcid"], r["title"]) for r in found if r.get("pmcid")]


if __name__ == "__main__":
    NAME = sys.argv[1] if len(sys.argv) > 1 else "tune"
    OUT = ROOT / NAME
    refresh = sys.argv[2:] == ["refresh"]
    n = int(sys.argv[2]) if len(sys.argv) > 2 and not refresh else 25
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        found = list(pool.map(lambda f: again(f[0]) if refresh else jobs(f[0], f[1], n), FIELDS.items()))
    batches = [(f, ps[i : i + 10]) for f, ps in found for i in range(0, len(ps), 10)]
    with ThreadPoolExecutor(3) as pool:  # NCBI asks for 3 requests a second at most
        results = [r for rs in pool.map(fetch, batches) for r in rs]
    for r in sorted(set(results)):
        print(results.count(r), r)
    for f in FIELDS:
        print(f, len(list(OUT.glob(f"{f}-*.json"))))
