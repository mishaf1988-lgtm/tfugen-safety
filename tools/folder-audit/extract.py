# For each cached file under a prefix: text (first 2 pages) or a PNG render of page 1 for scans. Writes ext/<id>.txt|png and index.json
import os,sys,json,subprocess,re,zipfile,hashlib
C='cache'; E='ext'; os.makedirs(E,exist_ok=True)
pre=sys.argv[1]; idx=[]
for root,_,fs in os.walk(os.path.join(C,pre)):
  for f in sorted(fs):
    p=os.path.join(root,f); rel=os.path.relpath(p,C); h=hashlib.md5(rel.encode()).hexdigest()[:10]
    ext=f.rsplit('.',1)[-1].lower(); txt=''; png=''
    md5=hashlib.md5(open(p,'rb').read()).hexdigest()
    try:
      if ext=='pdf':
        txt=subprocess.run(['pdftotext','-l','2','-layout',p,'-'],capture_output=True,text=True,timeout=60).stdout
        if len(re.sub(r'\W','',txt))<40:
          subprocess.run(['pdftoppm','-f','1','-l','1','-r','110','-png',p,os.path.join(E,h)],timeout=120); 
          c=[x for x in os.listdir(E) if x.startswith(h) and x.endswith('.png')]; png=os.path.join(E,c[0]) if c else ''
          txt=''
      elif ext=='docx':
        x=zipfile.ZipFile(p).read('word/document.xml').decode('utf8','ignore'); txt=re.sub(r'<[^>]+>',' ',x)
      elif ext in('jpg','jpeg','png'): png=p
      elif ext=='xlsx': txt='(xlsx)'
    except Exception as e: txt='ERR '+str(e)
    txt=re.sub(r'\s+',' ',txt)[:2500]
    idx.append({'path':rel,'md5':md5,'text':txt,'png':png})
json.dump(idx,open(os.path.join(E,'idx_'+hashlib.md5(pre.encode()).hexdigest()[:6]+'.json'),'w'),ensure_ascii=False,indent=0)
print(len(idx),'files;',sum(1 for i in idx if i['png']),'scans')
