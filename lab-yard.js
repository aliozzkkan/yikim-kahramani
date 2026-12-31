import * as T from './vendor/three.module.min.js';

const pi=Math.PI,ochre=0xe6a332,steel=0x394952,ivory=0xe4e1d8;

function canvas(size){
  const c=document.createElement('canvas');
  c.width=c.height=size;
  return c.getContext('2d');
}
function texture(ctx,repeat=1){
  const t=new T.CanvasTexture(ctx.canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.repeat.set(repeat,repeat);
  t.anisotropy=4;
  return t;
}

// All painted markings are in the floor texture. No transparent coplanar decals.
function hardstand(mobile,rnd){
  const size=mobile?1024:2048,c=canvas(size),tile=canvas(256);
  const data=tile.createImageData(256,256);
  for(let i=0;i<data.data.length;i+=4){
    const v=95+Math.floor(rnd()*77);
    data.data[i]=data.data[i+1]=data.data[i+2]=v;
    data.data[i+3]=255;
  }
  tile.putImageData(data,0,0);
  c.translate(size/2,size/2);c.scale(size/96,size/96);
  const rect=(x,z,w,h,color)=>{c.fillStyle=color;c.fillRect(x-w/2,z-h/2,w,h);};
  const white='#eee8d7',yellow='#efb339';
  rect(0,0,96,96,'#65696a');
  for(let i=-8;i<8;i++)for(let j=-8;j<8;j++){
    const x=i*6+3,z=j*6+3,v=146+Math.floor(rnd()*13);
    rect(x,z,5.955,5.955,'rgb('+v+','+(v-2)+','+(v-7)+')');
    rect(x,z-2.94,5.91,.046,'#c3bfb4');
    rect(x-2.95,z,.046,5.91,'#b7b6b2');
  }
  function noise(n,amount){
    c.globalAlpha=amount;
    for(let z=0;z<n;z++)for(let x=0;x<n;x++)
      c.drawImage(tile.canvas,-48+x*96/n,-48+z*96/n,96/n,96/n);
    c.globalAlpha=1;
  }
  noise(1,.26);
  for(let i=0;i<310;i++){
    const x=rnd()*96-48,z=rnd()*96-48,r=.2+rnd()*2.65;
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,i%4?'#37302724':'#edf3ee24');g.addColorStop(1,'#544e4700');
    rect(x,z,r*2,r*2,g);
  }
  // Hairline cracks radiate from the expansion joints. Keep the centre
  // undamaged so a fresh specimen doesn't look as if a trial already ran.
  c.lineWidth=.044;c.strokeStyle='#3f393557';
  for(let i=0;i<115;i++){
    const x=6*(Math.floor(rnd()*15)-7),z=rnd()*94-47,dir=rnd()>.5?1:-1;
    if(Math.abs(x)<13&&Math.abs(z)<11)continue;
    c.beginPath();c.moveTo(x,z);
    for(let k=1;k<=7;k++)c.lineTo(x+dir*k*.19,z+rnd()*.28+.073*k);
    c.stroke();
  }
  for(let side=0;side<4;side++){
    const d=side%2?10:8,w=side%2?8:10;
    c.save();c.rotate(side*pi/2);
    rect(0,45,90,.14,white);
    rect(0,d+3,2*w+6.2,.245,yellow);
    rect(0,d+3.36,2*w+6.72,.066,yellow);
    for(const sign of [-1,1]){
      // Inset linear grate with perforated cast-iron grate covers.
      const x=sign*(w+1.4);
      rect(x,d+1.4,2.48,.43,'#6b6965');
      rect(x,d+1.4,2.38,.305,'#2d3638');
      for(let k=-11;k<=11;k++)rect(x+k*.1,d+1.4,.047,.304,'#737676');
      rect(sign*(w+3.78),d+3.78,1.28,1.28,'#323838');
      c.save();c.translate(sign*(w+3.78),d+3.78);
      c.beginPath();c.rect(-.64,-.64,1.28,1.28);c.clip();c.rotate(pi/4);
      for(let k=-2;k<=2;k++)rect(k*.41,0,.2,2.1,yellow);
      c.restore();
    }
    // Ranges are measured from the façade, not the centre of the building.
    c.textAlign='center';c.textBaseline='middle';c.font='900 1.23px sans-serif';
    for(let k=5;k<=35;k+=5){
      const z=d+k;
      for(let i=-6;i<=6;i++)rect(i*1.11,z,i===0?1.055:.643,.124,white);
      for(const s of [-1,1]){
        rect(s*8.5,z,.14,1.16,white);
        c.fillStyle=white;c.fillText(k+' m',s*10.51,z,3.06);
      }
    }
    for(let i=-41;i<=41;i+=2)rect(i,43.9,.87,.116,yellow);
    for(const s of [-1,1]){
      rect(s*16,37,9,.12,white);
      for(let i=0;i<4;i++)rect(s*(11.56+i*2.95),40,.11,5.96,white);
    }
    // Paired tyre marks on the service lane outside the distance markings.
    for(let i=0;i<4;i++){
      const r=9+rnd()*6;
      for(const lane of [-.85,.85])for(const width of [.22,.084]){
        c.beginPath();c.lineWidth=width;c.strokeStyle='#302b2414';
        c.arc(24,24,r+lane,rnd()*.54,pi*.5+rnd()*.42);
        c.stroke();
      }
    }
    c.restore();
  }
  noise(size/256,.41);
  const map=texture(c),bumpMap=texture(tile,14);
  bumpMap.colorSpace=T.NoColorSpace;
  return new T.MeshStandardMaterial({map,bumpMap,bumpScale:.022,roughness:.9});
}

export function labYard(scene,mobile){
  let seed=8163;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const floor=hardstand(mobile,rnd);
  function plane(width,y,mat){
    const m=new T.Mesh(new T.PlaneGeometry(width,width),mat);
    m.rotation.x=-pi/2;m.position.y=y;m.receiveShadow=true;scene.add(m);
  }
  plane(96,0,floor);
  plane(640,-.08,new T.MeshLambertMaterial({color:0x746f62}));

  // One batch per material. Local +Z faces in towards the test structure.
  const solids=[],lights=[],pines=[],fence=[],city=[];
  const scratch=new T.Object3D(),up=new T.Vector3(0,1,0);
  let angle=0;
  const at=(x,y,z)=>new T.Vector3(x,y,z).applyAxisAngle(up,angle);
  function put(group,col,pos,w,h,d,quat){
    scratch.position.copy(pos);scratch.scale.set(w,h,d);
    if(quat)scratch.quaternion.copy(quat);
    else scratch.rotation.set(0,angle,0);
    scratch.updateMatrix();
    group.push([scratch.matrix.clone(),col]);
  }
  const box=(c,x,y,z,w,h,d,b=solids)=>put(b,c,at(x,y,z),w,h,d);
  function bar(c,p,q,r){
    const a=at(...p),b=at(...q),v=b.clone().sub(a);
    put(solids,c,a.lerp(b,.5),r,v.length(),r,new T.Quaternion().setFromUnitVectors(up,v.normalize()));
  }
  function crane(x,z,h){
    const gold=0xc78532;
    for(const s of [-1,1]){
      box(gold,x+s*.86,h/2,z,.173,h,.32);
      box(gold,x+4,h+s*.74,z,31,.184,.97);
    }
    for(let i=0;i<12;i++){
      const u=i%2?.86:-.86;
      bar(ochre,[x+u,i*h/12,z],[x-u,(i+1)*h/12,z],.13);
    }
    for(let i=0;i<19;i++){
      const a=x-11.5+i*31/19,t=i%2?.74:-.74;
      bar(ochre,[a,h+t,z],[a+31/19,h-t,z],.118);
    }
    box(steel,x-9,h+1.2,z,4,2.35,1.68);
    box(ivory,x+1.37,h-1.84,z,2.17,2.15,1.7);
    box(steel,x+1.37,h-1.66,z+.89,2.02,1.26,.12);
    for(const f of [-1,1])bar(gold,[x+f*2,h,z],[x,h+5,z],.193);
    for(const f of [-10,8,18])bar(steel,[x+f,h+.81,z],[x,h+5,z],.077);
    box(steel,x+14,h-6,z,.097,12,.097);
    box(ochre,x+14,h-12,z,1,.81,.73);
    box(0xff5621,x,h+5,z,.34,.36,.34,lights);
  }

  for(let k=0;k<4;k++){
    angle=k*pi/2;
    box(0x8d8c85,0,.432,-48.63,97,1.011,.78);
    box(0xc3bfb4,0,.93,-48.609,97,.136,.842);
    box(steel,0,3.02,-48.61,97,.075,.074);
    box(0x859492,0,1.97,-48.61,96.8,2.03,1,fence);
    for(let i=-48;i<=48;i+=4){
      box(steel,i,2,-48.61,.098,2.25,.11);
      box(i%8===0?ochre:ivory,i,.69,-48.225,1.36,.197,.069);
    }
    for(const x of [-36,-12,12,36]){
      box(steel,x,5,-49.1,.225,10,.223);
      box(steel,x,9.8,-48.91,2.18,.94,.61);
      for(let j=-1;j<=1;j++)box(0xffefc9,x+j*.7,9.83,-48.59,.568,.721,.116,lights);
      box(ochre,x,1.91,-49.1,.305,1.72,.305);
    }
    // Ribbed workshops with clerestories and sliding loading doors.
    for(const x of [-35,26]){
      const h=6+rnd()*4,z=-69-rnd()*9;
      box(k%2?0x899290:0xa4a19a,x,h/2,z,32,h,17);
      box(steel,x,h,z,33,.48,18);
      box(0x47606c,x,h-1.63,z+8.531,31,1.554,.122);
      for(let i=-15;i<=15;i+=3)box(ivory,x+i,h*.5,z+8.67,.174,h,.28);
      for(const dx of [-9,0,9]){
        box(0x4b565c,x+dx,2.5,z+8.827,5.65,5,.41);
        box(0x798182,x+dx,2.4,z+9.08,5.22,4.8,.14);
        box(ochre,x+dx,5.04,z+9.41,6,.156,1.51);
      }
    }
    if(k!==2)crane(k%2?41:-53,-81,21+4*k);
    const count=mobile?22:37;
    for(let i=0;i<count;i++){
      const x=rnd()*116-58,z=-51.6-rnd()*6,h=3.87+rnd()*6.2;
      box(0x52483b,x,1,z,.211,2,.211);
      for(let j=0;j<3;j++){
        const w=h*(.184-j*.03);
        box([0x2e4941,0x3c5a48,0x49684d][j],x,h*(.384+j*.164),z,w,h*.581,w,pines);
      }
    }
    for(let i=0;i<36;i++){
      const h=6+Math.pow(rnd(),2)*28;
      const x=i*7.9-138,z=-111-rnd()*48;
      box([0xb2a799,0x819094,0xa4988f,0xc1bbb1][i%4],x,h/2,z,8+7*rnd(),h,10,city);
      if(i%4===0)box(steel,x,h,z,6,3,6);
    }
  }
  function batch(items,geo,mat,shadow=false){
    const mesh=new T.InstancedMesh(geo,mat,items.length),c=new T.Color();
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c.setHex(color));});
    mesh.receiveShadow=shadow;mesh.castShadow=shadow;scene.add(mesh);
  }
  const cube=new T.BoxGeometry(),mat=new T.MeshLambertMaterial();
  batch(solids,cube,mat,!mobile);
  batch(pines,new T.ConeGeometry(1,1,mobile?5:7,1,true),mat,!mobile);
  const bulb=new T.MeshBasicMaterial();
  batch(lights,cube,bulb);
  const wire=canvas(128);
  wire.fillStyle='#353d42';
  for(let i=0;i<128;i+=16){
    wire.fillRect(i,0,2,128);wire.fillRect(0,i,128,2);
  }
  const mesh=texture(wire);mesh.repeat.set(48,1);
  batch(fence,new T.PlaneGeometry(),new T.MeshLambertMaterial({map:mesh,alphaTest:.38,side:T.DoubleSide}));
  const windows=canvas(128);
  windows.fillStyle='#eeeae3';windows.fillRect(0,0,128,128);
  for(let j=0;j<7;j++)for(let i=0;i<5;i++){
    windows.fillStyle=rnd()>.22?'#647477':'#a5a5a3';windows.fillRect(6+i*25,4+j*18,14,10);
  }
  batch(city,cube,new T.MeshLambertMaterial({map:texture(windows)}));
  return (time,climate,camera)=>{
    const rain=climate?.rain??0;
    floor.roughness=.9-.61*rain;
    floor.color.setScalar(1-.34*rain);
    bulb.color.setScalar(.81+1.97*(climate?.night??0));
  };
}
