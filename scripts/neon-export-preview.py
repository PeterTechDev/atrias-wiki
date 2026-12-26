"""Export only public wiki profiles and image objects, never auth rows or sessions."""
import gzip
import json
import re
import sys
import zipfile
from pathlib import Path

source = Path(sys.argv[1])
out = source / 'preview'
out.mkdir(exist_ok=True)
profiles = []
with gzip.open(source / 'db.gz', 'rt', encoding='utf-8') as archive:
    for line in archive:
        if line.startswith('COPY public.profiles (id, display_name, avatar, created_at) FROM stdin;'):
            break
    else:
        raise ValueError('Unexpected profiles backup format')
    for line in archive:
        if line.strip() == r'\.':
            break
        uid, name, avatar, _ = line.rstrip('\n').split('\t')
        if '\\' in name or '\\' in avatar:
            raise ValueError('Escaped profile value requires review')
        profiles.append(dict(id=uid, display_name=name, avatar=avatar))

objects = []
with zipfile.ZipFile(source / 'storage.zip') as files:
    for info in files.infolist():
        if not re.fullmatch(r'janxtcbtksxrbghuoogd/(avatars|wiki-media)/[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpeg|png|webp)', info.filename):
            raise ValueError('Unexpected backup path')
        key = info.filename.split('/', 1)[1]
        target = out / key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(files.read(info))
        objects.append(key)
if not profiles or not objects:
    raise ValueError('Expected a populated backup')
(out / 'manifest.json').write_text(json.dumps(dict(profiles=profiles, objects=objects)), encoding='utf-8')
print(f'{len(profiles)} public profiles, {len(objects)} objects, no login data')
