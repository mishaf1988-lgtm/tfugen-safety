import json,re
EXCL=('_היסטוריה','מארכיון שמואל','/למחיקה','/_גרסאות קודמות/','/גרסאות קודמות/','18_עבודות בסיכון גבוה/02_הרשאות חתומות')
EMP=re.compile(r'טלפונים|רשימת מרותקים|מילואים|תורנים|ת\.?ז|תעודת זהות|תצהיר|כתב מינוי|רשימת צוות|Ibudmifal|דף קשר|SAP11|הרשאות חתומות',re.I)
MED=re.compile(r'רפוא|שמיעה')
EXT=re.compile(r'\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|txt|csv)$',re.I)
for c in ['14','15','16','18','in']:
  a=json.load(open('t_%s.json'%c)); inl=[];nm=[]
  for x in a:
    if 'size' not in x: continue
    p=x['path']
    if c=='in' and p.count('/')!=1: continue
    if any(e in p for e in EXCL) or not EXT.search(p): nm.append((p,'מחוץ להיקף (ארכיון/גרסאות/סוג)')); continue
    if EMP.search(p.rsplit('/',1)[-1]) or MED.search(p.rsplit('/',1)[-1]): nm.append((p,'עובדים/רפואה: לפי שם בלבד')); continue
    inl.append(x)
  json.dump(inl,open('in_%s.json'%c,'w'),ensure_ascii=False); json.dump(nm,open('nm_%s.json'%c,'w'),ensure_ascii=False)
  print(c,'read',len(inl),'name-only/out',len(nm),'MB',round(sum(x['size'] for x in inl)/1e6))
