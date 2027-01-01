"""Fetch the published PDF of every paper that fetch.py saved.

They come from PubMed Central's open bucket, which is made for downloads like this.
The same paper as text and as PDF shows what the PDF reader loses.

Saved in tests/papers/real/{tune,final}-pdf/, which is ignored by git. They are only read, never run.
Usage: python -I scripts/real-papers/fetch-pdf.py [tune|final]
"""
import json, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

BUCKET = "https://pmc-oa-opendata.s3.amazonaws.com/"
ROOT = Path(__file__).resolve().parents[2] / "tests" / "papers" / "real"
MAX_BYTES = 40_000_000


def get(url, limit=MAX_BYTES):
    req = urllib.request.Request(url, headers={"User-Agent": "paper-check-test/0.1"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read(limit + 1)


def fetch(path):
    pmcid = json.loads(path.read_text(encoding="utf-8"))["id"]
    target = OUT / f"{path.stem}.pdf"
    if not re.fullmatch(r"PMC\d+", pmcid):
        return "bad id"
    if target.exists():
        return "already here"
    try:
        listing = get(f"{BUCKET}?list-type=2&prefix={pmcid}.&max-keys=500").decode()
        keys = re.findall(rf"<Key>({pmcid}\.(\d+)/{pmcid}\.\2\.pdf)</Key>", listing)
        if not keys:
            return "no PDF"
        data = get(BUCKET + max(keys, key=lambda k: int(k[1]))[0])
    except Exception as e:
        return f"failed: {type(e).__name__}"
    if not data.startswith(b"%PDF") or len(data) > MAX_BYTES:
        return "not a PDF, or too big"
    target.write_bytes(data)
    return "saved"


if __name__ == "__main__":
    name = sys.argv[1] if len(sys.argv) > 1 else "tune"
    OUT = ROOT / f"{name}-pdf"
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(fetch, sorted((ROOT / name).glob("*.json"))))
    for r in sorted(set(results)):
        print(results.count(r), r)
