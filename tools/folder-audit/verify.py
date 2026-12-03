import json,sys,os
ops=json.load(open(sys.argv[1]))['ops']; files=set()
for t in sys.argv[2:]:
    for x in json.load(open(t)):
        if 'err' in x: print('ERR listing',x['path'])
        elif 'size' in x: files.add(x['path'])
bad=0
for o in ops:
    if o['op']=='od_move':
        dst=o['to_dir']+'/'+o['name']; src=o['from_dir']+'/'+o['from']
        ok= dst in files or any(f.startswith(o['to_dir']+'/_גרסאות קודמות/') and f.endswith(o['name']) for f in files)
        gone= src not in files
    elif o['op']=='od_archive':
        dst=os.path.dirname(o['path'])+'/_גרסאות קודמות/'+os.path.basename(o['path']); ok=dst in files; gone=o['path'] not in files
    elif o['op']=='od_trash':
        nm=o['path'].rsplit('/',1)[-1]; ok=any(f.startswith('למחיקה/') and f.endswith(nm) for f in files); gone=o['path'] not in files
    else: continue
    if not(ok and gone): bad+=1; print('NOT OK',o['n'],o['op'],ok,gone)
print('checked',len(ops),'bad',bad)
