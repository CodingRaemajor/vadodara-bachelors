import osmium, json, math, sys
from shapely.geometry import LineString
nodes=[];ids={};ways=[];areas=[];buildings=[]
def key(x,y):
 if (x,y) not in ids:
  ids[x,y]=len(nodes)//2;nodes.extend((x,y))
 return ids[x,y]
cl={k:i for i,group in enumerate(['track path pedestrian footway steps','residential service living_street road','unclassified tertiary tertiary_link','secondary primary primary_link secondary_link trunk_link motorway_link','trunk motorway']) for k in group.split()}
class S(osmium.SimpleHandler):
 def way(self,w):
  if len(w.nodes)<2:return
  fr=w.nodes[0].location
  if not fr.valid() or not (73.038<=fr.lon<=73.339 and 22.157<=fr.lat<=22.465):return
  t=dict(w.tags)
  n=[(round((p.location.lon-73.18)*103025),round((p.location.lat-22.3)*110735)) for p in w.nodes if p.location.valid()]
  if len(n)<2:return
  if t.get('highway') in cl and 'area' not in t and t.get('access') not in ('no','private'):
   a=[cl[t['highway']],key(*n[0])]
   for (x,y),(u,v) in zip(n,n[1:]):
    steps=math.ceil(math.hypot(u-x,v-y)/54)
    for j in range(1,steps+1):
     a.append(key(round(x+(u-x)*j/steps),round(y+(v-y)*j/steps)))
   if len(a)>2:ways.append(a)
  elif t.get('waterway') in ('river','stream','canal','riverbank') or t.get('natural') in ('water','wood') or t.get('leisure') in ('garden','golf_course','park','pitch') or t.get('landuse') in ('grass','forest') or t.get('railway')=='rail' or t.get('aeroway')=='runway':
   code=5 if 'aeroway'in t else 4 if t.get('railway')=='rail' else 1 if t.get('natural')=='water' or t.get('waterway')=='riverbank' else 2 if t.get('waterway')=='river' else 3 if 'waterway' in t else 0
   areas.append([code,*[int(z) for p in LineString(n).simplify(2).coords for z in p]])
  elif 'building' in t and len(n)>3:
   (x,y),(u,v)=max(zip(n,n[1:]),key=lambda p:math.dist(*p))
   a=math.atan2(v-y,u-x);c=math.cos(a);s=math.sin(a)
   xs=[x*c+y*s for x,y in n];ys=[-x*s+y*c for x,y in n]
   w=max(xs)-min(xs);d=max(ys)-min(ys)
   if min(w,d)<5 or max(w,d)>160:return
   q=(max(xs)+min(xs))/2;r=(max(ys)+min(ys))/2
   buildings.extend([round(q*c-r*s),round(q*s+r*c),round(w),round(d),round(-a*100)])
S().apply_file(sys.argv[1],locations=True)
print(len(ways),len(nodes)//2,len(areas),len(buildings)//5)
with open('dist/roads.js','w') as f:
 f.write('// © OpenStreetMap contributors • ODbL 1.0 https://www.openstreetmap.org/copyright\nconst vadData=')
 json.dump(dict(origin=[73.18,22.3],metresPerDegree=[103025,110735],nodes=nodes,ways=ways,areas=areas,buildings=buildings),f,separators=(',',':'));f.write(';')
