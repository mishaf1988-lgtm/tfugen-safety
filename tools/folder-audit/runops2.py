import json,subprocess,sys,base64
REPO='/home/user/tfugen-safety'; sys.path.insert(0, REPO+'/tools'); from _internal import internal_path  # INTERNAL_DIR, 25/12/2026
ops=json.load(open(sys.argv[1]))['ops']; res=[]
for o in ops:
    b={k:v for k,v in o.items() if k not in('n','src') and not (k=='folder' and v is not True)}  # folder:True = od_trash of an empty folder (10/12/2026); b['agent']='folder-audit'
    if o['op']=='od_put_pdf':
        b['b64']=base64.b64encode(open(o['src'],'rb').read()).decode()
    json.dump(b,open('_req.json','w'),ensure_ascii=False)
    r=subprocess.run(['bash',internal_path('project-files/routine-db.sh', REPO),'@_req.json'],capture_output=True,text=True)
    out=(r.stdout or r.stderr).strip()[:300]; ok='"ok":true' in out.replace(' ','')
    res.append({'n':o['n'],'op':o['op'],'ok':ok,'out':out}); print(o['n'],o['op'],'OK' if ok else 'FAIL '+out[:250],flush=True)
    if not ok and o['op']=='od_put_pdf': print('stop: put failed'); break
json.dump(res,open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print('done',sum(r['ok'] for r in res),'/',len(ops))
