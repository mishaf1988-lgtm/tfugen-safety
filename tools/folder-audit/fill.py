import json,subprocess,os,sys,re,tempfile,shutil
for k in sys.argv[1:]:
  a=json.load(open('x_%s.json'%k)); n=0
  for x in a:
    if x['text'] and x['text']!='(xlsx)' or x['png']: continue
    p=os.path.join('cache',x['path']); ext=p.rsplit('.',1)[-1].lower(); t=''
    try:
      if ext in('xlsx','xlsm'):
        import openpyxl; wb=openpyxl.load_workbook(p,read_only=True,data_only=True); out=[]
        for ws in wb.worksheets[:4]:
          out.append('[גיליון '+ws.title+']')
          for i,row in enumerate(ws.iter_rows(values_only=True)):
            if i>40: break
            v=[str(c) for c in row if c is not None]
            if v: out.append(' | '.join(v))
        t='\n'.join(out)
      else:
        d=tempfile.mkdtemp(); fmt='txt:Text' if ext in('doc','ppt','pptx','odp','rtf') else 'csv'
        if ext in('ppt','pptx','odp'):
          subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir',d,p],capture_output=True,timeout=180)
          f=[y for y in os.listdir(d)]; t=subprocess.run(['pdftotext','-l','3','-layout',os.path.join(d,f[0]),'-'],capture_output=True,text=True).stdout if f else ''
        else:
          subprocess.run(['soffice','--headless','--convert-to',fmt,'--outdir',d,p],capture_output=True,timeout=180)
          f=[y for y in os.listdir(d)]; t=open(os.path.join(d,f[0]),errors='ignore').read() if f else ''
        shutil.rmtree(d)
    except Exception as e: t='ERR '+str(e)[:100]
    x['text']=re.sub(r'[ \t]+',' ',t)[:3000]; n+=1
  json.dump(a,open('x_%s.json'%k,'w'),ensure_ascii=False,indent=0); print(k,'filled',n,'still empty',sum(1 for x in a if not x['text'] and not x['png']))
