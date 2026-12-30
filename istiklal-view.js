import * as T from './vendor/three.module.min.js';
import {localPoint,rails,stationZ,tramAt,gate,trees} from './istiklal.js?v=180';

const pi=Math.PI,iron=0x272930,gold=0xc59446,cream=0xf0e4c7;
const Y=new T.Vector3(0,1,0),v=(...args)=>new T.Vector3(...args);
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function paint(w,h,fn){
  const paper=document.createElement('canvas');
  paper.width=w;paper.height=h;
  fn(paper.getContext('2d'),w,h);
  const map=new T.CanvasTexture(paper);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

// Yüzlerce parmaklık, doğrama, lamba ve ray için ayrı çizim çağrısı açma.
function batch(parent){
  const blocks=[],rounds=[],lights=[],labels=[];
  const unit=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,12);
  const add=(list,col,x,y,z,w,h,d,q)=>list.push([new T.Matrix4().compose(
    v(x,y,z),q||new T.Quaternion(),v(w,h,d)),new T.Color(col)]);
  const box=(col,x,y,z,w,h,d,yaw=0,pitch=0,roll=0)=>
    add(blocks,col,x,y,z,w,h,d,new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')));
  const glow=(x,y,z,w,h,d,color=0xffdf9b)=>add(lights,color,x,y,z,w,h,d);
  const pole=(color,x,y,z,r,h)=>add(rounds,color,x,y,z,r,h,r);
  const rod=(color,a,b,r)=>{
    const dir=b.clone().sub(a),p=a.clone().lerp(b,.5),n=dir.length();
    add(rounds,color,p.x,p.y,p.z,r,n,r,new T.Quaternion().setFromUnitVectors(Y,dir.normalize()));
  };
  const label=(text,x,y,z,w,h,yaw=0,bg='#1e3030',ink='#ffdeb0',serif=false)=>{
    labels.push({text,x,y,z,w,h,yaw,bg,ink,serif});
  };
  function seal(){
    const solid=new T.MeshStandardMaterial({roughness:.63,metalness:.17});
    for(const [list,geo,mat] of [[blocks,unit,solid],[rounds,round,solid],[lights,unit,new T.MeshBasicMaterial({color:new T.Color(2.75,2.25,1.85)})]]){
      if(!list.length)continue;
      const mesh=new T.InstancedMesh(geo,mat,list.length);
      list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.castShadow=mesh.receiveShadow=mat===solid;
      parent.add(mesh);
    }
    if(!labels.length)return;
    const pos=[],uv=[],index=[],n=labels.length;
    const map=paint(512,96*n,c=>{
      labels.forEach(({text,x,y,z,w,h,yaw,bg,ink,serif},i)=>{
        c.save();c.translate(0,96*i);
        c.fillStyle=bg;c.fillRect(0,0,512,96);
        c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(6,6,500,84);
        c.font='bold 62px '+(serif?'serif':'sans-serif');c.textAlign='center';c.textBaseline='middle';
        c.fillStyle=ink;c.fillText(text,256,52,473);c.restore();
        for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
          pos.push(x+(a-.5)*w*Math.cos(yaw),y+(b-.5)*h,z-(a-.5)*w*Math.sin(yaw));
          uv.push(.003+.994*a,1-(i+.985-b*.97)/n);
        }
        const k=i*4;index.push(k,k+1,k+2,k,k+2,k+3);
      });
    });
    parent.add(surface(pos,uv,index,new T.MeshBasicMaterial({map})));
  }
  return {box,glow,pole,rod,label,seal};
}
function surface(pos,uv,index,mat,colors){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);g.computeVertexNormals();
  return new T.Mesh(g,mat);
}

// Kesme taş derzleri, aşınmış kenarlar ve düzensiz mineral tanecikleri.
function paving(scene,mobile){
  const rand=random(495);
  const tile=paint(1024,1024,(c,w,h)=>{
    c.fillStyle='#5e5a58';c.fillRect(0,0,w,h);
    for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
      const x=i*128+(j%2)*64,y=j*64,t=Math.round(153+rand()*23);
      c.fillStyle='rgb('+[t+6,t+3,t-2]+')';c.fillRect(x+1,y+1,126,62);
      c.fillStyle='#ffedd966';c.fillRect(x+1,y+1,126,2);
      c.fillStyle='#463c3430';c.fillRect(x+1,y+60,126,3);
      for(let k=0;k<16;k++){
        c.fillStyle=k%2?'#4136210e':'#fff8d80e';
        c.fillRect(x+rand()*116,y+rand()*56,rand()*18,rand()*7);
      }
    }
    const pixels=c.getImageData(0,0,w,h);
    for(let i=0;i<pixels.data.length;i+=4){
      const q=(rand()-.5)*31;
      for(let k=0;k<3;k++)pixels.data[i+k]+=q;
    }
    c.putImageData(pixels,0,0);
  });
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.repeat.set(72,72);
  const material=new T.MeshStandardMaterial({map:tile,roughness:.88,metalness:.035,
    bumpMap:mobile?null:tile,bumpScale:.014});
  const ground=new T.Mesh(new T.PlaneGeometry(384,384).rotateX(-pi/2),material);
  ground.receiveShadow=true;scene.add(ground);
  return material;
}

// Yan sokakları M haritasındaki aynı kırık çizgiler boyunca döşe.
// İstiklal'in göbeğine ve ray oluklarına taşmaması için yolu kenarda kes.
function stoneLanes(scene,city,map){
  const pos=[],uv=[],idx=[],colors=[];
  for(const road of city.roads){
    if(road.c==='major'&&road.w===14)continue;
    const sign=road.pts.some(([x])=>x>6)?1:-1;
    const bounds=sign>0?5.9:4.55;
    for(let i=1;i<road.pts.length;i++){
      let [x0,z0]=road.pts[i-1],[x1,z1]=road.pts[i];
      if(Math.max(sign*x0,sign*x1)<=bounds)continue;
      const edge=sign*bounds;
      if(sign*x0<bounds){z0+=(z1-z0)*(edge-x0)/(x1-x0);x0=edge;}
      if(sign*x1<bounds){z1+=(z0-z1)*(edge-x1)/(x0-x1);x1=edge;}
      const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz),width=road.w*.39;
      const strip=(a,b,value)=>{
        const n=pos.length/3;
        for(const [u,t] of [[a,0],[b,0],[b,1],[a,1]]){
          pos.push(x0+dx*t-dz/len*u,.004,z0+dz*t+dx/len*u);
          uv.push(u/256,t*len/256);
          colors.push(value,value*.988,value*.96);
        }
        idx.push(n,n+1,n+2,n,n+2,n+3);
      };
      strip(-width,width,.83);
      for(const s of [-1,1]){
        strip(s*width,s*(width+.18),1.18);
        strip(s*(width+.18),s*(width+.28),.38);
      }
    }
  }
  const material=new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true});
  const lanes=surface(pos,uv,idx,material,colors);
  lanes.receiveShadow=true;
  scene.add(lanes);
  return material;
}

function tracks(b){
  const {box,rod,pole,glow,label}=b;
  for(const [i,line] of rails.entries()){
    for(let j=1;j<line.length;j++){
      const [x,z]=line[j-1],[u,w]=line[j],dx=u-x,dz=w-z,len=Math.hypot(dx,dz);
      const angle=Math.atan2(dx,dz);
      const strip=(offset,width,col,y,h)=>box(col,(x+u)/2+dz/len*offset,y,(z+w)/2-dx/len*offset,width,h,len+.012,angle);
      for(const side of [-1,1]){
        strip(side*.5,.19,0x605b56,.001+i*.002,.012);
        strip(side*.5,.112,0x2f3031,.011+i*.002,.009);
        strip(side*.528,.056,0xc2c3bd,.019+i*.002,.012);
        if(!i){
          strip(side*3.03,.3,0x766f67,.001,.012);
          strip(side*3.22,.065,0xc8b8a2,.002,.014);
          strip(side*3.02,.068,0x3d3b36,.009,.009);
        }
      }
      rod(iron,v(x,5.65,z),v(u,5.65,w),.019);
    }
  }
  for(let z=-78;z<=88;z+=18){
    for(const side of [-1,1]){
      const x=side<0?-4.35:6.4;
      pole(iron,x,2.98,z,.072,5.96);
      pole(iron,x,.48,z,.137,.96);
      for(const y of [.06,.93,5.76])pole(gold,x,y,z,.154,.056);
      pole(iron,x,5.97,z,.14,.125);
      rod(iron,v(x,5.88,z),v(.5,5.643,z),.014);
    }
  }
  for(let z=-73;z<79;z+=4){
    if([-42,-13,0,29,50].some(c=>Math.abs(z-c)<4))continue;
    for(const x of [-3.84,5.35]){
      pole(iron,x,.36,z,.081,.72);pole(iron,x,.06,z,.136,.12);
      pole(gold,x,.58,z,.087,.035);
    }
  }
  // Sahne Sokağı, Balık Pazarı girişi.
  const marketZ=-13.27;
  for(const d of [-1,1]){
    const z=marketZ+d*2.41;
    pole(iron,-6.18,2.07,z,.082,4.14);
    pole(gold,-6.18,3.05,z,.14,.17);
    glow(-6.18,4.19,z,.18,.31,.18);
  }
  box(iron,-6.18,3.52,marketZ,.16,.74,5.09);
  label('BALIK  PAZARI',-6.09,3.52,marketZ,4.98,.67,pi/2,'#143848','#fff1cb',true);
  label('SAHNE SOKAĞI',-6.27,3.52,marketZ,4.98,.67,-pi/2,'#93271a','#fff1d6');
  for(let i=0;i<18;i++){
    const z=marketZ-2.37+.28*i,y=3.94+.53*Math.cos((i-8.5)*.18);
    pole(iron,-6.18,(y+3.86)*.5,z,.022,y-3.86);
    glow(-6.18,y,z,.069,.081,.079);
  }
  const z=stationZ;
  pole(iron,3.72,1.71,z,.074,3.42);
  box(0x8e1718,3.72,3.28,z,2.14,.53,.13);
  box(iron,3.72,1.93,z,.735,1.25,.127);
  for(const d of [-1,1]){
    const yaw=d<0?pi:0;
    label('GALATASARAY',3.72,3.28,z+d*.069,2.11,.49,yaw,'#a01b18','#fff5dd');
    label('T2',3.72,2.31,z+d*.068,.65,.29,yaw,'#efe8c8','#8a1917');
    label('TÜNEL   •   TAKSİM',3.72,1.57,z+d*.068,.65,.17,yaw);
  }
  for(let i=0;i<5;i++)box(cream,3.72,1.82+.062*i,z,.58,.018,.14);
  glow(3.72,2.98,z,1.89,.035,.16);
}

// Çift kumandalı nostaljik vagon. Karşı yöndeki alın tabelası farklıdır.
// İki aksın tekerlekleri ve gövde, rayla birlikte yönlenir.
function streetcar(scene){
  const car=new T.Group();car.name='T2 · Galatasaray';scene.add(car);
  const b=batch(car),{box,pole,rod,glow,label}=b;
  const red=0xbf1612,edge=0x7b1915,black=0x231f20,wood=0x814128,glass=0x284352;
  box(black,0,.49,0,1.87,.42,7.83);
  box(red,0,1.18,0,2.16,1.15,8.06);
  box(wood,0,2.29,0,1.94,1.13,7.93);
  box(cream,0,3.02,0,2.19,.35,8.09);
  box(black,0,3.22,0,2.39,.117,8.45);
  box(0xc7bda9,0,3.296,0,2.29,.096,8.28);
  box(0x78614c,0,3.41,0,1.35,.205,6.04);
  box(0xc2b39a,0,3.55,0,1.53,.09,6.23);
  for(const s of [-1,1]){
    for(const a of [-2.52,2.52]){
      rod(black,v(.44*s,.31,a),v(.63*s,.31,a),.32);
      rod(0x524c47,v(.64*s,.31,a),v(.68*s,.31,a),.21);
      box(iron,.84*s,.37,a,.23,.21,1.24);
      for(let i=-2;i<=2;i++)box(0x766858,.87*s,.41+i*.035,a,.29,.018,.55);
    }
    box(cream,s*1.075,2.37,0,.068,1.32,8);
    box(cream,s*1.092,1.64,0,.056,.066,8.04);
    for(const y of [.72,1.49])box(gold,s*1.084,y,0,.026,.032,7.98);
    for(let i=-3;i<=3;i++){
      const z=i*.842;
      box(wood,1.108*s,2.325,z,.051,1.083,.811);
      box(glass,1.14*s,2.33,z,.029,.974,.715);
      box(0x55717a,1.16*s,2.67,z,.015,.23,.704);
      box(cream,1.18*s,2.556,z,.021,.039,.723);
      box(edge,1.097*s,1.106,z,.035,.548,.767);
      box(red,1.119*s,1.106,z,.018,.49,.711);
      box(wood,.68*s,3.42,z,.044,.1,.32);
    }
    label('İ. E. T. T.    •    115',s*1.136,1.12,0,2.28,.355,s*pi/2,'#ae1813','#ffe4a8',true);
    for(const d of [-1,1]){
      box(wood,s*1.101,1.66,d*3.46,.087,2.21,.87);
      for(const k of [-1,1])box(glass,s*1.152,2.25,d*3.46+.193*k,.034,.994,.321);
      for(const k of [-1,1])pole(gold,1.19*s,1.44,d*3.46+.395*k,.026,1.76);
      for(const y of [.31,.51])box(iron,s*1.07,y,d*3.46,.39,.065,.967);
    }
    const yaw=s<0?pi:0;
    box(cream,0,2.43,4.051*s,2.162,1.545,.11);
    for(let i=-1;i<=1;i++){
      box(wood,i*.69,2.297,s*4.12,.664,1.11,.06);
      box(glass,i*.69,2.31,s*4.16,.59,.968,.035);
      box(0x57717a,i*.69,2.62,s*4.183,.585,.312,.016);
      box(cream,i*.69,2.47,s*4.2,.63,.042,.024);
    }
    box(edge,0,1.18,s*4.07,2.16,1.177,.139);
    box(red,0,1.187,s*4.148,2.085,1.09,.071);
    for(const y of [.718,1.668])box(cream,0,y,s*4.199,2.149,.049,.037);
    box(black,0,.55,s*4.169,2.29,.178,.25);
    for(let i=-5;i<=5;i++)box(iron,i*.178,.315,s*4.114,.074,.35,.1);
    box(iron,0,.253,4.14*s,2.08,.082,.25);
    label(s<0?'TAKSİM':'TÜNEL',0,3.022,s*4.117,1.57,.303,yaw,'#2b2720','#fff4d4',true);
    label('115',.68*s,1.28,s*4.197,.536,.24,yaw,'#b31511','#ffdeb0',true);
    label('T2',-.68*s,1.28,s*4.197,.49,.24,yaw,'#b31511','#ffdeb0');
    rod(gold,v(0,1.193,s*4.19),v(0,1.193,s*4.3),.232);
    rod(black,v(0,1.193,s*4.3),v(0,1.193,s*4.32),.189);
    rod(new T.Color(4.3,3.3,2.21),v(0,1.193,s*4.32),v(0,1.193,s*4.355),.17);
    // Pirinç cam çıtaları ve silecekler.
    for(const k of [-1,0,1]){
      box(gold,k*.69,1.826,s*4.208,.633,.025,.028);
      rod(black,v(k*.69+.22,1.852,s*4.216),v(k*.69+.008,2.26,s*4.216),.017);
      rod(black,v(k*.69-.189,2.221,s*4.217),v(k*.69+.193,2.298,s*4.217),.019);
    }
    for(const i of [-1,1])glow(.91*i,.89,s*4.21,.086,.082,.069,0xf98a35);
  }
  rod(black,v(0,3.57,-1.52),v(0,5.63,1.55),.047);
  rod(gold,v(-.31,5.62,1.55),v(.31,5.62,1.55),.044);
  b.seal();
  const lens=paint(64,64,c=>{
    const light=c.createRadialGradient(32,32,0,32,32,32);
    for(const [p,col] of [[0,'#ffffed'],[.22,'#ffdf93bf'],[.33,'#ffc87040'],[1,'#ffaf5000']])light.addColorStop(p,col);
    c.fillStyle=light;c.fillRect(0,0,64,64);
  });
  const halo=new T.SpriteMaterial({map:lens,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  for(const s of [-1,1]){
    const beam=new T.Sprite(halo);
    beam.position.set(0,1.19,4.41*s);beam.scale.setScalar(1.43);car.add(beam);
  }
  const shadow=paint(64,128,(c,w,h)=>{
    c.filter='blur(5px)';c.fillStyle='#120c09cc';c.fillRect(6,7,w-12,h-14);
  });
  const dark=new T.Mesh(new T.PlaneGeometry(3.4,10).rotateX(-pi/2),
    new T.MeshBasicMaterial({transparent:true,map:shadow,depthWrite:false}));
  dark.position.y=.032;car.add(dark);
  return car;
}

function school(scene,b){
  const {box,pole,rod,label,glow}=b;
  const {x,z}=gate,stone=0xcfbda1,sand=0xe1d7c4;
  // Bahçe duvarı, ferforje korkuluklar ve taş ayaklar.
  for(const d of [-1,1]){
    const edge=d>0?44.5:11.5,start=z+4*d,len=Math.abs(edge-start),mid=(edge+start)/2;
    box(stone,x,.46,mid,.49,.92,len);
    box(sand,x,.95,mid,.67,.13,len);
    for(const y of [1.23,2.66,2.84])box(iron,x,y,mid,.12,.077,len);
    for(let u=.12;u<len;u+=.215){
      const a=start+d*u;
      box(iron,x,2.01,a,.046,2.12,.043);
      pole(gold,x,3.055,a,.044,.062);
    }
    for(let k=1;k<=3;k++){
      const a=start+(edge-start)*k/3;
      box(stone,x,1.61,a,.86,3.22,.8);
      box(sand,x,3.18,a,1,.19,1);
      box(stone,x,3.36,a,.71,.22,.68);
    }
    const a=z+d*3.4;
    box(stone,x,2.59,a,1.62,5.18,1.51);
    for(let i=0;i<11;i++)box(sand,x,1+i*.336,a,1.68,.317,1.57);
    for(const [y,w,h] of [[.3,1.9,.6],[.72,1.8,.15],[4.49,1.98,.23],[4.7,2.18,.16],[4.95,1.67,.31],[5.17,1.88,.16]])
      box(stone,x,y,a,w,h,w);
    box(iron,x-1,2.62,a,.15,1.2,1.19);
    label('GS',x-1.08,2.83,a,1.08,.61,-pi/2,'#6e1f1c','#ffcd56',true);
    label('1 8 6 8',x-1.08,2.34,a,1.08,.33,-pi/2,'#65211f','#ffcb47',true);
    pole(iron,x,5.54,a,.16,.55);
    glow(x,5.85,a,.43,.58,.43);
    pole(iron,x,6.19,a,.4,.135);
    pole(gold,x,6.39,a,.081,.3);
    // Açık kanatlar. Orta aks yaya geçişine ayrıldı.
    for(let k=0;k<12;k++)box(iron,x+k*.233,2.05,z+d*2.63,.056,3.94,.076);
    for(const y of [.32,.56,3.2,3.58])box(iron,x+1.24,y,z+d*2.63,2.63,.09,.071);
    for(let j=0;j<9;j++)box(gold,x+j*.29,2.57,z+d*2.63,.094,.19,.115);
  }
  for(let i=-12;i<=12;i++){
    const a=i*.225,h=.89*(1-a*a/8);
    box(iron,x,4.25+h*.5,z+a,.088,.78+h,.043);
    box(gold,x,4.99+h,z+a,.074,.141,.074);
    if(i<12){
      const h1=.89*(1-(a+.225)**2/8);
      rod(iron,v(x,4.89+h,z+a),v(x,4.89+h1,z+a+.225),.065);
    }
  }
  box(iron,x,4.25,z,.24,.75,5.87);
  label('GALATASARAY  LİSESİ',x-.131,4.24,z,5.44,.663,-pi/2,'#172022','#ffda85',true);
  pole(iron,13.5,5.63,23,.063,11.26);
  pole(gold,13.5,11.31,23,.099,.16);
  // Kumaşı serbest kenara doğru daha çok dalgalandır.
  const cloth=paint(480,320,c=>{
    c.fillStyle='#e30a17';c.fillRect(0,0,480,320);
    function disc(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*pi);c.fill();}
    disc(160,160,80,'white');disc(180,160,64,'#e30a17');
    c.fillStyle='white';c.beginPath();
    for(let i=0;i<10;i++){
      const angle=pi+i*pi/5,r=i%2?15.3:40;
      c.lineTo(280+r*Math.cos(angle),160+r*Math.sin(angle));
    }
    c.fill();
  });
  const geo=new T.PlaneGeometry(3.3,2.2,16,5),attr=geo.attributes.position;
  const flag=new T.Mesh(geo,new T.MeshBasicMaterial({map:cloth,side:T.DoubleSide}));
  flag.position.set(13.5,9.97,23);flag.rotation.y=-pi/2;scene.add(flag);
  return time=>{
    for(let i=0;i<attr.count;i++){
      const u=geo.attributes.uv.getX(i),t=u*8-time*4+geo.attributes.uv.getY(i)*.8;
      attr.setXYZ(i,u*3.21,(geo.attributes.uv.getY(i)-.5)*2.2-u*(.22+.096*Math.sin(t)),u*(.31*Math.sin(t)+.16*Math.sin(t*2.24)));
    }
    attr.needsUpdate=true;
  };
}

function garden(scene,b,mobile,elm){
  const r=random(1868),leaf=new T.IcosahedronGeometry(1,1);
  const count=elm?1:mobile?10:17;
  const crowns=new T.InstancedMesh(...(elm??[leaf,new T.MeshLambertMaterial()]),count*trees.length);
  let i=0;
  for(const [x,z] of trees){
    const height=6+r()*3.5;
    b.pole(0x544737,x,2.68,z,.268,5.36);
    if(elm){
      const s=.81+r()*.57;
      crowns.setMatrixAt(i++,new T.Matrix4().compose(v(x,0,z),new T.Quaternion().setFromAxisAngle(Y,r()*pi),v(s,s,s)));
    }else for(let j=0;j<count;j++){
      const a=2.4*j,rad=j/count*2.73,x1=x+rad*Math.sin(a),z1=z+rad*Math.cos(a);
      const y=height+r()*1.9-rad*.45;
      if(j%3===0)b.rod(0x584533,v(x,3.42+r(),z),v(x1,y,z1),.112);
      const q=new T.Quaternion().setFromAxisAngle(Y,a);
      crowns.setMatrixAt(i,new T.Matrix4().compose(v(x1,y,z1),q,v(1.3+r(),1.1+r(),1.27+r())));
      crowns.setColorAt(i++,new T.Color().setHSL(.213+r()*.061,.37+r()*.15,.19+r()*.16));
    }
    b.box(0x877b68,x,.13,z,1.8,.26,1.8);
    b.box(0x514338,x,.27,z,1.52,.025,1.52);
  }
  crowns.receiveShadow=crowns.castShadow=true;scene.add(crowns);
  const lawn=new T.Mesh(new T.PlaneGeometry(32,31).rotateX(-pi/2),new T.MeshLambertMaterial({color:0x637143}));
  for(const [z,h] of [[18,13],[39,11]]){
    const l=lawn.clone();l.position.set(30,.009,z);l.scale.z=h/31;l.receiveShadow=true;scene.add(l);
  }
}

// Planın yıkılabilir alan dışında kalan bölümlerini kırp. Aynı yapının
// değişmez bir kopyası içeride kalırsa yıkılınca arkasından tekrar görünür.
function clip(ring,axis,limit,sign){
  const out=[];
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    const inside=p=>sign*(p[axis]-limit)>=0;
    if(inside(a))out.push(a);
    if(inside(a)!==inside(b)){
      const u=(limit-a[axis])/(b[axis]-a[axis]);
      out.push([a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])]);
    }
  }
  return out;
}
function backdrop(scene,city){
  const {minX,maxX,minZ,maxZ}=city.bounds;
  const pos=[],uv=[],idx=[],colors=[];
  const tile=paint(256,256,c=>{
    c.fillStyle='#ffeee2';c.fillRect(0,0,256,256);
    for(let i=0;i<9;i++){
      c.fillStyle='#0000001a';c.fillRect(0,i*32,256,1);
    }
    c.fillStyle='#9b8a7f';c.fillRect(51,34,154,184);
    c.fillStyle='#fcf2e9';c.fillRect(56,36,144,174);
    c.fillStyle='#384554';c.fillRect(68,43,120,159);
    c.fillStyle='#657589';c.fillRect(72,46,110,43);
    c.fillStyle='#f9ecdb';c.fillRect(126,43,5,159);c.fillRect(68,94,120,5);
    c.fillStyle='#b7a18c';c.fillRect(38,211,180,10);c.fillRect(0,241,256,8);
  });
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  const walls=[0xd3bc9c,0xdecdac,0xb49a80,0xa6897b,0xa49587,0xc8b7a0].map(x=>new T.Color(x));
  const roofs=[0x845142,0x9d5d46,0x6b6764].map(x=>new T.Color(x));
  const vertex=(x,y,z,u,w,c)=>{pos.push(x,y,z);uv.push(u,w);colors.push(c.r,c.g,c.b);};
  function fill(pts,h,id){
    if(pts.length<3)return;
    const color=walls[id%walls.length],roof=roofs[id%3];
    for(let j=0;j<pts.length;j++){
      const [x,z]=pts[j],[u,w]=pts[(j+1)%pts.length];
      const width=Math.hypot(u-x,w-z);
      if(width<.03)continue;
      const n=pos.length/3,cols=Math.max(1,Math.round(width/2.94)),rows=Math.round(h/3.26);
      vertex(x,0,z,0,0,color);vertex(u,0,w,cols,0,color);
      vertex(u,h,w,cols,rows,color);vertex(x,h,z,0,rows,color);
      idx.push(n,n+1,n+2,n,n+2,n+3);
    }
    const triangles=T.ShapeUtils.triangulateShape(pts.map(([x,z])=>new T.Vector2(x,z)),[]);
    const k=pos.length/3;
    for(const [x,z] of pts)vertex(x,h,z,.05,.05,roof);
    for(const [a,b,c] of triangles)idx.push(k+a,k+c,k+b);
  }
  city.plan.buildings.forEach(({p,h},id)=>{
    const ring=[];
    for(let i=0;i<p.length;i+=2)ring.push(localPoint(p[i],p[i+1]));
    if(!ring.some(([x,z])=>Math.abs(x)<138&&Math.abs(z)<168))return;
    fill(clip(ring,0,minX-1,-1),h,id);
    fill(clip(ring,0,maxX+1,1),h,id);
    const band=clip(clip(ring,0,minX-1,1),0,maxX+1,-1);
    fill(clip(band,1,minZ-1,-1),h,id);
    fill(clip(band,1,maxZ+1,1),h,id);
  });
  const m=surface(pos,uv,idx,new T.MeshLambertMaterial({side:T.DoubleSide,map:tile,vertexColors:true}),colors);
  m.receiveShadow=true;scene.add(m);
}

export function istiklalView(scene,city,mobile,elm){
  const b=batch(scene);
  const stone=paving(scene,mobile);
  const lanes=stoneLanes(scene,city,stone.map);
  backdrop(scene,city);tracks(b);
  const flag=school(scene,b);
  garden(scene,b,mobile,elm);
  b.seal();
  const car=streetcar(scene);
  let warned=false,clack=-1,previous=-1;
  return (time,climate,camera,sfx)=>{
    const t=tramAt(time);
    car.position.set(t.x,0,t.z);car.rotation.y=t.yaw;
    stone.roughness=.87-climate.wet*.66;
    stone.color.setScalar(1-.35*climate.wet);
    lanes.color.copy(stone.color);
    if(previous===time)return;
    previous=time;
    flag(time);
    const p=camera.position,dist=p.distanceToSquared(car.position);
    const close=dist<22**2;
    const approaching=close&&Math.abs(p.x-t.x)<4.2&&(p.z-t.z)*t.dir>2;
    const ring=t.dwell>.05&&t.dwell<.89&&close||t.speed>3&&approaching;
    if(ring&&!warned)sfx?.tram(car.position,true);
    warned=ring;
    if(close&&t.speed>2&&time>=clack){
      sfx?.tram(car.position,false);
      clack=time+2.22/t.speed;
    }
  };
}
