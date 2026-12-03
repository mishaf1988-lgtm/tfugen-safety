import json, os
ops, sk = [], []
def mv(fo, n, d, f, name, why, to=None):
    ops.append({"n": n, "folder": fo, "why": why, "op": "od_move", "from_dir": d, "from": f, "to_dir": to or d, "name": name})
def ar(fo, n, path, rb, why): ops.append({"n": n, "folder": fo, "why": why, "op": "od_archive", "path": path, "replaced_by": rb})
def mk(fo, n, parent, name, why): ops.append({"n": n, "folder": fo, "why": why, "op": "od_mkdir", "parent": parent, "name": name})
def tr(fo, n, path, why): ops.append({"n": n, "folder": fo, "why": why, "op": "od_trash", "path": path})
def skip(fo, n, path, reason): sk.append({"n": n, "folder": fo, "path": path, "reason": reason})
BAD = ('_גרסאות קודמות', 'למחיקה', 'ARCHIVE')
def validate(trees, out):
    files, dirs = set(), set()
    for t in trees:
        for x in json.load(open(t)):
            if 'err' in x: continue
            (dirs if x.get('dir') else files).add(x['path'])
            dirs.add(x['path'].split('/')[0])
    dirs |= {'15_תיק ניהול הבטיחות ונהלים/תיק מפעל/_גרסאות קודמות','15_תיק ניהול הבטיחות ונהלים/תיק מפעל'}
    err = []
    for o in ops:
        s = json.dumps(o, ensure_ascii=False)
        if '—' in s or '–' in s: err.append(('dash', o))
        if o['op'] == 'od_mkdir':
            p = o['parent'] + '/' + o['name']
            if o['parent'] not in dirs or p in dirs: err.append(('mkdir', o))
            dirs.add(p)
        elif o['op'] == 'od_move':
            src = o['from_dir'] + '/' + o['from']; dst = o['to_dir'] + '/' + o['name']
            if src not in files: err.append(('nosrc', o))
            if dst in files: err.append(('taken', o))
            if o['to_dir'] not in dirs: err.append(('nodir', o))
            if os.path.splitext(o['from'])[1].lower() != os.path.splitext(o['name'])[1].lower(): err.append(('ext', o))
            if any(b in (o['from_dir'] + '/' + o['to_dir']).split('/') for b in BAD): err.append(('bad', o))
            files.discard(src); files.add(dst)
        elif o['op'] == 'od_archive':
            p = o['path']; dd = os.path.dirname(p)
            if p not in files or dd + '/' + o['replaced_by'] not in files: err.append(('arch', o))
            tgt = dd + '/_גרסאות קודמות/' + os.path.basename(p)
            if tgt in files: err.append(('arch-taken', o))
            files.discard(p); files.add(tgt)
        elif o['op'] == 'od_trash':
            if o['path'] not in files: err.append(('trash', o)); files.discard(o['path'])
    for e in err: print('ERR', e[0], json.dumps(e[1], ensure_ascii=False)[:300])
    json.dump({'ops': ops, 'skip': sk}, open(out, 'w'), ensure_ascii=False, indent=0)
    print(out, 'ops', len(ops), 'skip', len(sk), 'errors', len(err))
