import {squareView} from './taksim-view.js?v=182';
import {tramModel} from './pera-tram.js?v=182';
import {resource} from './resources.js';
import * as T from './vendor/three.module.min.js';
import {localPoint,railX,rails,stationZ,agaZ,terminalZ,gate,trees} from './istiklal.js?v=182';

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

// Sabit cadde elemanlarını mobilde tekil nesnelere ayırmadan ayıkla.
// Parçanın çevrel küresi ve pay, bakış az değiştiğinde yeniden kullanılır.
function streetCut(){
  const sets=[],vp=new T.Matrix4(),frustum=new T.Frustum(),last=new T.Quaternion(),pos=v();
  let fov=0,aspect=0;
  function register(mesh,list){
    const entries=list.map(([m,col])=>{
      const size=v().setFromMatrixScale(m);
      const p=v().setFromMatrixPosition(m);
      return {m,col,bounds:new T.Sphere(p,2.5+.5*size.length()),fine:size.lengthSq()<1};
    });
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    sets.push({mesh,entries,indices:[]});
  }
  function update(camera){
    if(aspect===camera.aspect&&Math.abs(fov-camera.fov)<.5&&pos.distanceToSquared(camera.position)<1
      &&Math.abs(last.dot(camera.quaternion))>.99995)return;
    last.copy(camera.quaternion);pos.copy(camera.position);fov=camera.fov;aspect=camera.aspect;
    vp.makeRotationFromQuaternion(last).setPosition(pos).invert().premultiply(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(vp);
    for(const {mesh,entries,indices} of sets){
      let count=0,changed=false;
      for(let i=0;i<entries.length;i++){
        const {m,col,bounds,fine}=entries[i];
        if(!frustum.intersectsSphere(bounds))continue;
        const d2=pos.distanceToSquared(bounds.center);
        if(fine&&d2>88**2||bounds.radius<8&&d2>210**2)continue;
        if(indices[count]!==i){
          indices[count]=i;changed=true;
          mesh.setMatrixAt(count,m);mesh.setColorAt(count,col);
        }
        count++;
      }
      mesh.count=count;
      if(changed)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
    }
  }
  return {register,update};
}

// Yüzlerce parmaklık, doğrama, lamba ve ray için ayrı çizim çağrısı açma.
function batch(parent,mobile=false,street=false){
  const blocks=[],rounds=[],lights=[],labels=[];
  const cut=street?streetCut():null;
  const detail=[],starts=new Map();
  // Vagonun içi aynı çizimin sonunda durur. Uzaklaşırken yalnızca
  // örnek sayısı değişir, GPU tamponu veya matrisi yeniden oluşturulmaz.
  function nearDetail(){
    for(const list of [blocks,rounds,lights])starts.set(list,list.length);
    return show=>{for(const {mesh,start,end} of detail)mesh.count=show?end:start;};
  }
  const unit=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,street?(mobile?6:10):(mobile?10:18));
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
    const solid=mobile?new T.MeshLambertMaterial():new T.MeshStandardMaterial({roughness:.63,metalness:.17});
    for(const [list,geo,mat] of [[blocks,unit,solid],[rounds,round,solid],[lights,unit,new T.MeshBasicMaterial({color:new T.Color(2.75,2.25,1.85)})]]){
      if(!list.length)continue;
      const mesh=new T.InstancedMesh(geo,mat,list.length);
      list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.castShadow=mesh.receiveShadow=mat===solid;
      cut?.register(mesh,list);
      if(starts.has(list)){
        mesh.computeBoundingSphere();
        detail.push({mesh,start:starts.get(list),end:list.length});
      }
      parent.add(mesh);
    }
    if(!labels.length)return;
    const pos=[],uv=[],index=[],n=labels.length;
    const map=paint(512,Math.min(2048,96*n),c=>{
      c.scale(1,c.canvas.height/(96*n));
      labels.forEach(({text,x,y,z,w,h,yaw,bg,ink,serif},i)=>{
        c.save();c.translate(0,96*i);
        if(street||text.includes('TAKSİM')){c.fillStyle=bg;c.fillRect(0,0,512,96);}
        if(street){c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(6,6,500,84);}
        c.font=(street?'bold 62px ':'bold 78px ')+(serif?'serif':'sans-serif');c.textAlign='center';c.textBaseline='middle';
        c.fillStyle=ink;if(text==='34'){
          c.translate(256,51);c.scale(4.16,1);c.fillText(text,0,0,109);
        }else c.fillText(text,256,52,473);c.restore();
        for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
          pos.push(x+(a-.5)*w*Math.cos(yaw),y+(b-.5)*h,z-(a-.5)*w*Math.sin(yaw));
          uv.push(.003+.994*a,1-(i+.985-b*.97)/n);
        }
        const k=i*4;index.push(k,k+1,k+2,k,k+2,k+3);
      });
    });
    parent.add(surface(pos,uv,index,new T.MeshBasicMaterial({map,alphaTest:street?0:.2})));
  }
  return {box,glow,pole,rod,label,seal,cut,nearDetail};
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
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.repeat.set(108,252);
  // Mermerin doğal damarını kesme taş dokusuna bir kere işle.
  // Görüntü gelene kadar yerel derz dokusu kullanılabilir.
  new T.ImageLoader().load(resource('assets/pera-marble.jpg').href,img=>{
    const ctx=tile.image.getContext('2d');
    ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.45;
    ctx.drawImage(img,0,0,1024,1024);ctx.restore();tile.needsUpdate=true;
  });
  const material=new T.MeshStandardMaterial({map:tile,roughness:.88,metalness:.035,
    bumpMap:mobile?null:tile,bumpScale:.014});
  const ground=new T.Mesh(new T.PlaneGeometry(576,1344).rotateX(-pi/2).translate(0,0,-430),material);
  if(mobile)ground.renderOrder=7;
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
    for(let i=1;i<road.pts.length;i++){
      let [x0,z0]=road.pts[i-1],[x1,z1]=road.pts[i];
      const z=(z0+z1)*.5;
      const edge=z<-165?railX(z)+sign*4.55:sign>0?5.9:-4.55;
      const bounds=sign*edge;
      if(Math.max(sign*x0,sign*x1)<=bounds)continue;
      if(sign*x0<bounds){z0+=(z1-z0)*(edge-x0)/(x1-x0);x0=edge;}
      if(sign*x1<bounds){z1+=(z0-z1)*(edge-x1)/(x0-x1);x1=edge;}
      const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz),width=road.w*.39;
      const strip=(a,b,value)=>{
        const n=pos.length/3;
        for(const [u,t] of [[a,0],[b,0],[b,1],[a,1]]){
          pos.push(x0+dx*t-dz/len*u,.004,z0+dz*t+dx/len*u);
          uv.push(u/384,t*len/896);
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

function tracks(b,mobile){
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
  for(let step=-654;step<=111;step+=18){
    // Pasajların yazılarını ve açık kapılarını boş bırak.
    const z=step===-132?-124:step===-24?-20:step;
    for(const side of [-1,1]){
      const center=railX(z,false);
      const x=center+(side<0?-4.35:z<-90?4.61:6.4);
      pole(iron,x,2.98,z,.072,5.96);
      pole(iron,x,.48,z,.137,.96);
      for(const y of [.06,.93,5.76])pole(gold,x,y,z,.154,.056);
      pole(iron,x,5.97,z,.14,.125);
      rod(iron,v(x,5.88,z),v(center,5.643,z),.014);
      if((step+150)%36===0){
        const u=x-side*.73;
        box(iron,(x+u)/2,4.31,z,.88,.052,.057);
        box(iron,(x+u)/2,4.07,z,.886,.045,.065,0,0,-.54*side);
        pole(iron,u,4.57,z,.203,.476);
        glow(u,4.584,z,.328,.347,.331,0xffdaa0);
        pole(gold,u,4.833,z,.227,.074);
      }
    }
  }
  for(let z=-625;z<103;z+=4){
    if([-518,-449,-425,-395,-343,-299,-265,-206,-179,-134,-93,-78,-42,-13,0,29,50,89].some(c=>Math.abs(z-c)<4))continue;
    const offset=z<-78||z>75?railX(z,false):0;
    for(const x of [offset-3.84,offset+(z<-78?4.09:5.35)]){
      pole(iron,x,.36,z,.081,.72);
      if(!mobile)pole(iron,x,.06,z,.136,.12);
      box(gold,x,.58,z,.164,.035,.164);
    }
  }
  for(const [name,x,z] of [['BALO SOKAĞI',-9,-96.9],['TURNACIBAŞI SOKAĞI',7.78,-95.2]]){
    pole(iron,x,1.53,z,.051,3.06);
    box(iron,x,2.92,z,1.75,.357,.092);
    label(name,x,2.92,z+.051,1.73,.331,0,'#9e1920','#fff8ed');
    label(name,x,2.92,z-.051,1.73,.331,pi,'#9e1920','#fff8ed');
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
  for(const [name,z] of [['HÜSEYİN AĞA CAMİİ',agaZ],['TAKSİM',terminalZ]]){
    const x=railX(z)+3.26;
    pole(iron,x,1.59,z,.064,3.18);
    box(iron,x,2.973,z,2.88,.542,.118);
    for(const side of [-1,1])label(name,x,2.973,z+.068*side,2.86,.51,side>0?0:pi,'#991922','#ffffff');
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
      box(gold,x,3.055,a,.081,.096,.081,0,.74);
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
  // Altın ışınlı alınlık, yan kapıların kıvrımları ve merkez madalyon.
  for(let i=-14;i<=14;i++){
    const a=i*pi/29,r=1.03+.77*Math.abs(Math.sin(a));
    box(gold,x-.096,4.69+r*.5*Math.cos(a),z+r*.5*Math.sin(a),.059,r,.038,0,a);
  }
  for(const d of [-1,1]){
    for(let k=0;k<18;k++){
      const a=k*pi/9;
      box(gold,x+1.31+.83*Math.cos(a),2.023+.83*Math.sin(a),z+d*2.57,.31,.06,.055,0,0,a+pi/2);
    }
  }
  for(const [x0,r,c] of [[.148,.409,gold],[.192,.348,iron],[.221,.255,gold]])
    rod(c,v(x-x0,5.092,z),v(x-x0+.05,5.092,z),r);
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
function backdrop(scene,city,mobile){
  const {maxZ}=city.bounds,minX=-46,maxX=46,minZ=-644;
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
  const seen=new Set();
  // Aynı malzeme ve indeks tamponu üzerinde kuzey-güney aralığını daralt.
  const strips=[];
  const buildings=city.plan.buildings.concat(Object.values(city.north.buildings));
  buildings.forEach(({p,h},id)=>{
    const key=p[0]+','+p[1]+','+p[2]+','+p[3];
    if(seen.has(key))return;
    seen.add(key);
    const ring=[];
    for(let i=0;i<p.length;i+=2)ring.push(localPoint(p[i],p[i+1]));
    if(!ring.some(([x,z])=>Math.abs(x)<138&&z>minZ&&z<maxZ+77))return;
    strips.push({ring,h,id,z:ring[0][1]});
  });
  const ranges=[];
  for(const {ring,h,id,z} of strips.sort((a,b)=>a.z-b.z)){
    ranges.push({z,start:idx.length});
    fill(clip(ring,0,minX-1,-1),h,id);
    fill(clip(ring,0,maxX+1,1),h,id);
    const band=clip(clip(ring,0,minX-1,1),0,maxX+1,-1);

    fill(clip(band,1,maxZ+1,1),h,id);
  }
  const m=surface(pos,uv,idx,new T.MeshLambertMaterial({side:T.DoubleSide,map:tile,vertexColors:true}),colors);
  if(mobile)m.renderOrder=8;
  m.receiveShadow=true;scene.add(m);
  let last=Infinity;
  const radius=mobile?280:415;
  return z=>{
    if(Math.abs(last-z)<4)return;
    last=z;
    const at=z0=>{
      let a=0,b=ranges.length;
      while(a<b){
        const mid=(a+b)>>1;
        if(ranges[mid].z<z0)a=mid+1;else b=mid;
      }
      return ranges[a]?.start??idx.length;
    };
    const start=at(z-radius),end=at(z+radius);
    m.visible=end>start;
    m.geometry.setDrawRange(start,end-start);
  };
}

export function istiklalView(scene,city,mobile,elm){
  const b=batch(scene,mobile,true);
  const stone=paving(scene,mobile);
  const lanes=stoneLanes(scene,city,stone.map);
  const sideStreets=backdrop(scene,city,mobile);
  tracks(b,mobile);
  const campus=new T.Group();scene.add(campus);
  const flag=school(campus,b);
  garden(campus,b,mobile,elm);
  b.seal();
  const {car,interior}=tramModel(scene,mobile,batch,paint);
  const square=squareView(scene,mobile,{batch,paint,random});
  let warned=false,clack=-1,previous=-1;
  return (time,climate,camera,sfx)=>{
    square(camera,time,climate);
    sideStreets(camera.position.z);
    campus.visible=camera.position.z>(mobile?-256:-396);
    const t=city.tramAt(time);
    car.position.set(t.x,0,t.z);car.rotation.y=t.yaw;
    stone.roughness=.87-climate.wet*.66;
    stone.color.setScalar(1-.35*climate.wet);
    lanes.color.copy(stone.color);
    b.cut?.update(camera);
    const dist=camera.position.distanceToSquared(car.position);
    car.visible=dist<(mobile?246:391)**2;
    interior(dist<(mobile?19:39)**2);
    if(previous===time)return;
    previous=time;
    if(campus.visible)flag(time);
    const p=camera.position;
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
