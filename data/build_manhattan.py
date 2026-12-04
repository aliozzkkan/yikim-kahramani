# Manhattan / Midtown (Times Square, Empire State, Chrysler, Grand Central, Bryant Park) OpenStreetMap verisini
# oyun formatına çevirir. Veri: © OpenStreetMap katkıcıları (ODbL). Kaynak: data/manhattan/manhattan_osm.json
# Manhattan'ın cadde ızgarası kuzeye göre ~29° dönük: harita bu açıyla çevrilir, böylece bloklar ve binalar
# oyunun eksenlerine tam oturur (binalar eksene hizalı kutularla kurulduğu için).
# Çalıştırma: cd data && python3 build_manhattan.py   ->  ../manhattan.json
import json, math, random, re
from collections import Counter
random.seed(29)
RELIGIOUS = {'church', 'chapel', 'cathedral', 'mosque', 'synagogue', 'temple', 'shrine', 'religious', 'monastery'}
REL_NAME = re.compile(r'church|chapel|cathedral|temple|synagogue|mosque|shrine|scientology', re.I)
def religious(t):
    return t.get('building') in RELIGIOUS or t.get('amenity') == 'place_of_worship' or bool(t.get('religion')) or bool(REL_NAME.search(t.get('name', '')))

d = json.load(open('manhattan/manhattan_osm.json'))
LAT0, LON0 = 40.7540, -73.9830
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
ROT = math.radians(-29.0)
S, H = 4.0, 3.2
MAX_FLOORS = 70            # ayrıntılı iskelet sınırı (daha yüksek kuleler süslemeyle tamamlanır)
def xy(lat, lon):
    x, z = (lon - LON0) * KX, -(lat - LAT0) * KZ
    return (x * math.cos(ROT) - z * math.sin(ROT), x * math.sin(ROT) + z * math.cos(ROT))
def poly(e): return [xy(p['lat'], p['lon']) for p in e['geometry']]
def area(pts):
    a = 0
    for i in range(len(pts)):
        x1, z1 = pts[i]; x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return abs(a) / 2
def num(v):
    try: return float(str(v).split(';')[0].replace('m', '').strip())
    except Exception: return None

WIDTH = {'motorway': 22, 'trunk': 20, 'primary': 20, 'secondary': 18, 'tertiary': 14, 'residential': 11, 'unclassified': 10,
         'service': 5, 'living_street': 7, 'pedestrian': 8, 'footway': 2.6, 'cycleway': 2.2}
CLASS = {'motorway': 'major', 'trunk': 'major', 'primary': 'major', 'secondary': 'major', 'tertiary': 'minor', 'residential': 'minor',
         'unclassified': 'minor', 'living_street': 'minor', 'service': 'service', 'pedestrian': 'foot', 'footway': 'foot', 'cycleway': 'foot'}
bldg, roads, areas, trees = [], [], [], []
for e in d['elements']:
    t = e.get('tags', {})
    if e['type'] == 'node':
        if t.get('natural') == 'tree': trees.append([round(v, 1) for v in xy(e['lat'], e['lon'])])
        continue
    if 'geometry' not in e: continue
    pts = poly(e)
    if 'building' in t:
        if religious(t) or len(pts) < 3: continue
        a = area(pts)
        if a < 30: continue
        xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
        bx0, bx1, bz0, bz1 = min(xs), max(xs), min(zs), max(zs)
        w, dz = bx1 - bx0, bz1 - bz0
        ratio = a / max(1, w * dz)
        if ratio < 0.8:
            k = math.sqrt(max(0.35, ratio)); cx, cz = (bx0 + bx1) / 2, (bz0 + bz1) / 2
            w *= k; dz *= k; bx0, bx1, bz0, bz1 = cx - w / 2, cx + w / 2, cz - dz / 2, cz + dz / 2
        h = num(t.get('height')); lv = num(t.get('building:levels'))
        real_h = h if h else (lv * 3.6 if lv else None)
        bldg.append(dict(x0=bx0, x1=bx1, z0=bz0, z1=bz1, area=a, h=real_h, bt=t.get('building', 'yes'), name=t.get('name', ''),
                         shop='shop' in t or t.get('building') in ('retail', 'commercial')))
    elif 'highway' in t:
        hw = t['highway']
        if hw not in WIDTH: continue
        w = WIDTH[hw]
        if t.get('lanes'):
            ln = num(t['lanes'])
            if ln: w = max(w, ln * 3.3 + 2)
        roads.append(dict(c=CLASS[hw], w=round(w, 1), pts=[[round(x, 1), round(z, 1)] for x, z in pts], name=t.get('name', '')))
    else:
        if (t.get('leisure') in ('park', 'garden', 'pitch', 'playground') or t.get('landuse') in ('grass', 'recreation_ground')) and len(pts) >= 3 and area(pts) > 60:
            areas.append(dict(k='grass', pts=[[round(x, 1), round(z, 1)] for x, z in pts]))

allx = [b['x0'] for b in bldg] + [b['x1'] for b in bldg]; allz = [b['z0'] for b in bldg] + [b['z1'] for b in bldg]
bounds = dict(minX=min(allx) - 30, maxX=max(allx) + 30, minZ=min(allz) - 30, maxZ=max(allz) + 30)

out = []
for b in sorted(bldg, key=lambda b: -b['area']):
    hgt = b['h'] if b['h'] else random.choice([18, 22, 28, 35, 45])
    ny = max(2, min(MAX_FLOORS, round(hgt / H)))
    w, dz = b['x1'] - b['x0'], b['z1'] - b['z0']
    tile = 32 if ny >= 25 else 44            # yüksek kulelerde parçalar küçük: kurulum maliyeti sınırlı
    tx, tz = max(1, math.ceil(w / tile)), max(1, math.ceil(dz / tile))
    for ix in range(tx):
        for iz in range(tz):
            sx0 = b['x0'] + w * ix / tx; sz0 = b['z0'] + dz * iz / tz
            sw, sd = w / tx, dz / tz
            nx, nz = max(2, round(sw / S)), max(2, round(sd / S))
            cx, cz = sx0 + sw / 2, sz0 + sd / 2
            if ny >= 22: kind = 'tower' if random.random() < 0.65 else 'deco'
            elif ny >= 8: kind = 'deco' if random.random() < 0.55 else 'apartment'
            elif b['shop']: kind = 'shop'
            else: kind = 'apartment'
            out.append(dict(x0=round(cx - nx * S / 2, 2), z0=round(cz - nz * S / 2, 2), nx=nx, nz=nz, ny=ny, kind=kind,
                            name=b['name'] if ix == 0 and iz == 0 else '', realH=round(hgt)))
gridc, keep = {}, []
def gcells(r):
    for gx in range(int(r[0] // 40), int(r[1] // 40) + 1):
        for gz in range(int(r[2] // 40), int(r[3] // 40) + 1): yield (gx, gz)
for b in out:
    r = (b['x0'], b['x0'] + b['nx'] * S, b['z0'], b['z0'] + b['nz'] * S)
    ar = (r[1] - r[0]) * (r[3] - r[2])
    ov, seen = 0, set()
    for c in gcells(r):
        for o in gridc.get(c, []):
            if id(o) in seen: continue
            seen.add(id(o))
            ov += max(0, min(r[1], o[1]) - max(r[0], o[0])) * max(0, min(r[3], o[3]) - max(r[2], o[2]))
    if ov > 0.25 * ar: continue
    for c in gcells(r): gridc.setdefault(c, []).append(r)
    keep.append(b)

city = dict(attribution='© OpenStreetMap katkıcıları (ODbL)', map='manhattan', terrain='flat', origin=[LAT0, LON0], rot=-29,
            bounds={k: round(v, 1) for k, v in bounds.items()}, buildings=keep, roads=roads, areas=areas, trees=trees, blvd=[])
json.dump(city, open('../manhattan.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('bina', len(keep), Counter(b['kind'] for b in keep))
print('kat dağılımı', sorted(Counter(min(b['ny'] // 10 * 10, 70) for b in keep).items()))
print('yol', len(roads), 'alan', len(areas), 'ağaç', len(trees), 'sınırlar', city['bounds'])
els = sum((b['nx'] + 1) * (b['nz'] + 1) * b['ny'] + b['nx'] * b['nz'] * b['ny'] * 3 + 2 * (b['nx'] + b['nz']) * (b['ny'] + 1) for b in keep)
print('tahmini toplam eleman', els, 'en ağır bina', max((b['nx'] + 1) * (b['nz'] + 1) * b['ny'] * 4 for b in keep))
for b in keep:
    if any(k in b['name'] for k in ['Empire State', 'Chrysler', 'One Vanderbilt', 'Bank of America Tower', '30 Rockefeller', 'Grand Central Terminal', 'MetLife', 'New York Public Library', "Macy's"]):
        print('  ', b['name'], b['x0'], b['z0'], b['nx'], b['nz'], b['ny'], b['realH'])
