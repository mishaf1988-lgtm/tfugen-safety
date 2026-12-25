#!/usr/bin/env python3
# Recursive read-only listing of a folder under the safety folder, one one-off token, revoked at the end.
import json, subprocess, sys, secrets, datetime as d, urllib.request, os
REPO='/home/user/tfugen-safety'; sys.path.insert(0, REPO+'/tools'); from _internal import internal_path  # INTERNAL_DIR, 25/12/2026
def db(o): subprocess.run(['bash',internal_path('project-files/routine-db.sh', REPO),json.dumps(o,ensure_ascii=False)],capture_output=True,check=True)
now=lambda m=0:(d.datetime.now(d.timezone.utc)+d.timedelta(minutes=m)).strftime('%Y-%m-%dT%H:%M:%SZ')
import time
T={'t':0,'tok':''}
def fresh():
    if time.time()-T['t']>420:
        T['tok']=secrets.token_hex(24); db({'op':'state_set','key':'od_raw_token','value':T['tok']}); db({'op':'state_set','key':'od_raw_exp','value':now(10)}); T['t']=time.time()
    return T['tok']
skip=set(sys.argv[2:])
out=[]
def ls(p):
    tok=fresh()
    r=subprocess.run(['curl','-sS','--max-time','60','-X','POST','https://tapugan-safety.pages.dev/api/od-read','-H','x-raw-token: '+tok,'-H','content-type: application/json','--data',json.dumps({'list':p},ensure_ascii=False)],capture_output=True,text=True)
    try: j=json.loads(r.stdout)
    except Exception: j={'ok':False,'raw':r.stdout[:200]}
    if not j.get('ok'): out.append({'path':p,'err':j}); return
    for it in j['items']:
        full=(p+'/' if p else '')+it['name']
        if it['dir']:
            out.append({'path':full,'dir':1,'n':it.get('n')})
            if it['name'] not in skip: ls(full)
        else: out.append({'path':full,'size':it['size'],'mod':it['mod'][:10]})
try: ls(sys.argv[1])
finally: db({'op':'state_set','key':'od_raw_exp','value':now()})
print(json.dumps(out,ensure_ascii=False))
