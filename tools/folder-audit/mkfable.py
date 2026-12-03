import json,sys
c=sys.argv[1]; a=json.load(open('findings_%s.json'%c))
sel=[];ok=0
for x in a:
  if x['path']=='(פער)' or x['path'].startswith('('): continue
  if x['verdict']!='תקין': sel.append(x['path'])
  else:
    ok+=1
    if ok%6==1: sel.append(x['path'])
json.dump([{'n':i+1,'path':p} for i,p in enumerate(sel)],open('fin_%s.json'%c,'w'),ensure_ascii=False)
print(c,len(sel))
