"""PDF -> list of text lines with tokens in reading order (pypdf layout mode; pure Python, no binaries)."""
import os, json, hashlib
from pypdf import PdfReader


def pdf_lines(path):
    cache = path + ".lines.json"
    if os.path.exists(cache) and os.path.getmtime(cache) >= os.path.getmtime(path):
        return json.load(open(cache))
    out = []
    for page in PdfReader(path).pages:
        for line in page.extract_text(extraction_mode="layout").splitlines():
            s = " ".join(line.split())
            if s:
                out.append(s)
    json.dump(out, open(cache, "w"))
    return out
