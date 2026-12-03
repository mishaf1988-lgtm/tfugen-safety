import json,re,sys,os,collections,datetime as d
TODAY=d.date(2026,12,3)
def exp(n):
    m=re.search(r'תוקף עד (\d{1,2})\.(\d{1,2})\.(\d{4})',n)
    if m: 
        try: return d.date(int(m[3]),int(m[2]),int(m[1]))
        except: return None
    m=re.search(r'תוקף עד (\d{1,2})\.(\d{4})',n)
    if m: return d.date(int(m[2]),int(m[1]),28)
def head(n):
    m=re.match(r'(\d{4})-(\d{2})-(\d{2})',n)
    if m:
        try: return d.date(int(m[1]),int(m[2]),int(m[3]))
        except: return 'bad'
out=[]
for jf in sys.argv[1:]:
    a=json.load(open(jf)); files=[x for x in a if 'size' in x]
    bysize=collections.defaultdict(list)
    for x in files:
        p=x['path']; n=p.rsplit('/',1)[-1]; parts=p.split('/')
        if 'ארכיון' in p: continue
        e=exp(n); h=head(n)
        if '/בתוקף/' in p and '_גרסאות קודמות' not in p and 'למחיקה' not in p and e and e<TODAY: out.append(('בתוקף אבל פג לפי השם',p))
        if '/פג תוקף/' in p and e and e>=TODAY: out.append(('בפג תוקף אבל בתוקף לפי השם',p))
        if 'למחיקה' in p and not p.startswith('למחיקה'): out.append(('תיקיית למחיקה בתוך תיקייה',p))
        if h=='bad': out.append(('תאריך לא תקין בשם',p))
        if h and h!='bad' and h>TODAY: out.append(('תאריך עתידי בשם',p))
        if e and h and h!='bad' and e<h: out.append(('תוקף לפני תאריך הבדיקה',p))
        if re.search(r'\(\d\)\.|עותק|copy| - Copy|\.pdf\.pdf',n,re.I): out.append(('שם של עותק',p))
        if x['size']>2000: bysize[(x['size'],os.path.splitext(n)[1].lower())].append(p)
    for k,v in bysize.items():
        if len(v)>1: out.append(('אותו גודל בדיוק (כפילות אפשרית)',' || '.join(v)))
for t,p in out: print(t,'::',p)
