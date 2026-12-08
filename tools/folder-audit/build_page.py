import json,glob,hashlib,re,collections
j=json.load(open('page/findings.json'))
rows=[r for r in j['rows'] if not r.get('r4')]
codes=['A','B','C1','C2','E','F1','F2','F3','F4','F5','F6','G1','G2','G3','G4','G5','S']
new=[];seen=set()
def dec(f):
  fb=f.get('fable')
  if fb:
    v=fb.split(':')[0].strip()
    if v in('תקין','ממצא','לא ודאי'): return v
  return f['verdict'] if f['verdict'] in('תקין','ממצא','לא ודאי') else 'ממצא'
for c in codes:
  try: a=json.load(open('findings_%s.json'%c))
  except Exception: continue
  for f in a:
    p=f['path']
    if p.startswith('('):
      top={'A':'03-24-99','B':'08_פסולת','C1':'12_תאונות ואירועים','C2':'12_תאונות ואירועים','E':'13_סיורי מפגעים','S':'20_שילוט בטיחות'}.get(c, '07_איכות סביבה' if c[0]=='F' else '11_הדרכות')
      if top=='03-24-99': top='03_מנדפים ועמדות שאיבה'
      rel='(פער) '+(f.get('problem') or '')[:80]
    else:
      top,rel=p.split('/',1) if '/' in p else (p,p)
    if p in seen and not p.startswith('('): continue
    seen.add(p)
    v=dec(f)
    done='' if v=='תקין' else 'לא בוצע: מחכה לאישור שלך בשאלון'
    new.append({'id':hashlib.md5(('r4'+p+(f.get('problem') or '')).encode()).hexdigest()[:10],'folder':top,'path':rel,'v':v,'doc':f.get('what_doc_says',''),'prob':f.get('problem',''),'fix':f.get('fix',''),'fable':f.get('fable',''),'done':done,'r4':1})
# auto-checked signs
for x in json.load(open('x_20.json')):
  if x['png'] or not x['path'].endswith('.pdf') or x['path'] in seen: continue
  top,rel=x['path'].split('/',1); seen.add(x['path'])
  new.append({'id':hashlib.md5(('r4'+x['path']).encode()).hexdigest()[:10],'folder':top,'path':rel,'v':'תקין','doc':'שלט: הכיתוב בשלט תואם לשם הקובץ (בדיקה אוטומטית של שכבת הטקסט)','prob':'','fix':'','fable':'','done':'','r4':1})
for r in new:
  for k in ('doc','prob','fix','fable','path'): r[k]=r[k].replace('—',',').replace('–','-')
cnt=collections.defaultdict(collections.Counter)
for r in new: cnt[r['folder']][r['v']]+=1
names={f['name'] for f in j['meta']['folders']}
folders=[f for f in j['meta']['folders'] if not f.get('r4')]
NO={'10_בדיקות רפואיות':281}
for top in sorted(cnt):
  c=cnt[top]
  st='סבב 4, 08/12/2026: כל קובץ נקרא בתוכן (בודק ראשון), ו-Fable בדק בנפרד את כל הממצאים ומדגם של כשישית מהתקינים; ההכרעה שלו קובעת. ממצאים %d, לא ודאי %d, תקין %d. שום דבר עוד לא הועבר או שונה: מחכה לאישור שלך בשאלון. ארכיון שמואל, גרסאות קודמות, סרטונים ומסמכי עובדים (כולל העובדים התאילנדים) לפי השם בלבד.'%(c['ממצא'],c['לא ודאי'],c['תקין'])
  folders.append({'name':top,'status':st,'r4':1})
folders.append({'name':'10_בדיקות רפואיות','status':'סבב 4, 08/12/2026: 281 קבצים, כולם בדיקות שמיעה של עובדים: לפי השם בלבד (מידע רפואי), לא נפתחו. 09 נבדק כבר בסבב 2 (03/12/2026).','r4':1})
j['meta']['folders']=folders; j['rows']=rows+new
json.dump(j,open('page/findings.json','w'),ensure_ascii=False)
print(len(new),'new rows'); [print(t,dict(c)) for t,c in sorted(cnt.items())]
