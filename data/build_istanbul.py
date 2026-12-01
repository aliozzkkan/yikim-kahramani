# İstanbul / Boğaziçi (Ortaköy - Beylerbeyi) OpenStreetMap verisini oyun formatına çevirir.
# Veri: © OpenStreetMap katkıcıları (ODbL). Kaynak: data/istanbul/istanbul_osm.json (Overpass API)
# Çalıştırma: cd data && python3 build_istanbul.py   ->  ../istanbul.json
import json, math, random, re
# İbadet yerleri (cami, kilise, sinagog, tapınak, türbe) oyuna alınmaz: oyunda her şey yıkılabiliyor
RELIGIOUS = {'church', 'chapel', 'cathedral', 'mosque', 'synagogue', 'temple', 'shrine', 'religious', 'monastery'}
REL_NAME = re.compile(r'church|chapel|cathedral|temple|synagogue|mosque|shrine|kilise|cami|sinagog|tapınak|türbe|mescid|tekke|scientology', re.I)
def religious(t):
    return t.get('building') in RELIGIOUS or t.get('amenity') == 'place_of_worship' or bool(t.get('religion')) or bool(REL_NAME.search(t.get('name', '')))
from collections import Counter, deque
random.seed(11)
d = json.load(open('istanbul/istanbul_osm.json'))
LAT0, LON0 = 41.0455, 29.0335                 # Boğaziçi Köprüsü civarı
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
S, H = 4.0, 3.2
def xy(lat, lon): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)   # kuzey = -z
def poly(e): return [xy(p['lat'], p['lon']) for p in e['geometry']]
def area(pts):
    a = 0
    for i in range(len(pts)):
        x1, z1 = pts[i]; x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return abs(a) / 2

WIDTH = {'motorway': 24, 'motorway_link': 9, 'trunk': 20, 'primary': 17, 'primary_link': 8, 'secondary': 13, 'secondary_link': 7,
         'tertiary': 11, 'tertiary_link': 7, 'residential': 8, 'unclassified': 8, 'service': 5, 'living_street': 6,
         'pedestrian': 6, 'footway': 2.4, 'cycleway': 2.2, 'steps': 2.4}
CLASS = {'motorway': 'major', 'motorway_link': 'minor', 'trunk': 'major', 'primary': 'major', 'primary_link': 'minor', 'secondary': 'major',
         'secondary_link': 'minor', 'tertiary': 'minor', 'tertiary_link': 'minor', 'residential': 'minor', 'unclassified': 'minor',
         'living_street': 'minor', 'service': 'service', 'pedestrian': 'foot', 'footway': 'foot', 'cycleway': 'foot', 'steps': 'foot'}
bldg, roads, areas, trees, coast, ponds = [], [], [], [], [], []
bridge_line = None
rel_boxes = []
for e in d['elements']:
    t = e.get('tags', {})
    if e['type'] == 'node':
        if t.get('natural') == 'tree': trees.append([round(v, 1) for v in xy(e['lat'], e['lon'])])
        continue
    if 'geometry' not in e: continue
    pts = poly(e)
    if t.get('natural') == 'coastline': coast.append(pts); continue
    if t.get('natural') == 'water': ponds.append(pts); continue
    if 'building' in t:
        if religious(t):     # parseli boş kalır; dolgu binası da konmaz
            xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
            rel_boxes.append((min(xs) - 8, max(xs) + 8, min(zs) - 8, max(zs) + 8))
            continue
        if len(pts) < 3: continue
        a = area(pts)
        if a < 30: continue
        xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
        bx0, bx1, bz0, bz1 = min(xs), max(xs), min(zs), max(zs)
        w, dz = bx1 - bx0, bz1 - bz0
        ratio = a / max(1, w * dz)
        if ratio < 0.8:
            k = math.sqrt(max(0.35, ratio))
            cx, cz = (bx0 + bx1) / 2, (bz0 + bz1) / 2
            w *= k; dz *= k; bx0, bx1, bz0, bz1 = cx - w / 2, cx + w / 2, cz - dz / 2, cz + dz / 2
        lv = None
        try:
            if 'building:levels' in t: lv = int(float(t['building:levels'].split(';')[0]))
            elif 'height' in t: lv = max(1, round(float(t['height'].replace('m', '').strip()) / H))
        except Exception: lv = None
        bt = t.get('building', 'yes'); amen = t.get('amenity', '')
        bldg.append(dict(x0=bx0, x1=bx1, z0=bz0, z1=bz1, area=a, lv=lv, bt=bt, shop='shop' in t or bt in ('retail', 'commercial') or amen in ('restaurant', 'cafe', 'bar'),
                         name=t.get('name', ''), mosque=bt == 'mosque' or amen == 'place_of_worship'))
    elif 'highway' in t:
        hw = t['highway']
        if t.get('name') == '15 Temmuz Şehitler Köprüsü' and hw == 'motorway' and (bridge_line is None or len(pts) > len(bridge_line)): bridge_line = pts
        if hw not in WIDTH: continue
        w = WIDTH[hw]
        if t.get('lanes'):
            try: w = max(w, float(t['lanes'].split(';')[0]) * 3.4 + 1)
            except Exception: pass
        roads.append(dict(c=CLASS[hw], w=round(w, 1), pts=[[round(x, 1), round(z, 1)] for x, z in pts], name=t.get('name', ''),
                          br=1 if t.get('bridge') else 0))
    else:
        kind = 'grass' if (t.get('leisure') in ('park', 'garden', 'pitch') or t.get('landuse') in ('grass', 'recreation_ground', 'forest', 'cemetery') or t.get('natural') == 'wood') else None
        if kind and len(pts) >= 3 and area(pts) > 60: areas.append(dict(k=kind, pts=[[round(x, 1), round(z, 1)] for x, z in pts]))

allx = [b['x0'] for b in bldg] + [b['x1'] for b in bldg]; allz = [b['z0'] for b in bldg] + [b['z1'] for b in bldg]
bounds = dict(minX=min(allx) - 30, maxX=max(allx) + 30, minZ=min(allz) - 30, maxZ=max(allz) + 30)

# ---------------------------------------------------------------------
# Deniz ızgarası: kıyı çizgisinde kara solda, deniz sağda (OSM kuralı). Kıyının deniz tarafından tohum atıp taşırarak doldur.
# ---------------------------------------------------------------------
CELL = 8.0
GX0, GZ0 = bounds['minX'] - 500, bounds['minZ'] - 500
GW, GH = int((bounds['maxX'] - bounds['minX'] + 1000) / CELL), int((bounds['maxZ'] - bounds['minZ'] + 1000) / CELL)
grid = bytearray(GW * GH)          # 0 bilinmiyor, 1 kara, 2 deniz, 3 kıyı çizgisi
def cell(x, z):
    i, j = int((x - GX0) // CELL), int((z - GZ0) // CELL)
    return (i, j) if 0 <= i < GW and 0 <= j < GH else None
# kıyı zincirlerinin açık uçlarını ızgaranın dışına kadar uzat (yoksa dolgu ucun etrafından karaya taşar)
ends = Counter()
for L in coast: ends[tuple(map(lambda v: round(v, 1), L[0]))] += 1; ends[tuple(map(lambda v: round(v, 1), L[-1]))] += 1
for L in coast:
    if ends[tuple(map(lambda v: round(v, 1), L[0]))] == 1:
        (ax, az), (bx, bz) = L[0], L[1]; l = math.hypot(ax - bx, az - bz) or 1
        L.insert(0, (ax + (ax - bx) / l * 3000, az + (az - bz) / l * 3000))
    if ends[tuple(map(lambda v: round(v, 1), L[-1]))] == 1:
        (ax, az), (bx, bz) = L[-1], L[-2]; l = math.hypot(ax - bx, az - bz) or 1
        L.append((ax + (ax - bx) / l * 3000, az + (az - bz) / l * 3000))
seeds_w, seeds_l = [], []
for L in coast:
    for (ax, az), (bx, bz) in zip(L, L[1:]):
        dx, dz = bx - ax, bz - az; ln = math.hypot(dx, dz) or 1
        # (x, kuzey=-z) düzleminde sağ normal = (dy, -dx); z'ye çevirince: (−dz', −dx)...: doğrudan hesap
        nxn, nyn = (-dz) / ln, -dx / ln            # (x,y) düzleminde yön (dx, -dz) -> sağ normal (−dz, −dx)
        rx, rz = nxn, -nyn                          # tekrar (x,z)'ye
        for k in range(int(ln / 2) + 1):
            px, pz = ax + dx * k * 2 / ln, az + dz * k * 2 / ln
            c = cell(px, pz)
            if c: grid[c[1] * GW + c[0]] = 3
            cw = cell(px + rx * 6, pz + rz * 6); cl = cell(px - rx * 6, pz - rz * 6)
            if cw: seeds_w.append(cw)
            if cl: seeds_l.append(cl)
for (i, j) in seeds_l:
    if grid[j * GW + i] == 0: grid[j * GW + i] = 1
q = deque()
for (i, j) in seeds_w:
    if grid[j * GW + i] == 0: grid[j * GW + i] = 2; q.append((i, j))
while q:
    i, j = q.popleft()
    for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
        if 0 <= a < GW and 0 <= b < GH and grid[b * GW + a] == 0: grid[b * GW + a] = 2; q.append((a, b))
def inpoly(x, z, P):
    c = False
    for k in range(len(P)):
        (x1, z1), (x2, z2) = P[k], P[(k + 1) % len(P)]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c
for P in ponds:
    xs = [p[0] for p in P]; zs = [p[1] for p in P]
    for j in range(max(0, int((min(zs) - GZ0) // CELL)), min(GH, int((max(zs) - GZ0) // CELL) + 1)):
        for i in range(max(0, int((min(xs) - GX0) // CELL)), min(GW, int((max(xs) - GX0) // CELL) + 1)):
            if inpoly(GX0 + (i + 0.5) * CELL, GZ0 + (j + 0.5) * CELL, P): grid[j * GW + i] = 2
water = bytearray(GW * GH)
for k in range(GW * GH): water[k] = 1 if grid[k] == 2 else 0
def is_water(x, z):
    c = cell(x, z)
    return bool(c) and water[c[1] * GW + c[0]] == 1
print('deniz hücresi', sum(water), '/', GW * GH)

# ---------------------------------------------------------------------
# Binalar (Hollywood betiğiyle aynı mantık); denizdekiler atılır
# ---------------------------------------------------------------------
out = []
for b in sorted(bldg, key=lambda b: -b['area']):
    w, dz = b['x1'] - b['x0'], b['z1'] - b['z0']
    if is_water((b['x0'] + b['x1']) / 2, (b['z0'] + b['z1']) / 2): continue
    tx, tz = max(1, math.ceil(w / 44)), max(1, math.ceil(dz / 44))
    for ix in range(tx):
        for iz in range(tz):
            sx0 = b['x0'] + w * ix / tx; sz0 = b['z0'] + dz * iz / tz
            sw, sd = w / tx, dz / tz
            nx, nz = max(2, round(sw / S)), max(2, round(sd / S))
            cx, cz = sx0 + sw / 2, sz0 + sd / 2
            a = sw * sd
            lv, bt = b['lv'], b['bt']
            if lv is None:
                if bt in ('house', 'detached', 'semidetached_house', 'garage', 'shed'): lv = random.choice([2, 2, 3])
                elif bt in ('apartments', 'residential'): lv = random.randint(4, 7)
                elif bt in ('hotel', 'office'): lv = random.randint(5, 10)
                elif b['mosque']: lv = 2
                elif b['shop']: lv = random.choice([2, 3, 3, 4])
                else: lv = random.randint(3, 5) if a < 300 else random.randint(4, 7)
            lv = max(1, min(30, lv))
            if lv >= 10 and a > 500: kind = 'tower'
            elif b['shop'] and lv >= 5: kind = 'deco'
            elif b['shop']: kind = 'shop'
            elif bt in ('house', 'detached') or (lv <= 2 and a < 200): kind = 'house'
            else: kind = 'apartment'
            out.append(dict(x0=round(cx - nx * S / 2, 2), z0=round(cz - nz * S / 2, 2), nx=nx, nz=nz, ny=lv, kind=kind, name=b['name'] if ix == 0 and iz == 0 else ''))
gridc = {}
keep = []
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

# ---------------------------------------------------------------------
# Boş arsaları doldur: OSM'de eksik girilmiş mahalleler (özellikle Asya yakası) seyrek kalmasın.
# Yollardan, mevcut binalardan, parklardan ve denizden uzak kara hücrelerine apartman yerleştirilir.
# ---------------------------------------------------------------------
segs = {}
for r in roads:
    if r['c'] == 'foot': continue
    for (ax, az), (bx, bz) in zip(r['pts'], r['pts'][1:]):
        for gx in range(int(min(ax, bx) // 50) - 1, int(max(ax, bx) // 50) + 2):
            for gz in range(int(min(az, bz) // 50) - 1, int(max(az, bz) // 50) + 2):
                segs.setdefault((gx, gz), []).append((ax, az, bx, bz, r['w']))
def road_clear(x0, z0, x1, z1):
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    rad = math.hypot(x1 - x0, z1 - z0) / 2
    for (ax, az, bx, bz, w) in segs.get((int(cx // 50), int(cz // 50)), []):
        dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz or 1
        t = max(0, min(1, ((cx - ax) * dx + (cz - az) * dz) / l2))
        if math.hypot(cx - ax - dx * t, cz - az - dz * t) < rad + w / 2 + 3.5: return False
    return True
green_boxes = []
for a in areas:
    xs = [p[0] for p in a['pts']]; zs = [p[1] for p in a['pts']]
    green_boxes.append((min(xs), max(xs), min(zs), max(zs), a['pts']))
def in_green(x, z):
    for (x0, x1, z0, z1, P) in green_boxes:
        if x0 < x < x1 and z0 < z < z1 and inpoly(x, z, P): return True
    return False
for rb in rel_boxes:
    for c in gcells(rb): gridc.setdefault(c, []).append(rb)
fill = 0
for gz in range(int(bounds['minZ'] + 40), int(bounds['maxZ'] - 40), 15):
    for gx in range(int(bounds['minX'] + 40), int(bounds['maxX'] - 40), 15):
        if random.random() < 0.3: continue
        nx, nz = random.randint(2, 4), random.randint(2, 3)
        x0 = gx + random.uniform(-3, 3); z0 = gz + random.uniform(-3, 3)
        x1, z1 = x0 + nx * S, z0 + nz * S
        if any(is_water(px, pz) for px in (x0 - 6, x1 + 6) for pz in (z0 - 6, z1 + 6)): continue
        if in_green((x0 + x1) / 2, (z0 + z1) / 2) or not road_clear(x0, z0, x1, z1): continue
        r = (x0 - 2, x1 + 2, z0 - 2, z1 + 2)
        if any(max(0, min(r[1], o[1]) - max(r[0], o[0])) * max(0, min(r[3], o[3]) - max(r[2], o[2])) > 0 for c in gcells(r) for o in gridc.get(c, [])): continue
        for c in gcells(r): gridc.setdefault(c, []).append((x0, x1, z0, z1))
        keep.append(dict(x0=round(x0, 2), z0=round(z0, 2), nx=nx, nz=nz, ny=random.choice([3, 4, 4, 5, 5, 6]), kind='apartment', name=''))
        fill += 1
print('boş arsalara eklenen bina', fill)

# Köprü güzergâhı denizin üstündeki yolları zeminden çıkar (köprü ayrı modellenir)
def mostly_water(pts):
    n = w = 0
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        for k in range(5):
            n += 1; w += is_water(ax + (bx - ax) * k / 5, az + (bz - az) * k / 5)
    return n and w / n > 0.3
roads = [r for r in roads if not (r['br'] and mostly_water(r['pts'])) and not r['name'] == '15 Temmuz Şehitler Köprüsü']
for r in roads: r.pop('br', None)

# ---------------------------------------------------------------------
# Gemi rotaları: her satırdaki en geniş deniz aralığının ortası = Boğaz orta hattı
# ---------------------------------------------------------------------
mids = []
for j in range(0, GH, 5):
    best = None; i = 0
    while i < GW:
        if water[j * GW + i]:
            s = i
            while i < GW and water[j * GW + i]: i += 1
            if best is None or i - s > best[1] - best[0]: best = (s, i)
        i += 1
    if best and (best[1] - best[0]) * CELL > 250 and best[0] > 0 and best[1] < GW:
        mids.append((GX0 + (best[0] + best[1]) / 2 * CELL, GZ0 + (j + 0.5) * CELL, (best[1] - best[0]) * CELL))
sm = []
for k in range(len(mids)):
    win = mids[max(0, k - 4):k + 5]
    sm.append((sum(p[0] for p in win) / len(win), mids[k][1], sum(p[2] for p in win) / len(win)))
sm = sm[::3]
def lane(off):
    P = []
    for k, (x, z, w) in enumerate(sm):
        a = sm[max(0, k - 1)]; b = sm[min(len(sm) - 1, k + 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1
        P.append([round(x + (-tz / l) * off * w, 1), round(z + (tx / l) * off * w, 1)])
    for end in (0, -1):                        # uçları görüş mesafesinin dışına uzat
        a, b = (P[0], P[1]) if end == 0 else (P[-1], P[-2])
        dx, dz = a[0] - b[0], a[1] - b[1]; l = math.hypot(dx, dz) or 1
        ext = [round(a[0] + dx / l * 1500, 1), round(a[1] + dz / l * 1500, 1)]
        if end == 0: P.insert(0, ext)
        else: P.append(ext)
    return P
lanes = [lane(-0.22), lane(0.22)]

# ---------------------------------------------------------------------
# Deniz ızgarasını satır satır aralık listesi olarak sakla
# ---------------------------------------------------------------------
rows = []
for j in range(GH):
    runs, i = [], 0
    while i < GW:
        if water[j * GW + i]:
            s = i
            while i < GW and water[j * GW + i]: i += 1
            runs += [s, i - s]
        else: i += 1
    rows.append(runs)

bl = bridge_line
bridge = dict(a=[round(v, 1) for v in bl[0]], b=[round(v, 1) for v in bl[-1]], deckY=64, towerH=165, span=1074, width=33)
city = dict(attribution='© OpenStreetMap katkıcıları (ODbL)', map='istanbul', origin=[LAT0, LON0], bounds={k: round(v, 1) for k, v in bounds.items()},
            buildings=keep, roads=roads, areas=areas, trees=trees, blvd=[],
            water=dict(x0=round(GX0, 1), z0=round(GZ0, 1), cell=CELL, w=GW, h=GH, rows=rows), lanes=lanes, bridge=bridge)
json.dump(city, open('../istanbul.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('bina', len(keep), Counter(b['kind'] for b in keep))
print('kat dağılımı', sorted(Counter(b['ny'] for b in keep).items()))
print('yol', len(roads), 'alan', len(areas), 'ağaç', len(trees))
print('sınırlar', city['bounds'], 'ızgara', GW, GH)
print('köprü', bridge, 'uzunluk', round(math.hypot(bl[-1][0] - bl[0][0], bl[-1][1] - bl[0][1])))
print('rota noktası', len(lanes[0]), lanes[0][:2], lanes[0][-2:])
# hızlı ASCII kontrol
for j in range(0, GH, 14):
    print(''.join('~' if water[j * GW + i] else ('#' if grid[j * GW + i] == 3 else '.') for i in range(0, GW, 6)))
