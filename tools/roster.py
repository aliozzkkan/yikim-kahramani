"""Six bespoke Blender suits cut to the game's articulated bind skeleton (mm)."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from blender_body import *

# Lacquer, inlay, emitter, body taper, head width, visor silhouette
palette={
 'Vega': ((.04,.23,.43),(.55,.8,.94),(.10,.67,1),.72,94,17),
 'Volta': ((.215,.054,.44),(.91,.51,.18),(.53,.22,1),.66,93,12),
 'Vortex': ((.68,.022,.045),(.97,.27,.058),(1,.054,.069),.78,97,20),
 'Pulse': ((.54,.68,.73),(.035,.36,.33),(.026,1,.67),.88,105,31),
 'Esik': ((.094,.075,.29),(.93,.53,.114),(.061,1,.62),.69,93,10),
 'Hukum': ((.27,.29,.36),(.72,.34,.059),(1,.41,.035),.87,114,22)}
paint,metal,energy,taper,hw,lens=palette[title]
hull=surface('Ceramic',paint,.31,.46)
edge=surface('Fillet',metal,.27,.68)
glow=surface('Plasma',energy,.23,.14,1.72)
alloy=surface('Tungsten',(.158,.195,.245),.345,.82)
glass=surface('Obsidian',(.013,.026,.056),.17,.56)
rubber=surface('Rubber',(.017,.022,.038),.85,.08)
fabric=surface('Weave',tuple(.012+x*.115 for x in paint),.72,.14)
dark=surface('Satin',(.047,.064,.103),.39,.58)
H='head'
T='torso'
W='waist'
wide=at['arm1'].x
w=wide*.808
d=w*.73
wa=w*taper
brute=title in ('Pulse','Hukum')
mage=title in ('Volta','Esik')
sides=(-1,1)
def facet(j,m,s,coords,depth=14,trim=None):
    plate(j,m,[(x*s,y,z) for x,y,z in coords],depth,trim)
def jewel(j,x,y,z,r,mat=glow,n=6):
    for k,m,a in ((1.25,edge,0),(1.08,glass,5),(.84,mat,10)):
        pipe(j,m,r*k,(x,y,z-a+5),(x,y,z-a-5),n=n)
def fin(j,m,x,y,z,l,h,r=22):
    sweep(j,m,[[(x-r,y-r,z),(x+r,y-r,z),(x+r*.68,y+r,z),(x-r*.68,y+r,z)],
               [(x-r*.43,y+h*.65-r*.75,z+l*.71),(x+r*.43,y+h*.65-r*.75,z+l*.71),
                (x+r*.38,y+h*.65+r*.65,z+l*.71),(x-r*.38,y+h*.65+r*.65,z+l*.71)],
               [(x-2,y+h-1,z+l),(x+2,y+h-1,z+l),(x+2,y+h+2,z+l),(x-2,y+h+2,z+l)]],trim=edge)
# Interlocking rib cage, obliques, flexible groin and floating neck seal.
loft(T,fabric,[(104,wa,96),(190,wa,91),(281,w*.82,.86*d),(403,w,d),
    (512,w,.91*d),(568,w*.85,d*.77),(635,69,73)],20,.88,
    mix=lambda i:(W,[.98,.76,.4,.12,0,0,0][i]))
loft(W,rubber,[(-213,68,73),(-173,wa,92),(-91,wa*1.11,111),(30,wa,99),(68,wa*.95,85)],16)
collar(W,dark,-12,wa+15,119,65)
collar(W,edge,14,wa+16,119,9)
jewel(W,0,-12,-121,27,glow,4 if mage else 6)
for i in range(3):
    y=245+i*46
    for s in sides:
        facet(T,hull if brute else dark,s,[(2,y-35,-115-i*9),(wa*.83,y-6,-90-i*12),
            (wa*.87,y+42,-88-i*12),(3,y+13,-118-i*9)],38,alloy)
for s in sides:
    for i in range(3):
        x=wa+i*7
        pipe(T,alloy if brute else fabric,14,(s*(x-28),217+45*i,-83),(s*x,211+i*46,-21),(s*x,210+i*46,68))
    facet(T,hull,s,[(3,404,-d-17),(w*.53,353,-d),(w*.94,403,-d*.71),
         (w,530,-d*.56),(w*.63,568,-d*.9),(3,544,-d-8)],82,edge if mage else alloy)
    facet(T,dark,s,[(0,304,d*.81),(w*.81,383,d*.66),(w,516,d*.54),(0,569,d*.88)],-66,hull)
    pipe(T,edge,10,(s*35,533,d),(s*w*.79,487,d*.76),(s*w*.49,391,d*.86))
    facet(W,fabric if mage else hull,s,[(wa*.43,-60,-113),(wa+10,-22,-59),
                (wa+17,-132,-56),(wa*.54,-154,-93)],38,edge)
for i in range(5):
    collar(T,alloy if i%2 else dark,339+i*50,29,d*.34,48,0,d*.86)
loft('neck',rubber,[(-94,73,78),(0,67,69),(114,56,61)])
collar(T,hull,583,118,114,61)
collar(T,edge,610,115,115,10)
# Organic muscle volumes under hard shells. Forearm, cuff and heel follow
# the joint at either end of their flexure instead of separating on recoil.
for s in sides:
    suffix=str(s)
    a,b,e,p,l,k,f,toe=[q+suffix for q in ('arm','biceps','elbow','hand','leg','knee','ankle','toe')]
    r=wide*.285
    ln=at[l].x*.89
    loft(a,fabric,[(-338,r*.54,r*.6),(-280,r*.81,r*.93),(-204,r,1.17*r),
         (-86,r*1.04,1.05*r),(-30,r*1.38,1.44*r),(48,r*1.21,1.22*r),(85,r*.48,r*.52)],16,
         mix=lambda i:(e,[.71,.22,0,0,0,0,0][i]))
    loft(b,hull if brute else fabric,[(-89,r*.36,r*.49),(-45,r*.67,r*.69),(18,r*.79,r*.71),(88,r*.49,r*.43)])
    collar(a,dark,-237,r*1.04,r*1.06,42)
    collar(a,edge,-244,r*1.06,r*1.07,9)
    loft(e,rubber,[(-249,r*.62,r*.64),(-136,r*.83,r),(-81,r,r),(0,r*.87,r*.89),(42,r*.57,r*.64)])
    loft(e,hull,[(-215,r*.8,r*.85),(-176,r*.95,r*.94),(-71,1.16*r,1.21*r),(-28,r,1.06*r)],12,.63,smooth=False)
    facet(e,dark,s,[(-.46*r,-49,-1.22*r),(.69*r,-30,-1.13*r),(.46*r,-159,-r),(0,-202,-.98*r)],25,edge)
    collar(e,edge,-207,.88*r,.92*r,18)
    collar(e,dark,-231,.75*r,.78*r,27)
    collar(e,glow,-224,.78*r,.82*r,8)
    g=at['digit'+suffix+'_3_0'].z
    loft(p,rubber,[(-g*2.5,g*1.13,g*1.42),(-g*1.57,g*1.33,g*1.6),(0,g*1.24,g*1.4),(37,g*.99,g*1.17)])
    collar(p,alloy,-g,1.38*g,g*1.54,27)
    for i in range(5):
        chain=(['thumb'+suffix,'thumbTip'+suffix] if i==4 else ['digit'+suffix+'_'+str(i)+'_'+str(q) for q in range(3)])
        for u,j in enumerate(chain):
            length=at[j].y-at[chain[u+1]].y if u+1<len(chain) else g*.73
            rad=g*(.45 if i==4 else .35)*(1-.074*u)
            loft(j,rubber,[(9,rad*.82,rad*.82),(0,rad,rad),(-length,rad,rad),(-length-4,rad*.7,rad*.7)],8)
            collar(j,hull if u==0 else alloy,-length*.36,rad*1.09,rad*1.06,length*.63,n=8)
    loft(l,fabric,[(-463,ln*.56,ln*.66),(-385,ln*.72,ln*.84),(-294,ln*.91,ln),
        (-186,ln,ln*1.22),(-105,ln*1.07,ln*1.22),(18,ln,ln),(70,ln*.74,ln*.78)],16,
        mix=lambda i:(k,[.72,.27,0,0,0,0,0][i]))
    facet(l,dark if mage else hull,s,[(ln*.18,-108,-1.18*ln),(ln*.97,-82,-.65*ln),
        (ln,-206,-.42*ln),(ln*.5,-348,-.73*ln),(ln*.05,-235,-ln)],32,edge)
    collar(l,dark,-330,.92*ln,ln,30)
    loft(k,rubber,[(-427,ln*.59,ln*.65),(-324,.6*ln,.71*ln),(-168,ln*.85,ln*.96,0,16),
        (-84,.89*ln,ln,0,11),(13,ln*.72,ln*.88),(61,ln*.55,ln*.6)])
    loft(k,hull,[(-340,.65*ln,.76*ln),(-294,.69*ln,.81*ln),(-111,ln*.93,1.05*ln,0,10),(-76,ln*.89,ln,0,10)],12,.67)
    facet(k,dark,s,[(0,57,-ln),(ln*.63,24,-ln*.7),(ln*.51,-46,-ln*.8),
           (0,-94,-ln*1.12)],31,edge)
    pipe(k,glow,5,(s*ln*.2,-127,-ln),(s*ln*.11,-268,-ln*.85))
    collar(k,edge,-332,.68*ln,.79*ln,17)
    foot=.78*ln
    loft(f,dark,[(-85,foot,100,0,-20),(-51,foot,103,0,-20),(-16,foot*.93,94,0,-13),(65,foot*.81,75)],12,.62)
    loft(toe,hull,[(-33,foot,70,0,-37),(-11,foot,75,0,-37),(20,foot*.9,71,0,-28),(43,foot*.72,53,0,-10)],12,.58)
    collar(f,rubber,-77,foot+3,104,20,0,-23)
    collar(toe,rubber,-25,foot+3,78,20,0,-36)
# Cranial shell, then individual faceplates and heraldry.
loft(H,dark if mage else hull,[(-120,43,49,0,-31),(-94,hw*.75,92,0,-12),(-19,hw,118),
       (47,hw,111),(88,hw*.87,99),(120,hw*.56,67),(132,33,37)],16,.54 if brute else .87)
for s in sides:
    facet(H,glass,s,[(0,27,-129),(hw,47,-79),(hw*.89,-10,-99),(0,-42,-128)],32)
    if title!='Hukum':
        facet(H,glow,s,[(7,3,-133),(hw*.95,24,-104),(hw*.82,24-lens,-112),
             (6,-lens,-134)],10)
    facet(H,edge if mage else alloy,s,[(0,-42,-136),(hw*.93,-14,-98),
         (hw*.69,-74,-108),(0,-112,-129)],28,hull)
    pipe(H,edge,34,(s*hw,4,4),(s*(hw+14),4,4),n=10)
    a,e,l,k,kit=['%s%s'%(q,s) for q in ('arm','elbow','leg','knee','kit')]
    r=wide*(.55 if brute else .454)
    loft(a,hull if not mage else edge,[(-76,r*.91,r*.94),(-49,r*1.04,r),(27,r,r),
           (74,r*.78,r*.83),(91,r*.51,r*.54)],12,.52 if brute else .85)
    if title=='Vega':
        # Ice mantle, half hood, mask, and hooked harpoon prongs.
        facet(H,fabric,s,[(0,111,-91),(36,149,-71),(101,90,-60),(121,-83,-37),
             (92,-128,-86),(86,34,-113),(0,49,-147)],133,hull)
        pipe(H,edge,6,(0,45,-148),(s*87,32,-112),(s*94,-104,-86))
        facet(H,glass,s,[(0,-9,-148),(hw*.71,-45,-128),(47,-99,-124),(0,-115,-134)],22,alloy)
        for i in range(3):
            collar(T,hull if i==1 else fabric,591+i*21,148-i*10,130,45)
        facet(T,edge,s,[(0,386,-151),(151,522,-107),(130,533,-117),(0,435,-153)],19)
        pipe(T,glow,5,(0,402,-158),(s*139,524,-124))
        facet(a,edge,s,[(6,67,-82),(94,47,-48),(88,-38,-78),(23,-108,-89)],36,hull)
        fin(k,hull,36*s,-297,34,161,119)
        # Crossed short blades strapped to the back.
        pipe(T,alloy,14,(s*222,648,134),(-s*128,174,141))
        pipe(T,edge,9,(s*96,624,131),(s*229,528,134))
        facet(T,dark,s,[(134,571,171),(183,541,172),(-99,182,163),(-151,146,163)],-21,edge)
        pipe(kit,edge,11,(0,67,0),(7,-72,0),(7,-144,38*s))
        plate(kit,hull,[(-13,-124,s*36),(5,-203,s*61),(29,-95,s*24),(13,-112,s*36)],12,glow)
        if s==1:
            for j in range(3):
                pipe('elbow1',dark if j!=1 else glow,41,(64+j*11,-119,0),(75+j*11,-119,0),n=14)
    if title=='Volta':
        # Lightning crown, overlapping pauldrons, staff with rotating prismatic tines.
        for i in range(3):
            x=21+i*37
            loft(H,edge,[(29,17,21,s*x,-110+i*28),(83,20,20,s*(x+8),-82+i*29),
                (232-42*i,1,2,s*(x+27),-35+i*48)],6,smooth=False)
            fin(a,hull,71*s,21-i*25,-64,199,141-i*31,37)
        facet(T,edge,s,[(0,342,-172),(78,458,-150),(168,557,-111),(100,537,-143),(0,417,-175)],25,hull)
        facet(T,hull,s,[(0,631,139),(201,566,88),(158,463,116),(0,326,171)],-46,edge)
        pipe(kit,edge,12,(0,s*56,88),(0,111*s,-21),(0,s*58,-109))
        loft(kit,glow,[(-47,2,3,0,s*101),(0,25,24,0,s*101),(47,2,3,0,s*101)],5,smooth=False)
    if title=='Vortex':
        # Swept fins, turbine vanes, compression bands and calf vents.
        for i in range(3):
            fin(H,edge if i==1 else hull,s*(99-i*7),11+i*26,-19,235-i*32,75+i*23,17)
            fin(kit,hull if i!=1 else dark,s*(41+i*28),24-i*33,0,225-i*13,211-i*24,29)
            fin(k,alloy,s*48,-166-i*48,42,93,56,18)
            y=403+i*47
            facet(T,edge if i==1 else glass,s,[(0,y-51,-163),(166,y+37,-95),(148,y+53,-118),(0,y-23,-169)],19)
        pipe(T,glow,6,(0,405,-179),(s*155,491,-137))
        for i in range(2):
            collar(a,edge if i==0 else glass,6-i*34,r+8,r+6,16)
        fin(e,hull,s*54,-182,7,138,166)
    if title=='Pulse':
        # Indexed shoulder pods with barrel jackets and annular jet nozzles.
        collar(kit,dark,31,92,137,137,n=8)
        collar(kit,hull,41,98,110,130,n=8)
        for i in range(6):
            x=(i%3-1)*49
            y=7+55*(i//3)
            pipe(kit,alloy,22,(x,y,-114),(x,y,-152),n=8)
            pipe(kit,glass,17,(x,y,-150),(x,y,-156),n=8)
            pipe(kit,glow,9,(x,y,-155),(x,y,-159),n=8)
        collar(T,dark,353,89,103,388,s*103,171)
        collar(T,hull,390,87,91,282,s*103,201)
        for i in range(3):
            collar(T,edge if i==2 else alloy,162+i*35,93,102,26,s*103,170)
            y=322+i*49
            facet(T,dark,s,[(19,y+51,296),(171,y+62,284),(162,y+23,289),(28,y+20,296)],-22,edge)
        loft('exhaust'+str(s),glow,[(-310,4,5),(-145,25,29),(-13,53,54),(0,57,58)])
        facet(T,dark,s,[(0,368,-198),(196,434,-125),(182,548,-132),(0,515,-202)],39,edge)
        facet(H,hull,s,[(0,51,-132),(33,127,-91),(108,76,-61),(91,34,-109)],45,alloy)
        collar(a,edge,-34,r+9,r+4,35)
    if title=='Esik':
        # Offset celestial meridians, six orbiting markers on each gimbal.
        R=328 if s>0 else 292
        def orbit(a,r=R):
            return (r*sin(a),r*cos(a),27*s)
        for i in range(36):
            angle=i*pi/18
            pipe(kit,glow if i%6==0 else edge,7,orbit(angle),orbit(angle+.175))
            if i%6==0:
                pipe(kit,edge,9,orbit(angle,R-26),orbit(angle,R+23),n=4)
                jewel(kit,*orbit(angle),14,n=4)
        for i in range(3):
            facet(T,edge if i==0 else hull,s,[(0,322+52*i,-162),(136,462+55*i,-116),
                 (92,483+55*i,-144),(0,373+52*i,-166)],31,edge)
            collar(e,edge,-177+36*i,74,74,11)
        facet(H,hull,s,[(0,21,-143),(61,87,-109),(86,174,12),(22,131,-55)],34,edge)
        facet(l,hull,s,[(8,13,-114),(115,7,-61),(133,-469,-67),(33,-521,-134)],19,edge)
        pipe(l,edge,5,(s*34,-38,-123),(s*52,-420,-136),(s*117,-367,-91))
        fin(a,hull,s*64,6,-29,156,158,49)
    if title=='Hukum':
        # Slit mask, three-piece breastplate, piston rods, left buckler and right breech.
        facet(H,glass,s,[(0,69,-144),(78,42,-123),(59,-89,-137),(0,-124,-149)],39,edge)
        for i in range(3):
            y=460-i*61
            facet(T,hull if i!=1 else edge,s,[(0,y-13,-213),(209,y+73,-139),(174,y+8,-155),(0,y-67,-208)],51,alloy)
            x=s*(34+i*36)
            pipe(a,glow,6,(x,-36,-167),(x,62,-157))
            collar(kit,alloy if i!=1 else glow,-89+i*71,105,116,19)
        collar(a,dark,-32,r+11,r+4,32)
        for j in (-1,1):
            x=s*88
            pipe(k,alloy,16,(x,-52,j*63),(x,-315,j*52))
            pipe(k,edge,23,(x,-97,j*61),(x,-224,j*56))
        collar(kit,dark,0,102,105,218,n=8)
        if s==1:
            for i,r0 in enumerate((95,82,76,85,72)):
                collar(kit,[edge,dark,alloy,edge,glass][i],-109-24*i,r0,r0,29,n=10)
        else:
            pipe(kit,edge,202,(-71,0,0),(-101,0,0),n=8)
            pipe(kit,dark,181,(-100,0,0),(-112,0,0),n=8)
            for i in range(8):
                a0=i*pi/4
                pipe(kit,glow,8,(-115,85*sin(a0),85*cos(a0)),(-115,162*sin(a0),162*cos(a0)))
if title=='Hukum':
    for i in (-1,0,1):
        pipe(H,glow,9,(i*38,34,-151),(i*38,-77+16*abs(i),-156))
    jewel(T,0,397,-223,59)
elif title=='Pulse':
    jewel(T,0,449,-206,52,n=8)
    collar('rotor',alloy,0,76,76,94)
    for i in range(6):
        x,z=49*sin(i*pi/3),49*cos(i*pi/3)
        pipe('rotor',dark,18,(x,-12,z),(x,-185,z),n=8)
        collar('rotor',alloy,-169,21,21,28,x,z,n=8)
    collar('rotor',edge,-104,77,77,22)
elif title=='Volta':
    jewel(H,0,63,-131,21,n=4)
    jewel(T,0,412,-173,36,n=4)
    for z,length,r,m in [(-342,777,15,dark),(-311,132,22,edge),(347,97,24,edge),
                         (-419,83,41,glow),(-489,26,15,glow)]:
        pipe('hand1',m,r,(0,-25,z),(0,-25,z+length),n=8)
    # Twin tails with interpolated skin weights. Bind to the live spring lattice.
    for s in sides:
        borders=[]
        for inside in (0,1):
            grid=[]
            for i in range(25):
                q=i/24
                r=min(5,i//4)
                v=q*6-r
                row=[]
                for j in range(13):
                    u=j/12
                    x=s*(q*q*109+u*(204+95*q))
                    y=595-28*u-q*(998+294*u)+q**3*37*cos(u*4*pi)
                    z=168+q*283+sin(9*u+q)*(14+26*q)-inside*6
                    idx=point(T,(x,y,z))
                    weights[idx]=[('cloth'+str(r+dr)+str(c),a*b) for dr,a in enumerate((1-v,v))
                        for c,b in ((1,1-u),(1+s,u)) if a*b>0]
                    row.append(idx)
                    if i and j:
                        face=[grid[-1][j-1],row[-2],idx,grid[-1][j]]
                        mat=edge if j in (1,12) or i==24 else (fabric if inside or j in (3,10) else hull)
                        poly(face if (s>0)==inside else face[::-1],mat,True)
                grid.append(row)
            borders.append(grid[0]+[line[-1] for line in grid[1:-1]]+grid[-1][::-1]+[line[0] for line in grid[-2:0:-1]])
        one,two=borders
        for i in range(len(one)):
            poly([one[i-1],one[i],two[i],two[i-1]],edge)
elif title=='Esik':
    jewel(T,0,439,-173,47,n=4)
    jewel(H,0,57,-146,17,n=4)
    for i in range(3):
        collar(T,edge if i==1 else hull,598+i*26,139-i*9,128,33)
elif title=='Vortex':
    jewel(T,0,461,-173,38,n=3)
    jewel(T,0,447,218,72,n=12)
# Character-specific rear profile and shoulder line in the chase camera.
for s in sides:
    a='arm'+str(s)
    k='knee'+str(s)
    if title=='Vega':
        if s==1:loft(H,fabric,[(-118,112,100,0,46),(-42,122,113,0,49),(68,117,102,0,36),
                       (127,87,93,0,15),(159,43,56,0,9)],16)
        facet(T,hull,s,[(0,621,144),(135,582,110),(49,476,178),(6,418,164)],-41,edge)
        for i in range(2):
            facet(H,glow,s,[(11,1-i*14,-151),(75,21-i*12,-128),(72,11-i*12,-131),(14,-7-i*14,-153)],8)
        pipe(T,glow,5,(s*211,639,148),(s*148,547,155))
        fin(a,hull,81*s,-52,-10,216,58,24)
    elif title=='Volta':
        facet(T,edge,s,[(0,547,-137),(146,696,5),(201,583,76),(34,479,-139)],18,hull)
        for i in range(3):
            facet(a,hull,s,[(22,83-i*34,-87),(104,115-i*42,-66),(139,77-i*46,-42),(68,33-i*39,-97)],107,edge)
        pipe(H,edge,8,(0,-103,-144),(s*74,-29,-122),(s*103,84,-52))
        facet(H,glow,s,[(6,0,-141),(71,23,-123),(52,4,-131),(11,-12,-143)],8)
        facet('leg'+str(s),hull,s,[(18,26,-143),(71,21,-109),(113,-397,-83),(44,-331,-126)],27,edge)
    elif title=='Vortex':
        if s==1:collar(T,glass,633,111,103,53)
        for i in range(4):
            t=pi*i/4+(pi if s<0 else 0)
            x,y=sin(t),cos(t)
            pipe(T,edge,10,(x*39,447+39*y,229),(x*69+y*37,447+69*y-37*x,229))
        if s==1:pipe(T,dark,39,(0,447,221),(0,447,244))
        if s==1:pipe(T,glow,23,(0,447,244),(0,447,252))
        facet('kit'+str(s),hull,s,[(13,-86,74),(272,164,146),(206,54,163),(46,-106,115)],-22,edge)
        pipe('kit'+str(s),glow,6,(s*46,-58,115),(s*245,137,166))
        for i in range(3):
            facet(k,edge if i==1 else dark,s,[(13,-143-45*i,-96),(68,-101-45*i,-56),(66,-121-45*i,-61),(19,-159-45*i,-97)],21)
    elif title=='Pulse':
        facet(H,edge,s,[(0,-43,-151),(103,-46,-88),(69,-89,-102),(0,-108,-142)],31,alloy)
        for i in range(3):
            pipe(H,glass,5,(7*s,-58-i*13,-155),(s*(61-7*i),-51-i*12,-133))
            pipe(T,glow,7,(54*s,307+49*i,298),(145*s,321+49*i,296))
        facet(k,hull,s,[(-63,28,-88),(0,74,-115),(81,51,-100),(96,-82,-66),(16,-172,-131),(-53,-94,-92)],69,edge)
    elif title=='Esik':
        facet(T,hull,s,[(0,587,178),(179,737,122),(204,651,80),(97,387,116)],-59,edge)
        facet(T,fabric,s,[(0,586,147),(138,549,129),(107,309,121),(0,152,152)],-33,edge)
        pipe(T,edge,6,(0,356,169),(s*96,474,167),(0,549,178))
        facet(H,edge,s,[(0,85,-144),(28,176,-64),(61,219,4),(62,142,-47)],23,hull)
        fin(a,hull,54*s,35,5,192,189,41)
        pipe(H,glow,6,(0,-4,-141),(s*81,22,-118))
    elif title=='Hukum':
        if s==1:collar(T,alloy,588,210,162,126,n=10)
        if s==1:collar(T,edge,634,217,169,21,n=10)
        collar(a,dark,32,176,162,117,n=8)
        collar(a,hull,91,189,169,91,n=8)
        collar(a,edge,63,190,172,16,n=8)
        for i in range(3):
            facet(T,alloy,s,[(5,267+i*82,198),(194,337+i*82,105),(192,426+i*82,104),(5,347+i*82,198)],-81,edge)
            pipe(T,glow,6,(s*19,304+i*82,199),(s*136,353+i*82,151))
        collar(k,dark,-115,121,132,117,n=8)
        collar(k,edge,-125,124,137,27,n=8)
        for i in range(2):
            collar('leg'+str(s),alloy,-142-i*87,125,139,64,n=8)
        if s==1:collar(W,alloy,-81,183,142,71,n=10)
assemble()
from gestures import animate
animate(title,take)
export(90)
