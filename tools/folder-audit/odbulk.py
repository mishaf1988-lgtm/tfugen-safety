#!/usr/bin/env python3
# Bulk raw download (read-only) of document files listed in tree JSON files into cache/, one rotating one-off token.
import json, subprocess, sys, secrets, datetime as d, time, os, re
REPO='/home/user/tfugen-safety'; sys.path.insert(0, REPO+'/tools'); from _internal import internal_path  # INTERNAL_DIR, 25/12/2026; CACHE=os.path.join(os.getcwd(),'cache')
def db(o): subprocess.run(['bash',internal_path('project-files/routine-db.sh', REPO),json.dumps(o,ensure_ascii=False)],capture_output=True,check=True)
now=lambda m=0:(d.datetime.now(d.timezone.utc)+d.timedelta(minutes=m)).strftime('%Y-%m-%dT%H:%M:%SZ')
T={'t':0,'tok':''}
def fresh():
    if time.time()-T['t']>420:
        T['tok']=secrets.token_hex(24); db({'op':'state_set','key':'od_raw_token','value':T['tok']}); db({'op':'state_set','key':'od_raw_exp','value':now(10)}); T['t']=time.time()
    return T['tok']
EXT=re.compile(r'\.(pdf|docx?|xls[xm]?|pptx?|jpe?g|png|rtf|txt|csv)$',re.I)
SKIP=('/Pic/','מקורות DWG','/Fonts/')
MAXB=int(os.environ.get('MAXB',15_000_000))
ok=fail=skip=0
try:
    for jf in sys.argv[1:]:
        for x in json.load(open(jf)):
            p=x.get('path')
            if 'size' not in x or not EXT.search(p) or any(s in p for s in SKIP): continue
            if x['size']>MAXB: skip+=1; print('BIG',p,x['size']); continue
            out=os.path.join(CACHE,p)
            if os.path.exists(out) and os.path.getsize(out)==x['size']: ok+=1; continue
            os.makedirs(os.path.dirname(out),exist_ok=True)
            for attempt in range(3):
              tok=fresh()
              r=subprocess.run(['curl','-sS','--max-time','120','-o',out,'-w','%{http_code}','-X','POST','https://tapugan-safety.pages.dev/api/od-read','-H','x-raw-token: '+tok,'-H','content-type: application/json','--data',json.dumps({'path':p,'raw':True},ensure_ascii=False)],capture_output=True,text=True)
              if r.stdout=='403': T['t']=0; time.sleep(2); continue
              break
            if r.stdout!='200' or not os.path.exists(out) or open(out,'rb').read(1)==b'{':
                fail+=1; print('FAIL',r.stdout,p, open(out,'rb').read(150) if os.path.exists(out) else ''); 
                try: os.remove(out)
                except: pass
            else: ok+=1
finally:
    db({'op':'state_set','key':'od_raw_exp','value':now()})
print('ok',ok,'fail',fail,'big',skip)
