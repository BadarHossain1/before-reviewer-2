"""Fetch real Word papers that their authors shared openly (CC BY) on Zenodo.

Saves them in tests/papers/real/word/, which git ignores. Only used to test the reader.
Usage: python scripts/real-papers/fetch-word.py [how many]
"""
import json, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "tests" / "papers" / "real" / "word"
WANT = int(sys.argv[1]) if len(sys.argv) > 1 else 24
QUERIES = ["abstract AND results AND patients", "abstract AND accuracy AND model", "abstract AND survey AND respondents", "abstract AND experiment AND temperature"]


def get(url, limit=None):
    req = urllib.request.Request(url, headers={"User-Agent": "paper-check-test/0.1"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read(limit)


def search(q):
    url = "https://zenodo.org/api/records?" + urllib.parse.urlencode(
        {"q": q, "type": "publication", "subtype": "article", "file_type": "docx", "access_right": "open", "size": 25, "sort": "mostrecent"})
    try:
        return json.loads(get(url))["hits"]["hits"]
    except Exception as e:
        print("search failed:", q, type(e).__name__, getattr(e, "code", ""))
        return []


def save(job):
    rid, f = job
    try:
        data = get(f["links"]["self"], 8_000_000)
        if data[:2] == b"PK":
            (OUT / f"{rid}.docx").write_bytes(data)
            return "saved"
        return "not a Word file"
    except Exception as e:
        return f"failed: {type(e).__name__}"


OUT.mkdir(parents=True, exist_ok=True)
jobs = {}
for q in QUERIES:
    for hit in search(q):
        licence = str((hit["metadata"].get("license") or {}).get("id", "")).lower()
        files = [f for f in hit.get("files", []) if f["key"].lower().endswith(".docx") and 20_000 < f["size"] < 8_000_000]
        if licence.startswith("cc-by") and "nc" not in licence and "nd" not in licence and files:
            jobs[hit["id"]] = files[0]
print(len(jobs), "found")
with ThreadPoolExecutor(3) as pool:
    results = list(pool.map(save, list(jobs.items())[:WANT]))
print({r: results.count(r) for r in set(results)})
