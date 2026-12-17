"""Midtown çevresindeki uzak manzara için çevrimdışı harita derleyicisi.
python3 data/build_outlook.py nyc.geojson
Kaynak: NYC Department of City Planning, Borough Boundaries (su hariç)
https://data.cityofnewyork.us/resource/gthc-hcne.geojson
Kıyılar coğrafi veriden, dış mahalleler ve New Jersey kıyısı temsili.
Çalışma anında veri indirme, yeni fizik nesnesi veya Python gerektirmez.
"""
import json, math, random, struct, sys
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

out = Path(__file__).resolve().parents[1] / 'assets'
random.seed(47)
N, M = 3072, 6  # metre / piksel
R = N * M // 2
coast = Image.new('L', (N, N))
draw = ImageDraw.Draw(coast)
def pix(x, z):
    return round((R+x)/M), round((R+z)/M)

def project(lon, lat):
    x, z = (lon+73.983)*84329, (40.754-lat)*110574
    return pix(.87462*x+.48481*z, -.48481*x+.87462*z)

for f in json.loads(Path(sys.argv[1]).read_text())['features']:
    for poly in f['geometry']['coordinates']:
        for j, ring in enumerate(poly):
            draw.polygon([project(*p[:2]) for p in ring], int(f['properties']['borocode']) if j==0 else 0)
jersey = [(-9500,-9500),(-2800,-9500),(-2890,-7020),(-3230,-5370),(-3310,-4530),(-3380,-3890),
          (-3200,-3080),(-3180,-1800),(-3260,-1250),(-3360,-620),(-3360,520),(-3150,1600),
          (-2710,2060),(-2570,2360),(-2150,3150),(-2250,3600),(-1950,3920),(-1680,4980),
          (-1320,5610),(-950,5990),(-1160,6330),(-1050,7310),(-1340,8360),(-2010,9500),(-9500,9500)]
draw.polygon([pix(*p) for p in jersey],6)
# Central Park
draw.rectangle([pix(-651,-5450),pix(203,-1416)],7)
# Kıyıları farklı genişlikte kesitlerden oluşan göller ve rezervuar.
for shore in [
    [(-541,-4040),(-490,-4215),(-182,-4244),(76,-4109),(130,-3990),(92,-3842),
     (-30,-3740),(-274,-3686),(-383,-3798),(-524,-3844)],
    [(-526,-2490),(-385,-2553),(-391,-2470),(-160,-2398),(-35,-2433),(-54,-2366),
     (-12,-2320),(-254,-2296),(-305,-2340),(-467,-2297),(-486,-2376),(-373,-2401)],
    [(-516,-5020),(-389,-5082),(-293,-4974),(-376,-4932),(-473,-4890),(-486,-4971)],
    [(62,-5134),(132,-5093),(65,-4965),(25,-4980),(-126,-4886),(-81,-5012)],
    [(122,-1612),(140,-1581),(4,-1484),(-132,-1493),(-41,-1523),(25,-1531)],
    [(-522,-4601),(-291,-4661),(-326,-4541),(-380,-4578),(-509,-4535)]
]:
    draw.polygon([pix(*pt) for pt in shore],0)
land = np.asarray(coast)
terrain = Image.new('RGB',(N,N),(105,101,91))
city = ImageDraw.Draw(terrain)
boxes = []
def core(x,z):
    return abs(.87462*x-.48481*z)<1190 and abs(.48481*x+.87462*z)<1010

def block(x,z,w,d,h):
    px,pz = pix(x,z)
    ax,az = pix(x-w/2,z-d/2)
    bx,bz = pix(x+w/2,z+d/2)
    v = random.randint(89,150)
    city.rectangle((ax+2,az+2,bx+2,bz+2),(58,57,62))
    city.rectangle((ax,az,bx,bz),(v+6,v,v-4))
    city.line((ax,bz,ax,az,bx,az),fill=(v+35,v+24,v+11))
    city.rectangle((px-1,pz-1,px+1,pz),(v-24,v-25,v-19))
    if h>85 and w>=22 and d>=22:
        # Geniş kaide ve daha ince üst katlar, aynı çizim kümesinde.
        boxes.append(struct.pack('<hhBBBB',x,z,w,d,round(h*.155),int(x+z)%256))
        w,d = w-7,d-7
    if h:
        boxes.append(struct.pack('<hhBBBB',x,z,w,d,min(255,round(h/2)),random.randrange(256)))

rng = np.random.default_rng(29)
# Midtown ızgarasındaki caddeleri kıyıya kadar sürdür. Aynı bloğun içinde
# bağımsız parseller, daha geniş iş merkezleri ve avlular bulunur.
edges = list(range(-8866,-1768,273)) + [-1768,-1495,-1221,-948,-674,-401,-127,183,337,499,650,802,1019]
edges += list(range(1246,R-90,225))
for south in range(-38-112*80,R-100,80):
    for left,right in zip(edges,edges[1:]):
        x,z=(left+right)//2,south-40
        ix,iz=pix(x,z)
        if not land[iz,ix] or land[iz,ix]==7: continue
        city.rectangle((*pix(left+10,south-73),*pix(right-10,south-7)),(134,128,118))
        if random.random()<.07 and land[iz,ix]!=1:
            city.rectangle((*pix(left+11,south-72),*pix(right-11,south-8)),(70,94,58))
            continue
        pos=left+12
        while pos<right-24:
            w=min(random.choice([19,23,33,35,37,44,58]),right-pos-11)
            if right-pos-11-w<14: w=right-pos-11
            cx=pos+w//2
            pos+=w+random.choice([1,1,2,4])
            deep=random.random()<.24
            for j in ([0] if deep else [-1,1]):
                d=random.randint(47,60) if deep else random.randint(22,30)
                cz=z+j*(31-d//2)
                a,b=pix(cx,cz)
                district=land[b,a]
                if district in (0,7) or core(cx,cz): continue
                dist=math.hypot(cx,cz)
                center=district==1
                downtown=math.hypot(cx-393,cz-5300)<830 and center
                h=0
                if dist<6800 and land[b-2,a-2]==district and land[b+2,a+2]==district:
                    high=downtown or (center and -2100<cz<-1120)
                    if center or (dist<5000 and random.random()<.24):
                        h=random.randint(10,38 if center else 29)
                        if high and random.random()<(.32 if downtown else .16): h=random.randint(75,213)
                        elif center and random.random()<.085: h=random.randint(48,133)
                        elif not center and random.random()<.03: h=random.randint(55,130)
                block(cx,cz,w,d,h)
# Güneydeki kuleler ve su geçişleri uzaktan yön bulmayı kolaylaştırır.
for x,z,h in [(-28,5237,416),(99,5311,285),(193,5480,235),(534,5500,272),(603,-1648,355),(-506,-1480,371)]:
    block(x,z,52,52,h)
    boxes.append(struct.pack('<hhBBBB',x,z,4,4,round((h+76)/2),127))

# Küçük ölçekte adaların renklerini, yol ağını ve suyu tek veri dokusunda sakla.
rgb = np.asarray(terrain).copy()
rgb[land==0] = (21,72,113)
# Çayırlar, yürüyüş yolları ve ağaç gölgeleri tek yüzeyde saklanır.
park = Image.new('RGB',(N,N),(83,115,58))
pen = ImageDraw.Draw(park)
forest = random.Random(902)
meadows = [(-332,-1955,165,143),(-192,-3061,177,206),(-385,-3400,75,84),
           (-59,-4645,168,130),(-370,-5190,118,100),(-95,-1800,72,78)]
for x,z,w,d in meadows:
    pen.ellipse([pix(x-w,z-d),pix(x+w,z+d)],(118,143,70))
for x in [-560,-445,-88,79]:
    path=[]
    for z in range(-5450,-1414,18):
        y = x + 42*math.sin(z*.013+x)+27*math.sin(z*.023)
        path.append(pix(y,z))
    pen.line(path,(161,152,123),2 if x in (-560,79) else 1)
for z in range(-5370,-1470,158):
    path=[pix(x,z+27*math.sin(x*.015+z)+44*math.cos(x*.009-z)) for x in range(-644,201,16)]
    pen.line(path,(169,155,123),1)
for z in [-4760,-3430,-2700,-2050]:
    path=[pix(x,z+47*math.cos(x*.008)) for x in range(-654,208,11)]
    pen.line(path,(75,75,67),3)
for _ in range(15500):
    x=forest.randint(-650,203)
    z=forest.randint(-5450,-1415)
    if any(((x-u)/w)**2+((z-v)/d)**2<1 for u,v,w,d in meadows): continue
    if math.sin(.019*z+.031*x)+math.cos(.026*z-.017*x)>.97: continue
    a,b=pix(x,z)
    r=forest.randint(1,2)
    y=forest.randint(0,33)
    pen.ellipse((a-r+1,b-r+2,a+r+2,b+r+3),(36,57,39))
    pen.ellipse((a-r,b-r,a+r,b+r),(44+y,78+y,34+y//3))
    pen.point((a-1,b-1),(137,152,63))
rgb[land==7] = np.asarray(park)[land==7]
for y in range(0,N,128):
    patch = rgb[y:y+128]
    v = rng.normal(0,13,patch.shape[:2])
    v[land[y:y+128]==0] *= .28
    patch[:] = np.clip(patch.astype(np.int16)+v[:,:,None],0,255)
# Su üzerindeki ana köprü doğrultuları.
chart = Image.fromarray(rgb)
pen = ImageDraw.Draw(chart)
for a,b in [((-73.9655,40.761),(-73.944,40.752)),((-73.994,40.712),(-73.986,40.698)),
            ((-73.999,40.711),(-73.991,40.701)),((-73.986,40.719),(-73.961,40.711))]:
    pen.line([project(*a),project(*b)],(172,164,155),4)
    pen.line([project(*a),project(*b)],(72,74,78),2)
# Nehirlerdeki vapurlar ve beyaz izleri.
for x,z,ang in [(-2320,-480,.24),(-1960,590,3.27),(-2480,-1340,-.21),(-2076,-2760,2.74),
                (-1710,2020,.6),(1030,1130,-.41),(1630,-340,2.79),(2110,-1680,-.43)]:
    def point(a,b):
        return pix(x+a*math.cos(ang)+b*math.sin(ang),z-a*math.sin(ang)+b*math.cos(ang))
    for side in [-1,1]:
        pen.line([point(0,0),point(side*15,-60),point(side*42,-155)],(109,145,157),2)
    pen.line([point(0,-91),point(0,0)],(141,164,170),3)
    pen.line([point(0,-5),point(0,32)],(231,225,213),3)
chart.resize((2048,2048),Image.Resampling.LANCZOS).save(out/'nyc-shore.jpg',quality=70,optimize=True)
(out/'nyc-blocks.bin').write_bytes(b''.join(boxes))
print(len(boxes),'dış yapı')
