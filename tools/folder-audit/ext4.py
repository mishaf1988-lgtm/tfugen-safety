import json,sys,os,subprocess,hashlib,glob
c=sys.argv[1]; top=json.load(open('in_%s.json'%c))[0]['path'].split('/')[0]
inset={x['path'] for x in json.load(open('in_%s.json'%c))}
pre=hashlib.md5(top.encode()).hexdigest()[:6]
if not os.path.exists('ext/idx_%s.json'%pre): subprocess.run(['python3','extract.py',top],check=True)
a=[x for x in json.load(open('ext/idx_%s.json'%pre)) if x['path'] in inset]
json.dump(a,open('x_%s.json'%c,'w'),ensure_ascii=False,indent=0); print(c,len(a))
