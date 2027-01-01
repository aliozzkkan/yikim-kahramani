// Yüzeyleri ve donanımı yerel eklem koordinatlarında (mm) tarif ediyoruz.
// Aynı model, iskeleti dışında bütün oyuncular için aynı GPU tamponunu kullanır.
import * as THREE from './vendor/three.module.min.js';
import {contactTime} from './combat.js?v=171';
import {titanScale} from './titan-kit.js?v=171';
import {loadSuit,suitSkin,sampleSuit,followSkill} from './heroes/roster-asset.js?v=171';
import {loadSolar,solarSkin,sampleSolar} from './heroes/solar-asset.js?v=188';
import {loadTitan,titanSkin,sampleTitan} from './heroes/titan-asset.js?v=171';
import {createDynamics} from './heroes/dynamics.js?v=169';
import {anatomy,buildHand,buildBoot,bindAnatomy,bodyPose,skinCore} from './heroes/anatomy.js?v=186';
import {styles} from './heroes/index.js?v=166';
import {makeMotion} from './heroes/motion.js?v=171';
import { heroById, HEROES } from './roster.js?v=186';

const PI = Math.PI;
const clamp = (x) => Math.min(1, Math.max(0, x));
const tint = (hex, rough = .55, metal = .08, glow = 0) => {
  const { r, g, b } = new THREE.Color(hex);
  return [r, g, b, rough, metal, glow];
};
const rubber = tint(0x141827, .72), coal = tint(0x282f41, .47, .32);
const steel = tint(0x8391a4, .33, .57), chrome = tint(0xe3ecff, .26, .57);
const brass = tint(0xffbb49, .3, .52), skin = tint(0xbb7453,.6,0,-.05);
const hair = tint(0x291918, .73, 0), dark = tint(0x090c17, .29, .22);
const palettes = {
  esik:   [tint(0x121535),tint(0x253573,.32,.36),tint(0xd99c50,.32,.66)],
  hukum:  [tint(0x191e28,.61,.33),tint(0x4c4141,.43,.58),tint(0xc06036,.28,.61)],
  solar:  [tint(0x203768), tint(0x34538a, .37), brass],
  titan:  [tint(0x332e34, .94, .12, -1), tint(0x49454b, .84, .13, -1), tint(0xb84f27, .89, .14, -1)],
  vega:   [tint(0x0f263d), tint(0x174567), tint(0x35a5d6, .36, .41)],
  volta:  [tint(0x341963), tint(0x643fad, .33, .27), chrome],
  vortex: [tint(0x791129), tint(0xe22140, .33, .22), tint(0xff574a, .35, .2)],
  pulse:  [coal, tint(0xe7ede2, .38, .26), steel],
};

// Ortak detay dokusundaki kanallar sırasıyla dokuma, kaya yüzeyi, çatlaklar ve
// metal tanesi. Döşemenin kenarlarında hücreler kesilmesin diye komşular sarılır.
function surfaceMap() {
  const n=128, cells=6, data=new Uint8Array(n*n*4);
  let seed=176;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const points=Array.from({length:cells*cells},()=>[rand(),rand()]);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=(y*n+x)*4, noise=rand();
    const u=x*cells/n+.04*noise, v=y*cells/n+.04*rand();
    let d0=10,d1=10;
    for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++) for(let k=Math.floor(u)-1;k<=Math.floor(u)+1;k++){
      const pt=points[(j+cells)%cells*cells+(k+cells)%cells];
      const d=(pt[0]+k-u)**2+(pt[1]+j-v)**2;
      if(d<d0) {d1=d0; d0=d;}
      else if(d<d1) d1=d;
    }
    const edge=Math.sqrt(d1)-Math.sqrt(d0);
    data[i]=((y+Math.floor(x/3))%4<2?163:57)+rand()*26;
    data[i+1]=255*clamp(.28+.36*noise+.42*Math.sqrt(d0)-.42*clamp(1-edge*10));
    data[i+2]=255*clamp(1-edge*14)*(.7+.3*Math.sin(x*PI/64+y*PI/32));
    data[i+3]=255*noise;
  }
  const tex=new THREE.DataTexture(data,n,n);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.minFilter=THREE.LinearMipMapLinearFilter;
  tex.magFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const detail=surfaceMap();
// Aynı oyundaki tüm zırhlar gökyüzünün anlık rengini paylaşır.
// Seçim ekranı bağımsız stüdyo ışığını korur.
const skyLight={dir:new THREE.Vector3(-.7,.44,.56),direct:new THREE.Color(1,.61,.31),
  bounce:new THREE.Color(.38,.56,.85),wet:0};
export function lightFighters(sun,dir,hemi,climate){
  skyLight.dir.copy(dir);
  skyLight.direct.copy(sun.color).multiplyScalar(.19*sun.intensity);
  skyLight.bounce.copy(hemi.color).multiplyScalar(.55*hemi.intensity);
  skyLight.wet=climate.wet||0;
}
const varyings='varying vec3 surface, restPos, restNormal;\n';

// Malzeme desenleri eklemle hareket eder. Her parça için kendi dokusunu ve
// çizim çağrısını açmak yerine üç eksenden aynı paketi örnekliyoruz.
function surfaceMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.userData.wear={value:0};
  mat.userData.env=skyLight;

  mat.userData.glow={value:1};
  mat.onBeforeCompile = (program) => {
    program.uniforms.suitSun={value:mat.userData.env.dir};
    program.uniforms.suitDirect={value:mat.userData.env.direct};
    program.uniforms.suitBounce={value:mat.userData.env.bounce};
    program.uniforms.suitWet={get value(){return mat.userData.env.wet;}};
    program.uniforms.wear=mat.userData.wear;
    program.uniforms.visorGlow=mat.userData.glow;
    program.uniforms.armorDetail={value:detail};
    program.vertexShader = varyings+'attribute vec3 finish;\n' + program.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n surface = finish; restPos = position; restNormal = normal;');
    program.fragmentShader = varyings+'uniform sampler2D armorDetail; uniform float wear,visorGlow,suitWet; uniform vec3 suitSun,suitDirect,suitBounce;\n' + program.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float rock = step(surface.z, -.1);
        float basalt = step(surface.z,-1.5);
        vec3 tile = restPos * mix(3.8,1.4,rock);
        vec3 w = pow(abs(restNormal),vec3(5.));
        w /= max(.0001, dot(w,vec3(1.)));
        vec4 detail = w.x*texture2D(armorDetail,tile.yz)
                    + w.y*texture2D(armorDetail,tile.xz)
                    + w.z*texture2D(armorDetail,tile.xy);
        float grain = mix(detail.r,detail.a,step(.25,surface.y))-.5;
        float skinMask=1.-smoothstep(.01,.042,abs(surface.z+.05));
        grain=mix(grain,(detail.a-.5)*.19,skinMask);
        // Skinned rest-space quilting, abrasion and seams. Fade the weave
        // below a pixel rather than shimmering on distant fighters.
        float closeUp=1.-smoothstep(2.3,8.,length(vViewPosition));
        float weave=sin((restPos.x+restPos.z)*490.)*sin(restPos.y*624.);
        float stitches=smoothstep(.78,.95,detail.b)*smoothstep(.28,.62,detail.r);
        float fabric=(1.-rock)*(1.-skinMask)*(1.-smoothstep(.09,.5,surface.y));
        grain+=closeUp*fabric*(.094*weave+.32*stitches);
        float chips = detail.g-.5;
        float scuff=smoothstep(.19,.46,abs(chips)) * (.16*closeUp+wear) * smoothstep(.06,.33,surface.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.28,.24),scuff);
        diffuseColor.rgb *= 1. + mix(.49*grain,1.55*chips,rock);
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(surface.x + .28*grain - suitWet*.16*smoothstep(.15,.7,surface.y),.11,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= surface.y;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        float bump = mix(.00042*grain,mix(.008,.0038,basalt)*chips,rock);
        vec3 bitan = cross(dy,normal), tanDir = cross(normal,dx);
        float det = dot(dx,bitan);
        normal = normalize(normal - (dFdx(bump)*bitan+dFdy(bump)*tanDir)*sign(det)/max(abs(det),.0000001));
      `)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (max(0.,surface.z)*visorGlow + .075);
        // Kumaşta yumuşak, cilalı zırh kenarlarında daha keskin gökyüzü yansıması.
        float rim = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        totalEmissiveRadiance+=vec3(.15,.028,.014)*skinMask*rim*rim;
        vec3 worldN = inverseTransformDirection(normal,viewMatrix);
        vec3 rimTint = mix(.31*suitBounce,suitDirect,smoothstep(-.3,.86,dot(worldN,suitSun)));
        totalEmissiveRadiance += rimTint*rim*rim*(.32+.63*surface.y);
        // Eklemle hareket eden mikro çizikler, dövülmüş kenar ve sıcak çatlak.
        vec3 eye=normalize(vViewPosition);
        vec3 ref=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float sky=smoothstep(-.27,.42,ref.y);
        vec3 reflected=mix(vec3(.115,.071,.044),suitBounce,sky);
        reflected+=suitDirect*pow(max(0.,1.-abs(ref.y-.12)),18.);
        float sheen=pow(rim,3.)*(.4+.6*max(0.,grain+.5));
        totalEmissiveRadiance+=reflected*surface.y*(.14+.47*sheen)*(1.-.5*roughnessFactor);
        totalEmissiveRadiance+=diffuseColor.rgb*sheen*.45*(1.-surface.y);
        float fissure=smoothstep(.09+.27*basalt,.65+.15*basalt,detail.b);
        totalEmissiveRadiance+=rock*vec3(4.6,.49,.013)*fissure*(.48+.52*visorGlow)*mix(1.,.17+.24*wear,basalt);
      `);
  };
  return mat;
}

class Model {
  constructor(lite) {
    this.lite = lite;
    this.xyz = []; this.rgb = []; this.finish = []; this.tri = [];
    this.bones = []; this.indices = []; this.weights = [];
    this.p = new THREE.Vector3();
    this.transform = new THREE.Matrix4();
    this.origin = new THREE.Vector3();
  }
  // Eklemlerin durağan pozda yalnızca ötelemesi var.
  joint(name, parent, x, y, z) {
    const base = new THREE.Vector3(x, y, z);
    if (parent != null) base.add(this.bones[parent].base);
    const i = this.bones.length;
    this.bones.push({ name, parent, x, y, z, base });
    return this.at(i);
  }
  at(i) {
    this.origin.copy(this.bones[i].base);
    this.bone = i;
    return i;
  }
  vertex(x, y, z, color, ao = 1, joints, influence) {
    const p = this.p.set(x, y, z).applyMatrix4(this.transform).add(this.origin);
    this.xyz.push(p.x * .001, p.y * .001, p.z * .001);
    this.rgb.push(color[0] * ao, color[1] * ao, color[2] * ao);
    this.finish.push(color[3], color[4], color[5]);
    if (!this.bones.length) return;
    if (joints) {
      this.indices.push(...joints);
      this.weights.push(...influence);
    } else {
      this.indices.push(this.bone, 0, 0, 0);
      this.weights.push(1, 0, 0, 0);
    }
  }
  part(x, y, z, rx, ry, rz, fn) {
    const prior = this.transform;
    this.transform = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    if (!prior.equals(identity)) this.transform.premultiply(prior);
    fn();
    this.transform = prior;
  }
  // Kesitler tabandan tepeye [yükseklik, yarı genişlik, yarı derinlik, merkez Z, merkez X, ışık].
  loft(c, rows, n = 14, round = 1, shape) {
    const seg = this.lite ? Math.max(6, Math.floor(n / 2)) : n;
    const start = this.xyz.length / 3;
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, z = 0, x = 0, ao = 1] = rows[j];
      for (let i = 0; i < seg; i++) {
        const a = 2 * PI * i / seg, s = Math.sin(a), f = Math.cos(a);
        const px = x + w * Math.sign(s) * Math.abs(s) ** round;
        const pz = z - d * Math.sign(f) * Math.abs(f) ** round;
        if (shape) this.vertex(...shape(px, y, pz, f, a, c, ao));
        else this.vertex(px, y, pz, c, ao);
        if (j) {
          const b = start + j * seg, p = b + i, q = b + (i + 1) % seg;
          this.tri.push(p - seg, p, q, p - seg, q, q - seg);
        }
      }
    }
    const end = start + (rows.length - 1) * seg;
    for (let i = 1; i < seg - 1; i++) {
      this.tri.push(start, start + i, start + i + 1, end, end + i + 1, end + i);
    }
  }
  oval(c, x, y, z, w, h, d, n = 12, round = 1) {
    const rows = [], k = this.lite ? 4 : Math.max(5, Math.ceil(n / 2));
    for (let i = 0; i <= k; i++) {
      const angle = (i / k - .5) * PI;
      const r = Math.max(.02, Math.cos(angle) ** round);
      rows.push([y + h * Math.sin(angle), w * r, d * r, z, x, .67 + .33 * i / k]);
    }
    this.loft(c, rows, n, round);
  }
  band(c, x, y, z, w, h, d, n = 14, round = .8) {
    const b = Math.min(h * .2, w * .12, d * .12);
    const row = (dy, inset, ao) => [y + dy, w - inset, d - inset, z, x, ao];
    this.loft(c, this.lite ? [row(-h/2,0,.75), row(h/2,0,1)] :
      [row(-h/2,b,.58), row(-h/2+b,0,.91), row(h/2-b,0,1), row(h/2,b,1.1)], n, round);
  }
  // Dışa bakan düzlemi -Z olan dövme metal plakalar. Geride kalan kenarları kalınlaştır.
  plate(c, edge, depth = 6, bevel = .12) {
    const n = edge.length, start = this.xyz.length / 3;
    let x = 0, y = 0, z = 0, area = 0;
    for (let j = 0; j < n; j++) {
      const [a, b, d] = edge[j], q = edge[(j + 1) % n];
      x += a/n; y += b/n; z += d/n; area += a*q[1] - b*q[0];
    }
    const face = (a,b,d) => area > 0 ? this.tri.push(d,b,a) : this.tri.push(a,b,d);
    for (const [a,b,d] of edge) this.vertex(a,b,d+depth,c,.53);
    for (const [a,b,d] of edge) this.vertex(a,b,d,c,.85);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      face(start+i,start+j,start+j+n);
      face(start+i,start+j+n,start+i+n);
    }
    const front = start+n;
    if (!this.lite && bevel > 0) {
      for (const [a,b,d] of edge) this.vertex(a+(x-a)*bevel,b+(y-b)*bevel,d+(z-d)*bevel-2,c,1.13);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        face(front+i,front+j,front+j+n);
        face(front+i,front+j+n,front+i+n);
      }
    }
    const base = this.xyz.length / 3 - n;
    for (let i = 1; i < n - 1; i++) {
      face(base,base+i,base+i+1);
      face(start,start+i+1,start+i);
    }
  }
  bar(c, from, to, r, n = 6) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const length = a.distanceTo(b);
    const q = new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize());
    const old = this.transform;
    this.transform = new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(a).premultiply(old);
    this.loft(c, [[0,r,r],[length,r,r]], n);
    this.transform = old;
  }
  line(c, r, ...points) {
    for (let i = 1; i < points.length; i++) this.bar(c,points[i-1],points[i],r);
  }
  build() {
    const g = new THREE.BufferGeometry();
    const float = (name, data, size = 3) => g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
    float('position', this.xyz); float('color', this.rgb); float('finish', this.finish);
    if (this.bones.length) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.indices,4));
      float('skinWeight', this.weights,4);
    }
    g.setIndex(this.tri);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
const identity = new THREE.Matrix4(), up = new THREE.Vector3(0,1,0);
const sides = [-1,1];
const mirror = (s, points) => points.map(([x,y,z]) => [s*x,y,z]);

// Solar'ın yüzeyinde kaş kemiği, göz çukurları, burun ve çene tek ağda.
function portrait(m) {
  const skull=m.bone;
  const iris=tint(0x425563,.21,.08),lip=tint(0x864039),rim=tint(0x884e3c);
  const pupil=tint(0x100d10,.18);
  const curve = [
    [-109,17,19,-72],[-100,41,36,-58],[-84,57,50,-47],[-69,64,65,-30],
    [-54,69,72,-24],[-38,71,80,-15],[-23,76,91,-4],[-8,78,96,2],
    [3,78,96,5],[15,77,99,3],[26,78,100,4],[54,80,97,5],[83,76,85,6],
    [104,62,70,8],[117,37,38,10],[121,13,20,10],
  ];
  const gaussian = (x) => Math.exp(-x*x);
  const rows = [];
  for (let j = 0; j < curve.length - 1; j++) {
    const n = m.lite ? 1 : 4;
    for (let i = 0; i < n; i++) rows.push(curve[j].map((v,k) => v+(curve[j+1][k]-v)*i/n));
  }
  m.loft(skin, rows, m.lite ? 32 : 60, .84, (x,y,z,f,a,c) => {
    const face = clamp((f-.4)/.35), ax = Math.abs(x);
    const eye = gaussian((ax-32)/18);
    z += face*(eye*(7*gaussian((y-3)/9)-5*gaussian((y-17)/8))
      - gaussian(x/10)*(19*gaussian((y+14)/25)+11*gaussian((y+26)/8))
      - 4*gaussian((ax-45)/16)*gaussian((y+16)/15));
    const stubble = clamp((-y-50+ax*.55)/37)*clamp((f+.05)*4);
    const shading = 1 - .5*stubble - .34*eye*gaussian((y-2)/9)*face - .27*gaussian((y+33)/4)*gaussian(x/13)*face;
    return [x,y,z,y>7+56*f+4*Math.cos(5*a)?hair:c,shading];
  });
  m.oval(hair,0,88,4,84,51,100,20);
  m.oval(hair,0,51,48,82,65,66,16);
  for (const s of sides) {
    const x = s*32;
    m.oval(skin,s*78,-8,4,12,25,17);
    m.oval(hair,s*74,37,6,10,42,51);
    m.oval(dark,x,2,-83,16,5,6);
    m.oval(tint(0xf8ddc9),x,2,-85,12,3.4,5);
    m.joint('eye'+s,skull,x,2,-90);
    m.oval(iris,0,0,0,4.5,4.1,2.2,10);
    m.oval(pupil,0,0,-1.6,2.6,2.9,1.2,9);
    m.oval(tint(0xc1e6ff,.22,.05,.64),1,1.4,-3.1,1.15,1.15,.7,8);
    m.at(skull);
    if(!m.lite){
      m.line(rim,1.15,...mirror(s,[[17,1,-91],[28,-2,-91],[38,-2,-89],[49,3,-82]]));
      m.oval(rim,s*80,-8,-8,6,17,6,9);
      m.oval(skin,s*77,-23,-6,8,10,9,10);
      m.oval(rim,s*8,-29,-105,4,2,2,8);
    }
    m.joint('lid'+s,skull,x,6,-91);
    m.oval(skin,0,0,0,14,1.5,3.2,12);
    m.joint('brow'+s,skull,s*31,16,-95);
    m.line(hair,3.8,...mirror(s,[[-19,-2,-7],[3,3,0],[21,0,11]]));
    m.at(skull);
    m.oval(skin,s*9,-26,-101,7,5,6,8);
  }
  m.oval(tint(0x522925),0,-55,-95,23,1.7,2);
  for(const s of sides)m.line(lip,2.1,...mirror(s,[[0,-53,-97],[6,-51,-97],[14,-53,-96],[22,-55,-94]]));
  m.joint('jaw',skull,0,-55,-93);
  m.oval(tint(0xb25e4a),0,-3,-1,17,3,3);
  m.oval(tint(0x8a4c3b,.72),0,-17,4,21,10,6);
  m.at(skull);
  // Saçı şakaktan geriye doğru taranan katmanlar halinde daralt.
  m.loft(hair,[[62,77,96,-4],[91,81,104,-9],[118,71,96,-8,-5],
    [143,48,72,-4,-16],[147,28,51,0,-22]],m.lite?22:48,.92,(x,y,z,f,a,c)=>
    [x,y+f*(.115*x+5*Math.cos(a*4)),z,c,.79+.15*Math.cos(a*13+y*.03)]);

}

// Çatlak damarlar ve düzensiz bazalt parçalar.
function rock(m, c, x, y, z, w, h, d) {
  const seed = x + y*3 + z*7;
  const profile = [[-.97,.62],[-.47,1],[.51,.95],[1,.6]];
  m.loft(c,profile.map(([dy,k])=>[y+h*dy,w*k,d*k,z,x,.85+.19*dy]),8,.75,(x,y,z,f,a,c,ao) => {
    const k = Math.sin(seed + a*5+y*.03);
    return [x+w*k*.09,y+h*k*.1,z-d*k*.12,c,ao*(1+.32*k)];
  });
}

function head(m, id, base, shell, trim, light) {
  if(styles[id].helm)return styles[id].helm(m,{base,shell,trim,light});
  if (id==='solar') return portrait(m);
  if (id==='titan') {
    rock(m,base,0,3,0,112,129,114);
    rock(m,shell,0,-70,-53,91,60,79);
    rock(m,coal,0,58,9,111,88,124);
    for (const s of sides) {
      m.line(light,7,...mirror(s,[[8,0,-124],[69,12,-110]]));
      m.line(light,3,...mirror(s,[[0,-57,-135],[45,-58,-126],[78,-45,-107]]));
      m.plate(shell,mirror(s,[[0,8,-136],[84,28,-112],[96,76,-85],[20,68,-124]]),56);
      rock(m,base,s*86,-27,-66,27,42,42);
      m.bar(light,[s*25,89,-94],[s*37,130,-51],3);
    }
    return;
  }
  const slim = id==='vega', fin = id==='vortex', armor = id==='pulse';
  if (slim) {
    // Kapüşonun yanaları, siperliği ve ense kıvrımı.
    m.loft(shell,[[-139,115,75,69],[-64,107,103,34],[18,110,118,11],
      [78,97,112,-7],[131,67,73,7],[154,20,34,13]],20,.79,
      (x,y,z,f,a,c,ao) => [x,y,z+Math.max(0,f)*Math.max(0,94-y)*.63,c,ao]);
    for (const s of sides) m.line(trim,4,...mirror(s,[[0,102,-131],[63,83,-113],[92,44,-69],[87,-82,-9],[64,-117,-62]]));
    m.plate(base,[[-90,56,-78],[-64,95,-109],[0,106,-137],[64,95,-109],[90,56,-78],[62,119,-28],[-62,119,-28]],56);
  }
  m.loft(fin?rubber:base,[[-115,35,43,-51],[-92,57,65,-32],[-51,77,82,-19],
    [-13,89,105,-1],[49,91,108,3],[89,74,92,13],[122,42,50,12],[128,12,20,13]],20,.73);
  if (armor) m.plate(light,[[-22,15,-126],[22,15,-126],[22,2,-126],[-22,2,-126]],10);
  if (!slim) {
    m.loft(fin?base:trim,[[39,96,112,8],[53,96,116,8],[103,73,96,12],[132,39,61,11],[136,16,38,8]],18,.8);
    m.plate(shell,[[-36,119,-61],[-33,49,-112],[0,24,-116],[33,49,-112],[36,119,-61]],16);
  }
  for (const s of sides) {
    const side = (c,p,d=9) => m.plate(c,mirror(s,p),d);
    side(dark,[[0,38,-119],[72,46,-91],[92,26,-48],[75,-20,-94],[22,-26,-119],[0,-17,-123]],22);
    side(light,slim ? [[63,33,-102],[46,-6,-117],[17,-13,-125],[8,1,-126]] :
      [[5,12,-126],[69,28,-101],[81,22,-89],[53,4,-114],[10,-1,-126]],6);
    side(slim?base:shell,[[3,-23,-121],[66,-14,-100],[88,-9,-70],[55,-89,-79],[14,-105,-112]],17);
    if (!m.lite) {
      for (let i=0;i<3;i++) side(rubber,[[17,-45-i*12,-120],[49,-33-i*12,-110],[43,-39-i*12,-111],[18,-51-i*12,-120]]);
    }
    if (slim) continue;
    m.part(s*86,8,14,0,0,PI/2,()=>{
      m.band(coal,0,0,0,36,22,36);
      m.band(trim,0,-s*11,0,24,9,24);
      m.band(light,0,-s*16,0,13,5,13);
    });
    if (armor) {
      side(shell,[[68,43,-93],[91,67,-35],[101,16,-31],[88,-34,-72],[71,-20,-92]],22);
      side(trim,[[0,-68,-118],[51,-81,-98],[36,-112,-100],[0,-119,-104]],19);
    } else {
      // Siluetleri ayıran geriye yatık hız kanatları ve Volta'nın dik miğfer kanatları.
      m.part(s*85,17,2,0,-s*PI/2,0,()=>{
        m.plate(fin?shell:trim,fin? [[-26,6,-10],[24,44,-7],[202,103,-27],[77,4,-13],[15,-26,-10]] :
          [[-15,-31,-12],[-48,36,-12],[43,177,-30],[63,81,-27],[33,-8,-14]],24);
        m.plate(fin?light:shell,fin? [[0,20,-19],[127,72,-32],[32,17,-24]] :
          [[-26,30,-22],[35,131,-35],[4,8,-22]],8);
      });
    }
  }
}

function trunk(m,id,base,shell,trim,light) {
  const heavy=id==='titan', tech=id==='pulse', slim=id==='vega', gold=id==='solar', royal=id==='volta';
  const w=heavy?1.42:slim ? .88:tech?1.12:1;
  const d=heavy?1.24:slim ? .9:1;
  m.loft(base,[[-36,147,91,8],[15,170,112,5],[80,166,116],[122,157,110],
    [199,143,103],[282,152,110],[363,190,129],[442,219,143],[492,227,141],[560,219,113],
    [603,183,92],[666,80,77]].map(([y,x,z,a])=>[y,x*w,z*d,a]),24,.88);
  m.loft(gold?skin:rubber,[[592,91,82],[678,63,68],[765,61,63]],14);
  if (heavy) {
    for (const s of sides) {
      const p = (x,y,z,w,h,d,c=shell) => rock(m,c,s*x,y,z,w,h,d);
      p(146,473,-116,141,110,88);
      p(123,571,17,120,100,141,base);
      p(135,437,108,153,112,76);
      p(48,554,116,39,95,63,coal);
      for (let i=0; i<3; i++) {
        p(72,192+72*i,-116,68,41,47,i===1?shell:base);
        p(152+i*17,222+61*i,0,62,68,116,base);
      }
      for (let i=0; i<4; i++) {
        p(114,232+67*i,101,77,52,43,i%2?base:coal);
      }
      m.line(light,6,...mirror(s,[[1,377,-181],[120,358,-166],[181,370,-162],[245,410,-149]]));
      m.line(light,4,...mirror(s,[[10,455,-210],[48,421,-213],[96,432,-211],[149,402,-206]]));
      m.line(light,5,...mirror(s,[[20,460,190],[98,520,187],[141,495,192],[196,542,178]]));
      m.line(light,7,...mirror(s,[[6,340,151],[91,354,160],[178,319,132]]));
    }
    m.line(light,6,[0,315,-164],[-13,419,-206],[9,471,-213],[-7,537,-199]);
    m.line(light,6,[0,142,154],[12,265,152],[-13,337,155],[9,468,187]);
    m.band(coal,0,93,0,242,74,159);
    m.band(trim,0,119,0,244,17,161);
    return;
  }
  m.band(rubber,0,115,0,171*w,67,118*d,22);
  m.band(trim,0,136,0,170*w,10,119*d,22);
  m.band(tech?steel:base,0,620,0,114,72,95,22);
  m.band(trim,0,656,0,112,9,96,22);
  m.plate(trim,[[-50,142,-120],[43,142,-120],[49,97,-121],[0,83,-126],[-49,97,-121]],25);
  m.plate(rubber,[[-28,127,-125],[29,127,-125],[21,110,-126],[-23,110,-126]],12);
  for (const s of sides) {
    const front = (c,p,b=16) => m.plate(c,p.map(([x,y,z])=>[s*x*w,y,z*d]),b);
    // Engellenen bölgelere ışık vurmayan dış kabuk, esneyen karın ve bel katmanları.
    m.part(92*w*s,470,-97*d,0,-s*.21,.08*s,()=>{
      const chest=slim?base:shell;
      m.loft(chest,[[-90,68,41,-3,-s*7],[-74,94,51,-6,-s*2],
        [-34,108,65,-4],[18,108,61,-1],[66,105,47,4],[97,86,31,11],[111,46,17,17]]
        .map(([y,x,z,cz,cx=0])=>[y,x*w,z*d,cz,cx]),20,.8,
        (x,y,z,f,a,c)=>[x,y+8*x*s/110,z+Math.max(0,x*s-50)*.24,c,.91+.09*f]);
      if(!m.lite)m.line(trim,2.6,[s*12,-78,-49],[s*62,-67,-41],[s*100,-41,-16]);

    });
    for(let i=0;i<3;i++) {
      const y = 170+73*i, z = -114-i*10;
      front(tech?shell:coal,[[5,y+55,z-5],[76,y+68,z+6],[105,y+35,z+14],[63,y+2,z+4],[8,y-3,z-6]],26);
    }
    front(shell,[[62,163,-107],[106,275,-107],[175,362,-91],[155,259,-53],[147,166,-61]],27);
    front(trim,[[87,182,-106],[116,263,-108],[194,397,-84],[139,260,-96]],8);
    m.oval(base,s*100*w,443,90*d,101*w,117,47*d,12);
    if (gold) {
      // Güneş diskinin çevresindeki metal ışınlar ve pelerin omuzları.
      front(trim,[[32,463,-179],[135,562,-142],[216,582,-67],[151,514,-161],[45,446,-176]],26);
      front(trim,[[42,439,-177],[160,489,-154],[199,505,-117],[145,455,-161],[34,425,-174]],18);
      front(trim,[[37,418,-170],[157,440,-151],[123,421,-164],[62,405,-165]],18);
      m.part(s*155,579,21,.07,.02,s*-.33,()=>m.oval(trim,0,0,0,82,46,141,18));
      m.oval(brass,s*159,553,-113,37,37,18,14);
      m.oval(rubber,s*159,553,-128,25,25,9);
      m.oval(light,s*159,553,-136,16,16,4);
      continue;
    }
    if (slim) {
      front(shell,[[29,363,-139],[110,530,-151],[181,583,-81],[153,469,-139],[68,375,-135]],27);
      front(light,[[32,361,-145],[137,553,-148],[47,358,-144]],6);
      m.plate(shell,mirror(s,[[8,604,-113],[84,578,-101],[171,575,-75],[143,522,-123],[56,474,-166],[5,491,-153]]),29);
      m.line(trim,8,...mirror(s,[[34,540,134],[149,514,129],[135,410,136],[41,276,106]]));
      m.bar(steel,[s*67,523,141],[s*93,347,131],18,8);
      m.band(coal,s*119,104,-78,31,78,27,8,.4);
      m.band(trim,s*119,111,-78,32,12,28,8,.4);
    } else if (royal) {
      front(trim,[[0,360,-153],[100,482,-174],[155,575,-133],[197,594,-91],[152,464,-164],[31,362,-155]],18);
      front(trim,[[17,329,-149],[163,460,-153],[120,402,-162],[14,311,-139]],10);
      front(base,[[0,408,-170],[52,460,-173],[119,563,-123],[0,536,-145]],11);
      for(let i=0;i<3;i++) m.oval(i===2?light:trim,s*(166-i*18),553-i*25,-125-i*17,15,15,9);
    } else if (tech) {
      front(shell,[[15,539,-153],[155,568,-125],[221,485,-99],[178,393,-134],[38,367,-154]],35);
      front(coal,[[16,526,-166],[156,547,-142],[191,496,-139],[47,467,-161]],21);
      front(light,[[45,504,-171],[160,522,-151],[149,510,-153],[58,486,-169]],8);
      front(steel,[[37,441,-162],[175,464,-143],[153,414,-151],[71,396,-168]],12);
      // İki bağımsız itki modülü.
      m.part(s*134,376,164,0,0,-s*.14,()=>{
        m.band(coal,0,0,0,73,387,78,10,.68);
        m.band(shell,0,76,0,80,258,86,10,.68);
        m.band(trim,0,-98,0,63,88,70);
        m.band(light,0,-133,0,65,17,71);
        m.band(dark,0,-186,0,59,72,65);
        m.band(light,0,-222,0,48,11,55);
        for(let i=0;i<3;i++) m.band(coal,0,18+i*32,80,46,16,9,8,.5);
      });
    } else {
      front(rubber,[[0,513,-155],[184,590,-87],[112,521,-162],[15,476,-171]],21);
      front(trim,[[9,476,-177],[210,577,-78],[86,492,-172],[23,454,-172]],18);
      front(light,[[23,445,-168],[175,481,-148],[86,444,-172]],7);
      m.plate(shell,mirror(s,[[5,611,-100],[91,652,-74],[152,597,-45],[89,532,-134],[35,538,-130]]),22);
      m.part(s*136,450,124,0,-s*.22,-s*.27,()=>{
        m.oval(coal,0,0,0,56,156,54);
        for(let i=0;i<4;i++) m.band(i===0?light:shell,0,-93+i*44,40,58,24,29,8,.47);
      });
    }
  }
  if (gold) {
    m.part(0,442,-163,PI/2,0,0,()=>{
      m.band(brass,0,0,0,61,26,61,28,1);
      m.band(base,0,-14,0,49,9,49,28,1);
      m.band(trim,0,-19,0,38,7,38,26,1);
      m.band(light,0,-24,0,30,7,30,26,1);
    });
  } else {
    const diamond = (c,w,h,z) => m.plate(c,tech ?
      [[0,432+h,z],[w,432+h*.55,z],[w,432-h*.55,z],[0,432-h,z],[-w,432-h*.55,z],[-w,432+h*.55,z]] :
      [[0,432+h,z],[w,433,z],[0,432-h,z],[-w,433,z]],17);
    diamond(rubber,tech?67:43,tech?85:74,-171);
    diamond(trim,tech?49:31,tech?63:58,-179);
    diamond(light,tech?38:17,tech?48:32,-187);
    if (!royal) for(let i=0;i<6;i++){
      m.band(coal,0,276+i*47,121,27,45,26,8,.4);
      m.band(light,0,281+i*47,145,14,12,6,8,.4);
    }
  }
}

function arm(m,id,torso,s,base,shell,trim,light) {
  const heavy=id==='titan', tech=id==='pulse', slim=id==='vega', fin=id==='vortex', royal=id==='volta';
  const {arm:w,shoulder:at}=anatomy[id];
  const clavicle=m.joint('clavicle'+s,torso,s*69,552,-8);
  m.bar(heavy?base:shell,[0,0,0],[s*(at-69),-22,8],heavy?72:44,10);
  const humerus=m.joint('arm'+s,clavicle,s*(at-69),-22,8);
  m.loft(base,[[-330,37,42,5],[-303,51,53,8],[-232,58,64],[-157,75,80,-5],
    [-97,69,67],[-33,80,80],[26,75,71],[61,45,52]].map(([y,x,z,a])=>[y,x*w,z*w,a]),16);
  if (heavy) {
    rock(m,shell,s*13,6,0,164,149,163);
    rock(m,base,s*55,-99,2,99,82,123);
    rock(m,shell,s*24,-176,-52,98,99,88);
    for(let i=0;i<3;i++) rock(m,coal,s*(i*56-17),110-i*18,33-i*44,44,71,55);
    m.line(light,7,[s*89,101,103],[s*123,42,129],[s*87,3,156],[s*97,-65,142]);
  } else {
    m.oval(shell,s*1,-8,0,87*w,87,96*w,16);
    m.band(trim,0,-173,0,74*w,18,82*w);
    if (!slim) {
      m.part(s*4,-13,0,0,0,.22*s,()=>{
        m.loft(royal||id==='solar'?trim:shell,[[-54,103*w,110*w],[-40,106*w,109*w],[41,85*w,89*w],[75,49*w,52*w]],16,.75);
        m.band(tech?coal:trim,0,-50,0,106*w,10,112*w);
      });
    }
    if (royal||fin) {
      m.part(s*67,15,11,0,-s*PI/2,-s*.16,()=>{
        m.plate(fin?shell:trim,[[-79,0,-34],[5,26,-40],[143,fin?64:105,-68],[94,-14,-44],[0,-60,-42]],44);
        m.plate(fin?light:base,[[-39,-24,-49],[115,fin?45:68,-70],[23,-21,-52]],12);
      });
    } else {
      m.part(s*(slim?71:100)*w,-31,0,0,0,PI/2,()=>{
        m.band(coal,0,0,0,40,12,40,8);
        m.band(slim?light:trim,0,-s*6,0,31,12,31,8);
      });
    }
  }
  // Kas kasıldığında dirseğin bağlantı noktası yerinde kalır.
  if(!m.lite){
    m.joint('biceps'+s,humerus,s*9*w,-166,-37*w);
    m.oval(tech?coal:shell,0,0,0,56*w,102,46*w,14);
    m.line(heavy?light:trim,2.7,[43*s*w,59,-22*w],[56*s*w,-6,-17*w],[38*s*w,-72,-14*w]);
    m.at(humerus);
    m.oval(base,-4*s,-166,43*w,50*w,105,34*w,14);
  }
  const elbow = m.joint('elbow'+s,humerus,0,-303,0);
  m.oval(rubber,0,0,0,51*w,54,57*w);
  m.loft(base,[[-271,35,37],[-200,44,43],[-110,61,60],[-41,64,61],[4,56,57]].map(([y,x,z])=>[y,x*w,z*w]),14);
  if (heavy) {
    rock(m,shell,s*37,-99,0,131,161,128);
    rock(m,coal,s*8,-187,12,101,63,97);
    m.line(light,5,[s*70,-55,117],[s*60,-95,131],[s*30,-125,117],[s*60,-168,119]);
  } else {
    const guard = royal||id==='solar'?trim:tech?shell:coal;
    m.loft(guard,[[-235,46,46],[-217,54,51],[-94,73,73],[-61,72,71]].map(([y,x,z])=>[y,x*w,z*w]),14,.79);
    m.band(slim?light:trim,0,-64,0,73*w,17,74*w);
    m.band(rubber,0,-219,0,55*w,9,53*w);
    m.band(slim?light:base,0,-183,0,60*w,12,58*w);
    if (slim||tech) {
      m.part(s*57,-149,-5,0,0,-s*.1,()=>{
        m.band(shell,0,0,0,27,169,51,8,.42);
        m.band(light,0,-72,0,29,14,52,8,.42);
        m.band(coal,0,-99,0,22,39,23,8);
        m.band(light,0,-121,0,12,6,13,8);
      });
    }
  }
  // Bilek ve parmak eklemleri.
  const hand = m.joint('hand'+s,elbow,0,-255,0);
  const glove = heavy?shell:rubber;
  buildHand(m,id,s,hand,{glove,trim,base,shell,light});
  if (royal && s===1) {
    // İki uçlu odak asası el kemiğine bağlı.
    m.part(-5,-25,0,PI/2,0,0,()=>{
      m.band(rubber,0,11,0,18,760,18,10);
      for(const y of [-368,-164,155,345]) m.band(trim,0,y,0,25,39,25,10);
      m.band(light,0,-408,0,26,55,26,8);
      for (const side of sides) m.plate(trim,mirror(side,[[4,-243,-19],[95,-351,-17],[93,-508,-17],[56,-403,-18],[18,-375,-17]]),37);
    });
  }

}

function leg(m,id,root,s,base,shell,trim,light) {
  const heavy=id==='titan', tech=id==='pulse', slim=id==='vega';
  const {leg:w,hip:at}=anatomy[id];
  const leg=m.joint('leg'+s,root,s*at,12,0);
  m.loft(base,[[-449,53,57],[-390,66,70],[-282,77,83,-4],[-165,95,99,-3],
    [-68,101,110,3],[21,93,93],[56,61,73]].map(([y,x,z,a])=>[y,x*w,z*w,a]),16);
  if (heavy) {
    rock(m,coal,s*23,-135,-23,111,146,120);
    rock(m,base,s*43,-289,9,79,78,87);
  } else {
    m.part(s*56*w,-156,-27,.08,0,s*.08,()=>{
      m.oval(shell,0,0,0,52*w,147,79*w,12,.85);
    });
    if(tech||slim) {
      m.band(rubber,0,-201,0,96*w,31,100*w);
      m.band(trim,0,-213,0,97*w,8,101*w);
    }
    m.line(trim,5,[s*91*w,-66,53*w],[s*87*w,-208,52*w],[s*63*w,-344,41*w]);
  }
  const knee=m.joint('knee'+s,leg,0,-426,0);
  m.oval(rubber,0,0,0,66*w,72,68*w);
  m.loft(heavy?base:rubber,[[-431,40,43],[-344,41,44],[-266,47,49,4],[-148,67,73,12],[-82,66,69,6],[-11,59,56]]
    .map(([y,x,z,a])=>[y,x*w,z*w,a]),14);
  if (heavy) {
    rock(m,shell,0,-11,-34,86,76,72);
    rock(m,shell,0,-151,20,87,111,97);

    m.line(light,5,[s*56,-197,103],[s*25,-153,122],[s*36,-100,109]);
  } else {
    m.oval(shell,0,-18,-55*w,65*w,76,34*w,10,.73);
    m.loft(slim?coal:shell,[[-399,54,57],[-363,53,59],[-288,55,60,3],[-147,74,78,13],[-102,72,81,8]]
      .map(([y,x,z,a])=>[y,x*w,z*w,a]),14,.81);
    m.band(trim,0,-105,9,74*w,19,82*w);
    m.band(tech?light:trim,0,-368,3,55*w,14,60*w);
    m.plate(tech?steel:base,[[0,-138,-79],[46,-163,-62],[18,-318,-57],[0,-367,-60],[-28,-289,-54],[-43,-163,-62]],21);
  }
  buildBoot(m,id,s,knee,{shell,trim,rubber,light,base});
}

// Etek ucu ve kıvrımlar için 3 × 6 noktalı kumaş kafesi. Her köşe dört
// eklemden etkilenir. Çift yüzün normalleri ayrı, geometri her karede aynı.
const rows = 6;
function cape(m,torso,split) {
  const fabric = split ? tint(0x6827af,.81) : tint(0xe28911,.73);
  const seam = split ? tint(0xd6baff,.51) : tint(0xffdc83,.48);
  const joints=[];
  for(let i=0;i<=rows;i++) {
    joints.push([]);
    for (let j=0;j<3;j++) joints[i].push(m.joint('cloth'+i+j,torso,0,0,0));
  }
  if(m.rigOnly)return;
  const cols=m.lite?14:32, count=m.lite?12:24;
  for(const inside of [false,true]) {
    const start=m.xyz.length/3;
    for(let i=0;i<=count;i++) {
      const q=i/count, r=Math.min(rows-1,Math.floor(q*rows)), a=q*rows-r;
      for(let j=0;j<=cols;j++) {
        const u=j/cols*2-1, s=u<0?0:1, b=u+1-s;
        const fold=Math.sin(12*u+.9*q);
        const x=u*(208+q*214);
        const y=605-q*(1388-86*u*u)-27*Math.abs(u)+19*fold*q;
        const z=142+q*315+fold*(17+18*q)-29*u*u;
        const line=j===0||j===cols||i===count||(split && i>count/3 && Math.abs(u)<.12);
        const ao=(inside ? .69:1)*(.83+.17*fold);
        m.vertex(x,y,z,line?seam:fabric,ao,
          [joints[r][s],joints[r+1][s],joints[r][s+1],joints[r+1][s+1]],
          [(1-a)*(1-b),a*(1-b),(1-a)*b,a*b]);
        if(!i||!j||(split && i>count/3 && (j===cols/2||j===cols/2+1))) continue;
        const idx=start+i*(cols+1)+j, top=idx-cols-1;
        if(inside) m.tri.push(top-1,top,idx,top-1,idx,idx-1);
        else m.tri.push(top-1,idx,top,top-1,idx-1,idx);
      }
    }
  }
}

const cache = new Map(),loadedSkins=new Set();
function buildHero(def, lite) {
  const id = def.id, key = id + (lite ? '-low' : '');
  if (cache.has(key)) return cache.get(key);
  const m = new Model(lite), colors = [...palettes[id],tint(def.color,.3,.14,2.8)];
  // Yeni yüzeyin kemik merkezleri de yedek modelle aynı kaynaktan gelir.
  // GLB geldiyse binlerce kullanılmayan köşe ve yüzü üretme.
  if(loadedSkins.has(id)||loadedSkins.has(id+'-low')){
    m.rigOnly=true;
    m.loft=m.oval=m.band=m.bar=m.line=m.plate=()=>{};
  }
  const root=m.joint('root',null,0,0,0);
  const waist=m.joint('waist',root,0,135,0);
  const torso=m.joint('torso',waist,0,-189,0);
  trunk(m,id,...colors);
  const neck=m.joint('neck',torso,0,652,0);
  skinCore(m,root,waist,torso,neck);
  m.joint('head',neck,0,id==='titan'?99:154,id==='titan'?-66:-6);
  head(m,id,...colors);
  for(const s of sides) {
    arm(m,id,torso,s,...colors);
    leg(m,id,root,s,...colors);
  }
  if(id==='pulse') for (const s of sides) {
    m.joint('exhaust'+s,torso,103*s,156,164);
    const plasma=tint(0x38adfc,.32,.05,1.6);
    m.loft(plasma,[[-321,3,3],[-192,23,20],[-71,36,34],[0,45,43]],10,1,
      (x,y,z)=>[x,y,z,y< -80?plasma:colors[3],1+y*.003]);
  }
  // Ekipman tek iskeletin içinde. Kumaş eklemlerini en son oluştur.
  const joints=Object.fromEntries(m.bones.map(({name},i)=>[name,i]));
  const [base,shell,trim,light]=colors;
  for(const side of sides)styles[id].build(m,joints,side,{base,shell,trim,light});
  if(id==='solar'||id==='volta') cape(m,torso,id==='volta');
  const skin=id==='titan'?titanSkin(m.bones,lite):id==='solar'?solarSkin(m.bones,lite):suitSkin(id,m.bones,lite);
  const built = {geometry:skin??m.build(), bones:m.bones};
  cache.set(key,built);
  return built;
}

export async function prepareHero(id,lite=false,bytes){
  const ok=await (id==='solar'?loadSolar(bytes,lite):id==='titan'?loadTitan(bytes,lite):loadSuit(id,bytes,lite));
  if(ok){
    const key=id+(lite?'-low':'');
    if(!loadedSkins.has(key))cache.delete(key);
    loadedSkins.add(key);
    if(!cache.get(id+'-low')?.geometry.name)cache.delete(id+'-low');
  }
  return ok;
}
export const prepareTitan=bytes=>prepareHero('titan',false,bytes);
export const prepareSolar=bytes=>prepareHero('solar',false,bytes);

// Botlar sahneye katılmadan önce hafif modelleri boş karelere yay.
export function prepareFighters(list=HEROES) {
  if(!list.length)return;
  let i=0;
  const idle=globalThis.requestIdleCallback || ((fn)=>setTimeout(fn,40));
  function step() {
    buildHero(list[i++],true);
    if(i<list.length) idle(step);
  }
  idle(step);
}

export function makeHero(id,{lite=false}={}) {
  const def=heroById(id);
  const {geometry,bones}=buildHero(def,lite);
  const mesh=new THREE.SkinnedMesh(geometry,surfaceMaterial());
  const group=new THREE.Group(), rig=[], byName={};
  group.name=def.name;
  group.add(mesh);
  mesh.castShadow=!lite;
  mesh.receiveShadow=!lite;
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),2.3);
  for (const {name,parent,x,y,z} of bones) {
    const bone=new THREE.Bone();
    bone.position.set(x*.001,y*.001,z*.001);
    bone.name=name;
    (rig[parent] || mesh).add(bone);
    byName[name]=bone;
    rig.push(bone);
  }
  const skeleton=new THREE.Skeleton(rig);
  mesh.bind(skeleton);
  const pair = (label) => sides.map(s => byName[label+s]);
  const {root,torso,head}=byName;
  if (id==='titan') root.scale.setScalar(1.17);
  if (id==='vega') root.scale.setScalar(.96);
  const cloth=byName.cloth00 ? rig.slice(-3*(rows+1)) : null;
  return {
    id:def.id, beamColor:def.color, group, mesh, root, torso, head, byName,
    motion:makeMotion(def.id),kit:pair('kit'),body:bindAnatomy({id:def.id,byName}),
    arms:pair('arm'), elbows:pair('elbow'), hands:pair('hand'), legs:pair('leg'), knees:pair('knee'),
    eyes:pair('eye'),lids:pair('lid'), brows:pair('brow'),jaw:byName.jaw,flex:pair('biceps'),
    cloth, jets:id==='pulse'?pair('exhaust'):null, phase:0, drive:0, slip:0, surge:0, brake:0, lastSpeed:0, hand:1, lastPunch:0, tumble:0, torqued:false,
    dispose() {
      group.removeFromParent();
      skeleton.dispose();
      mesh.material.dispose();
    },
  };
}

function flyCape(h,dt,speed,fly) {
  h.phase += dt * (3.25+.107*Math.min(99,speed));
  h.drive += (fly-h.drive)*(1-Math.exp(-dt*5));
  const a=h.phase, k=h.drive;
  const sun=h.solarPose;
  const cape=sun||h.suitPose;
  // Sırt bağlantısı sabit. Etek ucuna doğru dalga ve fren tepkisi gecikir.
  if(cape){
    const tail=cape.tail??=Array.from({length:rows+1},()=>new THREE.Vector3());
    const wind=sun?.weight?sun.light*.23+sun.beat*.66+sun.star*sun.release*.71:0;
    const shock=sun?.cover||0;
    tail[0].set(h.motion.bank-shock*(h.motion.gust||0)*1.82,h.surge-h.brake,
      h.motion.land+.45*h.motion.attack+wind+shock*1.48);
    if(sun){
      // Sönümlü yay zinciri. Uçlar fren anında geri yaylanır. Alt adım
      // sayısını sınırla, sekmeye dönüldüğünde kumaşın enerjisi patlamasın.
      const rates=sun.velocities??=tail.map(()=>new THREE.Vector3());
      tail[0].y-=.69*(sun.gForce||0);
      tail[0].z+=.33*(sun.collision||0);
      const h=Math.min(.08,dt),steps=Math.max(1,Math.ceil(h*145)),step=h/steps;
      const frequency=26+15*k;
      for(let j=0;j<steps;j++)for(let i=rows;i>0;i--){
        const v=rates[i],node=tail[i];
        v.multiplyScalar(Math.exp(-1.63*frequency*step));
        const impulse=frequency**2*step;
        v.addScaledVector(tail[i-1],impulse).addScaledVector(node,-impulse);
        node.addScaledVector(v,step).clampLength(0,2.2);
      }
    }else{
      const rate=1-Math.exp(-dt*(17+16*k));
      for(let i=rows;i>0;i--)tail[i].lerp(tail[i-1],rate);
    }
  }
  for (let i=1;i<=rows;i++) {
    const r=i/rows, swing=Math.sin(a-7*r), twist=Math.cos(a*1.6-11*r);
    for(let j=0;j<3;j++) {
      const u=j-1;
      const bone=h.cloth[i*3+j];
      bone.rotation.y=.06*r*Math.sin(a+u*2-r*6);
      if(cape){
        const v=cape.tail[i],wave=Math.sin(a*1.32-r*8+u*.68);
        bone.position.set(
          r*r*(-.29*v.x+.054*twist+u*(.026+.071*k+.042*h.motion.cast)),
          r*(.028*wave+.045*(1-k)+.035*u-.045*v.y+.1*v.z),
          r*(.078*wave+.15*k+.13*v.z-.032*v.y+.036*u*twist)
        );
        bone.rotation.x=.033*r*wave;
      }else{
        const drift=((- .16+.14*Math.cos(a*.47))*(1-k)-.42*h.slip-.26*h.motion.turn)*r*r;
        const sail=(.18*h.brake-.06*h.surge+.14*h.motion.cast+.18*h.motion.land)*r*r;
        bone.position.set(
          drift + .08*r*twist + (.04+.21*h.motion.cast)*r*u,
          sail+r*(.12*r*(1-k) + .07*swing + .1*u*(1-k) - .035*k),
          (.12*h.brake+.26*h.motion.cast)*r+r*((swing*.14 + twist*.045 + .076*u*Math.cos(a-5*r))*(1-.2*k) + .055*k)
        );
      }
    }
  }
}

// Temasın son bölümünde dirseği ve omzu hedefe yaklaştır. Her dönüş
// üst eklemin uzayında çözülür. Kemik uzunluğu ve bilek şekli korunur.
const fist=new THREE.Vector3(),goal=new THREE.Vector3(),origin=new THREE.Vector3();
const fromJoint=new THREE.Vector3(),toJoint=new THREE.Vector3();
const turnJoint=new THREE.Quaternion(),limitTurn=new THREE.Quaternion();
function alignPunch(h,point,amount){
  if(amount<.12)return;
  const i=h.hand>0?1:0,hand=h.hands[i];
  goal.fromArray(point);
  origin.copy(goal).sub(h.group.position);
  if(origin.lengthSq()>2.4**2||origin.lengthSq()<.1)return;
  goal.addScaledVector(origin.normalize(),-.43);goal.y+=.17;
  for(const joint of [h.elbows[i],h.arms[i]]){
    hand.getWorldPosition(fist);
    joint.getWorldPosition(origin);
    joint.parent.getWorldQuaternion(turnJoint).invert();
    fromJoint.subVectors(fist,origin).normalize().applyQuaternion(turnJoint);
    toJoint.subVectors(goal,origin).normalize().applyQuaternion(turnJoint);
    turnJoint.setFromUnitVectors(fromJoint,toJoint);
    const angle=2*Math.acos(Math.min(1,turnJoint.w));
    limitTurn.identity().slerp(turnJoint,amount*Math.min(1,.56/Math.max(.001,angle)));
    joint.quaternion.premultiply(limitTurn);
  }
}
export function poseHero(dt,speed,blend,t,h,punch=0,state={}) {
  const {id,root,torso,head,arms,elbows,hands,legs,knees}=h;
  const dynamics=h.dynamics??=createDynamics(h);
  dynamics.restore();
  if(id==='titan')root.scale.setScalar(1.17*titanScale(state.rageT));
  if(id==='vega'&&!!state.hidden!==!!h.cloaked){
    h.cloaked=!!state.hidden;
    const mat=h.mesh.material;
    mat.transparent=h.cloaked;mat.opacity=h.cloaked?.18:1;mat.depthWrite=!h.cloaked;
    mat.needsUpdate=true;
  }
  h.drop=state.soleDrop||1;
  h.grounded=!!(state.ground||state.planted);
  const heavy=id==='titan', quick=id==='vega', tech=id==='pulse', fin=id==='vortex', royal=id==='volta';
  // Yatay hızın omuz eksenine izdüşümü, frenleme ve ivme bütün iskelete yayılır.
  const yaw=h.group.rotation.y, vel=state.vel;
  const lateral=vel ? vel[0]*Math.cos(yaw)-vel[2]*Math.sin(yaw) : 0;
  const acc=h.posed ? (speed-h.lastSpeed)/Math.max(dt,.008) : 0;
  h.lastSpeed=speed;
  const response=1-Math.exp(-(heavy?7:11)*dt);
  h.slip+=(Math.max(-1,Math.min(1,lateral/23))-h.slip)*response;
  h.surge+=(clamp(acc/75)-h.surge)*response;
  h.brake+=(clamp(-acc/70)-h.brake)*response;
  const fly=state.ground?0:clamp(blend)*(vel ? clamp(Math.abs(state.tilt||0)/1.18) : 1);
  const hover=1-fly, breath=Math.sin(t*h.motion.style.tempo);
  const block=state.parry>0 ? 1 : 0;
  const riposte=clamp((state.counter||0)*4-1.85);
  if(punch>h.lastPunch+.16 && !state.kick)h.hand*=-1;
  h.lastPunch=punch;
  const hit=clamp(state.hit||0), launched=state.knock>0, stun=clamp((state.stun||0)*4);
  const cast=clamp(state.cast??((state.powerT||0)*3));
  const release=clamp((state.seismic||0)*3);
  const dive=state.pound?1:0;
  const phase=1-clamp(punch);
  const contact=contactTime(id,false)*5;
  const kickTime=clamp((state.kick||0)/.46);
  const elapsed=.46*(1-kickTime);
  const kick=THREE.MathUtils.smoothstep(elapsed,.018,.15)*(1-THREE.MathUtils.smoothstep(elapsed,.15,heavy?.345:.303));
  const coil=Math.sin(kickTime*PI);
  const grip=state.grip>0?1:0;
  const upper=state.strike==='uppercut'?1:0;
  const attack=(kickTime?0:1)*THREE.MathUtils.smoothstep(phase,0,contact)*(1-THREE.MathUtils.smoothstep(phase,contact+.095,1));
  const brace=clamp(state.windup||0);
  const shot=state.hook?1:Math.sin(clamp((state.shotT||0)/.30)*Math.PI*.84);
  const firing=Math.max(shot,tech?clamp(((state.powerT||0)-2.45)*4):cast);
  const strike=Math.max(attack,firing,riposte);
  const k=state.preview || !h.posed ? 1 : 1-Math.exp(-dt*(attack>.2?34:14));
  h.posed=true;
  const rotate=(obj,x,y,z)=>{
    const r=obj.rotation,d=h.motion.channels[obj.name];
    if(d){x+=d[0];y+=d[1];z+=d[2];}
    const pose=h.titanPose||h.solarPose||h.suitPose,target=pose?.joints[obj.name];
    if(target&&pose.weight){
      const mix=pose.weight*(pose.weights?.[obj.name]??1);
      // Temas klipleri zaten yumuşak. İkinci bir filtre, hızlı uzanışı
      // kare hızına göre geciktirir ve dönüşte ikinci bir tepe oluşturur.
      if(mix>.94&&(kickTime||attack>0)){
        r.set(target.x,target.y,target.z);
        return;
      }
      // Euler sarmalında en kısa yayı kullan.
      x+=Math.atan2(Math.sin(target.x-x),Math.cos(target.x-x))*mix;
      y+=Math.atan2(Math.sin(target.y-y),Math.cos(target.y-y))*mix;
      z+=Math.atan2(Math.sin(target.z-z),Math.cos(target.z-z))*mix;
    }
    if((h.solarPose||h.suitPose)&&target&&pose.weight){
      // Kesintisiz uçuşta ve karşı kola geçen yumrukta en kısa dönüş.
      const f=state.preview?1:1-Math.exp(-dt*(phase<1?79:31));
      r.x+=Math.atan2(Math.sin(x-r.x),Math.cos(x-r.x))*f;
      r.y+=Math.atan2(Math.sin(y-r.y),Math.cos(y-r.y))*f;
      r.z+=Math.atan2(Math.sin(z-r.z),Math.cos(z-r.z))*f;
      return;
    }
    const response=target&&pose.weight?Math.max(k,1-Math.exp(-dt*31)):k;
    r.x+=(x-r.x)*response; r.y+=(y-r.y)*response; r.z+=(z-r.z)*response;
  };
  // Darbe açısı sönümlenirken takla en yakın tam dönüşe bağlanır.
  if (launched) {
    h.torqued=true;
    h.tumble += dt*(5.3+Math.min(130,speed)*.043);
  } else if (h.torqued) {
    const wrap = Math.round(h.tumble/(PI*2))*PI*2;
    h.tumble += (wrap-h.tumble)*(1-Math.exp(-dt*14));
    if(Math.abs(h.tumble-wrap)<.005) { h.tumble=0; h.torqued=false; }
  }
  const limp=launched||state.caught?1:Math.max(hit*.68,stun*.61);
  h.motion.update(h,dt,t,state,fly,attack,limp,h.hand,phase,contact,kick);
  dynamics.sample(dt,state,fly,limp);
  if(heavy)sampleTitan(h,state,t,phase,limp,kick,dt);
  if(id==='solar')sampleSolar(h,state,t,phase,limp,kick,dt,fly,speed);
  if(!heavy&&id!=='solar')sampleSuit(h,state,t,phase,limp,kick,contact,speed,fly,dt);
  root.position.y=(heavy ? .124:-.02)+breath*.033*hover+.047*attack+h.motion.offset;
  for(const joint of h.kit)rotate(joint,0,0,0);
  if(h.byName.rotor)h.byName.rotor.rotation.y+=dt*h.motion.shot*22;
  root.rotation.x=h.tumble+.06*grip;
  root.rotation.y=.18*coil;
  root.position.y-=kick*.044;
  if(h.solarPose&&state.ground&&!h.solarPose.action)root.position.y-=.115*h.motion.land;
  if(h.jaw){
    const blink=state.preview && !dt?0:Math.pow(Math.max(0,Math.cos(t*1.69+.5*Math.sin(t*1.3))),220);
    const tense=clamp(attack+kick+.67*cast+.5*grip+hit);
    h.jaw.position.y=-.055-.008*tense-.0017*(1+breath);
    for(let i=0;i<2;i++){
      const close=Math.max(blink,hit*.87,stun*.6);
      h.eyes[i].position.x=.032*sides[i]+.0024*h.motion.turn+.00065*Math.sin(t*2.7)*hover;
      h.eyes[i].visible=close<.69;
      h.lids[i].position.y=.006-close*.004;
      h.lids[i].scale.y=1+close*3.1;
      h.brows[i].rotation.z=sides[i]*(.22*tense+.035*breath);
      h.brows[i].position.y=.016-.003*tense+.002*stun;
    }
  }
  root.rotation.z=limp*.32-.19*h.slip*(1-limp);
  const crouch=(h.brake*.5+block*.46)*(1-limp);
  root.position.y-=.08*crouch;
  const twist=h.hand*attack*.65-brace*.52+.18*h.slip-.9*coil;
  rotate(torso,(heavy?-.23:quick?-.18:-.055)*hover+hit*.24-.16*attack-.25*stun+.21*release+.24*crouch-.14*h.surge,
    (quick?-.35:-.14)*hover+twist,-.16*attack*h.hand-.055*breath*hover+.11*h.slip);
  rotate(head,(heavy ? .23:.07)*hover+1.02*fly+.25*hit-.36*stun,
    -twist+.12*hover+(state.preview ? .23:.11*Math.sin(t*.87))*hover,-.12*hit);
  for(let i=0;i<2;i++) {
    const s=sides[i], right=i===1;
    const leading=right && !tech && !fin;
    let shoulder=hover*((quick ? .05:heavy ? .12:-.02)+.065*s*breath)+(leading?2.99:-.23)*fly;
    let bend=(quick ? .91:heavy ? .63:.38)*hover+.1*fly;
    let lift=(heavy ? .36:tech ? .34:.21)*hover+.1*fly;
    let wrist=0;
    const reach=Math.max(s===h.hand?attack:0,(right||tech||heavy)?firing:0,riposte);
    if (reach>0) {
      shoulder+=(PI/2+1.43*fly-shoulder)*reach;
      bend*=1-reach;
      lift*=1-reach;
    }
    if(right) {
      shoulder-=.78*brace;
      bend+=.92*brace;
      if(royal) wrist=1.04*hover*(1-strike)-1.43*strike;
    }
    if(s!==h.hand) {
      shoulder-=.37*attack;
      bend+=.76*attack;
    }
    // Alan saldırısında kolları dışa aç. Dalışta iki yumruğu birlikte uzat.
    if(release>0) {
      shoulder+=(.3-shoulder)*release;
      bend*=1-.76*release;
      lift+=(1.46-lift)*release;
    }
    if(dive) { shoulder=3.05; bend=.06; lift=-.18; }
    if(state.held) { shoulder=2.83; bend=.21; lift=.17; }
    if (!state.held && !dive && !release) {
      lift+=.36*crouch+.23*Math.max(0,s*h.slip)*(1-strike);
      if(block){ shoulder=.89+fly*1.25; bend=1.46; lift=.06; }
    }
    if(kickTime){
      shoulder+=coil*(right?-.85:1.24); bend+=.66*coil; lift+=.35*coil;
    }
    if(upper && s===h.hand){shoulder+=.76*attack;bend+=.45*attack;}
    if(grip){shoulder=1.54;lift=.06;bend=.19;}
    if(state.caught){shoulder=1.26+.12*s;lift=.55;bend=.88;}
    if(h.flex[i]){
      const tension=clamp(.48*bend+.28*attack+.68*grip+.12*brace);
      h.flex[i].scale.set(1+.13*tension,1-.11*tension,1+.24*tension);
    }
    if (launched) { shoulder=.6+.69*s; bend=.5+.2*s; lift=1.17; }
    rotate(arms[i],shoulder,0,s*(lift+limp*.23));
    rotate(elbows[i],bend,s*block*.64,-s*(.08+block*.34));
    rotate(hands[i],wrist,0,0);
    const lead=!right;
    const knee=(lead?(quick ? .83:.32):-.1)*hover+.022*fly+.047*breath*hover*s;
    const chamber=lead ? .77*coil+1.08*kick+.98*fly*kick:-.71*coil;
    rotate(legs[i],chamber+knee+.28*attack*h.hand*s+.55*crouch-.12*h.surge+limp*(lead ? .88:.25),-.085*s,s*((heavy ? .22:.11)*hover+.095*limp));
    rotate(knees[i],(lead?-.95*coil+1.34*kick:-.69*coil)-(lead?(quick?1.28:.54):.13)*hover-.083*fly-.66*limp-.7*crouch,0,0);
  }
  // Baş ve bilekler göğüsten kısa bir gecikmeyle savrulur. Kanaldaki
  // hız, yön değiştirirken önce boyun ve köprücük kemiğine yansır.
  const {sx,sz,vx,vz}=h.motion;
  const balance=state.knock?.45:1;
  root.position.x=balance*.14*sx+.071*coil;
  root.position.z=balance*.12*sz-(heavy?.17:.10)*kick;
  torso.rotation.z-=sx*k;
  torso.rotation.x+=sz*k;
  head.rotation.z+=k*(sx*.48+vx*.028);
  head.rotation.x-=k*(sz*.35+vz*.032);
  for(let i=0;i<2;i++){
    elbows[i].rotation.x+=k*(Math.abs(sx)*.58-.32*sz);
    hands[i].rotation.z+=k*(sx*.3-vx*.027);
  }
  bodyPose(h,state,dt,k,fly,limp,kick);
  if(h.suitPose)followSkill(h,state,dt);
  dynamics.apply(state,t);
  if(state.strikePoint&&!kick&&!limp)alignPunch(h,state.strikePoint,attack);
  const fx=h.mesh.material.userData;
  fx.wear.value=state.maxHp?clamp(1-state.hp/state.maxHp):0;
  fx.glow.value=(h.solarPose?.light||0)*2.4+1.6*shot+.9+.18*breath+1.7*brace+1.6*cast+1.2*attack+kick;
  const em=h.mesh.material.emissive;
  em.setHex(h.beamColor).multiplyScalar(cast*.086+brace*.17+block*.26+riposte*.44);
  if(h.solarPose){
    const {star,beat,voice,light}=h.solarPose;
    fx.glow.value+=1.5*star+.74*voice+beat;
    em.r+=.029*light+.042*star;em.g+=.021*star+.028*beat;em.b+=.04*beat;
  }
  if(state.rageT||state.flight||state.domain){
    fx.glow.value+=1.4+.35*Math.sin(t*8);
    if(state.rageT)em.r+=.08;else em.g+=.054;
  }
  if(tech&&state.powerT>0){
    const strong=state.powerT>2.55;
    em.g+=strong?.21:.034;em.b+=strong?.18:.026;
    fx.glow.value+=strong?1.2:.23;
  }
  if (hit) { em.r+=hit*.58; em.g+=hit*.055; em.b+=hit*.03; }
  if(h.jets) for(let i=0;i<2;i++) {
    h.jets[i].scale.y=(.34+.93*fly+.31*cast+(state.thrust?1.6:0))*(1+.13*Math.sin(t*42+i));
  }
  if(h.cloth) flyCape(h,dt,speed,fly);
}

// Göz, eldiven veya asa çıkışını dünya uzayına taşı.
export function beamOrigin(h,bi,out) {
  const s=bi?1:-1;
  if(h.id==='solar'&&h.mesh.geometry.name)return h.head.localToWorld(out.set(s*.033,.002,-.122));
  if(h.id==='pulse') return h.hands[bi].localToWorld(out.set(0,-.082,0));
  if(h.id==='vega') return h.elbows[1].localToWorld(out.set(.057,-.27,s*.012));
  if(h.id==='volta') return h.hands[1].localToWorld(out.set(s*.067,-.025,-.41));
  return h.head.localToWorld(out.set(s*.032,.004,h.id==='titan'?-.14:-.11));
}

// Dronun pervaneleri ve silahları da tek bir iskeletle döner.
const droneTypes = [
  { name:'Keşif', color:0xff4825, paint:tint(0xc44528,.48,.24) },
  { name:'Taarruz', color:0xffad2f, paint:tint(0xb57428,.42,.36) },
  { name:'Keskin nişancı', color:0xd475ff, paint:tint(0x623999,.35,.38) },
];
const aircraft = [];
function hull(m,kind) {
  const {color,paint}=droneTypes[kind], light=tint(color,.26,.13,3.3);
  const root=m.joint('hull',null,0,0,0);
  const heavy=kind===1, sniper=kind===2;
  const r=heavy?570:sniper?255:338;
  m.loft(coal,[[-r*.7,r*.56,436],[-r*.41,r*.86,654],[-45,r,710],
    [104,r*.96,618],[r*.54,r*.64,485]],12,.46);
  m.loft(paint,[[84,r,538,46],[143,r*.9,515,30],[r*.65,r*.45,431,115]],10,.6);
  m.oval(rubber,0,0,-610,r*.77,r*.53,197,12,.7);
  m.part(0,-3,-726,PI/2,0,0,()=>{
    m.band(steel,0,0,0,r*.46,166,r*.46,12);
    m.band(dark,0,-93,0,r*.4,79,r*.4,12);
    m.band(light,0,-137,0,r*.3,26,r*.3,12);
    m.oval(tint(0xffe6c9,.12,.04,3),0,-145,0,r*.155,23,r*.155);
  });
  for(const s of sides) {
    m.line(steel,17,[s*r*.52,88,275],[s*r*.72,357,612],[s*r*.72,469,635]);
    m.oval(light,s*r*.72,469,635,29,29,29,8);
    m.part(s*r*.84,-84,-247,.14,0,0,()=>{
      m.band(rubber,0,0,0,61,128,274,8,.44);
      for(let i=0;i<3;i++) m.band(i===0?light:steel,0,0,-163+i*106,72,92,21,8,.5);
    });
    if(sniper) {
      m.joint('wing'+s,root,s*148,0,0);
      m.part(0,0,0,PI/2,0,0,()=>{
        m.plate(coal,mirror(s,[[0,-425,-58],[1570,512,-138],[1770,874,-392],[909,481,-109],[0,384,-41]]),103);
        m.plate(paint,mirror(s,[[98,-312,-64],[1491,508,-148],[817,257,-112],[324,112,-72]]),116);
        m.plate(light,mirror(s,[[624,-48,-116],[1551,487,-153],[1607,590,-207]]),56);
        m.plate(steel,mirror(s,[[148,103,-61],[705,412,-53],[839,981,-235],[122,412,-91]]),61);
      });
      m.at(root);
      m.bar(coal,[s*92,-217,-415],[s*92,-217,-1356],87,10);
      m.bar(light,[s*92,-217,-571],[s*92,-217,-1316],94,10);
      for(const z of [-1342,-947,-666]) m.bar(steel,[s*92,-217,z],[s*92,-217,z-68],115,8);
      continue;
    }
    if(heavy) {
      m.part(s*653,-68,-70,0,0,.08*s,()=>{
        m.band(rubber,0,0,0,209,453,640,10,.42);
        m.band(steel,0,96,0,224,238,531,10,.41);
        for(let j=0;j<3;j++) m.band(paint,0,153,-264+127*j,229,134,25,8,.3);
      });
      m.joint('gun'+s,root,s*658,-107,-693);
      m.part(0,0,0,PI/2,0,0,()=>{
        m.band(coal,0,-149,0,173,313,173);
        for(let j=0;j<5;j++) {
          const a=j*2*PI/5;
          m.band(steel,Math.cos(a)*102,-390,Math.sin(a)*102,42,334,42,8);
          m.band(light,Math.cos(a)*102,-551,Math.sin(a)*102,31,36,31,8);
        }
      });
      m.at(root);
    }
    for(const a of sides) {
      const x=(heavy?1118:824)*s, z=(heavy?451:530)*a, y=a*105;
      const radius=heavy?395:344;
      m.bar(coal,[0,0,0],[x,y,z],88,8);
      m.bar(steel,[s*r,-22,a*340],[x,y,z],45,8);
      m.part(x,y,z,0,0,0,()=>{
        // İçi boş pervane muhafazası
        const ring = [[radius-65,-49],[radius,-41],[radius,42],[radius-36,65],[radius-65,41]];
        const n=18, start=m.xyz.length/3;
        for(let j=0;j<ring.length;j++) {
          const [rr,dy]=ring[j];
          for(let i=0;i<n;i++) {
            m.vertex(rr*Math.sin(i*2*PI/n),dy,rr*Math.cos(i*2*PI/n),j===3?paint:coal);
            const from=start+j*n, to=start+(j+1)%ring.length*n, k=(i+1)%n;
            m.tri.push(from+i,from+k,to+k,from+i,to+k,to+i);
          }
        }
        m.band(steel,0,0,0,75,168,75,10);
        m.band(light,0,-86,0,63,23,63,10);
      });
      m.joint('rotor'+s+a,root,x,y+24,z);
      for(let j=0;j<3;j++) {
        m.part(0,0,0,PI/2,0,2*PI*j/3,()=>
          m.plate(steel,[[20,-34,-7],[radius-86,-17,-24],[radius-85,23,8],[34,18,6]],16));
      }
      m.at(root);
    }
  }
  return {geometry:m.build(),bones:m.bones};
}

export function makeDroneModel(kind) {
  const {geometry,bones}=aircraft[kind] ||= hull(new Model(true),kind);
  const drone=new THREE.SkinnedMesh(geometry,surfaceMaterial());
  const rig=[];
  for (const {name,parent,x,y,z} of bones) {
    const b=new THREE.Bone();
    b.name=name;
    b.position.set(x*.001,y*.001,z*.001);
    (rig[parent] || drone).add(b);
    rig.push(b);
  }
  drone.bind(new THREE.Skeleton(rig));
  drone.boundingSphere=new THREE.Sphere(new THREE.Vector3(),2.4);
  drone.castShadow=true;
  drone.visible=false;
  drone.name=droneTypes[kind].name;
  const base=rig[0];
  base.rotation.y=PI;
  let phase=0;
  drone.userData.animate=(dt,roll) => {
    phase+=dt;
    base.rotation.z += (roll-base.rotation.z)*(1-Math.exp(-dt*6));
    base.rotation.x = .045*Math.cos(phase*3);
    for(let j=1;j<rig.length;j++) {
      const bone=rig[j];
      if(bone.name.startsWith('rotor')) bone.rotation.y+=dt*Math.sign(bone.position.x*bone.position.z)*39;
      else if(bone.name.startsWith('gun')) bone.rotation.z+=dt*5;
      else bone.rotation.z=Math.sign(bone.position.x)*(.13+.18*Math.sin(phase*2.6));
    }
  };
  return drone;
}
