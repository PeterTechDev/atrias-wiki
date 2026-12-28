"""Atualiza a fotografia local. Executar a partir da raiz da wiki."""
import csv
import hashlib
import json
import os
import re
import subprocess
import unicodedata
import zipfile
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from xml.etree import ElementTree
import pymupdf
from striprtf.striprtf import rtf_to_text

ROOT = Path(os.getenv("ATRIAS_ACERVO", Path.home() / "Documents/Projects/contos-de-atrias")).resolve()
OUT = Path("content-inbox/revisao")
TYPES = dict(character="Personagem", faction="Facção", item="Item", lore="História",
             monster="Monstro", place="Lugar")


def norm(value):
    clean = unicodedata.normalize("NFKD", value.casefold()).encode("ascii", "ignore").decode()
    return " ".join(re.findall("[a-z0-9]+", clean))


def extract(path):
    ext = path.suffix.lower()
    if ext == ".docx":
        with zipfile.ZipFile(path) as z:
            xml = ElementTree.fromstring(z.read("word/document.xml"))
            return "\n".join("".join(t.text or "" for t in p.findall(".//{*}t"))
                             for p in xml.iterfind(".//{*}p"))
    if ext == ".rtf":
        return rtf_to_text(path.read_bytes().decode("cp1252", "replace"))
    if ext == ".txt":
        try:
            return path.read_text("utf-8-sig")
        except UnicodeError:
            return path.read_text("cp1252")
    if ext == ".pdf":
        with pymupdf.open(path) as pdf:
            return "\n".join(page.get_text() for page in pdf)
    return ""


def contains(text, name):
    return bool(name) and " "+name+" " in " "+text+" "


def build():
    with (ROOT / "acervo/inventario.csv").open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f, delimiter=";"))
    legacy = json.loads(Path("import-output/entities.json").read_text("utf8"))
    wiki = json.loads(subprocess.check_output(["node", "scripts/acervo/wiki.cjs"]))
    pages = wiki["entities"]
    cache = os.getenv("ATRIAS_TEXT_CACHE")
    extra = {}
    if cache:
        for item in json.loads((Path(cache)/"manifest.json").read_text("utf8")).values():
            if item["kind"] == "ocr" and item.get("textFile"):
                extra[item["fileHash"]] = Path(cache)/Path(item["textFile"]).name
    active = [p for p in pages if not p["archived_at"]]
    corpus = [(p["name"], norm(str(p["description"])+" "+json.dumps(p["data"], ensure_ascii=False)))
              for p in active]
    corpus += [(s["campaign"]+" · "+s["title"]+" ("+s["status"]+")",
                norm(s["title"]+" "+s["narration"])) for s in wiki["sessions"]]
    byname = defaultdict(set)
    docs = {}
    for row in rows:
        key = row["sha256"]
        path = (ROOT / row["local"]).resolve()
        if not path.is_relative_to(ROOT / "acervo"):
            raise ValueError(path)
        for title in (row["titulo"], path.name):
            byname[norm(title)].add(key)
        if key not in docs:
            with path.open("rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != key:
                    raise ValueError(f"Arquivo divergente: {path}")
            try:
                body = re.sub(r"\s+", " ", extract(path)).strip()
                state = "Texto" if body else "Sem texto"
            except Exception as exc:
                state, body = "Erro de leitura", ""
                print(path.name, type(exc).__name__)
            if not body and key in extra:
                body = re.sub(r"\s+", " ", extra[key].read_text("utf8")).strip()
                if body:
                    state = "OCR"
            docs[key] = dict(name=path.name, path=row["local"], text=body,
                             state=state, origins=[], flags=[], refs=[])
        doc = docs[key]
        doc["origins"].append([row[k] for k in ("categoria","origem","drive","modificado")])
    items = []
    link_count = Counter()
    for key, doc in docs.items():
        if any("desatualiz" in norm(str(o)) for o in doc["origins"]):
            doc["flags"].append("Histórico")
        if any(len(byname[norm(Path(o[1]).name)]) > 1 for o in doc["origins"]):
            doc["flags"].append("Versões")
        if doc["state"] == "OCR":
            doc["flags"].append("Conferir OCR")
        body = norm(doc["text"])
        doc["refs"] = [p["name"] for p in active if contains(body, norm(p["name"]))]
        doc["links"] = [p["name"] for p in active if p["source_file"] and
                        key in byname[norm(Path(p["source_file"]).name)]]
        doc["normalized"] = body
    counts = Counter(norm(e["name"]) for e in legacy)
    for e in legacy:
        name = norm(e["name"])
        ids = sorted(byname.get(norm(e["sourceFile"]), []))
        flags = sorted(set(f for k in ids for f in docs[k]["flags"]))
        if len(ids)>1 and "Versões" not in flags:
            flags.append("Versões")
        if counts[name]>1:
            flags.append("Nome repetido")
        matches = [p for p in pages if name in (norm(p["name"]), norm(p["slug"]))]
        mentions = [title for title, body in corpus if contains(body, name)]
        evidence = [k for k in ids if contains(docs[k]["normalized"], name)]
        if not evidence:
            flags.append("Conferir nome")
        status = ("Já existe" if any(not p["archived_at"] for p in matches) else
                  "Arquivado" if matches else "Só menção" if mentions else "Sem correspondência")
        identity = json.dumps([e, ids, status, mentions, flags], sort_keys=True)
        items.append(dict(id="e-"+hashlib.sha256(identity.encode()).hexdigest(),
                          name=e["name"], kind=TYPES[e["type"]], group=status, flags=flags,
                          summary=e["description"], docs=ids, evidence=evidence,
                          refs=mentions, matches=[p["name"]+" · "+p["type"] for p in matches]))
        link_count.update(ids)
    for key, doc in docs.items():
        del doc["normalized"]
        group = ("Com vínculo" if doc["links"] else "Extração antiga" if link_count[key]
                 else "Texto a revisar" if doc["text"] else "Revisão manual")
        items.append(dict(id="d-"+key, name=doc["name"], kind=doc["origins"][0][0],
                          group=group, flags=doc["flags"], docs=[key], refs=doc["refs"],
                          matches=doc["links"], summary=f'{link_count[key]} sugestões antigas'))
    assert len(set(i["id"] for i in items)) == len(items)
    data = dict(date=datetime.now().isoformat(timespec="seconds"), docs=docs, items=items,
                pages=len(active), sessions=len(wiki["sessions"]), origins=len(rows))
    OUT.mkdir(exist_ok=True, parents=True)
    (OUT/"referencia.tmp").write_text(json.dumps(wiki, ensure_ascii=False),encoding="utf8")
    (OUT/"referencia.tmp").replace(OUT/"referencia.json")
    tmp = OUT/"fila.tmp"
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf8")
    tmp.replace(OUT/"fila.json")
    print(len(docs),Counter(d['state'] for d in docs.values()))
    print(Counter(i["group"] for i in items))
    print(Counter(f for i in items[:len(legacy)] for f in i["flags"]))


if __name__ == "__main__":
    build()
