import json, math, csv, pathlib, hashlib, html
ROOT=pathlib.Path(__file__).resolve().parents[1]
source_path=next(ROOT.glob('m-*.json'))
source=json.loads(source_path.read_text(encoding='utf-8-sig'))
runtime=json.loads((ROOT/'reports/foundation-runtime-initial.json').read_text(encoding='utf-8'))
pack=runtime['pack']; instances={i['id']:i for i in pack['instances']};defs={i['id']:i for i in pack['definitions']}
def corners(i):
 a=math.radians(i['rot']);c,s=math.cos(a),math.sin(a)
 return [(i['x']+x*c-z*s,i['y']+x*s+z*c) for x,z in [(-i['w']/2,-i['d']/2),(i['w']/2,-i['d']/2),(i['w']/2,i['d']/2),(-i['w']/2,i['d']/2)]]
def intersects(a,b):
 for p in [a,b]:
  for i in range(4):
   dx=p[(i+1)%4][0]-p[i][0];dy=p[(i+1)%4][1]-p[i][1];axis=(-dy,dx)
   aa=[x*axis[0]+y*axis[1] for x,y in a];bb=[x*axis[0]+y*axis[1] for x,y in b]
   if min(max(aa),max(bb))-max(min(aa),min(bb))<=1e-6:return False
 return True
rows=[]
for i in source['items']:
 actual=instances.get(i['id']);expected={'position':[i['x'],i.get('elevation',0),i['y']],'rotation':[0,-math.radians(i['rot']),0],'scale':[1,1,1],'definitionId':i['catalogKey'],'dimensions':[i['w'],i['h'],i['d']]}
 props={**defs[actual['definitionId']]['properties'],**actual['overrides'].get('properties',{})} if actual else {}
 implemented={k:actual[k] for k in ['position','rotation','scale','definitionId']} if actual else {}
 implemented['dimensions']=[props.get(k) for k in ['width','height','depth']]
 mismatches=[k for k in expected if expected[k]!=implemented.get(k)]
 note=[];severity='info'
 k=i['catalogKey']
 if k in ['dishwasher_hood_type','under_counter_washer','ice_maker_bin','combi_oven_compact']:note.append('Shared Appliance renderer: front window/handle; hood-type mechanism and type-specific geometry not represented');severity='high'
 if k=='waiter_station' and 'bán nguyệt' in i['name']:note.append('Semicircular source label rendered rectangular');severity='medium'
 if k=='staircase_fire_exit':note.append('10 decorative steps at 0.13 m vs source name/height; no vertical navigation');severity='high'
 if k=='wc_lavabo':note.append('Hard-coded basin/mirror heights; render assembly includes mirror above source h');severity='medium'
 if k in ['partition_wall','column_square']:note.append('Presentation cutaway changes visible height by camera; physical obstacle retains full source footprint')
 if k in ['heating_lamp_ceiling','exhaust_hood']:note.append('Hidden in top/isometric, not a missing registered source object')
 if k=='floor_drain':note.append('Render top ~0.023 m vs source h=0.1; interpretation of embedded drain undocumented');severity='medium'
 if k=='sink_counter_trash':note.append('Shared Sink renderer does not model trash opening/bin');severity='medium'
 if k=='prerinse_sink':note.append('Shared Sink renderer has rigid tap; pre-rinse spray not modeled');severity='medium'
 if k=='neutral_table' or k.startswith('induction') or k=='electric_fryer_single':note.append('CounterFrame worktop extends above nominal h; measure functional surface separately');severity='medium'
 if mismatches:severity='critical'
 rows.append({'source_id':i['id'],'expected':json.dumps(expected,ensure_ascii=False),'actual':json.dumps(implemented,ensure_ascii=False),'discrepancy':'; '.join(mismatches+note) or 'No metadata discrepancy; detailed mesh conformity not certified','severity':severity,'proposed_correction':'Keep source transform; correct asset/semantic dimensions and document assumptions' if note else 'Preserve mapping','validation_status':'Metadata compared; visual geometry flagged from source review, not vendor-certified'})
for i in pack['instances']:
 if i['id'] not in {x['id'] for x in source['items']}:
  rows.append({'source_id':i['id'],'expected':'Absent from authoritative JSON','actual':json.dumps(i,ensure_ascii=False),'discrepancy':'PDF addition' if i['id']=='pdf_flower_table' else 'Authored simulation/demo prop','severity':'medium','proposed_correction':'Separate provenance/layer; exclude from JSON-only comparison; retain pending approval','validation_status':'Confirmed extra; not automatically an error'})
with (ROOT/'reports/foundation-spatial-discrepancies.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
overlaps=[]
for n,a in enumerate(source['items']):
 for b in source['items'][n+1:]:
  if a.get('elevation',0)>=b.get('elevation',0)+b['h'] or b.get('elevation',0)>=a.get('elevation',0)+a['h']:continue
  if intersects(corners(a),corners(b)):overlaps.append({'a':a['id'],'b':b['id'],'categories':[a['catalogKey'],b['catalogKey']],'status':'source OBB overlap candidate; wall junctions/supports may be intentional'})
(ROOT/'reports/foundation-source-overlaps.json').write_text(json.dumps(overlaps,ensure_ascii=False,indent=2),encoding='utf-8')
def svg(items):
 out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 24 21" style="width:100%;background:#f5f3ea">']
 out.append('<polygon points="'+' '.join(f'{x},{y}' for x,y in source['room']['walls'])+'" fill="#e3e9e3" stroke="#243f38" stroke-width=".06"/>')
 for i in items:
  color='#67796f' if i['catalogKey'] in ['partition_wall','column_square'] else '#b68237' if i['id'].startswith('k_') else '#aaa38a'
  out.append('<polygon points="'+' '.join(f'{x},{y}' for x,y in corners(i))+f'" fill="{color}" fill-opacity=".55" stroke="{color}" stroke-width=".018"><title>'+html.escape(i['id'])+'</title></polygon>')
 out.append('<path d="M0 19h5" stroke="#203e36" stroke-width=".07"/><text x="0" y="19.6" font-size=".35">5 m · X → / JSON Y ↓</text></svg>')
 return ''.join(out)
mapped=[]
for i in pack['instances']:
 if i.get('sourcePlanId'):
  d={**defs[i['definitionId']]['properties'],**i['overrides'].get('properties',{})};mapped.append({'id':i['id'],'catalogKey':i['definitionId'],'x':i['position'][0],'y':i['position'][2],'w':d['width']*i['scale'][0],'d':d['depth']*i['scale'][2],'rot':-math.degrees(i['rotation'][1])})
page='<!doctype html><meta charset="utf-8"><title>Foundation spatial comparison</title><style>body{font:16px system-ui;background:#172d27;color:#eef1e6;margin:30px}main{display:grid;grid-template-columns:1fr 1fr;gap:24px}article{min-width:0}p{max-width:1000px;line-height:1.5}img{max-width:100%}</style><h1>Đối chiếu trực giao · JSON → runtime</h1><p>Trái: footprint JSON gốc (173 mục). Phải: transform và kích thước instance đọc từ runtime (174 mục nguồn/PDF). Cùng hệ mét, cùng tỷ lệ. Đây là đối chiếu metadata, không phải bằng chứng mesh khớp. Di chuột để xem ID. Bàn hoa bổ sung ở (8.6,8.05) không thuộc JSON.</p><main><article><h2>JSON có thẩm quyền</h2>'+svg(source['items'])+'</article><article><h2>Instance runtime</h2>'+svg(mapped)+'</article></main><h2>Ảnh dựng 3D trực giao</h2><p>Ảnh runtime bổ sung riêng trong báo cáo nếu phiên trình duyệt xuất ảnh thành công; không thay ảnh dựng bằng sơ đồ metadata.</p>'
(ROOT/'reports/foundation-spatial-comparison.html').write_text(page,encoding='utf-8')
print(json.dumps({'sourceCount':len(source['items']),'runtimeInstances':len(pack['instances']),'sourceMetadataMismatches':sum('critical'==r['severity'] for r in rows),'overlapCandidates':len(overlaps),'extraInstances':len(rows)-len(source['items']),'hash':hashlib.sha256(source_path.read_bytes()).hexdigest()},indent=2))
