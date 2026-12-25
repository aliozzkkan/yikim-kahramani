import * as THREE from './vendor/three.module.min.js';

// Yakın camda görüş ışınını pencerenin yerel eksenlerine çevir. Arka
// duvar, yan duvar, tavan ve zeminden önce hangisine ulaşıldığını hesapla.
// Ara mobilya düzlemi ayrı derinlikte olduğu için bakışla yer değiştirir.
export const roomShader=`
uniform float night,wet,clock;
varying vec3 roomRay;
float inset(vec2 p,vec2 size){
  vec2 q=abs(p)-size;
  return 1.-smoothstep(-.008,.007,max(q.x,q.y));
}
vec3 behindGlass(vec2 uv,vec3 ray,float seed,vec3 reflection,float distanceToPane){
  vec2 dir=ray.xy/max(.06,abs(ray.z));
  vec2 signDir=mix(vec2(-1.),vec2(1.),step(vec2(0.),dir));
  vec2 bound=(step(vec2(0.),dir)-uv)*signDir/max(abs(dir),vec2(.0001));
  float depth=min(1.,min(bound.x,bound.y));
  vec2 p=uv+dir*depth;
  float lit=smoothstep(.34,.46,seed);
  vec3 bulb=mix(vec3(1.,.61,.27),vec3(.62,.84,1.),step(.77,seed));
  float shop=1.-step(3.,sight.y+cameraPosition.y);
  lit=max(lit,shop*.94);
  vec3 room=vec3(.17,.15,.13);
  if(depth>=.999){
    // Sıva, kapı pervazı ve duvar panosu.
    float door=inset(p-vec2(.77,.35),vec2(.108,.35));
    float art=inset(p-vec2(.33,.56),vec2(.17,.14));
    room*=1.-door*.62;
    room=mix(room,vec3(.095,.163,.19)*(.5+p.y),art);
    room*=.56+.44*smoothstep(0.,.23,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
  }else if(bound.y<bound.x){
    if(dir.y>0.){
      float lamp=inset(vec2(p.x-.5,depth-.49),vec2(.24,.073));
      room=vec3(.22,.218,.21)+bulb*lamp*(.35+2.9*lit*night);
    }else{
      float board=fract((p.x+seed)*9.);
      room=vec3(.083,.052,.029)*(.6+.4*smoothstep(.0,.05,board));
    }
  }else{
    room*=.54+.36*depth;
    room*=1.-.42*inset(vec2(depth-.64,p.y-.57),vec2(.22,.15));
  }
  room*=.45+.55*smoothstep(.0,.24,depth);
  if(depth>.39){
    vec2 q=uv+dir*.39;
    float furniture=inset(q-vec2(.46,.187),vec2(.39,.094));
    furniture=max(furniture,inset(q-vec2(.61,.371),vec2(.125,.112)));
    if(shop>.5){
      vec2 cells=q*vec2(14.,4.);
      vec2 product=fract(cells);
      float item=fract(dot(floor(cells),vec2(.437,.657))+seed);
      vec3 box=mix(vec3(.39,.095,.037),vec3(.04,.18,.151),item);
      float shelf=1.-smoothstep(.05,.095,product.y);
      float height=.34+.45*fract(item*4.);
      float pkg=inset(product-vec2(.5,.11+height*.5),vec2(.19+.26*item,height*.5));
      box+=vec3(.5,.4,.23)*(1.-smoothstep(.02,.06,abs(product.y-.29)));
      vec3 goods=mix(room,box,pkg);
      goods=mix(goods,vec3(.046,.021,.01),shelf);
      room=mix(room,goods,1.-smoothstep(.55,.59,q.y));
      room+=bulb*(.28+.43*night)*exp(-abs(q.y-.56)*32.);
    }else room=mix(room,vec3(.029,.023,.018),furniture*.92);
  }
  room*=mix(vec3(.82,.87,.94),vec3(.103,.19,.32)+bulb*lit*3.55,night);
  // Işığa karşı bakıldığında yansıma daha baskın.
  float transmission=(1.-smoothstep(19.,61.,distanceToPane))*(.65+.19*lit*night)/
    (1.+dot(dir,dir)*.135);
  vec3 c=mix(reflection,room,transmission);
  if(wet>.14 && distanceToPane<27.){
    float x=floor(uv.x*82.);
    float drop=fract(sin(x*39.72+seed)*1547.);
    float tail=fract(uv.y*3.+clock*(.24+drop*.51)+drop*71.);
    c+=wet*vec3(.065,.09,.13)*smoothstep(.85,1.,tail)*
      (1.-smoothstep(.05,.21,abs(fract(uv.x*82.)-.5)))*step(.71,drop);
  }
  return c;
}`;

const shops={
  hollywood:['SUNSET DINER','REEL  24','PALM CAFÉ','FOCUS','WEST BOOKS','FILM LAB','VINYL','CANYON'],
  istanbul:['KIYI KİTAP','BUĞDAY FIRINI','KÖŞE KAHVE','TERZİ','LİMAN LOKANTASI','YELKEN','ÇİÇEKÇİ','SAHAF'],
  manhattan:['NINTH AVE','CORNER DELI','PRINT SHOP','BAGELS','EAST MARKET','LOFT','CITY FLORIST','METRO CAFÉ']
};
export function shopAtlas(city){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=640;
  const c=canvas.getContext('2d');
  const palette=['#204341','#77322d','#ede2bd','#192534','#32435e','#603945','#dee1d4','#1d3939'];
  shops[city].forEach((name,i)=>{
    const y=i*80;
    c.fillStyle=palette[i];c.fillRect(0,y,512,80);
    c.fillStyle=i%4===2?'#1b323c':'#ffebb4';
    c.fillRect(12,y+6,488,2);c.fillRect(12,y+72,488,2);
    c.textAlign='center';c.textBaseline='middle';
    c.font=i%2?'bold 40px sans-serif':'bold 42px serif';
    c.fillText(name,256,y+42,435);
    for(const x of [29,483]){
      c.save();c.translate(x,y+40);c.rotate(Math.PI/4);
      c.fillRect(-5,-5,10,10);c.restore();
    }
  });
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

// Pano ve çatı yerleşimi bina içinde kararlı kalır. Aynı kaplamayı
// kullanarak mevcut metal örneklerine eklenir, ayrı çizim gerektirmez.
export const equipmentShader=`
  if(vPanel.x>3.5){
    // Üst küpeşte, dikme, çift kuşak ve elmas biçimli demir işlemeler.
    float u=vPanel.x>4.5?vPart.z:vPart.x;
    float v=vPart.y;
    float n=vPanel.x>4.5?3.:8.;
    float bar=abs(fract(u*n)-.5);
    float curl=abs(bar*.84+abs(v-.49)-.316);
    float strut=min(bar,abs(.5-bar));
    bool cap=v>.94;
    if(!cap && v>.055 && abs(v-.161)>.014 && abs(v-.81)>.014 &&
      strut>.032 && curl>.03 && u>.014 && u<.986)discard;
    vec3 iron=mix(vec3(.064,.083,.099),vec3(.39,.237,.107),float(cap));
    diffuseColor.rgb=iron;
    totalEmissiveRadiance+=iron*(.21+.33*v);
  }else if(vPanel.x>2.5){
    // Eğimli fotovoltaik modüllerde hücre dizileri, alüminyum çerçeve ve cam.
    vec2 uv=vPart.xz;
    vec2 grid=abs(fract(uv*vec2(10.,6.))-.5);
    float frame=step(.478,max(abs(uv.x-.5),abs(uv.y-.5)));
    float strip=smoothstep(.449,.493,max(grid.x,grid.y));
    vec3 base=mix(vec3(.015,.047,.124),vec3(.17,.31,.47),strip*.79+uv.y*.21);
    diffuseColor.rgb=mix(base,vec3(.43,.46,.49),frame);
    totalEmissiveRadiance+=vec3(.025,.054,.11)*(1.-night);
  }else if(vPanel.x>1.5){
    vec2 uv=vec2(vPart.z < .5?1.-vPart.x:vPart.x,vPart.y);
    float row=floor(vPanel.y*8.);
    vec3 paint=texture2D(shops,vec2(uv.x,(row+.03+.94*uv.y)/8.)).rgb;
    diffuseColor.rgb=paint*.61;
    totalEmissiveRadiance+=paint*(.32+1.28*night);
  }else if(vPanel.x>.5){
    vec2 r=vPart.xz-.5;
    r.x=abs(r.x)-.235;
    float radial=length(r*vec2(1.,.72));
    float fan=1.-smoothstep(.175,.207,radial);
    float vent=.32+.49*smoothstep(.22,.45,fract(vPart.y*11.));
    float rotor=.23+.15*cos(atan(r.y,r.x)*6.+clock*15.+radial*14.);
    float grille=step(.81,fract(radial*34.));
    diffuseColor.rgb*=vPart.y>.999?mix(1.07,rotor+.31*grille,fan):vent;
  }`;
