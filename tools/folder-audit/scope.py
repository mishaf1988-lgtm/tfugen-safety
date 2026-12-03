import json,re,sys
EXCL=('_היסטוריה','מארכיון שמואל','מרחבים מוגנים - תיעוד 2015','/למחיקה')
EMP=re.compile(r'טלפונים|רשימת מרותקים|מילואים|תורנים|ת\.?ז|תעודת זהות|תצהיר|אחראי רעלים\.pdf|אישור אחראי|תעודות הדרכה בגובה|תעודת הדרכה בגובה|אינדקס תעודות|אישורי עבודה בגובה|Ibudmifal|Report_|IdkunAuto|טבלת תקינה|כתב מינוי',re.I)
MED=re.compile(r'רפוא|שמיעה|דפיברילטור')
EXT=re.compile(r'\.(pdf|docx?|xlsx?|pptx|jpe?g|png|txt|csv)$',re.I)
out={}
for c in ['17','09','22','23']:
  a=json.load(open('t_%s.json'%c)); inl=[];nm=[]
  for x in a:
    if 'size' not in x: continue
    p=x['path']
    if any(e in p for e in EXCL) or not EXT.search(p): nm.append((p,'מחוץ להיקף (ארכיון/סוג)')); continue
    if EMP.search(p.rsplit('/',1)[-1]) : nm.append((p,'עובדים: לפי שם בלבד')); continue
    inl.append(x)
  json.dump(inl,open('in_%s.json'%c,'w'),ensure_ascii=False); json.dump(nm,open('nm_%s.json'%c,'w'),ensure_ascii=False)
  print(c,'read',len(inl),'name-only/out',len(nm))
