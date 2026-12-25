import json,subprocess,sys
REPO='/home/user/tfugen-safety'; sys.path.insert(0, REPO+'/tools'); from _internal import internal_path  # INTERNAL_DIR, 25/12/2026
ops=json.load(open(sys.argv[1]))['ops']; res=[]
for o in ops:
    b={k:v for k,v in o.items() if k not in('n','folder','src')}  # only the op's own fields: routine-db refuses others (field not allowed, rounds 2 and 3)
    b['agent']='folder-audit'
    r=subprocess.run(['bash',internal_path('project-files/routine-db.sh', REPO),json.dumps(b,ensure_ascii=False)],capture_output=True,text=True)
    out=(r.stdout or r.stderr).strip()[:300]
    ok='"ok":true' in out.replace(' ','')
    res.append({'n':o['n'],'op':o['op'],'ok':ok,'out':out}); print(o['n'],o['op'],'OK' if ok else 'FAIL '+out[:200],flush=True)
json.dump(res,open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print('done',sum(r['ok'] for r in res),'/',len(res))
