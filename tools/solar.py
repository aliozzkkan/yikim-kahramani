"""Solar / Şafak. Build with sh tools/solar.sh [output.blend]."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from blender_body import *

# Solar's shapes are measured in the game's local bone frames, in mm.
night=surface('Obsidian',(.009,.013,.029),.38,.32)
suit=surface('Twilight',(.016,.048,.126),.74,.09)
blue=surface('Lapis',(.042,.135,.31),.34,.58)
ivory=surface('Porcelain',(.112,.138,.177),.35,.55)
gold=surface('Electrum',(.94,.48,.079),.27,.79)
edge=surface('Champagne',(1,.76,.31),.24,.66)
brass=surface('Antique',(.29,.099,.022),.42,.65)
visor=surface('Ceramic',(.006,.022,.044),.18,.64)
sun=surface('Sunlight',(1,.27,.013),.26,.11,2.25)
hot=surface('Corona',(1,.83,.38),.22,.05,5.8)
cloth=surface('Saffron',(.84,.25,.011),.79,.014)
lining=surface('Umber',(.302,.046,.008),.85,.02)

def oval(j,m,x,y,z,w,h,d,n=12,lean=0):
    loft(j,m,[(y+t*h,k*w,k*d,x+t*lean,z) for t,k in
              [(-1,.12),(-.83,.57),(-.46,.9),(0,1),(.46,.9),(.83,.57),(1,.12)]],n,.94)

def disc(j,m,x,y,z,r,d,n=24):
    sweep(j,m,[[(x+r*k*cos(i*2*pi/n),y+r*k*sin(i*2*pi/n),z+d*t) for i in range(n)]
              for t,k in [(-.5,.86),(-.25,1),(.44,1),(.5,.94)]],True)

def feather(j,m,a,b,width,d,trim=None):
    # Longitudinal bevel with a raised central ridge.
    a,b=Vector(a),Vector(b)
    v=Vector((b.y-a.y,a.x-b.x,0)).normalized()*width
    def section(t,k):
        p=a.lerp(b,t)
        return [p+v*k,p+Vector((0,0,-.5*d)),p-v*k,p+Vector((0,0,d))]
    sweep(j,m,[section(0,.55),section(.24,1),section(.68,.63),section(1,.03)],trim=trim)

# Flexible ribcage, high collar, pauldrons and interlocking waist.
loft('root',suit,[(-102,68,60),(-78,132,91),(-5,176,115),(66,162,107),(124,141,96)],20)
loft('torso',suit,[(132,145,102),(175,139,94),(250,142,96),(339,169,114),
    (417,201,128),(508,221,137),(555,210,123),(591,146,103),(623,76,80)],24,.91,
    mix=lambda i:('waist',[.96,.88,.66,.29,.09,0,0,0,0][i]))
collar('waist',night,-45,163,117,58,n=22)
for y in (-72,-20):collar('waist',gold,y,165,117,9,n=22)
plate('waist',gold,[(0,-6,-122),(48,-23,-119),(34,-62,-120),(0,-89,-122),(-34,-62,-120),(-48,-23,-119)],18,edge)
disc('waist',night,0,-44,-124,26,9)
disc('waist',sun,0,-44,-130,15,5)
for i in range(3):
    y=21+i*52
    w=114+i*9
    plate('waist',blue,[(-w,y+35,-77),(0,y+21,-117),(w,y+35,-77),(w-17,y-4,-77),
          (0,y-23,-115),(17-w,y-4,-77)],30,night,.06)
collar('torso',brass,604,122,102,26,n=20)
collar('torso',edge,617,118,99,8,n=20)
loft('neck',night,[(-72,99,84),(0,77,72),(76,62,66),(129,66,70)],16)
for y in [12,35,58]:collar('neck',blue,y,78-y*.15,72-y*.09,7)
loft('torso',blue,[(595,118,107),(626,112,98),(664,91,87)],20)
collar('torso',gold,663,93,90,11,n=20)
plate('root',blue,[(-144,43,-79),(0,31,-134),(144,43,-79),(79,-18,-99),
      (0,-94,-101),(-79,-18,-99)],30,brass)
for s in [-1,1]:
    feather('root',gold,(s*14,11,-131),(s*133,42,-88),6,7)
    for k in range(3):
        feather('waist',brass,(s*6,1+k*52,-123),(s*(104+7*k),25+k*52,-93),5,6)

# Unmasked portrait. Model in head space, optical centres match beamOrigin.
skin=surface('Skin',(.52,.236,.112),.58,.018)
lip=surface('Vermilion',(.29,.073,.05),.49,.012)
hair=surface('Chestnut',(.043,.016,.008),.63,.055)
locks=surface('Walnut',(.086,.036,.017),.56,.04)
loft('head',skin,[(-116,28,33,0,-65),(-106,51,51,0,-50),(-87,67,65,0,-34),
    (-64,75,82,0,-19),(-42,79,96,0,-4),(-21,86,104,0,-2),
    (1,86,100),(19,86,108),(43,87,101),(71,84,89),(98,64,70),(112,40,48)],24,.76)
loft('head',skin,[(-51,10,7,0,-110),(-42,17,15,0,-112),(-34,12,18,0,-115),
    (-8,9,14,0,-104),(22,14,10,0,-99)],10,.84)
loft('head',lip,[(-80,16,4,0,-100),(-75,26,8,0,-100),(-71,23,6,0,-100),(-66,11,4,0,-101)],12)
pipe('head',hair,1.5,(-24,-73,-105),(0,-73,-109),(24,-73,-105))
loft('head',hair,[(7,91,58,0,54),(41,93,94,0,12),(64,92,110,0,4),
    (92,92,108,0,1),(119,76,88,3,4),(138,49,56,11,-4),(145,17,22,19,-19)],20)
for i in range(-5,6):
    a=i/6
    feather('head',locks if i%3==0 else hair,(77*a,68-20*abs(a),-107+45*a*a),
        (23+64*a,156-37*a*a,-51+38*a*a),18,28)
for s in [-1,1]:
    suffix=str(s)
    def panel(j,m,points,d=18,trim=None,bev=.1):
        plate(j,m,[(x*s,y,z) for x,y,z in points],d,trim,bev)
    oval('head',skin,s*84,-19,1,12,29,17,8)
    oval('head',skin,s*39,-19,-86,34,18,17,8)
    panel('head',hair,[(10,11,-111),(52,26,-101),(72,19,-84),(48,17,-102),(15,5,-110)],9)
    panel('head',night,[(11,-2,-112),(34,8,-111),(61,6,-98),(45,-8,-108),(25,-8,-110)],9)
    panel('head',sun,[(16,-2,-114),(36,4,-114),(54,3,-105),(42,-5,-112),(27,-6,-113)],6)
    panel('head',hot,[(25,0,-116),(44,2,-112),(37,-4,-115)],4)
    panel('head',hair,[(79,58,-51),(95,81,22),(89,13,7),(82,-20,-39)],18)
    panel('head',hair,[(69,-69,-65),(48,-95,-94),(7,-101,-106),(8,-119,-94),(50,-105,-81)],11)
    panel('head',gold,[(85,13,-44),(94,17,-21),(95,-36,-16),(76,-52,-51)],8,brass)
    oval('head',edge,92*s,-12,-24,6,11,10,7)
    # Upper and lower pectoral masses taper outwards into the deltoids.
    oval('torso',blue,99*s,491,-78,112,98,76,14,s*17)
    panel('torso',ivory,[(8,542,-152),(96,587,-119),(193,559,-96),(203,496,-106),
          (157,450,-144),(75,441,-163),(13,469,-157)],45,gold,.07)
    panel('torso',blue,[(6,448,-159),(148,449,-147),(183,474,-131),
          (149,406,-119),(32,348,-139)],49,brass)
    panel('torso',gold,[(13,468,-177),(127,506,-162),(211,563,-101),
          (181,492,-144),(76,447,-176),(26,422,-177)],15,edge)
    feather('torso',edge,(s*54,428,-171),(s*157,464,-159),8,7)
    feather('torso',gold,(s*59,401,-158),(s*139,421,-143),8,6)
    for k in range(3):
        panel('torso',blue,[(98,288+k*42,-76),(159+k*11,336+k*42,-50),
             (150+k*11,295+k*42,-44),(109,257+k*42,-75)],33,night)
    # Two folding three-bladed corona vanes on the scapulae.
    kit='kit'+suffix
    for k in range(3):
        tip=(s*(83+k*71),180-k*74,78+k*15)
        feather(kit,gold if k!=1 else ivory,(0,-8-k*13,49+k*9),tip,29-k*2,21,edge)
        pipe(kit,sun,4,(s*17,4-k*15,74+k*11),(tip[0]*.88,tip[1]*.86,tip[2]+17))
    for m,z,r in [(brass,48,44),(edge,58,37),(night,69,29),(sun,74,18)]:
        disc(kit,m,0,-3,z,r,12,16)
# Solar chronometer, cut bezel and luminous photosphere.
for m,z,r in [(brass,-166,72),(edge,-173,65),(night,-179,57),(gold,-182,44),(sun,-187,37),(hot,-193,24)]:
    disc('torso',m,0,464,z,r,14)
for k in range(12):
    a=k*pi/6
    feather('torso',edge,(44*sin(a),464+44*cos(a),-189),(56*sin(a),464+56*cos(a),-188),3,3)

for s in [-1,1]:
    side=str(s)
    arm,elbow,hand,leg,knee,ankle,toe=[name+side for name in
                  ('arm','elbow','hand','leg','knee','ankle','toe')]
    loft(arm,suit,[(-326,46,48),(-267,53,62),(-194,66,74),(-120,72,81),
                  (-69,75,83),(-21,80,87),(38,61,70),(67,33,39)],16,.93,
         mix=lambda i:(elbow,[.95,.25,0,0,0,0,0,0][i]))
    oval('biceps'+side,blue,0,5,-9,58,119,41,12,s*5)
    oval(arm,suit,s*9,-161,37,55,108,39)
    loft(arm,blue,[(-86,76,90),(-65,96,104),(-2,103,111),(41,92,103),(76,63,68),(86,30,45)],18,.95)
    collar(arm,gold,-66,97,106,16,n=18)
    loft(arm,ivory,[(-39,103,113),(-10,111,118),(32,102,113),(69,77,88),(92,39,55),(97,14,30)],18,.91)
    collar(arm,edge,-37,108,117,10,n=18)
    for k in range(2):
        feather(arm,gold,(s*(63-k*42),54,-93-k*18),(s*(42-k*33),-34,-122),10,6)
    collar(arm,night,-240,65,71,27)
    collar(arm,gold,-233,66,72,7)
    loft(elbow,night,[(-249,39,37),(-203,44,46),(-120,61,68),(-53,67,72),(12,51,57),(44,28,31)],15)
    loft(elbow,blue,[(-237,42,46),(-209,51,54),(-126,69,74),(-77,76,78),(-41,71,79)],16,.82)
    collar(elbow,gold,-43,75,82,27)
    collar(elbow,edge,-223,52,56,16)
    collar(elbow,brass,-196,56,61,10)
    panel(elbow,ivory,[(-54,-59,-64),(0,-21,-99),(54,-59,-65),
          (36,-158,-62),(0,-203,-68),(-36,-158,-62)],39,gold)
    feather(elbow,gold,(0,-61,-103),(0,-195,-76),15,7)
    feather(elbow,sun,(0,-68,-109),(0,-143,-91),5,4)
    feather(elbow,gold,(s*69,-138,-38),(s*109,38,-31),17,29)
    # Fitted gloves. Shared weights across the wrist and base of each phalanx.
    loft(hand,night,[(-71,24,42),(-51,31,51),(-26,29,48),(3,34,42),(27,33,36)],12,.71,
         mix=lambda i:(elbow,[0,0,0,.21,.93][i]))
    oval(hand,blue,s*19,-29,2,17,42,46,10,s*3)
    for k in range(4):
        name='digit'+side+'_'+str(k)+'_'
        lengths=[(38,24,19),(41,26,20),(38,25,19),(31,20,17)][k]
        for l,span in enumerate(lengths):
            joint=name+str(l)
            r=11.8-l*.91
            loft(joint,night,[(-span-3,r*.74,r*.75),(-span*.6,r,r),(-4,r,r), (4,r*.87,r*.89)],8,.8)
            if not l:oval(joint,gold,s*7,-5,0,8,13,10,8)
            elif l==1:collar(joint,brass,-10,r+1,r+1,8,n=8)
    for t in ['thumb','thumbTip']:
        loft(t+side,night,[(-38,9,9),(-25,16,15),(0,17,14),(6,13,11)],9)
    # Thigh and shin profiles change cross-section all the way to the heel.
    loft(leg,suit,[(-447,49,56),(-394,60,72),(-287,74,88),(-166,93,107),
          (-90,94,109),(-27,88,105),(49,68,89)],17,.9,
          mix=lambda i:(knee,[.88,.34,0,0,0,0,0][i]) if i<3 else ('root',[0,0,0,0,.08,.4,.98][i]))
    oval(leg,blue,23*s,-182,-46,66,174,62,14,s*11)
    panel(leg,blue,[(18,-53,-109),(78,-13,-49),(97,-134,-38),(70,-276,-64),(19,-323,-108)],33,night)
    feather(leg,gold,(s*82,-57,-71),(s*61,-264,-86),9,9)
    collar(leg,night,-349,70,77,32)
    loft(knee,suit,[(-409,42,45),(-286,56,62),(-177,74,91,0,22),(-88,69,80,0,9),
          (-25,56,67),(18,60,66),(45,46,47)],16,.91)
    loft(knee,blue,[(-378,52,56),(-260,61,75,0,9),(-167,77,98,0,21),(-69,71,81,0,7)],16)
    collar(knee,gold,-107,78,94,18,z=19)
    panel(knee,ivory,[(-57,32,-62),(0,65,-86),(58,31,-60),(42,-61,-81),(0,-112,-93),
          (-48,-53,-74)],56,gold)
    panel(knee,blue,[(-52,-116,-74),(0,-141,-103),(52,-116,-74),(20,-330,-74),
          (0,-353,-76),(-29,-291,-64)],36,gold)
    feather(knee,edge,(0,-126,-103),(0,-349,-81),9,7)
    collar(knee,brass,-347,58,65,21)
    collar(knee,edge,-363,55,60,11)
    loft(ankle,night,[(-85,62,91,0,-23),(-58,66,96,0,-22),(-24,64,83,0,-8),
          (4,55,63),(50,49,53)],14,.64)
    collar(ankle,gold,-73,64,96,10,z=-23)
    loft(toe,blue,[(-35,59,52,0,-20),(-14,64,61,0,-24),(11,62,56,0,-19),(36,47,47,0,-7)],14,.62)
    collar(toe,night,-28,65,63,16,z=-22)
    collar(toe,gold,-17,65,62,6,z=-22)

# Pleated double-sided mantle. Embed the binding into the cloth grid, including
# the gold border. This avoids coplanar decals when adjacent folds shear.
rows,cols=24,32
layers=[]
for inside in (False,True):
    grid=[]
    for i in range(rows+1):
        q=i/rows
        r=min(5,i//4)
        v=q*6-r
        row=[]
        for k in range(cols+1):
            u=2*k/cols-1
            c=int(u>=0)
            h=u+1-c
            wave=sin(13*u+q*.84)
            x=u*(202+q*202)
            y=609-37*abs(u)-q*(1280-156*abs(u))+q**3*(44*cos(u*4*pi)+88*(1-abs(u))**7)
            z=148+q*294+(16+q*34)*wave-18*u*u-(5 if inside else 0)
            idx=point('torso',(x,y,z))
            weights[idx]=[('cloth'+str(r+dr)+str(c+dc),a*b) for dr,a in enumerate((1-v,v))
                          for dc,b in enumerate((1-h,h)) if a*b>0]
            row.append(idx)
            if not i or not k:continue
            m=lining if inside else cloth
            if k in (1,cols) or i==rows:m=gold
            elif k in (2,cols-1) or i==rows-1:m=night
            elif k in (3,cols-2) or i==rows-2:m=edge
            elif i<11 and abs(k-16.5)<(11-i)*1.5:m=blue if i<9 else gold
            face=[grid[-1][k-1],row[-2],idx,grid[-1][k]]
            poly(face[::-1] if inside else face,m,True)
        grid.append(row)
    layers.append(grid)
def border(grid):
    return grid[0]+[r[-1] for r in grid[1:-1]]+grid[-1][::-1]+[r[0] for r in grid[-2:0:-1]]
outer,inner=map(border,layers)
for i in range(len(outer)):
    poly([outer[i-1],outer[i],inner[i],inner[i-1]],brass)
assemble()

# Torso, opposing guard arm, elbow fold, wrist pronation, knees, articulated vanes.
def pose(chest,lead,off,legs=(9,-16,1,-9),flare=0,neck=0):
    x,y,z=chest
    d={'torso':chest,'head':(neck-x*.84,-.84*y,-.8*z)}
    for s,v,a,b in [(1,lead,*legs[:2]),(-1,off,*legs[2:])]:
        side=str(s)
        lift,spread,bend,twist=v
        d['arm'+side]=(lift,s*twist,s*spread)
        d['elbow'+side]=(bend,-s*twist*.42,-s*4)
        d['hand'+side]=(-bend*.08,-s*twist*.65,-s*4)
        d['leg'+side]=(a,-s*4,s*7)
        d['knee'+side]=(b,0,0)
        d['kit'+side]=(-flare*.35,0,-s*flare)
    return d

idle=pose((-4,5,-2),(-7,15,26,6),(2,12,22,7))
hover=pose((2,-8,4),(-14,24,30,12),(6,17,31,8),(31,-42,-8,-12),7,3)
take('Breath',[(0,idle),(35,pose((-1,7,-3),(-11,18,29,9),(-3,14,24,9),flare=3)),
    (63,pose((-3,0,1),(-7,16,27,6),(0,13,23,8))),(90,idle)])
take('Hover',[(0,hover),(23,pose((5,-6,1),(-12,32,24,10),(1,21,27,6),(23,-37,-14,-16),11)),
    (52,pose((0,-4,-2),(-17,19,32,14),(10,15,35,10),(36,-51,-3,-16),4,2)),(76,hover)])
glide=pose((-4,9,-4),(164,9,11,5),(-19,19,24,11),(6,-11,-6,-14),12,67)
fast=pose((3,1,0),(173,7,5,3),(167,9,8,4),(0,-6,-2,-7),21,73)
take('Takeoff',[(0,idle),(3,pose((-18,-16,9),(-42,34,57,11),(35,27,52,12),(31,-53,-13,-23),3,7)),
    (7,pose((6,17,-7),(119,31,41,18),(-46,27,26,12),(52,-82,-19,-15),27,32)),(14,glide)])
take('Cruise',[(0,glide),(16,pose((-1,13,-6),(168,7,8,2),(-28,22,29,6),(2,-6,-9,-17),16,71)),
    (31,pose((-6,10,-3),(162,10,13,6),(-15,14,19,8),(8,-16,-6,-11),10,68)),(48,glide)])
take('Sunrush',[(0,fast),(13,pose((1,-2,1),(170,8,6,2),(171,7,8,3),(-2,-5,1,-6),24,77)),(27,fast)])
take('Brake',[(0,glide),(4,pose((13,4,-2),(73,42,53,12),(3,58,41,10),(42,-65,13,-39),35,28)),
    (9,pose((9,-10,6),(-26,67,21,12),(-36,57,16,10),(53,-81,8,-25),27,9)),(17,hover)])
guard=(32,14,86,12)
# Hızlı sol ön tekme. Omuz kanatları açılır, ters kol çeneyi korur.
take('Kick',[(0,idle),
    (2,pose((-4,17,-9),(29,18,76,21),(14,16,91,8),(12,-25,70,-106),10)),
    (3,pose((10,5,-12),(48,13,78,16),(-10,25,60,15),(8,-15,99,-89),18)),
    (5,pose((21,-26,-8),(62,16,52,17),(-43,41,32,6),(3,-6,102,-6),31,4)),
    (6,pose((15,-19,-5),(59,12,70,19),(-36,29,44,5),(5,-9,86,-54),19)),
    (8,pose((1,3,-4),(41,19,73,12),(7,17,86,14),(9,-18,47,-84),12)),
    (11,pose((-6,12,2),(10,14,49,8),(16,11,52,10),(16,-25,15,-25),5)),
    (14,idle)])
take('Jab',[(0,idle),(1,pose((-6,-14,5),(21,16,74,9),guard)),
    (3,pose((-12,17,-6),(97,4,6,17),guard,flare=6)),
    (4,pose((-14,21,-8),(99,4,4,18),(14,21,92,11))),
    (8,pose((-4,8,0),(42,14,81,8),guard)),(12,idle)])
take('Cross',[(0,idle),(2,pose((-9,-36,13),(-12,38,107,8),guard)),
    (4,pose((-17,32,-8),(103,1,4,31),(-17,26,89,11),flare=10)),
    (6,pose((-18,39,-13),(98,10,4,30),(-22,28,81,16),flare=13)),
    (9,pose((-5,12,-3),(36,28,73,16),guard)),(14,idle)])
take('Uppercut',[(0,idle),(2,pose((-23,-31,-15),(-30,12,71,14),guard)),
    (4,pose((-12,10,-4),(62,9,68,18),guard)),
    (6,pose((6,33,16),(119,15,40,20),(0,13,71,8),flare=12)),
    (9,pose((1,22,10),(71,23,63,10),(8,19,51,15))),(14,idle)])
focus=pose((-11,3,0),(-21,24,36,9),(-12,29,32,8),(17,-26,-8,-11),19,-2)
take('Focus',[(0,idle),(2,pose((3,-4,1),(2,13,42,7),(4,15,42,9),flare=4,neck=-9)),
    (5,pose((-14,6,-2),(-25,27,31,10),(-16,32,29,10),flare=26)),(8,focus)])
take('Ray',[(0,focus),(8,pose((-9,2,-2),(-23,28,32,7),(-15,31,29,9),
    (19,-29,-11,-12),22,2)),(17,focus)])
take('Helios',[(0,idle),(3,pose((-16,0,0),(32,15,103,17),(32,15,103,17),flare=4,neck=-17)),
    (5,pose((9,4,2),(-32,63,10,13),(-29,62,12,11),flare=42,neck=11)),
    (9,pose((-9,0,0),(-21,50,17,9),(-19,53,19,10),flare=37,neck=4)),
    (13,focus),(18,idle)])
# Contact, anticipation and recoveries. Keep a separate timing curve for each.
take('Sonic',[(0,idle),
    (4,pose((11,-3,-1),(-16,25,49,8),(-11,24,47,7),(17,-42,8,-26),8,13)),
    (7,pose((-16,2,3),(23,49,24,9),(16,47,25,8),(25,-33,-9,-12),39,-11)),
    (11,pose((-6,4,1),(4,40,27,10),(-1,39,29,9),(15,-31,6,-22),22,-3)),
    (17,hover)])
load=pose((-11,6,-4),(142,19,31,7),(138,19,35,8),(26,-41,11,-25),17,4)
take('Lift',[(0,idle),
    (5,pose((-27,13,-6),(42,23,34,4),(39,21,35,10),(68,-93,36,-65),6,7)),
    (9,pose((-14,3,0),(72,15,64,11),(77,14,62,8),(48,-69,33,-57),14,13)),
    (15,load),(19,pose((-8,0,1),(144,20,34,8),(139,19,32,9),(20,-31,10,-28),14)),(24,load)])
take('Launch',[(0,load),(3,pose((9,-13,5),(164,18,32,7),(157,14,46,6),(38,-61,22,-43),16,5)),
    (6,pose((-18,18,-5),(92,12,8,12),(98,11,9,13),(23,-37,-11,-7),31,-11)),
    (9,pose((-24,21,-8),(49,29,24,11),(33,32,20,21),(28,-42,-21,-14),21,3)),(15,idle)])
take('Crash',[(0,fast),(2,pose((-14,17,-8),(86,32,77,17),(91,21,71,6),(42,-68,19,-52),7,-24)),
    (6,pose((13,-23,15),(31,75,39,18),(-7,68,46,12),(63,-87,18,-60),36,-8)),
    (12,pose((-7,11,4),(42,47,47,13),(22,22,50,9),(31,-50,-11,-23),17,6)),(20,hover)])
take('Dive',[(0,hover),(4,pose((-23,23,4),(91,38,61,5),(4,31,57,16),(58,-97,23,-44),29,26)),
    (8,pose((-13,14,-6),(169,13,9,3),(125,21,31,6),(14,-18,21,-41),15,31)),
    (13,pose((-5,7,-2),(174,9,5,2),(160,13,17,3),(3,-7,-2,-12),8,18))])
take('Touchdown',[(0,fast),
    (3,pose((-38,14,-6),(41,19,23,14),(-13,51,34,16),(77,-115,19,-59),16,-18)),
    (7,pose((-22,12,-9),(21,16,29,10),(-24,33,35,3),(55,-85,8,-35),25,8)),
    (13,pose((1,3,1),(-26,31,32,12),(3,16,22,10),(27,-45,11,-16),9,6)),(21,idle)])
export(90)
