import {trackScale} from './park-props.js?v=160';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import * as THREE from './vendor/three.module.min.js';

// Açık tesislerin zemini tek yüzeyde çizilir. İşaretler dünya metrelerine
// göre hazırlanır. Farklı en-boy oranlarında da çemberler yuvarlak kalır.
export function paintSite(g,type,w,d){
  const rect=(x,y,a,b,c)=>{g.fillStyle=c;g.fillRect(x,y,a,b);};
  const line=(x,y,u,v)=>{g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();};
  const ring=(x,y,r,fill)=>{
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);
    if(fill){g.fillStyle=fill;g.fill();}
    g.stroke();
  };
  g.save();
  g.translate(w/2,d/2);
  g.strokeStyle='#f6f4de';g.lineWidth=.3;
  if(type==='track'){
    rect(-w/2,-d/2,w,d,'#577846');
    const scale=trackScale(w,d);
    g.scale(scale,scale);
    for(let i=0;i<=5;i++){
      const r=27-1.15*i;
      g.beginPath();g.roundRect(-25-r,-r,50+2*r,r*2,r);
      g.fillStyle=i===5?'#477d47':'#b3573f';g.fill();g.stroke();
    }
    for(let i=0;i<10;i+=2)rect(-36+i*7.2,-18,7.2,36,'#52894e');
    g.strokeRect(-36,-18,72,36);line(0,-18,0,18);ring(0,0,5);
    for(const s of [-1,1]){
      g.strokeRect(s*36,-11,-s*11,22);g.strokeRect(s*36,-5,-s*4,10);
      ring(s*29,0,.28,'#fff');line(s*24,21.5,s*24,27);
    }
  } else if(type==='lawn'){
    // İki beyzbol elması. Çizgi ve toprak şeritleri saydam zeminde
    // parkın mevcut çimen dokusunun üzerine oturur.
    for(const s of [-1,1]){
      g.save();g.translate(s*76,43);
      const fan=(r,c)=>{
        g.beginPath();g.moveTo(0,0);g.arc(0,0,r,-.75*Math.PI,-.25*Math.PI);
        g.closePath();g.fillStyle=c;g.fill();g.stroke();
      };
      fan(94,'#bf8060');fan(91,'#59833d');
      for(let i=0;i<4;i++)fan(83-i*10,i%2?'#58813e':'#5d8b46');
      fan(43,'#c8865e');ring(0,0,5,'#c8865e');
      g.save();g.rotate(Math.PI/4);
      rect(-25,-25,25,25,'#cb9066');
      rect(-23,-23,21,21,'#537b41');g.strokeRect(-25,-25,25,25);
      for(const u of [-25,0])for(const v of [-25,0])rect(u-.55,v-.55,1.1,1.1,'#fcf9de');
      g.restore();
      ring(0,-17.68,3,'#c8865e');rect(-.7,-18,1.4,.38,'#fff');
      line(0,0,66,-66);line(0,0,-66,-66);
      g.restore();
    }
  } else if(type==='courts'){
    rect(-w/2,-d/2,w,d,'#456d61');
    for(let i=-2;i<=2;i++){
      g.save();g.translate(i*w/5,0);
      rect(-6,-13,12,26,'#345a83');g.strokeRect(-6,-13,12,26);
      g.strokeRect(-4.6,-13,9.2,26);g.strokeRect(-4.6,-7,9.2,14);
      line(0,-7,0,7);line(-7,0,7,0);g.restore();
    }
  } else if(type==='heli'){
    rect(-w/2,-d/2,w,d,'#3f484f');
    for(let x=-w/2;x<w/2;x+=5)rect(x,-d/2,.09,d,'#323b43');
    for(let y=-d/2;y<d/2;y+=5)rect(-w/2,y,w,.09,'#323b43');
    g.strokeStyle='#ffc65b';g.lineWidth=.65;
    g.setLineDash([4,2]);line(-w/2,0,w/2,0);g.setLineDash([]);
    for(const x of [-w/4,w/4]){
      ring(x,0,19,'#3c494d');
      g.strokeStyle='#fcf6e8';ring(x,0,15,'#436063');g.strokeStyle='#ffc65b';
      rect(x-6,-9,3,18,'#f7f5d9');rect(x+3,-9,3,18,'#f7f5d9');rect(x-3,-1.5,6,3,'#f7f5d9');
    }
    for(let x=-w/2+3;x<w/2-2;x+=5)for(const y of [-1,1])rect(x,y*(d/2-1),1,.5,'#ffe081');
  } else {
    rect(-w/2,-d/2,w,d,'#b2aa9b');
    for(let i=-w/2;i<w/2;i+=2)rect(i,-d/2,.08,d,'#8e8981');
    for(let i=-d/2;i<d/2;i+=2)rect(-w/2,i,w,.08,'#8e8981');
    for(const s of [-1,1])for(const t of [-1,1]){
      rect(s*w*.32-11,t*d*.25-5,22,10,'#527348');
    }
    g.lineWidth=.8;ring(0,0,21,'#6f7477');ring(0,0,18,'#c7baa6');
    ring(0,0,13,'#508a8c');ring(0,0,6,'#376c75');
    for(let i=0;i<12;i++){
      g.rotate(Math.PI/6);g.beginPath();g.moveTo(-1.9,6);g.lineTo(0,15);g.lineTo(1.9,6);
      g.fillStyle='#f3d496';g.fill();
    }
  }
  g.restore();
}

export function buildVenues(scene,sites,software){
  for(const {x,z,w,d,type,name} of sites){
    if(type==='hill')continue;
    const canvas=document.createElement('canvas');
    canvas.width=software?512:1024;canvas.height=Math.round(canvas.width*d/w);
    const g=canvas.getContext('2d');
    g.scale(canvas.width/w,canvas.height/d);
    paintSite(g,type,w,d);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;
    const mat=new THREE.MeshLambertMaterial({map,alphaTest:.45,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),mat);
    mesh.name=name;mesh.position.set(x,.049,z);mesh.receiveShadow=true;
    scene.add(mesh);
  }
}

// Aynı türdeki bütün nesneler tek çağrıda çizilir. Renkler modelin
// köşelerinde saklandığı için her malzeme için yeni bir grup gerekmez.
function model(){
  const parts=[];
  function piece(geo,tint){
    const g=geo.index?geo.toNonIndexed():geo;
    const c=new THREE.Color(tint),n=g.attributes.position.count;
    const rgb=new Float32Array(3*n);
    for(let i=0;i<n;i++)c.toArray(rgb,3*i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    parts.push(g);
  }
  const box=(x,y,z,w,h,d,c,angle=0)=>piece(new THREE.BoxGeometry(w,h,d).rotateY(angle).translate(x,y,z),c);
  function finish(){
    const geo=mergeGeometries(parts);
    parts.length=0;
    return [geo,new THREE.MeshLambertMaterial({vertexColors:true})];
  }
  return {box,piece,finish};
}
export function makeParkModels(){
  const {piece,box,finish}=model();
  const result={},steel=0x34404a,white=0xfaf8ea,chrome=0xafbcc2,wood=0xac6234;
  for(let i=0;i<5;i++){
    const h=(i+1)*.55,z=i-2;
    box(0,h/2,z,12,h,1,0xa7a39b);
    for(const s of [-1,1]){
      const color=i===2?white:s<0?0xb53625:0x146781;
      box(s*3,h+.1,z,4.95,.18,.55,color);
      box(s*3,h+.27,z+.23,4.95,.42,.12,color);
      box(s*5.9,h+.46,z,.08,.92,.08,steel);
    }
  }
  for(let i=-3;i<=3;i++)box(i*1.95,3.25,2.4,.08,1,.08,steel);
  for(const y of [3.2,3.75])box(0,y,2.4,12,.08,.08,chrome);
  result.bleachers=finish();
  piece(new THREE.CylinderGeometry(.14,.29,15,7).translate(0,7.5,0),chrome);
  box(0,.8,0,.8,1.6,.8,steel);
  box(0,15.2,0,3.6,1.9,.32,steel);
  for(let i=-2;i<=2;i++)for(const y of [14.8,15.6])
    box(i*.68,y,-.2,.56,.61,.18,new THREE.Color(2.4,2.3,1.8));
  result.stadiumLight=finish();
  for(const s of [-1,1]){
    for(const x of [-.85,.85])box(x,1.22,s*3.66,.13,2.44,.13,white);
    for(const y of [.07,2.44])box(0,y,s*3.66,1.8,.14,.14,white);
  }
  box(-.85,2.44,0,.14,.14,7.45,white);
  for(let i=-9;i<=9;i++)box(.85,1.22,i*.4,.04,2.44,.04,chrome);
  for(let i=0;i<=6;i++)box(.85,i*.4,0,.04,.04,7.4,chrome);
  result.goal=finish();
  for(const s of [-1,1])box(s*6.9,.57,0,.13,1.14,.13,white);
  box(0,.55,0,13.8,.85,.04,steel);box(0,1.02,0,14,.09,.08,white);
  result.tennisNet=finish();
  for(let i=0;i<3;i++)box(0,.3+i*.6,0,6.6-i,.6,6.6-i,i===1?0xad7743:steel);
  // Burgu biçiminde, iki kanatlı bakır anıt.
  for(const s of [-1,1])for(let i=0;i<15;i++){
    const a=i*.16,r=s*(1.4+.85*Math.sin(i*.27));
    box(r*Math.cos(a),2+i*.68,r*Math.sin(a),1.25,1.02,2.2-i*.1,i%4?0xc87836:0xffc676,-a);
  }
  result.monument=finish();
  box(0,.4,0,.4,.8,.4,steel);box(0,.94,0,.36,.28,.36,new THREE.Color(4,1.35,.04));
  result.beacon=finish();
  for(const s of [-1,1])box(1.3*s,.25,0,.14,.5,.68,steel);
  for(let i=-1;i<=1;i++)box(0,.5,i*.23,3.4,.1,.2,wood);
  box(0,.8,.3,3.4,.45,.09,wood);
  result.bench=finish();
  return result;
}

// Tam modelin menzili dışındaki ağaçlar da aynı fizik matrisini izler.
export function makeDistantTree(palm){
  const {piece,finish}=model();
  const h=palm?10:6;
  piece(new THREE.CylinderGeometry(.19,.37,h,5,1,true).translate(0,h/2,0),0x78583c);
  if(palm){
    for(let i=0;i<7;i++){
      const leaf=new THREE.ConeGeometry(.86,4,4).scale(1,1,.38)
        .rotateZ(1.72).translate(-1.57,10,0).rotateY(i*Math.PI*2/7);
      piece(leaf,i%2?0x628137:0x466a31);
    }
  }else{
    piece(new THREE.IcosahedronGeometry(3.55).scale(1,1.1,1).translate(0,7.1,0),0x4f7537);
    piece(new THREE.IcosahedronGeometry(2.6).translate(1,8,0),0x74944b);
  }
  return finish();
}
