"""Verify the read-only Drive mirror and cache private extractions by content."""
import csv
import hashlib
import json
import sys
import os
import zipfile
from pathlib import Path
from xml.etree import ElementTree
from striprtf.striprtf import rtf_to_text
import pymupdf

root = Path(sys.argv[1]).resolve(strict=True)
cache = Path(os.environ['ATRIAS_CACHE'])/'acervo'
cache.mkdir(parents=True, exist_ok=True)
formats = {'.docx', '.rtf', '.pdf', '.txt', '.md'}


def extract(path):
    ext = path.suffix.lower()
    if ext == '.docx':
        with zipfile.ZipFile(path) as doc:
            xml = ElementTree.fromstring(doc.read('word/document.xml'))
            ns = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
            return '\n'.join(''.join(t.text or '' for t in par.iter(ns+'t'))
                             for par in xml.iter(ns+'p'))
    if ext == '.rtf':
        return rtf_to_text(path.read_bytes().decode('cp1252', 'replace'))
    if ext == '.pdf':
        with pymupdf.open(path) as doc:
            return '\n'.join(page.get_text() for page in doc)
    try:
        return path.read_text('utf-8-sig')
    except UnicodeError:
        return path.read_text('cp1252')


def campaign(name):
    if '(guilda)' in name.lower():
        return 'guilda'
    parts = name.split('/')
    if parts[0] == 'colecoes':
        if parts[1] == 'aventuras':
            return parts[2]
        return parts[1]
    return {'historia': 'improvaveis', 'idris': 'improvaveis',
            'temporadas': 'improvaveis', 'paralelo': 'justicares',
            'mundo': 'mundo'}.get(parts[0], 'arquivo')


records = {}
with (root/'inventario.csv').open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f, delimiter=';'):
        name = row['local'].removeprefix('acervo/')
        path = (root/name).resolve(strict=True)
        if not path.is_relative_to(root):
            raise ValueError(name)
        if name not in records:
            with path.open('rb') as src:
                digest = hashlib.file_digest(src, 'sha256').hexdigest()
            records[name] = dict(fileHash=digest, campaign=campaign(name), origins=[])
        item = records[name]
        if item['fileHash'] != row['sha256']:
            raise ValueError('SHA-256 divergente: ' + name)
        item['origins'].append(dict(origin=row['origem'], category=row['categoria'],
                                    modified=row['modificado']))
fresh = 0
for name, item in records.items():
    path = root/name
    target = cache/(item['fileHash'] + '.v1.txt')
    if path.suffix.lower() in formats:
        if not target.exists():
            text = extract(path).replace('\x00', '').strip()
            tmp = target.with_suffix('.tmp')
            tmp.write_text(text, encoding='utf8', newline='')
            tmp.replace(target)
            fresh += 1
        if target.stat().st_size:
            item['kind'] = 'text'
            item['textFile'] = target.name
            continue
        ocr = cache/(item['fileHash']+'.ocr.txt')
        if ocr.exists() and ocr.stat().st_size >= 300:
            item.update(kind='ocr', textFile=ocr.name, ocrHash=hashlib.sha256(ocr.read_bytes()).hexdigest())
            continue
        print('Sem texto confiável:', name)
    item['kind'] = 'catalog'
# Snapshot opcional, apenas verbetes publicados da revisão local.
snapshot=cache.parent/'wiki-local.json'
if snapshot.exists():
    for page in json.loads(snapshot.read_text('utf8'))['entities']:
        if page['archived_at'] or page['is_spoiler'] or page['status']!='published':
            continue
        sections=page['data'].get('sections') or []
        body='\n'.join([page['name'],page['description'] or '']+[str(s.get('title',''))+' '+str(s.get('content','')) for s in sections if isinstance(s,dict)])
        digest=hashlib.sha256(body.encode()).hexdigest()
        target=cache/(digest+'.wiki.txt')
        if not target.exists():target.write_text(body,'utf8',newline='')
        key='wiki-local/'+page['slug']+'.md'
        records[key]=dict(kind='text',campaign='mundo',fileHash=digest,textFile=target.name,origins=[dict(origin=key,category='Wiki local',modified='')])
temp = cache/'manifest.tmp'
temp.write_text(json.dumps(records, ensure_ascii=False), encoding='utf8')
temp.replace(cache/'manifest.json')
print('Origens:', sum(len(r['origins']) for r in records.values()), 'Arquivos:', len(records),
      'Com texto:', sum(r['kind']=='text' for r in records.values()), 'OCR:', sum(r['kind']=='ocr' for r in records.values()), 'Extrações:', fresh)
