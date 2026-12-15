"""Floor 1 (lobby, lounge, coffee) read from OM SOLAVITA SG 11.14 page 3 -> src/data/floor1-v11.14.json.

Coordinates are metres in the building frame (see register_floor.py): they were read off the registered
drawing public/refs/floor1-v11.14.png. The drawing is skewed about 1.6 deg clockwise (south facade -1.5 deg),
so walls are given by their end points and furniture keeps the drawn angle.

Usage (repo root): python scripts/plan-tools/build_floor1.py [--overlay out.png]
"""
import json, math, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
H = 3.2          # finished floor to ceiling
S = 1.6          # drawing skew, degrees
items = []
def item(id, key, name, x, y, w, d, h, rot=0, **kw):
    items.append({'id': id, 'catalogKey': key, 'name': name, 'x': round(x, 3), 'y': round(y, 3), 'w': round(w, 3), 'd': round(d, 3),
                  'h': h, 'rot': round(rot % 360, 2), 'fixed': kw.pop('fixed', True), **kw, 'mep': {'source': 'PDF 11.14 trang 3'}})
def wall(id, name, a, b, t=.1, **kw):
    item(id, 'partition_wall', name, (a[0]+b[0])/2, (a[1]+b[1])/2, math.dist(a, b), t, H, math.degrees(math.atan2(b[1]-a[1], b[0]-a[0])), **kw)
def col(id, name, x, y, w, d): item(id, 'column_square', name, x, y, w, d, H, S if x < 13 else 1.5)

# ---- columns (same axes as floor 3) ----
for c in [('f1_col_1c','Cột K1-C',.19,2.86,.40,.40),('f1_col_2c','Cột K2-C',4.80,2.91,.35,.96),('f1_col_3c','Cột K3-C',9.09,3.05,.43,.92),
          ('f1_col_4c','Cột K4-C',13.77,3.36,.43,.60),('f1_col_5c','Cột K5-C',18.00,3.50,.56,.66),('f1_col_6c','Cột K6-C',20.52,3.62,.56,.60),
          ('f1_col_w1','Cột tây 1',.16,11.42,.42,.41),('f1_col_w2','Cột tây 2',.11,11.93,.42,.42),('f1_col_1a','Cột góc Tây Nam',.19,16.79,.40,.42),
          ('f1_col_stair','Cột thang bộ 2',1.70,11.88,.24,.48),('f1_col_2b','Cột K2-B',4.52,11.06,.50,.58),('f1_col_wc','Cột cạnh bàn decor',4.04,11.87,.46,.46),
          ('f1_col_2a','Cột K2-A',4.06,16.60,.56,.60),('f1_col_bar_n','Cột quầy coffee bắc',8.91,11.05,.46,.52),('f1_col_bar_w','Cột quầy coffee tây',7.66,11.81,.58,.60),
          ('f1_col_bar_e','Cột quầy coffee đông',11.12,11.30,.62,1.08),('f1_col_e1','Cột cửa chính 1',13.46,10.88,.47,.50),('f1_col_e2','Cột cửa chính 2',13.58,11.53,.50,.41),
          ('f1_col_4a','Cột K4-A',13.46,14.35,.56,.51),('f1_col_3a','Cột K3-A',7.77,16.50,.53,.60),('f1_col_p23','Cột mặt nam',11.26,16.41,.50,.58)]: col(*c)

# ---- lift core, fire stair, vestibule ----
wall('f1w_lift_n','Tường bắc giếng thang 1',(.39,2.93),(2.95,2.99),.18)
wall('f1w_fire_stub','Tường cạnh cửa chống cháy 1',(3.16,2.95),(3.63,2.96),.10)
wall('f1w_lift_w','Tường tây giếng thang',(.35,3.06),(.15,10.2),.18)
wall('f1w_lift_1a','Trụ cửa thang 1 (bắc)',(3.06,2.93),(3.03,3.68),.20)
wall('f1w_lift_1b','Trụ cửa thang 1 (nam)',(3.02,4.62),(2.99,5.56),.20)
wall('f1w_lift_12','Tường giếng thang 1 / 2',(.3,5.40),(2.9,5.47),.18)
wall('f1w_lift_2a','Trụ cửa thang 2 (bắc)',(2.79,5.58),(2.77,6.18),.20)
wall('f1w_lift_23e','Trụ cửa thang 2 / 3',(2.74,7.20),(2.70,8.55),.20)
wall('f1w_lift_23','Tường giếng thang 2 / 3',(.25,7.77),(2.62,7.83),.18)
wall('f1w_lift_3b','Trụ cửa thang 3 (nam)',(2.67,9.55),(2.65,10.28),.20)
wall('f1w_lift_s','Tường nam giếng thang 3',(.10,10.12),(2.55,10.19),.18)
item('f1_lift_1','elevator_door_bank','Thang máy hàng (giếng 1)',1.85,4.15,2.1,2.2,2.8,270+S)
item('f1_lift_2','elevator_door_bank','Thang máy khách (giếng 2)',1.62,6.69,2.0,2.0,2.8,270+S)
item('f1_lift_3','elevator_door_bank','Thang máy khách (giếng 3)',1.55,9.05,2.0,2.0,2.8,270+S)
wall('f1w_shaft_w','Trục kỹ thuật · tường nam (tây)',(.0,10.55),(.36,10.56))
wall('f1w_shaft_s','Trục kỹ thuật · tường nam (đông)',(1.02,10.57),(1.86,10.60))
wall('f1w_shaft_e','Trục kỹ thuật · tường đông',(1.82,10.33),(1.81,10.56))
wall('f1w_shaft_n','Tường cạnh trục kỹ thuật',(1.82,10.36),(2.78,10.39))
item('f1_door_shaft','door_single','Cửa trục kỹ thuật chính',.69,10.565,.64,.12,2.2,S)
item('f1_stairs_1','staircase_fire_exit','Cầu thang bộ thoát hiểm 1 (20 bậc)',1.87,1.75,3.28,1.92,H,S,params={'landing':.78,'risers':20,'flights':2})
item('f1_stairs_2','staircase_fire_exit','Cầu thang bộ 2 (phía Tây Nam)',1.56,14.775,2.55,.82,H,90+S,params={'landing':.6,'risers':10,'flights':1})
item('f1_door_fire1','door_single','Cửa chống cháy thang bộ 1',4.13,2.965,.96,.12,2.2,180+S)
item('f1_door_fire2','door_single','Cửa chống cháy thang bộ 2',1.765,11.13,.94,.12,2.2,90+S)
item('f1_door_vest','door_single','Cửa chống cháy sảnh thang hàng',4.80,3.92,.96,.12,2.2,270+S)
wall('f1w_vest_e','Tường đông sảnh thang hàng',(4.79,4.43),(4.761,5.2),.09)
wall('f1w_vest_s','Tường nam sảnh thang hàng',(3.10,5.14),(4.76,5.20),.09)
item('f1_decor_lift','lobby_console','Bàn decor cạnh thang máy',4.00,5.42,1.66,.36,.85,S,style='rounded')
wall('f1w_stair2_a','Tường hốc tủ âm (tây)',(1.47,12.02),(1.42,13.40),.09)
wall('f1w_stair2_b','Tường hốc tủ âm (nam)',(1.40,13.37),(1.98,13.38),.09)
wall('f1w_stair2_c','Tường lượn cạnh hành lang WC',(1.94,13.37),(2.11,13.56),.09)
wall('f1w_stair2_d','Tường đông thang bộ 2 (bắc)',(2.10,13.52),(2.06,14.86),.09)
wall('f1w_stair2_e','Tường đông thang bộ 2 (nam)',(2.06,14.86),(2.00,16.90),.10)
item('f1_cab_niche_w','showcase_cabinet','Tủ trang trí âm tường hành lang',1.65,12.73,1.20,.29,2.4,272.08,style='niche')

# ---- office ----
wall('f1w_office_w','Tường tây văn phòng',(4.68,.02),(4.67,2.43),.09)
wall('f1w_office_s','Tường nam văn phòng (lưng tủ showcase)',(4.97,2.98),(8.88,3.09),.10)
wall('f1w_office_n2','Tường sảnh / kho (treo tranh lớn)',(9.30,1.17),(11.93,1.28),.10)
wall('f1w_office_j','Má cửa văn phòng',(9.30,1.14),(9.295,1.40),.08)
wall('f1w_store_e','Tường đông kho',(11.96,.10),(11.91,1.24),.09)
item('f1_door_office','door_single','Cửa văn phòng',9.285,1.93,1.02,.12,2.2,90+S)
for n,(x,y,r) in enumerate([(5.66,.33,0),(6.96,.35,0),(5.63,2.61,180),(6.93,2.65,180)],1):
    item(f'f1_desk_{n}','office_desk',f'Bàn làm việc {n}',x,y,1.28,.66,.74,r+S,fixed=False)
for n,(x,y,r) in enumerate([(5.68,1.05,180),(6.98,1.08,180),(5.67,1.80,0),(6.96,1.83,0)],1):
    item(f'f1_ochair_{n}','office_chair',f'Ghế văn phòng {n}',x,y,.60,.58,.92,r+S,fixed=False)
item('f1_store_shelf','storage_shelf','Kệ lưu đồ văn phòng',10.65,.30,2.20,.42,2.0,S*.5)

# ---- lobby ----
item('f1_showcase','showcase_cabinet','Tủ trưng bày SHOWCASE (kệ đèn LED)',6.92,3.275,3.84,.34,2.75,S,style='library')
item('f1_reception_1','reception_desk','Quầy lễ tân 1',10.69,3.24,1.25,.60,1.05,S)
item('f1_reception_2','reception_desk','Quầy lễ tân 2',12.33,3.34,1.25,.60,1.05,S)
item('f1_flower','round_decor_table','Bàn hoa Ø0.96 m giữa sảnh chính',7.78,7.86,.96,.96,.80,0)
item('f1_door_main','door_double','Cửa chính kính khung cánh gỗ có phào chỉ',13.85,8.53,2.02,.10,2.5,90+S,style='main_glazed')

# ---- WC corridor, men, women ----
wall('f1w_wc_decor','Tường sau bàn decor WC',(3.10,11.67),(3.82,11.69),.09)
wall('f1w_wc_jamb','Má cửa WC nam (bắc)',(3.66,11.70),(3.63,12.24),.12)
item('f1_decor_wc','lobby_console','Bàn decor bán nguyệt trước WC',3.66,11.45,1.10,.36,.85,180+S,style='half_round')
item('f1_door_men','door_single','Cửa WC nam',3.61,12.67,.82,.12,2.2,270+S)
wall('f1w_men_n','Vách WC nam (bắc phòng cầu)',(3.22,13.23),(4.45,13.27),.10)
wall('f1w_men_w','Tường tây WC nam',(3.27,13.22),(3.24,14.86),.09)
wall('f1w_mid','Tường giữa WC nam / nữ',(3.06,14.87),(5.36,14.95),.10)
wall('f1w_wc_e','Tường đông WC / tủ trưng bày',(5.48,10.60),(5.33,16.84),.09)
wall('f1w_niche_w','Má hốc tủ âm tường',(4.37,10.55),(4.365,10.78),.08)
wall('f1w_niche_s','Tường lưng tủ âm tường',(4.77,11.07),(5.45,11.10),.09)
wall('f1w_wc_link','Tường nối cột WC',(4.28,11.34),(4.27,11.66),.07)
wall('f1w_disp_cap','Má bắc tủ trưng bày',(5.48,10.631),(5.85,10.64),.07)
item('f1_cab_niche_n','showcase_cabinet','Tủ trang trí âm tường cạnh WC',5.10,10.83,.62,.40,2.4,182.5,style='niche')
item('f1_lavabo_men','wc_lavabo','Bàn đá lavabo WC nam',4.86,11.76,1.08,.52,.85,S,style='stone')
wall('f1w_men_stall','Vách cầu / tiểu nam',(4.37,14.05),(4.35,14.88),.07)
item('f1_toilet_men','wc_toilet','Bồn cầu WC nam',3.84,14.45,.42,.74,.80,180+S)
item('f1_urinal','wc_urinal','Bồn tiểu nam',4.85,14.735,.34,.28,1.10,180+S)
item('f1_door_women','door_single','Cửa WC nữ',2.64,14.865,.82,.12,2.2,180+S)
wall('f1w_women_j','Má cửa WC nữ',(2.06,14.85),(2.22,14.855),.10)
item('f1_lavabo_women','wc_lavabo','Bàn đá lavabo WC nữ',2.92,16.60,1.64,.48,.85,178.5,style='stone')
wall('f1w_women_stall','Vách cầu WC nữ',(4.33,15.62),(4.32,16.34),.07)
item('f1_toilet_women','wc_toilet','Bồn cầu WC nữ',4.82,16.28,.42,.74,.80,180+S)

# ---- coffee ----
item('f1_display_long','showcase_cabinet','Tủ trưng bày dài 6.1 m',5.62,13.74,6.05,.30,2.75,270+S,style='library')
wall('f1w_bar_n','Tường lưng quầy coffee (treo tranh lớn)',(7.38,10.67),(11.3,10.786),.10)
wall('f1w_bar_w','Má tây quầy coffee',(7.42,10.70),(7.40,11.50),.10)
item('f1_bar_back_l','coffee_counter','Quầy sau · khu rửa',8.10,11.06,1.10,.56,.90,S,style='sink')
item('f1_bar_back_r','coffee_counter','Quầy sau · máy pha cà phê',9.97,11.11,1.60,.56,.90,S,style='machine')
item('f1_bar_side','coffee_counter','Quầy bánh & thanh toán',7.65,12.60,.60,.87,1.00,S,style='pastry')
item('f1_bar_tall','coffee_counter','Tủ cao quầy coffee',11.12,12.05,.38,.60,2.30,90+S,style='tall')
item('f1_bar_main','coffee_bar','Quầy coffee (4 ghế bar)',10.08,12.78,2.62,.62,1.05,S)
item('f1_bar_leg','coffee_counter','Cánh quầy coffee phía đông',11.11,12.37,.60,.24,1.05,S,style='leg')
for n,(x,y) in enumerate([(9.09,13.44),(9.71,13.46),(10.33,13.48),(10.95,13.50)],1):
    item(f'f1_stool_{n}','bar_stool',f'Ghế bar coffee {n}',x,y,.42,.42,.75,180+S,fixed=False)
item('f1_sofa_coffee','sofa_banquette','Sofa coffee 2.96 m',9.52,16.36,2.94,.60,.85,178.5)

def table(id, name, x, y, seats, zone):
    items.append({'id': id, 'catalogKey': 'dining_table_2', 'name': name, 'x': x, 'y': y, 'w': .6, 'd': .6, 'h': .72, 'rot': 0, 'fixed': False, 'style': 'cafe',
                  'seats': [{'x': round(sx-x, 3), 'y': round(sy-y, 3), **({'kind': k} if k else {})} for sx, sy, k in seats], 'mep': {'source': 'PDF 11.14 trang 3', 'zone': zone}})
table('f1_tc_1','Bàn coffee 1',6.75,15.45,[(6.72,14.76,None),(6.75,16.14,None)],'coffee')
table('f1_tc_2','Bàn coffee 2',8.73,15.45,[(8.73,14.76,None),(8.73,16.28,'sofa')],'coffee')
table('f1_tc_3','Bàn coffee 3',10.27,15.38,[(10.26,14.69,None),(10.27,16.24,'sofa')],'coffee')
table('f1_tc_4','Bàn coffee 4',12.46,15.40,[(12.45,14.71,None),(12.46,16.09,None)],'coffee')
table('f1_tc_5','Bàn coffee 5',13.33,12.98,[(13.33,12.29,None),(13.31,13.68,None)],'coffee')

# ---- lobby lounge ----
item('f1_sofa_lounge','sofa_lounge','Sofa lounge 2 chỗ',15.83,2.50,1.40,.76,.80,2.6)
item('f1_armchair_w','armchair','Ghế bành trái',14.78,3.22,.72,.72,.80,270+2.6)
item('f1_armchair_e','armchair','Ghế bành phải',17.05,3.30,.60,.62,.78,75)
item('f1_side_table','side_table','Bàn phụ tròn',14.81,2.52,.44,.44,.52,0)
item('f1_coffee_table','lounge_table','Bàn trà lounge',15.87,3.28,1.05,.55,.40,2.6)
table('f1_tl_1','Bàn lounge 1',19.54,2.84,[(19.53,2.13,None),(18.82,2.80,None),(20.26,2.85,None)],'lounge')
table('f1_tl_2','Bàn lounge 2',19.31,4.93,[(18.60,4.90,None),(20.02,4.90,None),(19.31,5.65,None)],'lounge')
item('f1_console_ne','lobby_console','Bàn decor bán nguyệt phía đông',21.72,2.58,1.08,.36,.85,90+2.6,style='half_round')

# Room outline, clockwise from the north-west; `kind` = the edge that starts at this point.
outline = [(.20,.64,'solid'),(4.68,.78,'solid'),(4.68,-.06,'solid'),(7.95,-.04,'glazed'),(12.0,.02,'solid'),(11.94,1.29,'solid'),(21.0,1.69,'solid'),(21.96,1.74,'glazed'),
           (21.88,3.34,'glazed'),(20.86,3.32,'glazed'),(20.70,6.20,'glazed'),(13.94,6.12,'solid'),(13.92,6.66,'glazed'),(13.88,7.50,'door'),(13.83,9.56,'glazed'),(13.81,10.40,'solid'),
           (13.80,11.93,'glazed'),(13.75,14.08,'solid'),(13.75,14.62,'glazed'),(13.74,15.40,'glazed'),(13.66,15.82,'glazed'),(13.46,16.20,'glazed'),(13.17,16.48,'glazed'),(12.80,16.64,'glazed'),
           (11.52,16.72,'solid'),(11.0,16.75,'glazed'),(8.03,16.82,'solid'),(7.50,16.84,'glazed'),(5.70,16.92,'solid'),(.0,17.02,'solid'),(.0,10.5,'solid'),(.10,2.75,'solid')]
plan = {'id': 'floor1-v11.14', 'name': 'SOLAVITA · Tầng 1 · Sảnh chính, lounge, coffee', 'scale': 45,
        'room': {'width': 22, 'depth': 17.02, 'height': H, 'walls': [[p[0], p[1]] for p in outline], 'edges': [p[2] for p in outline], 'doors': []},
        'items': items, 'flows': [
          {'id':'f1_guest_in','type':'service','name':'Khách vào nhận phòng','points':[[13.6,8.5],[11.6,7.4],[11.5,4.6],[10.7,4.1]]},
          {'id':'f1_guest_lift','type':'service','name':'Lễ tân → thang máy','points':[[10.7,4.1],[9.0,5.6],[5.6,6.9],[3.4,7.9]]},
          {'id':'f1_guest_coffee','type':'service','name':'Khách vào coffee','points':[[13.6,8.5],[12.3,9.6],[12.3,13.9],[10.2,14.1]]}],
        'bgImages': []}
(ROOT/'src/data/floor1-v11.14.json').write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding='utf-8', newline='\n')
print(len(items), 'items')
assert len({i['id'] for i in items}) == len(items)

if '--overlay' in sys.argv:
    import cv2, numpy as np
    ref = cv2.imread(str(ROOT/'public/refs/floor1-v11.14.png')); k = 100; o = 1.5
    px = lambda x, y: (int((x+o)*k), int((y+o)*k)); over = ref.copy()
    colour = {'partition_wall':(60,60,230),'column_square':(200,80,200),'door_single':(0,170,255),'door_double':(0,170,255)}
    for i in items:
        a = math.radians(i['rot']); c, s = math.cos(a), math.sin(a)
        pts = np.array([px(i['x']+u*c-v*s, i['y']+u*s+v*c) for u, v in [(-i['w']/2,-i['d']/2),(i['w']/2,-i['d']/2),(i['w']/2,i['d']/2),(-i['w']/2,i['d']/2)]], np.int32)
        cv2.fillPoly(over, [pts], colour.get(i['catalogKey'], (80,190,60)))
        f = px(i['x']-i['d']/2*s, i['y']+i['d']/2*c); cv2.line(over, px(i['x'], i['y']), f, (0,0,0), 2)
        for q in i.get('seats', []): cv2.circle(over, px(i['x']+q['x'], i['y']+q['y']), 22, (220,160,0), -1)
    for n, p in enumerate(outline):
        q = outline[(n+1) % len(outline)]; cv2.line(over, px(*p[:2]), px(*q[:2]), {'solid':(40,40,160),'glazed':(230,170,40),'door':(0,200,255)}[p[2]], 6)
    cv2.imwrite(sys.argv[sys.argv.index('--overlay')+1], cv2.addWeighted(over, .5, ref, .5, 0))
