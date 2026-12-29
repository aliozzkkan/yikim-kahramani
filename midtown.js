import {sections} from './city-lod.js?v=172';
import {parallax,masonryFinish,relief,roadSkin} from './city-surface.js?v=169';
import {roomShader,shopAtlas,equipmentShader} from './architecture.js?v=166';
// Şehir ışığı, cepheler ve Manhattan'ın uzak silueti. Yalnızca çizim verileri üretir.
import { resource } from './resources.js';
import { mapFromUrl } from './terrain.js?v=8';
import * as THREE from './vendor/three.module.min.js';
import {addCityLayer} from './city-visibility.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const url=new URL(location.href);
const rangeOnly=(url.protocol==='file:'?new URLSearchParams(url.hash.slice(1)):url.searchParams).get('mod')==='antrenman';
const loader = new THREE.TextureLoader();
function texture(file) {
  if(rangeOnly&&file!=='midtown-sky.jpg')return new THREE.Texture();
  const t = loader.load(resource('assets/' + file).href);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const sky = texture('midtown-sky.jpg');
export { sky as skyTexture };
sky.wrapS = THREE.MirroredRepeatWrapping;
const atlas = texture('midtown-facades.jpg');
atlas.anisotropy = 2;
const roofs = texture('midtown-roofs.jpg');
const roofGLSL = `
  uniform sampler2D roofs;
  vec3 roof(vec2 uv, float id) {
    vec2 offset = vec2(mod(id,2.),floor(id*.5))*.5;
    return texture2D(roofs,offset+.006+uv*.488).rgb;
  }`;
const roofID = 'floor(4.*fract(dot(instanceMatrix[3].xz,vec2(.2317,.4132))))';


// Uzak ışık için gökdelenlerin basit geometrisini güneş doğrultusunda
// zemine izdüşürürüz. Kırmızı kanalda o ışın üzerindeki en yüksek nokta var.
// Enkaz bu geçişe girmez. Yakın gölgeler normal Three.js gölge haritasından gelir.
const casters = new THREE.Scene();
const sunCamera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const slope = new THREE.Vector2();
const distantShadow = new THREE.WebGLRenderTarget(2048,2048,{
  format:THREE.RedFormat, type:THREE.UnsignedByteType, generateMipmaps:false
});
const heightMaterial = new THREE.ShaderMaterial({
  uniforms: { slope:{value:slope} },
  vertexShader:`
    uniform vec2 slope;
    varying float height;
    void main(){
      vec3 p = (instanceMatrix*vec4(position,1.)).xyz;
      height = p.y/520.;
      gl_Position = vec4((p.xz - p.y*slope)/2940., 1.-2.*height, 1.);
    }`,
  fragmentShader:`
    varying float height;
    void main(){ gl_FragColor = vec4(height,0.,0.,1.); }`
});
let dirty=true,refreshAfter=0,pendingProbe,reflectors,probeChanged=false,probeAfter=0;
function castDistrict(mesh, independent = false) {
  const proxy = new THREE.InstancedMesh(mesh.geometry, heightMaterial, mesh.count);
  if (independent) proxy.instanceMatrix.copy(mesh.instanceMatrix);
  else proxy.instanceMatrix = mesh.instanceMatrix;
  proxy.frustumCulled = false;
  casters.add(proxy);
  dirty = true;
  return proxy;
}

export function refreshLight(renderer,sun,time,canRefresh=false,player) {
  wind.value = time*.00019;
  // Yavaş bağlantıda da ilk yansımayı cephe dokusu hazır olunca al.
  if (pendingProbe && atlas.image) {
    reflectors=pendingProbe;
    captureCity(renderer,pendingProbe);
    pendingProbe=null;
    probeAfter=time+4500;
  } else if(canRefresh && reflectors && probeChanged && time>=probeAfter) {
    // Hasarlı yapıların kutuları gölge listesinden çıkarıldı. Sadece boş
    // kare bütçesi olduğunda, aynı veriden güncel şehir yansımasını al.
    captureCity(renderer,reflectors,player);
    probeChanged=false;
    probeAfter=time+6000;
  }
  if (!dirty || time < refreshAfter) return;
  slope.set(sun.x/sun.y,sun.z/sun.y);
  const dest = renderer.getRenderTarget();
  renderer.setRenderTarget(distantShadow);
  renderer.render(casters,sunCamera);
  renderer.setRenderTarget(dest);
  dirty = false;
  refreshAfter = time + 450;
}

// Sabit gölgeyi, hareketli gölge alanının dışında kademeli olarak uygula.
export function shade(mat, coast = false) {
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '|city-shadow' + coast;
  mat.onBeforeCompile = (sh,render) => {
    compile.call(mat,sh,render);
    if (coast) {
      sh.uniforms.shore = {value:chart};
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D shore;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 coast = texture2D(shore,cityPt.xz*vec2(1.,-1.)/18432.+.5).rgb;
          if (coast.b-coast.r > .06) discard;`);
    }
    sh.uniforms.cityDepth = {value:distantShadow.texture};
    sh.uniforms.slope = {value:slope};
    sh.vertexShader = sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 cityPt;')
      .replace('#include <project_vertex>',`#include <project_vertex>
        cityPt = cameraPosition + mvPosition.xyz*mat3(viewMatrix);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 cityPt;
        uniform sampler2D cityDepth;
        uniform vec2 slope;`)
      .replace('#include <opaque_fragment>',`
        vec2 coord = (cityPt.xz-cityPt.y*slope)/5880.+.5;
        float gap = texture2D(cityDepth,coord).r*520. - cityPt.y;
        float cover = smoothstep(2.,6.,gap) * mix(.48,1.,smoothstep(54.,121.,length(cityPt-cameraPosition)));
        cover *= 1.-smoothstep(.42,.5,max(abs(coord.x-.5),abs(coord.y-.5)));
        outgoingLight *= mix(vec3(1.),vec3(.36,.46,.66),cover);
        #include <opaque_fragment>`);
  };
  return mat;
}

// Sınırın ötesindeki yüzey, gökyüzü ile aynı çizimde ve ışının zeminle
// kesiştiği konumda örneklenir. Kameranın kesme düzlemi burada boşluk açamaz.
const cityId = mapFromUrl(location.href);
const isNY = cityId==='manhattan';
const localWalls = isNY ? null : texture(cityId==='istanbul' ? 'art/istanbul.webp' : 'art/hollywood.webp');
if (localWalls) localWalls.anisotropy = 2;
const chart = isNY ? texture('nyc-shore.jpg') : new THREE.Texture();
chart.wrapS = chart.wrapT = THREE.MirroredRepeatWrapping;
const districtData = isNY && fetch(resource('assets/nyc-blocks.bin'))
  .then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
const haze = new THREE.Color(0xaac3e0);
const range = new THREE.Vector2();

const wind = {value:0};
const dusk = {value:0}, direction={value:new THREE.Vector3()};
export const night={value:0}, storm={value:0}, wet={value:0}, flash={value:0}, clock={value:0};
export function setSky(state,sun,fog,light,time) {
  if(direction.value.distanceToSquared(sun)>.00015){dirty=true;direction.value.copy(sun);}
  haze.copy(fog);
  night.value=state.night;dusk.value=state.dusk;storm.value=state.rain;wet.value=state.wet;
  flash.value=light;clock.value=time;
}
export function afternoon(sun, toon, waterfront=true, sunset=false) {
  dusk.value=sunset?1:0;
  direction.value.copy(sun);
  if (toon) haze.set(0xf3e3c6);
  else if(!waterfront)haze.set(cityId==='istanbul' ? 0xc5cfd6 : 0xd8c7ab);
  if(sunset) haze.set(0xc5928c);
  // İki farklı ölçekte aynı küçük gürültü dokusunu kaydırarak rüzgâr izi ver.
  const noise = new Uint8Array(128*128);
  for(let i=0;i<noise.length;i++) noise[i] = Math.random()*256;
  const waves = new THREE.DataTexture(noise,128,128,THREE.RedFormat);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.magFilter = THREE.LinearFilter;
  waves.generateMipmaps = true;
  waves.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    defines: toon ? { STYLED:1 } : waterfront ? {} : {INLAND:1},
    uniforms: { wind, dusk, night, storm, flash, clock, waves:{value:waves}, clouds: { value: sky }, sun: { value: sun }, chart: { value: chart },
      mist: { value: haze }, limits: { value: range } },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D clouds, chart, waves;
      uniform float wind, dusk, night, storm, flash, clock;
      uniform vec3 sun, mist;
      uniform vec2 limits;
      void main() {
        vec3 d = normalize(ray);
        float u = atan(d.x, d.z)/3.14159265+.4;
        // Boylam dikişinde mip düzeyi birden değişmesin.
        u = 1.-abs(1.-mod(u,2.));
        float s = max(0.,dot(sun,d));
        vec3 c;
        if (d.y >= 0.) {
          #ifdef STYLED
          c = mix(mist,vec3(.159,.347,.687),pow(smoothstep(0.,.75,d.y),.7));
          float band = sin(d.x*9.+d.z*4.)*.5+.5;
          c = mix(c,vec3(1.,.97,.92),smoothstep(.08,.16,d.y)*(1.-smoothstep(.16,.3,d.y))*smoothstep(.75,.95,band)*.35);
          c += vec3(1.,.86,.6)*(.35*pow(s,24.)+1.2*pow(s,900.));
          #else
          float scroll=clock*.00083;
          c = texture2D(clouds, vec2(u+scroll, d.y*.95)).rgb;
          float cloudLuma=dot(c,vec3(.21,.72,.07));
          c = mix(c,vec3(.035,.125,.39),smoothstep(.68,1.,d.y));
          vec3 day=c;
          if(dusk>.001){
            // Bulut parlaklığını koru, ufka yakın ışığı daha sıcak dağıt.
            float luminance=dot(c,vec3(.23,.66,.11));
            float rim=pow(s,6.);
            vec3 zenith=mix(vec3(.062,.093,.225),vec3(.016,.038,.135),smoothstep(.18,.75,d.y));
            vec3 sunset=mix(vec3(.62,.245,.167),vec3(1.32,.44,.108),rim);
            float horizon=exp(-d.y*4.8);
            c=mix(zenith,sunset,horizon);
            c+=vec3(1.,.51,.31)*smoothstep(.22,.88,luminance)*(.22+.65*rim);
            c+=vec3(1.,.41,.08)*(.53*pow(s,28.)+1.7*pow(s,660.));
          }
          c=mix(day,c,dusk);
          c = mix(mist,c,smoothstep(0.,.13,d.y));
          c += smoothstep(0.,.085,d.y)*vec3(1.,.7,.42)*(.38*pow(s,10.)+1.12*pow(s,290.)+3.*smoothstep(.99990,.99996,s));
          if(night>.001){
            vec3 skyNight=mix(mist,vec3(.004,.009,.033),smoothstep(0.,.46,d.y));
            skyNight+=vec3(.045,.072,.14)*cloudLuma*smoothstep(.01,.28,d.y);
            vec2 grid=vec2(u*1405.,d.y*430.);
            vec2 id=floor(grid);
            float chance=fract(sin(dot(id,vec2(33.131,89.007)))*2357.38);
            float star=1.-smoothstep(.06,.37,length(fract(grid)-.5));
            skyNight+=step(.986,chance)*star*vec3(.81,.87,1.)*smoothstep(.13,.54,d.y);
            float moon=smoothstep(.9994,.99967,s);
            vec2 craterUV=vec2(dot(d,vec3(sun.z,0.,-sun.x)),d.y-sun.y);
            float crater=texture2D(waves,craterUV*1.7).r;
            skyNight+=vec3(.41,.65,.94)*(.26*pow(s,67.)+.45*pow(s,980.));
            skyNight+=vec3(.92,.95,1.)*moon*(.75+crater*.34);
            c=mix(c,skyNight,night);
          }
          if(storm>.005){
            vec2 flow=vec2(u*1.52+scroll*1.54,d.y*.72);
            float swirl=.63*texture2D(waves,flow*.034).r+.28*texture2D(waves,flow*.083).r+.09*texture2D(waves,flow*.17).r;
            float cell=smoothstep(.13,.96,cloudLuma*.52+.66*swirl);
            vec3 stormCloud=mix(vec3(.026,.039,.068),vec3(.31,.39,.54),cell)*(1.-night*.68);
            c=mix(c,mix(mist,stormCloud,smoothstep(.01,.28,d.y)),storm*.85);
            c+=vec3(.54,.71,1.)*flash*cell;
          }
          #endif
        } else {
          #ifdef INLAND
            c=mist;
          #else
          float distanceToGround = max(cameraPosition.y,.1)/max(.00001,-d.y);
          vec2 p = cameraPosition.xz + d.xz * distanceToGround;
          float edge = max(abs(p.x),abs(p.y));
          // Dünya dokusunun ötesindeki ışınlar son iki kilometrede ufka yaklaşır.
          if(edge>7100.) p *= (9100.-2000.*exp((7100.-edge)/2000.))/edge;
          vec2 coord = p*vec2(1.,-1.)/18432. + .5;
          vec3 land = texture2D(chart,coord).rgb;
          float water = smoothstep(.018,.076,land.b-land.r);
          float chop = texture2D(waves,p*vec2(.00088,.0033)+vec2(0.,wind*.03)).r-.5;
          float swell = texture2D(waves,p*vec2(.000104,.00026)+vec2(wind*.006,0.)).r-.5;
          float rough = chop*.092+swell*.046;
          vec3 reflected = texture2D(clouds,vec2(u+rough*.32,.031-d.y*.68+rough)).rgb;
          float glint = clamp(dot(d*vec3(1.,-1.,1.),sun)+rough*.5,0.,1.);
          vec3 river = vec3(.012,.054,.072)*(1.+chop*.46+swell*.33);
          river += reflected*(.046+.27*pow(1.+d.y,4.));
          river += vec3(1.,.67,.34)*(pow(glint,65.)*.27+pow(glint,440.)*1.24);
          c = mix(land*vec3(.68,.74,.87),river,water)*(1.-night*.77);
          float depth = -dot(d,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])) * distanceToGround;
          float fog = max(smoothstep(limits.x,limits.y,depth),smoothstep(7300.,13800.,edge));
          // Three.js sisi ekran renklerinde karıştırır, zemini de aynı aralıkta tut.
          c = pow(mix(sqrt(max(c,vec3(0.))),sqrt(mist),fog),vec3(2.));
          #endif
        }
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

// Görüş mesafesi yalnızca çizimi etkiler. Fizik ve ayrıntılı bina yarıçapı sabit.
export function atmosphere(camera, fog, quality, view) {
  const h = Math.max(0,camera.position.y);
  const span = [3600,3040,2460,1980][quality] * view;
  const reach = span + Math.min(h,1800)*3.0 + Math.max(0,h-1800)*1.97;
  fog.near = range.x = 110 + .47*h;
  fog.far = range.y = reach;
  fog.color.copy(haze);
  camera.far=reach+80;
}

// Sadece manzara için, bölge başına tek geometri ve tek çağrı.
// Sabit 8 baytlık kayıtta x,z (int16), genişlik, derinlik, yarı yükseklik ve renk.
export async function districts(scene,zone) {
  const data = await districtData;
  if (!data) return;
  const table = new DataView(data), groups = new Map();
  for (let i=0;i<data.byteLength;i+=8) {
    const x = table.getInt16(i,true), z = table.getInt16(i+2,true);
    // Oynanabilir alandaki yapıları artık fizik ve hasar katmanı çiziyor.
    if(zone && x>=zone.minX-34 && x<=zone.maxX+34 && z>=zone.minZ-34 && z<=zone.maxZ+34)continue;
    const id = Math.floor(x/1800)*32+Math.floor(z/1800);
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(i);
  }
  const geo = new THREE.BoxGeometry().translate(0,.5,0);
  const m = new THREE.Matrix4();
  const palette = [0xcebfb1,0xb99d97,0xc9c6c1,0xd4bdba,0xe4e1d7,0xb5bac4,0xcfb9af,0x95a4b7].map(n=>new THREE.Color(n));
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = sh => {
    sh.uniforms.mapCity = {value:atlas};
    sh.uniforms.roofs = {value:roofs};
    const vary = 'varying vec3 vFlat; varying float vKind;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n'+vary)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float h = instanceMatrix[1].y;
        vKind = ${roofID};
        vFlat = vec3(normal.y>.5 ? uv : uv*vec2(abs(normal.x)>.5?instanceMatrix[2].z:instanceMatrix[0].x,h),normal.y);
        if(normal.y<.5 && h>103.) vKind=4.;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n'+vary+roofGLSL+' uniform sampler2D mapCity;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(vFlat.z>.5) {
          diffuseColor.rgb = roof(vFlat.xy,vKind)*.83;
        } else {
          vec2 uv = vFlat.xy/vec2(17.,12.8);
          vec2 origin = vec2(vKind<1.5 ? .505 : .005,.575);
          if(vKind>3.5) { origin=vec2(.006,.103); uv.x*=1.65; }
          vec3 wall = textureGrad(mapCity,origin+fract(uv)*vec2(.49,.39),dFdx(uv)*.44,dFdy(uv)*.44).rgb;
          diffuseColor.rgb *= (.022+wall*1.3)*mix(.56,1.,smoothstep(0.,47.,vFlat.y));
        }`);
  };
  shade(mat);
  for (const indices of groups.values()) {
    const mesh = new THREE.InstancedMesh(geo,mat,indices.length);
    indices.forEach((i,n) => {
      const y = table.getUint8(i+6)*2;
      const w = table.getUint8(i+4), d = table.getUint8(i+5);
      mesh.setMatrixAt(n,m.makeScale(w,y,d).setPosition(table.getInt16(i,true),0,table.getInt16(i+2,true)));
      mesh.setColorAt(n,palette[y>105 ? 7 : table.getUint8(i+7)%7]);
    });
    mesh.computeBoundingSphere();
    if (Math.hypot(mesh.boundingSphere.center.x,mesh.boundingSphere.center.z)<4600) castDistrict(mesh);
    scene.add(mesh);
  }
}

// Şehrin altı yönden çekilen çevre görüntüsü. Her pencerede bakış
// yönüne göre aynı küpün farklı bir noktası okunur. Kare başına ek kamera yok.
const reflections = new THREE.WebGLCubeRenderTarget(256,{
  generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter
});
function captureCity(renderer, mesh, player) {
  const scene = new THREE.Scene();
  const probe = new THREE.CubeCamera(.5,1450,reflections);
  if(player)probe.position.set(player.x,Math.max(16,player.y+9),player.z);
  else probe.position.set(-25,54,33);
  const mat = new THREE.MeshBasicMaterial();
  mat.onBeforeCompile = sh => {
    sh.uniforms.walls = {value:atlas};
    const vary = 'varying vec2 bay;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n'+vary)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        bay = uv * vec2(abs(normal.x)>.5?instanceMatrix[2].z:instanceMatrix[0].x,instanceMatrix[1].y)/vec2(16.,12.8);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n'+vary+' uniform sampler2D walls;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb *= .024 + textureGrad(walls,vec2(.006,.575)+fract(bay)*.41,dFdx(bay)*.41,dFdy(bay)*.41).rgb;`);
  };
  const previous = mesh.material, parent = mesh.parent;
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor(0,0);
  mesh.material = mat;
  scene.add(mesh);
  probe.update(renderer,scene);
  parent.add(mesh);
  mesh.material = previous;
  renderer.setClearColor(clear,alpha);
  mat.dispose();
}

// Dört cephe kesiti. Pencere dizisinin kesilmediği satırlar seçilir.
// textureGrad, tekrar sınırlarında yanlış mip seviyesi seçilip çizgi oluşmasını önler.
const facadeGLSL = `
  uniform float dusk;
  uniform vec3 lightDir;
  uniform sampler2D atlas, clouds;
  uniform samplerCube skylineEnv;
  vec3 facade(vec2 p, float kind, vec3 sight, float height) {
    vec4 tile = vec4(.005,.575,.492,.420);
    vec2 period = vec2(16.,12.8);
    if (kind > 2.5) tile = vec4(.504,.130,.493,.375);
    else if (kind > 1.5) {
      tile = vec4(.002,.106,.183,.385);
      period = vec2(6.,12.8);
    } else if (kind > .5) tile = vec4(.505,.570,.492,.426);
    vec2 q = p / period;
    vec3 base = textureGrad(atlas, tile.xy + fract(q)*tile.zw, dFdx(q)*tile.zw, dFdy(q)*tile.zw).rgb;
    if (kind > 1.5 && kind < 2.5) {
      vec3 face = normalize(cross(dFdx(sight),dFdy(sight)));
      vec3 ray = normalize(sight);
      vec3 r = reflect(ray,face);
      float fresnel = pow(1.-min(abs(dot(ray,face)),1.),3.);
      vec3 cloud = texture2D(clouds,vec2(atan(r.x,r.z)/3.14159265+.4,clamp(r.y*.87,.012,.94))).rgb;
      vec4 city = textureCube(skylineEnv,r+vec3(0.,(height-54.)*.004,0.));
      vec3 reflection = cloud*(1.-city.a)+city.rgb*1.46;
      float flare = pow(max(0.,dot(r,lightDir)),135.);
      // Kat ve ofis düzeyinde farklı panjurlar, yüksekliğe göre açılan yansımalar.
      vec2 cell = floor(p/vec2(2.,3.2));
      float blind = fract(dot(cell,vec2(.1289,.2393)) + .069*floor(cell.y*.5)*cell.x);
      base = mix(base,vec3(dot(base,vec3(.27,.64,.09))),.31);
      float glass = smoothstep(.018,.16,base.g);
      base *= (.41 + reflection*.79) * (.75 + blind*.32);
      base += glass*((.18+.36*fresnel)*reflection*vec3(.66,.85,1.07) + vec3(1.2,.71,.32)*flare);
      if (blind>.97) base += vec3(.31,.14,.025);
      if (dusk>.001) {
        base*=mix(vec3(1.),vec3(.78,.72,.83),dusk);
        base+=vec3(1.,.54,.23)*dusk*glass*smoothstep(.76,.82,blind);
      }
    }
    return base;
  }`;

// İstanbul ve Hollywood için cephe seçimi. Uzak tepeler ek öznitelik
// taşımadığından orada cephe türünü konumdan belirle.
// Göğe bakan asfaltın ıslak kısımları eğik açılarda daha çok ışık yansıtır.
// Yeni bir sahne geçişi açmadan gök ve şehir yansıması örneklenir.
export function asphalt(material,sun) {
  material.roughness=dusk.value ? .48 : .79;
  material.customProgramCacheKey=()=>'asphalt';
  material.onBeforeCompile=sh=>{
    sh.uniforms.asphaltSun={value:sun};
    Object.assign(sh.uniforms,{wet,night,clock});
    sh.uniforms.dusk=dusk;
    sh.uniforms.skylineEnv={value:reflections.texture};
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      ${relief}
      uniform vec3 asphaltSun;
      uniform float wet,night,clock;
      uniform float dusk;
      uniform samplerCube skylineEnv;`)
      .replace('#include <map_fragment>','#include <map_fragment>\n'+roadSkin)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.16,dampRoad);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=grainNormal(normal,-vViewPosition,roadDepth);')
      .replace('#include <opaque_fragment>',`
        vec3 viewRay=normalize(cityPt-cameraPosition);
        vec3 mirrorRay=reflect(viewRay,vec3(0.,1.,0.));
        float angle=pow(1.-abs(viewRay.y),4.);
        float grain=texture2D(map,vMapUv*vec2(1.,3.71)).g;
        float wetArea=smoothstep(.002,.09,grain);
        if(wet>.02){
          float ripple=texture2D(map,cityPt.xz*.062+vec2(clock*.003,0.)).r;
          mirrorRay.xz+=wet*vec2(ripple-.12,grain-.06)*.34;
          mirrorRay=normalize(mirrorRay);
          // Su birikintisinde tek damlanın giderek zayıflayan halkası.
          vec2 groundUV=cityPt.xz*1.42;
          vec2 cell=floor(groundUV);
          float phase=fract(sin(dot(cell,vec2(9.12,61.3)))*1738.);
          float age=fract(clock*(.97+phase*.36)+phase);
          vec2 center=fract(groundUV)-vec2(.36+.28*phase,.36+.28*fract(phase*7.));
          float rr=length(center);
          float ring=sin(113.*(rr-age*.32))*exp(-32.*abs(rr-age*.32))*(1.-age);
          mirrorRay.xz+=center*ring*.82*wet*(1.-smoothstep(9.,24.,distance(cameraPosition,cityPt)));
          mirrorRay=normalize(mirrorRay);
          wetArea=mix(wetArea,puddles,.76);
        }
        float glint=pow(max(dot(mirrorRay,asphaltSun),0.),125.);
        vec3 reflected=mix(vec3(.13,.21,.32),vec3(.37,.15,.13),dusk);
        if(dusk+wet>.02){
          vec4 city=textureCube(skylineEnv,mirrorRay);
          reflected=mix(reflected,city.rgb,city.a*clamp(dusk+wet,0.,1.));
        }
        reflected=mix(reflected,reflected*vec3(.25,.48,.88),night);
        outgoingLight*=1.-wet*.21;
        outgoingLight+=angle*(.075+.18*wetArea+.2*dusk+wet*wetArea*.68)*reflected;
        outgoingLight+=mix(vec3(1.,.53,.21),vec3(.34,.62,1.),night)*glint*(.03+wetArea*.42)*dusk;
        #include <opaque_fragment>`);
  };
}

export function blockMaterial(baked){
  const mat=facadeMaterial(baked);
  mat.defaultAttributeValues={style:[4]};
  return mat;
}
let shadowBlocks;
export function registerBlocks(mesh,buildings){
  const style=new Float32Array(buildings.length);
  buildings.forEach(({spec:b},i)=>{
    style[i]=b.facade==='curtain'?2:b.facade==='brick'?6:4+(i*7%4);
  });
  mesh.geometry.setAttribute('style',new THREE.InstancedBufferAttribute(style,1));
  return i=>{
    shadowBlocks.array.fill(0,i*16,i*16+16);
    shadowBlocks.addUpdateRange(i*16,16);
    shadowBlocks.needsUpdate=true;dirty=probeChanged=true;
  };
}
export function bakeBlocks(mesh){
  pendingProbe=castDistrict(mesh,true);
  shadowBlocks=pendingProbe.instanceMatrix;
}
// Yazılımsal çizimde uzak, düz bina yüzeylerinin Lambert aydınlatması
// köşelerde aynı sonucu verir. Yerel patlama ışıkları yakın modellerde kalır.
function facadeMaterial(baked) {
  const mat = baked?new THREE.MeshBasicMaterial():new THREE.MeshLambertMaterial();
  if (localWalls) mat.defines = { LOCAL_FACADES:1 };
  mat.onBeforeCompile = sh => {
    if(baked){
      const {sun,hemi}=baked;
      Object.assign(sh.uniforms,{
        daylight:direction,sunTint:{value:sun.color},topTint:{value:hemi.color},bottomTint:{value:hemi.groundColor},
        directPower:{get value(){return sun.intensity;}},skyPower:{get value(){return hemi.intensity;}}
      });
      sh.vertexShader=`varying vec3 irradiance;
        uniform vec3 daylight,sunTint,topTint,bottomTint;
        uniform float directPower,skyPower;
        `+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          vec3 axis=normalize(mat3(instanceMatrix)*normal);
          irradiance=(mix(bottomTint,topTint,axis.y*.5+.5)*skyPower+
            max(0.,dot(axis,daylight))*sunTint*directPower)*.31831;`);
      sh.fragmentShader='varying vec3 irradiance;\n'+sh.fragmentShader
        .replace('#include <color_fragment>','vec3 totalEmissiveRadiance=vec3(0.);\n#include <color_fragment>')
        .replace('#include <opaque_fragment>','outgoingLight=outgoingLight*irradiance+totalEmissiveRadiance;\n#include <opaque_fragment>');
    }
    if (localWalls) sh.uniforms.localWalls = { value:localWalls };
    sh.uniforms.atlas = { value: atlas };
    sh.uniforms.clouds = { value: sky };
    sh.uniforms.skylineEnv = { value: reflections.texture };
    sh.uniforms.dusk=dusk;
    sh.uniforms.lightDir=direction;
    sh.uniforms.roofs = {value:roofs};
    const vary = 'varying vec3 vCity; varying vec3 vBay; varying float vStyle;' +
      (localWalls ? 'uniform sampler2D localWalls;' : '');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float style; ' + vary)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCity = (instanceMatrix * vec4(position,1.)).xyz;
        vec3 size = vec3(length(instanceMatrix[0].xz),instanceMatrix[1].y,length(instanceMatrix[2].xz));
        vBay = vec3(uv * vec2(abs(normal.x)>.5 ? size.z : size.x, size.y), normal.y);
        vBay.x += 2.*floor(mod(instanceMatrix[3].x + instanceMatrix[3].z,7.));
        vStyle = style;
        if(normal.y>.5 && ${isNY?'style<3.5':'true'}) vBay = vec3(uv,1.+${roofID});`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + vary + roofGLSL + facadeGLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef LOCAL_FACADES
        if (vStyle >= 3.5) {
          if (abs(vBay.z)<.5) {
            float k = floor(vStyle+.5)-4.;
            vec2 tile = vec2(mod(k,2.),1.-floor(k*.5))*.5;
            vec2 q = vBay.xy / vec2(16.,12.8);
            vec3 wall = textureGrad(localWalls,tile+.004+fract(q)*.492,dFdx(q)*.492,dFdy(q)*.492).rgb;
            diffuseColor.rgb *= wall * mix(.68,1.1,smoothstep(0.,10.,vCity.y));
            // Doku içindeki karanlık pencere boşluklarını kat bazında aydınlat.
            float windowMask=1.-smoothstep(.032,.13,dot(wall,vec3(.21,.72,.07)));
            vec2 cell=floor(vBay.xy/vec2(4.,3.2));
            float occupied=fract(dot(cell,vec2(.147,.347))+cell.x*cell.y*.093+k*.71);
            totalEmissiveRadiance+=windowMask*(vec3(.014,.028,.047)+
              dusk*vec3(.84,.41,.125)*smoothstep(.72,.8,occupied));
          } else {
            diffuseColor.rgb = roof(vBay.xy,max(0.,vBay.z-1.))*.86;
          }
        } else
        #endif
        if (vStyle < 3.5) {
          if (abs(vBay.z) < .5) {
            vec3 wall = facade(vBay.xy,vStyle,vCity-cameraPosition,vCity.y);
            if (vStyle>1.5 && vStyle<2.5) totalEmissiveRadiance += wall*.215;
            diffuseColor.rgb *= wall * mix(.63,1.15,smoothstep(0.,90.,vCity.y));
          } else {
            diffuseColor.rgb = roof(vBay.xy,max(0.,vBay.z-1.))*.86;
          }
        }`);
  };
  return shade(mat);
}

// Kat planı sadece değiştiği yükseklikte bölünür. Tüm şehir, antenler dahil tek çizim.
export function skyline(scene, buildings, pitch, floor, baked, lod) {
  const boxes = [], first = [];
  const stone = new THREE.Color(0xccc2ae), silver = new THREE.Color(0xb9c0c9), grey = new THREE.Color(0x797978);
  buildings.forEach(({spec:b, colors}, i) => {
    first.push(boxes.length);
    const kind = b.facade === 'curtain' ? 2 : b.facade === 'brick' ? 1 : b.facade === 'deco' ? 3 : 0;
    const tint = (kind === 2 ? colors.glass : kind === 1 ? colors.brick : colors.wall).clone();
    tint.lerp(new THREE.Color(0xffffff), kind === 1 ? .62 : .48);
    if (kind === 1) tint.multiplyScalar(1.42);
    if (kind === 2) tint.multiply(new THREE.Color().setRGB(.69+.43*(i%4)/3,.9,.84+.27*(i%3)/2));
    tint.multiplyScalar(.83+(i%11)*.036);
    const cx = b.x0 + b.nx * pitch / 2, cz = b.z0 + b.nz * pitch / 2;
    for(const {lo,hi,plan:a} of sections(b)){
      const parapet=hi===b.ny&&!b.lm?1.1:0;
      boxes.push([b.x0 + (a[0]+a[1])*pitch/2, lo*floor, b.z0 + (a[2]+a[3])*pitch/2,
        (a[1]-a[0])*pitch, (hi-lo)*floor+parapet, (a[3]-a[2])*pitch, kind, tint]);
    }
    let y = b.ny * floor;
    function cap(w,h,d,color = silver) {
      boxes.push([cx, y, cz, w, h, d, 4, color]);
      y += h;
    }
    if (b.lm === 'empire') {
      cap(18,8,14,stone); cap(12,5,10,stone); cap(7,5,7);
      cap(4,12,4); cap(2,19,2); cap(1,21,1);
    } else if (b.lm === 'chrysler') {
      for (let k=0; k<7; k++) cap(23-k*3,3.5,23-k*3);
      cap(1.6,29,1.6); cap(.7,8,.7);
    } else if (b.lm === 'spire') {
      cap(4,4,4); cap(2.2,3,2.2); cap(1.1,42,1.1); cap(.45,18,.45);
    } else if (b.ny >= 5 && Math.min(b.nx,b.nz) >= 4 && !hasTank(b,i)) {
      cap(5 + i%4, 2 + i%3, 5, grey);
      if (b.ny > 25 && i%3 === 0) cap(.55,12,.55);
    }
  });
  first.push(boxes.length);
  const geo = new THREE.BoxGeometry().translate(0,.5,0);
  const mesh = new THREE.InstancedMesh(geo, facadeMaterial(baked), boxes.length);
  const styles = new Float32Array(boxes.length);
  geo.setAttribute('style',new THREE.InstancedBufferAttribute(styles,1));
  const mat = new THREE.Matrix4();
  boxes.forEach(([x,y,z,w,h,d,kind,color],j) => {
    mesh.setMatrixAt(j,mat.makeScale(w,h,d).setPosition(x,y,z));
    mesh.setColorAt(j,color);
    styles[j] = kind;
  });
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name='Midtown';
  const ids=new Uint16Array(boxes.length);
  for(let i=0;i<buildings.length;i++)ids.fill(i,first[i],first[i+1]);
  lod.bind(mesh,ids);
  addCityLayer(scene,mesh,194);
  pendingProbe = castDistrict(mesh,true);
  const shadow = pendingProbe.instanceMatrix;
  const matrix = mesh.instanceMatrix, saved = matrix.array.slice();
  return (i,visible,damaged=false) => {
    const a = first[i]*16, b = first[i+1]*16;
    if (damaged) {
      shadow.array.fill(0,a,b);
      shadow.addUpdateRange(a,b-a);
      shadow.needsUpdate = true;
      dirty = probeChanged = true;
      return;
    }
    if (visible) matrix.array.set(saved.subarray(a,b),a);
    else matrix.array.fill(0,a,b);
    matrix.addUpdateRange(a,b-a);
    matrix.needsUpdate = true;
  };
}

// Çöken panellerin üzerinde desen kaymaması için özgün konum ve yerel UV kullanılır.
// Çatı ekipmanı ve ekranları mevcut parça ölçülerinden ayırt ediyoruz.
export function finishPanels(materials, region,city=region) {
  const signs=shopAtlas(city==='mahalle'?'istanbul':region);
  const glass = new THREE.MeshBasicMaterial({transparent:true, opacity:.94});
  glass.onBeforeCompile = sh => {
    Object.assign(sh.uniforms,{night,wet,clock});
    sh.uniforms.clouds = { value: sky };
    sh.uniforms.skylineEnv = { value: reflections.texture };
    sh.uniforms.dusk=dusk;
    sh.uniforms.lightDir=direction;
    sh.uniforms.atlas = { value: atlas };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 pane, sight, roomRay;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 c = chunkRestM()[3].xyz;
        pane = vec3(position.xy + .5, fract(dot(floor(c),vec3(.31,.57,.17))));
        sight = (instanceMatrix * vec4(position,1.)).xyz - cameraPosition;
        vec3 ax=instanceMatrix[0].xyz,ay=instanceMatrix[1].xyz,az=instanceMatrix[2].xyz;
        roomRay=vec3(dot(sight,ax)/max(.0001,dot(ax,ax)),
          dot(sight,ay)/max(.0001,dot(ay,ay)),dot(sight,az)/max(.0001,length(az)*2.9));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 pane, sight;'+facadeGLSL+roomShader.replace('  if(depth>.39){',parallax+'  if(depth>.39){'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 uv = pane.xy;
        vec2 p = (vec2(floor(pane.z*4.)*2.,floor(pane.z*5.)) + uv) * vec2(4.,3.2);
        vec3 windowColor = facade(p,2.,sight,max(0.,sight.y+cameraPosition.y));
        vec2 edge = min(uv,1.-uv);
        float frame = smoothstep(.008,.035,min(min(edge.x,edge.y),abs(uv.x-.5)));
        float slats=1.-smoothstep(.01,.085,fwidth(uv.y));
        float shade = 1.-smoothstep(.14,.17,1.-uv.y-.46*pane.z);
        vec3 inside = vec3(.106,.095,.082)*(.72+.33*fract(uv.y*23.));
        if (pane.z > .93) windowColor += vec3(.51,.222,.063);
        float dist=length(sight);
        if(dist<61.)windowColor=behindGlass(uv,roomRay,pane.z,windowColor,dist);
        windowColor = mix(windowColor,inside,shade*slats*.61);
        diffuseColor.rgb = mix(vec3(.029,.034,.039),windowColor*(.54+pane.z*.45) + .026*diffuseColor.rgb,frame);`);
  };
  if(city==='mahalle'){
    // Vitrinden bakarken gerçek raflar ve üst kattaki mobilyalar görülsün.
    glass.depthWrite=false;
    const before=glass.onBeforeCompile;
    glass.onBeforeCompile=sh=>{
      before(sh);
      sh.fragmentShader=sh.fragmentShader.replace('if(dist<61.)windowColor=', 'if(dist>15.&&dist<61.)windowColor=')
        .replace('#include <alphamap_fragment>',`diffuseColor.a*=mix(.25,1.,smoothstep(5.,14.,dist));
          #include <alphamap_fragment>`);
    };
  }
  materials.glass = glass;

  // Desen düşen parçayla birlikte hareket eder. İç döşemelere uygulanmaz.
  const slab = materials.slab, previous = slab.onBeforeCompile;
  slab.onBeforeCompile = (sh,r) => {
    previous.call(slab,sh,r);
    sh.uniforms.roofs = {value:roofs};
    const vary = 'varying vec3 deck;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n'+vary)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        deck = (chunkRestM()*vec4(position,1.)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n'+vary+roofGLSL)
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(bn.y>max(bn.x,bn.z) && vBP.y>0.) {
          float id = floor(4.*fract(floor(deck.y)*.3719));
          vec2 st = 1.-abs(mod(deck.xz/28.,2.)-1.);
          diffuseColor.rgb = mix(diffuseColor.rgb,roof(st,id),.89);
        }`);
  };
  slab.customProgramCacheKey = () => 'midtown-roofs';

  // Duvar kaplaması ve kiriş kirleri parçalara bağlı kalır. Taneyi panel
  // boyutuna göre esnetmek yerine özgün dünya koordinatında örnekle.
  for(const kind of ['brick','stucco','col','beam']) {
    const m=materials[kind], before=m.onBeforeCompile;
    const key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'|weather-'+kind;
    m.onBeforeCompile=(sh,renderer)=>{
      before.call(m,sh,renderer);
      sh.uniforms.wallWet=wet;
      const varying='varying vec3 masonry;';
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+varying)
        .replace('#include <begin_vertex>','#include <begin_vertex>\n masonry=(chunkRestM()*vec4(position,1.)).xyz;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+varying)
        .replace('#include <common>', '#include <common>\nuniform float wallWet;'+relief)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=grainNormal(normal,-vViewPosition,wallDepth);')
        .replace('diffuseColor *= texture2D(map, buv);',`
          float u = masonry.x + masonry.z;
          vec2 uvw = vec2(u,masonry.y);
          vec3 grain = texture2D(map,uvw*${kind==='brick'?'vec2(.585,.655)':'vec2(.36,.29)'}).rgb;
          float height = fract(masonry.y/3.2);
          float grime = texture2D(map,uvw*vec2(.24,.051)).r;
          float recess = smoothstep(.0,.14,min(height,abs(height-.86)));
          float ambient = mix(.68,1.,recess)*mix(.59,1.,smoothstep(.0,6.,masonry.y));
          diffuseColor.rgb *= grain*ambient*(.82+grime*.31);
          ${masonryFinish(kind,city)}
          ${kind==='beam' || kind==='col' ? 'diffuseColor.rgb *= 1.17;' : ''}
        `);
    };
  }
  const poster = region==='manhattan' ? screenTexture() : null;
  for (const kind of ['metal','deco']) {
    const m = materials[kind], screen = kind === 'deco';
    m.customProgramCacheKey = () => 'midtown-' + kind;
    m.onBeforeCompile = sh => {
      if(screen) sh.uniforms.posters = { value: poster || signs };
      else Object.assign(sh.uniforms,{shops:{value:signs},night,clock});
      const vary = 'varying vec3 vPart; varying vec2 vPanel;';
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n'+vary)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          mat4 rest = chunkRestM();
          float w = length(rest[0].xyz), h = length(rest[1].xyz), d = length(rest[2].xyz);
          vPart = position+.5;
          vPanel = vec2(${screen ? (poster?'w > 4. && h > 3. && d < .2':'false') : 'w > 1.39 && w < 2.41 && h > .89 && h < 1.51 && d > 1.09 && d < 1.71'} ? 1. : 0.,rest[3].y + position.y*h);
          ${screen?'if(abs(h-.06)<.001 && abs(d-1.5)<.001 && w>2.5)vPanel.x=2.0;':`
          if(abs(h-.508)<.001 && abs(d-.116)<.001){
            float seed=fract(dot(floor(rest[3].xz),vec2(.2967,.6765)));
            vPanel=vec2(2.,seed);
          }
          if(abs(h-.062)<.001 && abs(w-2.72)<.001)vPanel.x=3.;
          if(abs(h-.95)<.001){
            if(abs(d-.05)<.001&&w>2.7)vPanel.x=4.;
            if(abs(w-.05)<.001&&abs(d-1.25)<.001)vPanel.x=5.;
          }`}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n'+vary+(screen?' uniform sampler2D posters;':' uniform sampler2D shops; uniform float clock,night;'))
        .replace('#include <color_fragment>', '#include <color_fragment>\n'+ (screen ? `
          if(vPanel.x>1.5) {
            float fold=fract(vPart.x*13.);
            float stripe=step(.5,fold);
            float edge=1.-smoothstep(.018,.035,min(vPart.z,1.-vPart.z));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.62,.42),max(stripe*.79,edge));
            diffuseColor.rgb*=.93+.07*cos(6.283*fold);
          }else if(vPanel.x>.5) {
            float id = floor(fract(dot(diffuseColor.rgb,vec3(1.38,2.41,4.39)))*6.);
            vec2 uv = vec2(vPart.z < .5 ? 1.-vPart.x : vPart.x,(vPanel.y-3.2)/9.6);
            totalEmissiveRadiance = texture2D(posters,vec2((id+clamp(uv.x,.01,.99))/6.,uv.y)).rgb*1.5;
            diffuseColor.rgb = vec3(.015);
          }` : equipmentShader));
    };
  }
}

function screenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 6*192; canvas.height = 448;
  const ctx = canvas.getContext('2d');
  const designs = [
    ['#291824','#d88647','SOL'], ['#132335','#4390aa','TIDE'], ['#1d2029','#aa2744','NY'],
    ['#292434','#b29264','JAZZ'], ['#1a3342','#619d8b','VIA'], ['#322742','#895380','MUSE'],
  ];
  designs.forEach(([base,light,label],i) => {
    ctx.save();
    ctx.translate(i*192,0);
    ctx.beginPath(); ctx.rect(0,0,192,448); ctx.clip();
    const g = ctx.createLinearGradient(0,0,120,388);
    g.addColorStop(0,light); g.addColorStop(1,base);
    ctx.fillStyle = g; ctx.fillRect(0,0,192,448);
    ctx.strokeStyle = '#ffecd482'; ctx.lineWidth = 2;
    for (let j=0;j<24;j++) {
      ctx.beginPath();
      ctx.ellipse(96,157,40+j*2,117,j*.05+i,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff9ee'; ctx.textAlign = 'center';
    ctx.font = 'bold 54px Helvetica, sans-serif'; ctx.fillText(label,96,354,166);
    ctx.font = '14px Helvetica, sans-serif'; ctx.fillText('N E W   Y O R K',96,390);
    ctx.restore();
  });
  const t = new THREE.CanvasTexture(canvas);
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Sabit, tek bir toplu çizim. Hasar alan binanın deposu da aynı karede silinir.
function hasTank(b,i) {
  return !b.lm && b.ny>=5 && b.ny<22 && b.nx>=4 && b.nz>=4 && i%7===0;
}
export function waterTowers(scene, buildings, floor) {
  const parts = [];
  const add = (g,c) => {
    const color = new THREE.Color(c), count = g.attributes.position.count;
    const a = new Float32Array(count*3);
    for (let j=0;j<count;j++) color.toArray(a,j*3);
    g.setAttribute('color', new THREE.BufferAttribute(a,3));
    parts.push(g);
  };
  for (const x of [-1.45,1.45]) for (const z of [-1.45,1.45])
    add(new THREE.BoxGeometry(.22,3.3,.22).translate(x,1.65,z),0x353238);
  add(new THREE.CylinderGeometry(2.28,2.28,4.6,14).translate(0,5.5,0),0x916849);
  for(let y=3.3; y<7.9; y+=1.1)
    add(new THREE.CylinderGeometry(2.33,2.33,.095,14,1,true).translate(0,y,0),0x3e3937);
  add(new THREE.ConeGeometry(2.55,1.4,14).translate(0,8.5,0),0x71685d);
  const geo = mergeGeometries(parts);
  const eligible = buildings.map(({spec:b},i) => hasTank(b,i));
  const mesh = new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({vertexColors:true}),eligible.filter(Boolean).length);
  const ids = new Map(), m = new THREE.Matrix4();
  buildings.forEach(({cx,cz,spec:b},i) => {
    if (!eligible[i]) return;
    const scale = .78+(i%11)*.032;
    mesh.setMatrixAt(ids.size,m.makeScale(scale,scale,scale).setPosition(cx,b.ny*floor,cz));
    ids.set(i,ids.size);
  });
  mesh.receiveShadow = true;
  mesh.name='Su depoları';
  addCityLayer(scene,mesh,155,725);
  return i => {
    if (!ids.has(i)) return;
    const j = ids.get(i);
    mesh.setMatrixAt(j,m.makeScale(0,0,0));
    mesh.instanceMatrix.addUpdateRange(j*16,16);
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// Çapraz yaprak düzlemleri, üstten uçuş için eğimli bir taç.
export function elm() {
  const trunk = new THREE.PlaneGeometry(9,10.5).translate(0,5.25,0);
  const crown = new THREE.PlaneGeometry(8.2,8);
  const uv = crown.attributes.uv;
  for (let i=0; i<uv.count; i++) uv.setY(i,.21+.79*uv.getY(i));
  crown.rotateX(-1.22).translate(0,7,0);
  const tree = mergeGeometries([trunk,trunk.clone().rotateY(Math.PI/2),crown]);
  const mat = new THREE.MeshLambertMaterial({ map:texture('midtown-elm.png'), side:THREE.DoubleSide, alphaTest:.46 });
  return [tree,shade(mat)];
}

// Sokak nesnesi havuzu dolduğunda park ağaçları dışarıda kalabiliyor.
// Yalnızca eksik olanları, mevcut ağaçlarla çakışmadan görsel olarak tamamla.
export function bryantPark(scene, city, [geo,mat], source) {
  const points = [], m = source.instanceMatrix.array;
  for(let i=0; i<source.count; i++) {
    const x = m[16*i+12], z = m[16*i+14];
    if (x>-125 && x<65 && z>-30 && z<120) points.push([x,z]);
  }
  const n = points.length;
  for (const [x,z] of city.trees) {
    if (x < -114 || x > 56 || z < -22 || z > 114) continue;
    if (points.some(([a,b]) => (a-x)**2+(b-z)**2 < 19)) continue;
    points.push([x,z]);
  }
  if (points.length === n) return;
  const trees = new THREE.InstancedMesh(geo,mat,points.length-n);
  const matrix = new THREE.Matrix4();
  for (let i=n; i<points.length; i++) {
    const [x,z] = points[i], s = 1.05 + .31*Math.sin(i*35.7);
    trees.setMatrixAt(i-n,matrix.makeRotationY(i*2.4).scale(new THREE.Vector3(s,s,s)).setPosition(x,0,z));
    trees.setColorAt(i-n,new THREE.Color().setRGB(.84+.24*Math.sin(i),.91+.17*Math.cos(i),.8));
  }
  trees.castShadow = trees.receiveShadow = true;
  scene.add(trees);
}

// Pelerinin omuz hattı sabit. Rüzgârın fazı hız değişse bile kesintisiz ilerler.
export function animateCape(h, dt, speed, flight) {
  const attr = h.capeGeo.attributes.position;
  const phase = h.windPhase = ((h.windPhase || 0) + dt*(3.2 + Math.min(speed,90)*.114)) % (Math.PI*20);
  const sway = (.71 + .12*Math.sin(phase*.3))*(1-flight) + .09*flight;
  const width = h.capeGeo.parameters.widthSegments + 1;
  for (let row=0; row<=h.capeGeo.parameters.heightSegments; row++) {
    const r = row / h.capeGeo.parameters.heightSegments;
    const ripple = Math.sin(phase-r*7), flutter = Math.sin(phase*1.6-r*11);
    const drift = -sway*r*(.38+.98*r);
    for (let j=0;j<width;j++) {
      const i = row*width+j, u = j/(width-1)*2-1;
      const fold = Math.sin(u*6.4 + ripple*r*1.3 + .8*r);
      const wave = ripple*.115 + flutter*.037 + fold*(.047-.026*flight);
      const x = drift + u*(.208 + .19*r) + .05*r*flutter;
      const y = -.94*r - .55*r*flight + sway*r*(.32*r-.40*u) + r*(.12*ripple + .04*flutter + .023*fold) - .045*Math.abs(u);
      const z = .035 + .46*r + wave*r*(1.17-.30*flight) + fold*.022 - u*u*.046 + .05*r*flight;
      attr.setXYZ(i,x,y,z);
    }
  }
  attr.needsUpdate = true;
  h.capeGeo.computeVertexNormals();
}

// Kumaş dokusu bütün oyuncular arasında paylaşılır.
export function cloth() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9d0ca'; ctx.fillRect(0,0,256,256);
  ctx.fillStyle = '#f8ede2';
  for (let i=0;i<256;i+=3) {
    ctx.fillRect(0,i,256,1);
    for(let j=0;j<256;j+=4) ctx.fillRect(j+i%4,i,1,3);
  }
  ctx.strokeStyle = '#a29281'; ctx.lineWidth = 2;
  ctx.strokeRect(3,3,250,250);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Başın yatay kesitleri (mm): yükseklik, yarı genişlik, ön ve arka sınırlar.
// Burun, kaş kemiği ve çene aynı yüzeyde; saç ve sakal geçişleri köşe renkleri.
export function portrait() {
  const profile = [
    [-109,2,-72,-68],[-104,29,-92,-31],[-92,49,-96,0],[-74,62,-92,20],
    [-55,69,-96,42],[-35,73,-95,68],[-15,77,-94,90],[6,77,-90,101],
    [21,77,-96,105],[46,79,-93,104],[65,80,-87,100],[82,76,-79,92],
    [99,63,-63,77],[112,43,-40,55],[120,20,-17,33],[123,0,6,6],
  ];
  const pos = [], colors = [], indices = [];
  const skin = new THREE.Color(0xbd835f), hair = new THREE.Color(0x241b19);
  const color = new THREE.Color(), steps = 64;
  const gaussian = a => Math.exp(-a*a);
  const fade = THREE.MathUtils.smoothstep;
  let row = 0;
  for (let k=1;k<profile.length;k++) for(let j=0;j<4;j++,row++) {
    const t = k===profile.length-1 ? j/3 : j/4;
    const [y,w,front,back] = profile[k].map((v,i) => THREE.MathUtils.lerp(profile[k-1][i],v,t));
    for(let i=0;i<steps;i++) {
      const angle = i*Math.PI*2/steps, facing = Math.cos(angle);
      const x = w*Math.sin(angle), ax = Math.abs(x);
      let z = (back+front)*.5 - (back-front)*.5 * Math.sign(facing)*Math.pow(Math.abs(facing),facing>0?.67:1);
      const plane = fade(facing, .38,.82);
      const eye = gaussian((ax-32)/17);
      const bridge = gaussian(x/11)*(19*gaussian((y+12)/25)+12*gaussian((y+25)/8));
      z += plane*(eye*(5*gaussian((y-5)/8)-4*gaussian((y-19)/7)) - bridge);
      const hairline = 9+60*facing + 5*Math.cos(angle*6);
      const cut = fade(y-hairline,-4,6);
      const curls = 1+cut*fade(y,35,85)*(.05*Math.sin(77*angle+3*y)+.03*Math.cos(15*angle+y));
      pos.push(x*curls*.001,(y+cut*(curls-1)*44)*.001,z*curls*.001);
      const stubble = (1-fade(y+55-.51*ax,-7,6))*fade(facing,-.1,.3);
      const moustache = gaussian((y+42)/6)*gaussian(x/24)*plane;
      color.copy(skin).lerp(hair,Math.max(cut,stubble*.88,moustache*.88));
      if (facing>.73) {
        const brow = gaussian((y-17-(ax-30)*.15)/4)*gaussian((ax-32)/22);
        const mouth = gaussian((y+55)/3)*gaussian(x/23);
        color.lerp(hair,Math.max(brow, mouth, gaussian((y-4)/4)*eye));
      }
      colors.push(color.r,color.g,color.b);
      if (row) {
        const a = row*steps+i, b = row*steps+(i+1)%steps;
        indices.push(a-steps,a,b,b,b-steps,a-steps);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

// Yol ağında hem enine hem boyuna geçen sokakların ortak düğümleri.
// Yol çizgilerini her kavşakta aynı yükseklikte tek bir yüzeyle ört.
export function crossings(scene, roads) {
  const nodes = new Map();
  for (const road of roads) {
    if (road.c !== 'major' && road.c !== 'minor') continue;
    road.pts.forEach(([x,z],i,pts) => {
      const [a,b] = pts[i+1] || pts[i-1] || [x,z];
      const dx = Math.abs(x-a), dz = Math.abs(z-b);
      if (Math.min(dx,dz) > .12*Math.max(dx,dz)) return;
      const key = Math.round(x)+','+Math.round(z);
      let n = nodes.get(key);
      if (!n) nodes.set(key,n = {x,z,w:0,d:0});
      if (dx>dz) n.d = Math.max(n.d,road.w);
      else n.w = Math.max(n.w,road.w);
    });
  }
  const list = [...nodes.values()].filter(n=>n.w && n.d);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#37393e'; ctx.fillRect(0,0,256,256);
  ctx.fillStyle = '#cec9bb';
  for (let i=0; i<4; i++) {
    for (let j=0;j<15;j++) ctx.fillRect(33+j*13,4,6,25);
    ctx.translate(256,0); ctx.rotate(Math.PI/2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = shade(new THREE.MeshStandardMaterial({map,roughness:.94,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-10}));
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI/2),mat,list.length);
  const m = new THREE.Matrix4();
  list.forEach(({x,z,w,d},i)=>mesh.setMatrixAt(i,m.makeScale(w+5,1,d+5).setPosition(x,.055,z)));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Uzak ana yollar için iki kutuluk taksiler. Yakında sadece fiziğe bağlı araçlar var.
// Araçların yerini grafik işlemcisi hesaplar, simülasyona nesne eklenmez.
export function distantCars(scene, roads) {
  const cars = [];
  for (const r of roads) {
    if (r.c !== 'major' || r.w < 14) continue;
    for (let i=1;i<r.pts.length;i++) {
      const [x,z] = r.pts[i-1], [ex,ez] = r.pts[i];
      const dx = ex-x, dz = ez-z, len = Math.hypot(dx,dz);
      if (len < 44) continue;
      for (const side of [-1,1]) {
        const offset = side*r.w*.21;
        const count = Math.floor(len/19);
        for (let j=0;j<count;j++) {
          cars.push([x+dx*.5-dz/len*offset,z+dz*.5+dx/len*offset,
            Math.atan2(-dz*side,dx*side),len,(j+.5+.27*side)/count]);
        }
      }
    }
  }
  const body = new THREE.BoxGeometry(4.4,.77,1.85).translate(0,.6,0);
  const cabin = new THREE.BoxGeometry(2.45,.6,1.62).translate(-.2,1.22,0);
  const geo = mergeGeometries([body,cabin]);
  const trip = new Float32Array(cars.length*2);
  geo.setAttribute('trip',new THREE.InstancedBufferAttribute(trip,2));
  const time = {value:0};
  const material = new THREE.MeshBasicMaterial();
  material.onBeforeCompile = sh => {
    sh.uniforms.seconds = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 trip; uniform float seconds;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float along = fract(trip.y + seconds*7./trip.x);
        float offset = (along-.5)*trip.x;
        float dist = length(instanceMatrix[3].xyz + instanceMatrix[0].xyz*offset - cameraPosition);
        float scale = smoothstep(108.,165.,dist)*(1.-smoothstep(550.,760.,dist));
        transformed *= scale * smoothstep(0.,.12,min(along,1.-along));
        transformed.x += offset;`)
      .replace('#include <color_vertex>',`#include <color_vertex>
        if (position.y>1. && normal.y<.8) vColor.rgb *= .18;`);
  };
  const mesh = new THREE.InstancedMesh(geo,material,cars.length);
  const paint = [0xecaa25,0x434953,0xe4dfd6,0x888786,0xffba2c,0x29282c,0x974a36].map(v=>new THREE.Color(v));
  const m = new THREE.Matrix4();
  cars.forEach(([x,z,angle,len,phase],i)=>{
    mesh.setMatrixAt(i,m.makeRotationY(angle).setPosition(x,0,z));
    mesh.setColorAt(i,paint[i%paint.length]);
    trip[2*i] = len; trip[2*i+1] = phase;
  });
  mesh.onBeforeRender = () => {time.value = performance.now()*.001;};
  scene.add(mesh);
  return mesh;
}
