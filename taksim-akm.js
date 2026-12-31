// Taksim cephesine özgü iki katman. Geri çekilmiş camdan gerçek fuaye ve
// seramik salon görünür. Derzler yüzeyde çözülür, her karo için kutu yok.
import * as T from './vendor/three.module.min.js';
import {akmDoors,akmGlass} from './taksim-akm-layout.js?v=182';

const tau=Math.PI*2;
const basalt=0x26282b,steel=0x758082,frame=0x354248,trim=0xb6b4a7;
const stone=0xd7ccb6,umber=0x744a32,oak=0xa57147;

// Aynı cam malzemesini giriş kapılarındaki panolarla üst cephenin
// tamamı kullanır. Boşluklara saydam üçgen bile gönderilmez.
function facade(parent,light){
  const p=[],idx=[];
  function panel(a,b,y,h,z){
    const i=p.length/3;
    p.push(a,y,z,b,y,z,b,y+h,z,a,y+h,z);
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  for(const [a,b] of akmGlass)panel(a,b,0,5.6,-2.75);
  panel(-31.8,31.8,5.6,24.2,-1.37);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(idx);
  const mat=new T.ShaderMaterial({
    fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),evening:light},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 surfaceP,eye;
      void main(){
        surfaceP=position;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        eye=(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 surfaceP,eye;
      uniform float evening;
      void main(){
        vec3 e=normalize(eye);
        vec2 ray=e.xy/max(abs(e.z),.12);
        float fres=pow(1.-abs(e.z),3.);
        vec2 panel=(surfaceP.xy-vec2(-31.8,5.6))*vec2(26./63.6,10./24.2);
        vec2 id=floor(panel),g=fract(panel);
        float tint=fract(dot(id,vec2(.317,.643)));
        // Taksim'e bakan camlardaki kırık ufuk ve gökyüzü bandı.
        float horizon=floor(ray.x*10.+.05*tint);
        float height=.015+.08*fract(horizon*.352);
        float sky=smoothstep(-.045,.048,-ray.y-height+.018*tint);
        vec3 dark=mix(vec3(.052,.06,.056),vec3(.009,.011,.022),evening);
        vec3 blue=mix(vec3(.161,.273,.315),vec3(.048,.064,.123),evening);
        vec3 shade=mix(dark,blue,sky)*(.74+.26*tint);
        float alpha=.284+.44*fres+.086*tint+.063*sky-.096*evening;
        if(surfaceP.y>=5.6){
          // Şaşırtmalı dar yatay güneş kırıcılar ve düşey derzler.
          vec2 uv=vec2(g.x*2.,(panel.y+step(.5,g.x)*.5));
          vec2 seam=abs(fract(uv+.5)-.5);
          vec2 aa=clamp(fwidth(panel),vec2(.001),vec2(.18));
          float metal=1.-smoothstep(.017-aa.y,.026+aa.y,seam.y);
          float fin=1.-smoothstep(.011-aa.x,.014+aa.x,seam.x);
          float freq=max(aa.x,aa.y);
          float edge=mix(max(fin*.78,metal),.095,smoothstep(.1,.18,freq));
          shade=mix(shade,vec3(.238,.271,.263)*(.7+.55*tint)*(1.-.57*evening),edge);
          alpha=mix(alpha,.88,edge);
        }
        gl_FragColor=vec4(shade,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  mat.forceSinglePass=true;
  const glass=new T.Mesh(geo,mat);glass.name='AKM · Cam perde';parent.add(glass);
}

// Kırmızı seramiklerin alt ve üst yüzlerindeki farklı yansımayı
// gözlemciye göre hesapla. Uzaktaki derzlerin parlamasını fwidth önler.
function auditorium(parent,mobile,light){
  const material=new T.ShaderMaterial({
    fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),evening:light},
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 n,eye;
      varying vec2 tile;
      void main(){
        n=normal;
        eye=(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
        tile=uv*vec2(166.,82.);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 n,eye;
      varying vec2 tile;
      uniform float evening;
      void main(){
        vec3 N=normalize(n);
        vec2 q=fract(tile)-.5;
        float fade=1.-smoothstep(.24,.94,max(fwidth(tile.x),fwidth(tile.y)));
        float edge=1.-smoothstep(.428,.493,max(abs(q.x),abs(q.y)));
        float glaze=fract(dot(floor(tile),vec2(.318,.733)));
        float bevel=dot(q,vec2(.116,-.232))+.132*(glaze-.5);
        float rim=pow(1.-clamp(dot(N,normalize(eye)),0.,1.),2.);
        float sheen=pow(max(0.,dot(N,normalize(vec3(-.5,.68,.56)+normalize(eye)))),18.);
        float lum=max(.076,.072+.71*N.z+.39*N.y-.17*N.x);
        lum*=1.+fade*(bevel-.5*(1.-edge));
        vec3 pigment=mix(vec3(.623,.018,.007),vec3(1.44,.038,.011),evening);
        gl_FragColor=vec4(pigment*lum+vec3(.205,.063,.039)*sheen+.009*rim,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const sphere=new T.Mesh(new T.SphereGeometry(13.55,mobile?36:56,mobile?20:32),material);
  sphere.position.set(0,15.35,-21.95);
  sphere.name='AKM · Opera salonu';parent.add(sphere);
  const near=sphere.geometry,far=new T.SphereGeometry(13.55,20,12);
  return d=>{sphere.geometry=d<(mobile?80:138)?near:far;};
}

// Giriş yazıları ve etkinlik afişleri aynı atlası paylaşır.
function lettering(parent){
  const texture=document.createElement('canvas');
  texture.width=1024;texture.height=512;
  const c=texture.getContext('2d');
  c.fillStyle='#1b1b1d';c.fillRect(0,0,1024,512);
  c.textAlign='center';c.textBaseline='middle';
  c.font='bold 49px sans-serif';c.fillStyle='#f7ebd9';
  c.fillText('A T A T Ü R K    K Ü L T Ü R    M E R K E Z İ',512,50,928);
  const p=[],uv=[],idx=[];
  function quad(x,y,z,w,h,u,v,du,dv){
    const i=p.length/3;
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      p.push(x+(a-.5)*w,y+(b-.5)*h,z);
      uv.push((u+a*du)/1024,1.-(v+(1-b)*dv)/512);
    }
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  quad(0,4.315,-2.483,12.18,1.13,1,2,1022,94);
  for(const [i,title] of ['OPERA','BALE','SENFONİ','TİYATRO'].entries()){
    c.save();c.translate(i*256,100);
    c.fillStyle=['#a72327','#c6a175','#204858','#552c43'][i];c.fillRect(2,0,252,410);
    c.lineWidth=2.3;c.strokeStyle='#f0dec3';
    for(let k=0;k<14;k++){
      c.beginPath();c.ellipse(128,158,94,93-k*5,(k+i*8)*.089,0,tau);c.stroke();
    }
    c.fillStyle='#fff2e1';c.font='bold 41px serif';c.fillText(title,128,312,216);
    c.font='bold 19px sans-serif';c.fillText('A K M   •   T A K S İ M',128,368);c.restore();
    quad([-27,-9,9,27][i],2.42,-7.762,2.22,3.61,256*i+4,102,248,405);
  }
  const geo=new T.BufferGeometry();geo.setIndex(idx);
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const map=new T.CanvasTexture(texture);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const text=new T.Mesh(geo,new T.MeshBasicMaterial({map}));
  text.name='AKM · Giriş ve afişler';parent.add(text);
  return text;
}

// Sabit yapı tek örnek tamponuna yazılır. Pano ve ana kayıtlar ilk
// sıradadır. Ayrıntı sınırları değiştiğinde sadece çizilen adet değişir.
function structure(parent,mobile,light){
  const instances=[];
  function box(color,x,y,z,w,h,d,angle=0){
    const matrix=new T.Matrix4().makeRotationZ(angle);
    matrix.scale(new T.Vector3(w,h,d));matrix.setPosition(x,y,z);
    instances.push([matrix,new T.Color(color)]);
  }
  const warm=new T.Color(3.85,2.41,1.27);
  // Sahne evi, teras ve ana fuaye. Salonun önündeki hacim boş bırakılır.
  box(0x39373a,0,14.8,-54,64.6,29.6,32);
  box(0x292425,2,15.3,-39.55,60,28.4,1.51);
  box(0x655952,0,1.21,-23.81,60,2.42,30.2);
  box(0x756863,0,30.36,-35,66,1.28,70);
  box(stone,0,30.4,-.41,66,1.2,.86);
  box(trim,0,30.96,-.52,66,.08,1.1);
  box(0x786f61,0,29.46,-1.01,63.6,.68,1.87);
  box(basalt,0,5.6,-4.38,64,.45,7.24);
  box(0x322422,0,2.68,-8.22,64,5.36,.48);
  box(0x958b7f,0,.028,-4,63.6,.056,7.96);
  for(const s of [-1,1]){
    box(0x948c80,s*32.4,15.5,-35,1.2,31,70);
    box(stone,s*32.4,15.5,-.58,1.23,31,1.2);
    box(0x57534d,s*31.83,15.4,-.97,.13,30.8,1.68);
    // Yan salonlarla asma galeriler, fuayeye bakan balkon çizgileri.
    box(basalt,s*25.45,15,-24,12.3,29,30);
    for(let i=1;i<=4;i++){
      const y=5.5+i*4.65;
      box(trim,s*24.12,y,-6.12,15.12,.251,5.25);
      box(umber,s*24.12,y+.415,-3.69,15.15,.806,.36);
      box(warm,s*24.12,y-.168,-3.842,14.65,.053,.088);
    }
    box(frame,s*31.82,17.35,-1.29,.115,23.1,.48);
    for(let j=0;j<5;j++)box(0x374349,s*33.012,3.7+j*5.3,-19,.066,2.31,29.7);
    box(0x59554d,s*33.014,6,-42,.054,12,9);
  }
  box(frame,0,5.965,-1.25,63.6,.326,.65);
  // Ön cephenin 26 dikey modülü ve projeksiyonlu ana güneş kırıcıları.
  for(let i=1;i<26;i++){
    const x=(i-13)*63.6/26;
    box(frame,x,17.52,-1.324,.089,23.5,.735);
  }
  for(let j=1;j<10;j++){
    const y=5.6+j*2.42;
    box(steel,0,y,-1.282,63.6,.068,.293);
  }
  for(const x of akmDoors){
    box(basalt,x,4.45,-2.75,5,2.3,.22);
    box(steel,x,3.33,-2.06,5.58,.092,1.84);
    box(warm,x,3.274,-1.234,4.98,.039,.043);
    for(const s of [-1,1])box(frame,x+s*2.52,2.8,-2.75,.161,5.6,.27);
  }
  box(0x1d1e1e,0,4.318,-2.581,12.4,1.192,.18);
  const main=instances.length;
  // Alt fuaye. Afişler iki taraftaki salon kapılarının arasında kalır.
  for(const x of [-22,-14,-4,4,14,22]){
    box(0x292529,x,1.754,-7.865,3.238,3.508,.212);
    for(const s of [-1,1])box(umber,x+s*.733,1.661,-7.734,1.396,3.31,.081);
    box(warm,x,3.457,-7.734,2.85,.055,.06);
  }
  for(const [a,b] of akmGlass){
    const n=Math.round((b-a)/1.82);
    box(frame,(a+b)/2,3.19,-2.705,b-a,.092,.121);
    box(trim,(a+b)/2,.192,-2.704,b-a,.302,.107);
    for(let i=1;i<n;i++)box(frame,a+i*(b-a)/n,2.8,-2.699,.084,5.6,.119);
  }
  for(const s of [-1,1]){
    for(let i=0;i<16;i++){
      box(trim,s*33.04,14.22,-4.63-i*1.92,.22,27.24,.089);
    }
    for(let k=0;k<3;k++){
      const y=6.14+k*4.65;
      const x=s*22.02;
      box(steel,x,y+1.53,-3.24,11.82,.27,1.44,s*.405);
      box(trim,x,y+2.05,-2.55,11.82,.931,.079,s*.405);
    }
  }
  for(let k=-9;k<=9;k++){
    box(warm,k*3.24,5.348,-4.561,.139,.054,6.278);
  }
  for(let k=0;k<26;k++){
    box(steel,(k-12.5)*63.6/26,17.45,-1.384,.044,23.45,.213);
  }
  for(const x of [-27,-9,9,27]){
    box(trim,x,2.42,-7.864,2.38,3.75,.131);
    box(warm,x,4.383,-7.69,2.191,.081,.128);
  }
  const medium=instances.length;
  for(const x of [-22,-14,-4,4,14,22]){
    for(const s of [-1,1])box(trim,x+s*.205,1.461,-7.655,.053,.834,.091);
  }
  for(let i=-15;i<=15;i++){
    box(oak,i*2.014,2.74,-7.965,.151,5.468,.063);
  }
  for(let i=-3;i<=3;i++)box(oak,i*.53,2.74,-7.924,.031,5.468,.059);
  for(let i=-1;i<=1;i++){
    box(0xbc3326,.44*i,2.62+i*.21,-7.841,.246,1.507,.131,-.24);
    box(warm,.44*i+.163,2.66+i*.21,-7.855,.024,1.508,.109,-.24);
  }
  for(const s of [-1,1]){
    for(let i=1;i<15;i++)box(0x746a5d,s*32.4,i*2.047,.026,1.18,.013,.021);
  }
  if(!mobile){
    for(let i=0;i<26;i++){
      // Derinlikli küçük dilimler. Telefonda aynı desen cam katmanında.
      const x=(i-12.5)*63.6/26;
      for(let j=0;j<10;j++){
        box(trim,x+.6115,6.81+j*2.42,-1.143,1.202,.052,.495);
      }
    }
    for(let k=-32;k<=32;k++)box(0x715449,k*.967,5.368,-4.227,.239,.03,7.105);
  }

  const material=new T.MeshLambertMaterial();
  material.onBeforeCompile=shader=>{
    shader.uniforms.evening=light;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 foyer;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        foyer=(instanceMatrix*vec4(position,1.)).xyz;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float evening;varying vec3 foyer;')
      .replace('#include <opaque_fragment>',`
        if(diffuseColor.r>2.){
          outgoingLight=diffuseColor.rgb*(.44+evening*.53);
        }else if(foyer.z > -8.36 && foyer.y < 5.5 && abs(foyer.x)<31.78){
          // Tavandaki armatürlerin yerel aydınlığı ve döşeme derzleri.
          vec3 p=foyer;
          float dx=abs(fract(p.x/3.24+.5)-.5);
          float dz=abs(fract((p.z+.3)/2.1)-.5);
          float strip=exp(-dx*dx*25.);
          float ao=smoothstep(.0,.65,min(31.8-abs(p.x),8.36+p.z));
          float lamp=strip*(.44+.56*exp(-dz*dz*25.));
          vec3 tone=diffuseColor.rgb;
          vec3 amber=vec3(1.,.67,.387);
          if(p.y<.077){
            vec2 f=p.xz*vec2(.5/1.007,.5);
            vec2 m=abs(fract(f+.5)-.5);
            vec2 width=max(fwidth(f),vec2(.002));
            float seam=min(m.x/width.x,m.y/width.y);
            tone*=.74+.26*smoothstep(.0,.9,seam);
            float shade=smoothstep(.05,.55,abs(p.z+2.75));
            tone*=.79+.21*shade;
            tone+=amber*lamp*.066;
            tone+=vec3(.04,.006,.0)*max(0.,1.-abs(p.x)/8.);
          }else{
            float h=max(0.,1.-abs(p.y-4.8)*.25);
            tone*=.62+.38*smoothstep(.0,.42,p.y);
            tone+=tone*amber*strip*h*.67;
          }
          vec3 daylight=outgoingLight*(.18+.51*smoothstep(-6.,0.,p.z));
          outgoingLight=(daylight+tone*amber*(.49+.16*evening+.18*lamp))*(.4+.6*ao);
        }else{
          outgoingLight+=diffuseColor.rgb*vec3(.095,.072,.049);
          if(foyer.y>5.5 && foyer.z < -3. && foyer.z > -39. && abs(foyer.x)<31.78)
            outgoingLight*=.56+vec3(.24,.055,.019)*evening;
          if(foyer.y>29.6 || abs(foyer.x)>31.78){
            vec2 pos=vec2(foyer.x+foyer.z,foyer.y);
            float grain=fract(dot(floor(pos*65.),vec2(.38,.53)));
            float fade=1.-smoothstep(.02,.13,fwidth(pos.x)+fwidth(pos.y));
            outgoingLight*=1.+(grain-.5)*.09*fade;
            outgoingLight*=.57+.43*smoothstep(.04,1.45,foyer.y);
          }
        }
        #include <opaque_fragment>`);
  };
  const walls=new T.InstancedMesh(new T.BoxGeometry(),material,instances.length);
  instances.forEach(([m,c],i)=>{walls.setMatrixAt(i,m);walls.setColorAt(i,c);});
  walls.name='AKM · Sahne ve fuaye';
  walls.computeBoundingSphere();
  walls.castShadow=!mobile;walls.receiveShadow=!mobile;
  parent.add(walls);
  return {walls,main,medium,total:instances.length};
}

export function buildAKM(parent,mobile=false){
  const light={value:0};
  const {walls,main,medium,total}=structure(parent,mobile,light);
  const local=new T.Vector3();
  facade(parent,light);
  const detail=auditorium(parent,mobile,light);
  const text=lettering(parent);
  return (camera,climate)=>{
    light.value=Math.min(1,(climate?.night??0)+.58*(climate?.dusk??0));
    parent.worldToLocal(local.copy(camera.position));
    // Mesafeyi merkez yerine en yakın cephe noktasına göre ölç.
    const d=Math.hypot(Math.max(0,Math.abs(local.x)-33),Math.max(0,local.z,-70-local.z));
    detail(d);text.visible=d<(mobile?108:210);
    walls.count=d<(mobile?27:49)?total:d<(mobile?88:140)?medium:main;
  };
}
