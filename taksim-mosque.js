// Taksim Camii, su haznesi ve Maksem. Ön cephe yerel +Z yönüne bakar.
// Kemer ve pencere şebekesi, taş derzleri, minare yivleri ve kurşun
// kaplama tek atlası paylaşır. Fotoğraflar yalnızca ölçü ve renk referansı.
import * as T from './vendor/three.module.min.js';

const PI=Math.PI,TAU=2*PI;
const plain=0,ashlar=1,lancet=2,arcade=3,drum=4,flute=5,lead=6,wall=7,
  terracotta=8,balustrade=9,gate=10,plaque=11,fountain=12,grate=13;
function mosqueAtlas(){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  canvas.width=canvas.height=1024;
  let seed=109;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const path=(shape,fill,stroke,width)=>{
    const p=new Path2D(shape);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p);}
    return p;
  };
  function lattice(){
    c.lineWidth=3;c.strokeStyle='#a5977b';
    c.beginPath();
    for(let i=-288;i<556;i+=26){
      c.moveTo(i,0);c.lineTo(i+222,256);
      c.moveTo(i,0);c.lineTo(i-222,256);
    }
    c.stroke();
  }
  function fade(stops){
    const grad=c.createLinearGradient(0,0,0,256);
    for(const [t,col] of stops)grad.addColorStop(t,col);
    rect(grad,0,0,256,256);
  }
  for(let id=0;id<=grate;id++){
    c.save();c.translate(id%4*256,Math.floor(id/4)*256);
    c.beginPath();c.rect(0,0,256,256);c.clip();
    rect('#fff',0,0,256,256);
    if([wall,ashlar,fountain,gate,grate].includes(id)){
      const rows=id===ashlar?6:16,h=256/rows;
      for(let j=0;j<rows;j++)for(let x=-h*(j%2);x<256;x+=h*2){
        const a=Math.floor(181+rand()*36);
        rect('#817966',x,j*h,h*2,h);
        rect('rgb('+[a+14,a+7,a-4]+')',x+1,j*h+1,h*2-1,h-1);
        rect('#fff5dc65',x+1,j*h+1,h*2,1);
      }
    }
    if([lancet,arcade,drum,gate].includes(id)){
      if(id!==gate)rect('#e9e2d6',0,0,256,256);
      const pointed=id===lancet||id===gate;
      const shape=pointed?'M33 246V72 Q33 32 128 10 Q223 32 223 72 V246Z':
        'M35 238V115 A93 95 0 0 1 221 115 V238Z';
      path(shape,null,'#fcf5e6',20);
      path(shape,null,'#ac9c85',11);
      const p=path(shape,'#25323a','#655446',4);
      c.save();c.clip(p);
      if(id===gate){
        rect('#192023',30,68,200,188);
        for(let x=44;x<228;x+=12)rect('#ac9465',x,59,2,196);
        for(const y of [68,85,163,229])rect('#c4a76e',24,y,216,3);
        rect('#dbc296',125,57,6,198);
      }else{
        lattice();
        for(let x=57;x<212;x+=35)rect('#384142',x,0,4,256);
        if(id===lancet)for(const y of [68,127,188])rect('#655544',25,y,208,3);
      }
      c.restore();
      rect('#a99c89',21,241,214,7);rect('#f8efde',21,241,214,3);
    }
    if(id===flute){
      for(let x=0;x<256;x+=64){
        const g=c.createLinearGradient(x,0,x+64,0);
        for(const [t,col] of [[0,'#ac9c85'],[.12,'#e3ddd2'],[.7,'#f7eee1'],[1,'#d5cebf']])g.addColorStop(t,col);
        rect(g,x,0,64,256);
      }
    }
    if(id===lead){
      rect('#586269',0,0,256,256);
      for(let i=0;i<256;i+=128){
        rect('#333d42',i,0,8,256);rect('#8e999d',i+8,0,5,256);
        rect('#d1dde116',i+13,0,11,256);
      }
    }
    if(id===terracotta){
      rect('#884d37',0,0,256,256);
      for(let i=0;i<256;i+=16){
        rect('#522f26',i,0,4,256);rect('#bb8060',i+5,0,4,256);
      }
      for(let y=0;y<256;y+=64)rect('#3e1b194a',0,y,256,6);
    }
    if(id===balustrade){
      rect('#594c3d',0,0,256,256);lattice();
      for(let i=0;i<256;i+=64)rect('#d7c5a8',i,0,7,256);
      for(const y of [0,225])rect('#dfd3be',0,y,256,31);
    }
    if(id===fountain){
      path('M40 238V83Q40 34 128 16Q216 34 216 83V238Z','#dcd0b8','#a3937d',7);
      path('M54 225V95Q54 49 128 34Q202 49 202 95V225Z','#c5b495','#eee1c6',3);
      path('M77 88Q128 51 179 88V122H77Z','#6e624b','#ece0bd',4);
      rect('#82705a',110,175,36,8);rect('#76572e',120,163,16,26);
      for(const x of [53,190])rect('#ede5d8',x,93,13,142);
    }
    if(id===grate){
      c.beginPath();c.arc(128,132,87,0,TAU);c.fillStyle='#262d2e';c.fill();
      c.strokeStyle='#ddd1b6';c.lineWidth=13;c.stroke();c.clip();lattice();
    }
    if(id===plaque){
      rect('#244540',0,0,256,256);c.strokeStyle='#cab180';c.lineWidth=3;c.strokeRect(8,9,240,238);
      c.fillStyle='#ffeac0';c.font='bold 38px serif';c.textAlign='center';
      c.save();c.scale(1,2.85);c.fillText('TAKSİM MAKSEMİ',128,58,224);c.restore();
    }
    if(id!==plain){
      for(let n=0;n<2600;n++)rect(n%2?'#231b110b':'#fff9ee0f',rand()*256,rand()*256,2,2);
      fade([[0,'#231b144a'],[.13,'#24180d00'],[.84,'#24180d00'],[1,'#170f0b32']]);
    }
    c.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Yatay kesitler arasındaki şeritlerde doğrudan köşeleri biriktir.
// Silüet, kubbe dilimleri ve kesme taş çıkıntılar tek çizimde kalır.
export function buildMosque(parent,mobile=false){
  const pos=[],uv=[],index=[],colors=[];
  const cream=0xede6d7,sand=0xc8b9a2,gold=0xcf9d48,white=0xffffff,
    dark=0x394048,bronze=0x75624c,marble=0xe3d6ba;
  const tint=new T.Color();
  function face(a,b,c,d,tile=plain,color=white){
    const n=pos.length/3;
    pos.push(...a,...b,...c,...d);
    const s=(tile%4+.0125)/4,t=1-(Math.floor(tile/4)+.9875)/4,h=.975/4;
    uv.push(s,t,s+h,t,s+h,t+h,s,t+h);
    tint.setHex(color);
    for(let k=0;k<4;k++)colors.push(tint.r,tint.g,tint.b);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  function panel(x,y,z,w,h,tile,color=white,angle=0){
    const l=.5*w*Math.cos(angle),d=.5*w*Math.sin(angle);
    face([x-l,y,z+d],[x+l,y,z-d],[x+l,y+h,z-d],[x-l,y+h,z+d],tile,color);
  }
  function block(x,y,z,w,h,d,color=cream,tile=plain){
    panel(x,y,z+d/2,w,h,tile,color);
    panel(x,y,z-d/2,w,h,tile,color,PI);
    panel(x+w/2,y,z,d,h,tile,color,PI/2);
    panel(x-w/2,y,z,d,h,tile,color,-PI/2);
    const a=x-w/2,b=x+w/2,f=z+d/2,g=z-d/2;
    face([a,y+h,f],[b,y+h,f],[b,y+h,g],[a,y+h,g],plain,color);
    face([a,y,g],[b,y,g],[b,y,f],[a,y,f],plain,color);
  }
  function band(x,z,y,h,r,top,color=cream,tile=plain,n=12){
    const point=(i,r,height)=>[x+r*Math.sin((i-.5)*TAU/n),height,z+r*Math.cos((i-.5)*TAU/n)];
    for(let i=0;i<n;i++)
      face(point(i,r,y),point(i+1,r,y),point(i+1,top,y+h),point(i,top,y+h),tile,color);
  }
  function dome(x,z,y,r,height,n,layers){
    for(let j=0;j<layers;j++){
      const a=j*PI/(2*layers),b=(j+1)*PI/(2*layers);
      band(x,z,y+height*Math.sin(a),height*(Math.sin(b)-Math.sin(a)),
        r*Math.cos(a),r*Math.cos(b),white,lead,n);
    }
    const tip=y+height,s=r>9?1:.4;
    band(x,z,tip,.8*s,.118*s,.058*s,gold,plain,6);
    band(x,z,tip+.21*s,.27*s,.16*s,.03*s,gold,plain,8);
    if(r>9){
      for(let i=-4;i<4;i++){
        const a=i*.56,b=(i+1)*.56;
        const crescent=(angle,inner)=>[x+(inner?.238:.273)*Math.sin(angle),
          tip+1.05+(inner?.062:0)-(inner?.245:.273)*Math.cos(angle),z];
        face(crescent(a,false),crescent(b,false),crescent(b,true),crescent(a,true),plain,gold);
      }
    }
  }
  // Su haznesinin yatay taş örgüsü, kiremit silme ve çeşmeler.
  block(-4.8,0,-4.5,48.4,6.65,9,white,wall);
  for(let j=0;j<9;j++){
    const x=-29+(j+.5)*48.4/9;
    panel(x,0,.024,48.4/9,6.65,wall);
    panel(x,5.1,.063,.97,.97,grate);
    panel(x,6.48,.28,48.4/9,.47,terracotta);
    if(j===2||j===6){
      block(x,.06,.152,3.24,3.87,.282,cream);
      panel(x,.08,.304,3.12,3.78,fountain);
      block(x,.16,.46,2.65,.375,.61,marble);
      block(x,3.89,.16,3.49,.177,.57,sand);
    }
  }
  block(-4.8,6.32,-4.5,48.65,.17,9.35,sand);
  block(-4.8,6.66,-4.5,48.82,.29,9.47,0x904d31);
  block(-4.8,6.95,-4.5,48.42,.25,9.08,dark);
  // Sekizgen Maksem köşkü.
  const mx=24.2,mz=-4.5;
  band(mx,mz,0,8.7,5.24,5.24,white,ashlar,8);
  for(const [y,r] of [[0,5.48],[.34,5.39],[6.65,5.34],[8.52,5.51]]){
    band(mx,mz,y,.23,r,r,sand,plain,8);
  }
  band(mx,mz,8.75,1.66,5.63,0,dark,plain,8);
  band(mx,mz,10.41,.7,.14,0,gold,plain,6);
  panel(mx,0,.382,3.17,5.03,gate);
  panel(mx,5.3,.391,3.16,.67,plaque);
  for(const a of [-PI/4,PI/4,PI/2]){
    const x=mx+4.88*Math.sin(a),z=mz+4.88*Math.cos(a);
    panel(x,1.34,z,2.15,3.97,arcade,white,a);
    panel(x,6.93,z,1.05,1.05,grate,white,a);
  }
  // Revaklı taban. Kemerler ve makaslı korkuluk taş duvarın üzerinden görünür.
  block(0,0,-29,62,10.73,40,white,ashlar);
  for(let j=0;j<34;j++){
    const x=-31+(j+.5)*62/34;
    panel(x,7.34,-8.935,62/34,3.1,arcade);
    panel(x,7.34,-49.065,62/34,3.1,arcade,white,PI);
    if(j%2===0)panel(x+31/34,0,-49.078,3.2,6.97,j===16?gate:lancet,white,PI);
  }
  for(const s of [-1,1]){
    for(let j=0;j<22;j++){
      const z=-49+(j+.5)*40/22;
      panel(s*31.065,7.34,z,40/22,3.1,arcade,white,s*PI/2);
      if(j%2===0)panel(s*31.078,0,z+20/22,3.2,6.97,j===10?gate:lancet,white,s*PI/2);
    }
  }
  for(const [y,h,col,w] of [[7,.32,cream,62.36],[10.3,.34,sand,62.51],[10.64,.38,dark,62.87],[11.02,.18,bronze,62.35]]){
    block(0,y,-29,w,h,w-22,col);
  }
  // Merkez cephede yedi yüksek kemer; yan cephelerde üçlü pencere grupları.
  block(0,10.88,-27,30,16.99,30,white,flute);
  for(const s of [-1,1]){
    for(let i=-1;i<=1;i++)panel(s*15.055,11.6,-27+i*6.81,6.56,13.73,lancet,white,s*PI/2);
    for(let i=-3;i<=3;i++){
      panel(i*2.99,11.63,-27+s*15.072,2.956,9.26,lancet,white,s>0?0:PI);
    }
    for(let i=-3.5;i<=3.5;i++){
      block(i*2.99,11.29,-27+s*15.16,.246,10.11,.47,cream);
      block(i*2.99,20.68,-27+s*15.43,.39,.52,.95,sand);
    }
    block(0,21.19,-27+s*15.35,22.96,.18,1.25,bronze);
    block(0,21.37,-27+s*15.36,23.22,.17,1.39,sand);
    block(0,21.54,-27+s*15.45,23.37,.21,1.15,dark);
    for(let i=-6;i<=6;i++){
      const x=i*1.655;
      panel(x,22.36,-27+s*15.06,1.07,3.29,lancet,white,s>0?0:PI);
    }
  }
  for(const [y,w,h,col] of [[26.87,30.49,.37,sand],[27.24,30.99,.27,cream],[27.51,31.4,.38,dark],[27.89,30.45,.16,sand]]){
    block(0,y,-27,w,h,w,col);
  }
  // Ana kubbe ve pencereli kasnak. Küçük kubbelerde silüeti koruyup
  // yalnızca dilim ve yatay kesit sayısını azalt.
  const n=mobile?32:48,small=mobile?12:20;
  band(0,-27,27.99,4.21,14.82,14.82,white,drum,32);
  band(0,-27,31.97,.21,14.97,14.99,marble,plain,n);
  band(0,-27,32.18,.24,15.03,14.74,dark,plain,n);
  dome(0,-27,32.42,14.73,8.22,n,mobile?6:10);
  for(const s of [-1,1]){
    for(const z of [-13.5,-40.5]){
      const x=s*13.5;
      band(x,z,10.9,15.64,2.44,2.44,white,flute,8);
      band(x,z,26.54,1.27,2.44,2.91,white,flute,8);
      band(x,z,27.81,.41,2.94,2.94,sand,plain,8);
      band(x,z,28.22,2.97,2.69,2.69,white,arcade,8);
      band(x,z,31.19,.18,2.78,2.64,dark,plain,8);
      dome(x,z,31.37,2.64,2.01,small,mobile?3:5);
    }
    for(const [x,z,r,h] of [[23*s,-24,6.28,15.3],[27*s,-13,3.35,13.65]]){
      band(x,z,11.14,h-11.14,r,r,white,drum,small);
      band(x,z,h-.3,.3,r+.17,r+.17,dark,plain,small);
      dome(x,z,h,r+.15,r*.607,small,mobile?3:5);
    }
    // Çift şerefeli minareler. Külahın omuzları ve yivli gövde,
    // şerefe altındaki çıkmalar ve tepe alemi ayrı kesitlerdir.
    const x=s*24.8,z=-36.5,seg=mobile?12:20;
    band(x,z,11.1,7.8,2.56,2.56,white,flute,8);
    band(x,z,18.9,2.6,2.56,1.42,white,flute,8);
    band(x,z,21.5,11.42,1.42,1.32,white,flute,seg);
    band(x,z,34.89,9.15,1.284,1.217,white,flute,seg);
    band(x,z,45.95,8.01,1.177,1.079,white,flute,seg);
    for(const y of [32.9,44.03]){
      band(x,z,y,.96,1.31,2.14,white,flute,seg);
      band(x,z,y+.96,.138,2.15,2.15,bronze,plain,seg);
      band(x,z,y+1.098,.91,2.15,2.15,white,balustrade,seg);
      band(x,z,y+2.008,.087,2.19,1.158,cream,plain,seg);
    }
    band(x,z,53.95,.36,1.32,1.245,bronze,plain,seg);
    band(x,z,54.31,8.76,1.245,.073,white,lead,seg);
    band(x,z,63.07,.81,.121,.01,gold,plain,6);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const material=new T.MeshLambertMaterial({map:mosqueAtlas(),vertexColors:true});
  const mosque=new T.Mesh(geometry,material);
  mosque.name='Taksim Camii ve Maksem';
  mosque.castShadow=mosque.receiveShadow=true;
  parent.add(mosque);
  return mosque;
}
