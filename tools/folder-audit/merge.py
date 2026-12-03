import json,sys
fnd,fab=sys.argv[1],sys.argv[2:]
allf=json.load(open(fnd));fb={}
for f in fab: fb.update({x['path']:x for x in json.load(open(f))})
agree=dis=okdis=0
for f in allf:
  x=fb.get(f['path'])
  if not x: continue
  f['fable']=x['verdict']+(': '+x['problem'] if x.get('problem') else '')
  if (f['verdict']=='תקין')!=(x['verdict']=='תקין'):
    dis+=1; okdis+=f['verdict']=='תקין'; f['verdict']='לא ודאי'
  else: agree+=1
json.dump(allf,open(fnd,'w'),ensure_ascii=False)
print('agree',agree,'disputed',dis,'of them ok-sample',okdis)
