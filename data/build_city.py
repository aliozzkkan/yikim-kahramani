# OpenStreetMap (© OpenStreetMap katkıcıları, ODbL) Hollywood verisini oyun formatına çevirir
import json, math, random, re
# İbadet yerleri (cami, kilise, sinagog, tapınak, türbe) oyuna alınmaz: oyunda her şey yıkılabiliyor
RELIGIOUS = {'church', 'chapel', 'cathedral', 'mosque', 'synagogue', 'temple', 'shrine', 'religious', 'monastery'}
REL_NAME = re.compile(r'church|chapel|cathedral|temple|synagogue|mosque|shrine|kilise|cami|sinagog|tapınak|türbe|mescid|tekke|scientology', re.I)
def religious(t):
    return t.get('building') in RELIGIOUS or t.get('amenity') == 'place_of_worship' or bool(t.get('religion')) or bool(REL_NAME.search(t.get('name', '')))
random.seed(7)
d = json.load(open('hollywood_osm.json'))
LAT0, LON0 = 34.1016, -118.3335          # Hollywood Blvd / Highland civarı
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

blvd_lines = []
roads = []
WIDTH = {'motorway': 24, 'motorway_link': 9, 'trunk': 20, 'primary': 19, 'primary_link': 8, 'secondary': 15, 'secondary_link': 7,
         'tertiary': 12, 'tertiary_link': 7, 'residential': 9.5, 'unclassified': 9, 'service': 5.5, 'busway': 6,
         'pedestrian': 6, 'footway': 2.4, 'cycleway': 2.2}
CLASS = {'motorway': 'major', 'motorway_link': 'minor', 'trunk': 'major', 'primary': 'major', 'primary_link': 'minor', 'secondary': 'major',
         'secondary_link': 'minor', 'tertiary': 'minor', 'tertiary_link': 'minor', 'residential': 'minor', 'unclassified': 'minor',
         'service': 'service', 'busway': 'service', 'pedestrian': 'foot', 'footway': 'foot', 'cycleway': 'foot'}
areas = []
trees = []
bldg = []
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
        if a < 28: continue
        xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
        bx0, bx1, bz0, bz1 = min(xs), max(xs), min(zs), max(zs)
        w, dz = bx1 - bx0, bz1 - bz0
        ratio = a / max(1, w * dz)
        if ratio < 0.8:                       # L-şekli / döndürülmüş: alanı koruyan daha küçük dikdörtgen
            k = math.sqrt(max(0.35, ratio))
            cx, cz = (bx0 + bx1) / 2, (bz0 + bz1) / 2
            w *= k; dz *= k; bx0, bx1, bz0, bz1 = cx - w / 2, cx + w / 2, cz - dz / 2, cz + dz / 2
        lv = None
        try:
            if 'building:levels' in t: lv = int(float(t['building:levels'].split(';')[0]))
            elif 'height' in t: lv = max(1, round(float(t['height'].replace('m', '').strip()) / H))
        except Exception: lv = None
        bt = t.get('building', 'yes'); amen = t.get('amenity', ''); shop = 'shop' in t
        bldg.append(dict(x0=bx0, x1=bx1, z0=bz0, z1=bz1, area=a, lv=lv, bt=bt, shop=shop or bt in ('retail', 'commercial') or amen in ('restaurant', 'cafe', 'bar', 'fast_food', 'cinema', 'theatre'),
                         name=t.get('name', '')))
    elif 'highway' in t:
        hw = t['highway']
        if hw not in WIDTH: continue
        name = t.get('name', '')
        w = WIDTH[hw]
        if t.get('lanes'):
            try: w = max(w, float(t['lanes'].split(';')[0]) * 3.4 + 1)
            except Exception: pass
        roads.append(dict(c=CLASS[hw], w=round(w, 1), pts=[[round(x, 1), round(z, 1)] for x, z in pts], name=name))
        if name == 'Hollywood Boulevard': blvd_lines.append(roads[-1]['pts'])
    else:
        kind = 'grass' if (t.get('leisure') in ('park', 'garden', 'pitch') or t.get('landuse') in ('grass', 'recreation_ground')) else 'parking'
        if len(pts) >= 3 and area(pts) > 60: areas.append(dict(k=kind, pts=[[round(x, 1), round(z, 1)] for x, z in pts]))

# Sınırlar (binalara göre)
allx = [b['x0'] for b in bldg] + [b['x1'] for b in bldg]; allz = [b['z0'] for b in bldg] + [b['z1'] for b in bldg]
bounds = dict(minX=min(allx) - 30, maxX=max(allx) + 30, minZ=min(allz) - 30, maxZ=max(allz) + 30)

def near_blvd(x, z):
    best = 1e9
    for L in blvd_lines:
        for i in range(len(L) - 1):
            ax, az = L[i]; bx, bz = L[i + 1]
            vx, vz = bx - ax, bz - az; l2 = vx * vx + vz * vz or 1
            tt = max(0, min(1, ((x - ax) * vx + (z - az) * vz) / l2))
            px, pz = ax + vx * tt, az + vz * tt
            best = min(best, math.hypot(x - px, z - pz))
    return best

# Büyük taban alanlarını ≤48 m parçalara böl, aks ızgarasına oturt, kat ve tip belirle
out = []
for b in sorted(bldg, key=lambda b: -b['area']):
    w, dz = b['x1'] - b['x0'], b['z1'] - b['z0']
    tx, tz = max(1, math.ceil(w / 48)), max(1, math.ceil(dz / 48))
    for ix in range(tx):
        for iz in range(tz):
            sx0 = b['x0'] + w * ix / tx; sz0 = b['z0'] + dz * iz / tz
            sw, sd = w / tx, dz / tz
            nx, nz = max(2, round(sw / S)), max(2, round(sd / S))
            cx, cz = sx0 + sw / 2, sz0 + sd / 2
            a = sw * sd
            lv = b['lv']
            bt = b['bt']
            dblvd = near_blvd(cx, cz)
            if lv is None:
                if bt in ('house', 'detached', 'semidetached_house', 'garage', 'shed', 'bungalow'): lv = random.choice([1, 2, 2])
                elif bt in ('apartments', 'residential', 'dormitory'): lv = random.randint(3, 6)
                elif bt in ('hotel',): lv = random.randint(6, 12)
                elif bt in ('office',): lv = random.randint(4, 9)
                elif bt in ('parking',): lv = random.randint(3, 5)
                elif b['shop'] or dblvd < 45: lv = random.choice([1, 2, 2, 3])
                else: lv = 2 if a < 400 else random.randint(2, 4) if a < 1500 else random.randint(3, 6)
            lv = max(1, min(30, lv))
            if lv >= 10 and a > 500: kind = 'tower'
            elif lv >= 6 and (b['shop'] or dblvd < 60): kind = 'deco'
            elif b['shop'] or (dblvd < 45 and lv <= 4): kind = 'shop'
            elif bt in ('house', 'detached', 'bungalow', 'semidetached_house') or (lv <= 2 and a < 260): kind = 'house'
            elif bt == 'parking': kind = 'garage'
            else: kind = 'apartment'
            out.append(dict(x0=round(cx - nx * S / 2, 2), z0=round(cz - nz * S / 2, 2), nx=nx, nz=nz, ny=lv, kind=kind, name=b['name'] if ix == 0 and iz == 0 else ''))

# Çakışanları ayıkla (büyükten küçüğe; %25'ten fazla çakışan atılır)
grid = {}
keep = []
def cells(r):
    for gx in range(int(r[0] // 40), int(r[1] // 40) + 1):
        for gz in range(int(r[2] // 40), int(r[3] // 40) + 1): yield (gx, gz)
for b in out:
    r = (b['x0'], b['x0'] + b['nx'] * S, b['z0'], b['z0'] + b['nz'] * S)
    ar = (r[1] - r[0]) * (r[3] - r[2])
    ov = 0
    seen = set()
    for c in cells(r):
        for o in grid.get(c, []):
            if id(o) in seen: continue
            seen.add(id(o))
            ix = max(0, min(r[1], o[1]) - max(r[0], o[0])); iz = max(0, min(r[3], o[3]) - max(r[2], o[2]))
            ov += ix * iz
    if ov > 0.25 * ar: continue
    for c in cells(r): grid.setdefault(c, []).append(r)
    keep.append(b)

city = dict(attribution='© OpenStreetMap katkıcıları (ODbL)', origin=[LAT0, LON0], bounds={k: round(v, 1) for k, v in bounds.items()},
            buildings=keep, roads=roads, areas=areas, trees=trees, blvd=blvd_lines)
json.dump(city, open('../city.json', 'w'), separators=(',', ':'), ensure_ascii=False)
from collections import Counter
print('bina', len(keep), Counter(b['kind'] for b in keep))
print('kat dağılımı', sorted(Counter(b['ny'] for b in keep).items()))
print('yol', len(roads), 'alan', len(areas), 'ağaç', len(trees), 'bulvar parçası', len(blvd_lines))
print('sınırlar', city['bounds'])
els = sum((b['nx'] + 1) * (b['nz'] + 1) * b['ny'] + b['nx'] * b['nz'] * b['ny'] * 3 + 2 * (b['nx'] + b['nz']) * (b['ny'] + 1) for b in keep)
print('tahmini toplam eleman', els)
