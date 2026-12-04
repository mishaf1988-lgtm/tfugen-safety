import sys,json,subprocess
sys.argv=['x','__none__']
exec(open('odtree.py').read().split('skip=set')[0])
tok=fresh()
for p in sys.stdin.read().split('\n'):
    r=subprocess.run(['curl','-sS','--max-time','60','-X','POST','https://tapugan-safety.pages.dev/api/od-read','-H','x-raw-token: '+tok,'-H','content-type: application/json','--data',json.dumps({'list':p},ensure_ascii=False)],capture_output=True,text=True)
    j=json.loads(r.stdout)
    for it in j.get('items',[]): print(p,'|',it['name'],'DIR' if it['dir'] else it.get('size'), it.get('n',''), it.get('mod','')[:16])
db({'op':'state_set','key':'od_raw_exp','value':now()})
