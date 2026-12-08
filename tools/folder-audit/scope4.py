import json,re,collections
EXCL=('_היסטוריה','ארכיון שמואל','מהארכיון','/למחיקה','/_גרסאות קודמות/','/גרסאות קודמות/','__pycache__','99_שונות/אישי','תמונות שטח')
EMP=re.compile(r'טלפונים|רשימת מרותקים|מילואים|תורנים|ת\.?ז|תעודת זהות|תצהיר|כתב מינוי|רשימת צוות|Ibudmifal|דף קשר|SAP11',re.I)
MED=re.compile(r'רפוא|שמיעה|audiogram',re.I)
EXT=re.compile(r'\.(pdf|docx?|xls[xm]?|pptx?|jpe?g|png|rtf)$',re.I)
tot=0
for c in ['03','04','06','07','08','10','11','12','13','19','20','24','99','99s']:
  a=json.load(open('t_%s.json'%c)); inl=[];nm=[]
  for x in a:
    if 'size' not in x: continue
    p=x['path']; n=p.rsplit('/',1)[-1]
    if any(e in p for e in EXCL) or not EXT.search(p): nm.append((p,'מחוץ להיקף (ארכיון/גרסאות/סוג)')); continue
    if c=='10' or EMP.search(n) or MED.search(p): nm.append((p,'עובדים/רפואה: לפי שם בלבד')); continue
    if c=='20' and re.search(r'\.png$',n,re.I): nm.append((p,'תמונת שלט (זוג של PDF)')); continue
    if x['size']>15_000_000: nm.append((p,'גדול מ-15MB')); continue
    inl.append(x)
  json.dump(inl,open('in_%s.json'%c,'w'),ensure_ascii=False); json.dump(nm,open('nm_%s.json'%c,'w'),ensure_ascii=False)
  tot+=len(inl); print(c,'read',len(inl),'name-only/out',len(nm),'MB',round(sum(x['size'] for x in inl)/1e6))
print('total',tot)
