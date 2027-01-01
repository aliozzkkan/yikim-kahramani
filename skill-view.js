import * as T from './vendor/three.module.min.js';
import {instancedSkill,singularities,powerSurfaces} from './skill-models.js?v=171';
import {heroById,skillRules} from './roster.js?v=186';
import {starEmitter} from './solar-kit.js?v=186';
import {solarWaves} from './solar-wave.js?v=186';
import {heroLight} from './heroes/light.js?v=166';

// Geçit, çekim alanı, kalkan ve mermi izleri aynı ışık tamponunu paylaşır.
// Kaya ve havan çekirdekleri dönerek ilerleyen katı, örneklenmiş gövdelerdir.
export function skillView(scene,low){
  const waves=solarWaves(scene,low);
  const light=heroLight(scene,low?1700:3400);
  const basalt=instancedSkill(scene,'assets/boulder.glb?v=166',80),core=singularities(scene),surfaces=powerSurfaces(scene);
  const solid=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.75,flatShading:true}),80);
  solid.count=0;solid.frustumCulled=false;solid.visible=false;scene.add(solid);
  const hue=new T.Color(),mat=new T.Matrix4(),dir=new T.Vector3(),q=new T.Quaternion();
  const zAxis=new T.Vector3(0,0,1),events=[];
  const tau=2*Math.PI;
  function portal(x,y,z,yaw,r,age,rev){
    const k=rev?-1:1;
    surfaces.ring(mat.makeRotationY(yaw).scale(dir.set(r,r,1)).setPosition(x,y,z));
    const brush=light.world(mat.makeRotationY(yaw).setPosition(x,y,z),0x54ffcf);
    brush.arc(0,0,0,r,age,tau,.048,.98);
    brush.flare(0,0,0,r*1.14,.34);
    for(let i=0;i<8;i++){
      const a=k*age*3+i*tau/8;
      const c=Math.cos(a),s=Math.sin(a);
      brush.line(r*c,r*s,0,r*c*.74,r*s*.74,.11,.031,.89);
      brush.line(r*c*.74,r*s*.74,.11,r*.74*Math.cos(a+2.356),r*.74*Math.sin(a+2.356),.11,.015,.55);
    }
    const trim=light.world(mat,0xffba50);
    for(let i=0;i<4;i++)trim.arc(0,0,0,r*1.17,i*Math.PI/2-k*age*2,1.29,.03,.84);
  }
  function shield(p,t,ratio){
    const b=light.world(mat.makeRotationY(t*.8).setPosition(p.x,p.y,p.z),0x52efc7);
    for(let i=0;i<6;i++){
      const a=tau*i/6,x=1.13*Math.cos(a),z=1.13*Math.sin(a);
      const u=1.13*Math.cos(a+tau/6),v=1.13*Math.sin(a+tau/6);
      b.line(x,-.61,z,x,.71,z,.034,.44);
      b.line(x,.71,z,u,.71,v,.048,.65);
      b.line(x,-.61,z,u,-.61,v,.048,.65);
      b.line(x,.71,z,u*.48,1.21,v*.48,.024,.47);
      b.flare((x+u)/2,.06,(z+v)/2,.8,.13*ratio);
    }
    b.arc(0,.08*Math.sin(t*6),0,1.15,t,tau*ratio,.024,.87,'xz');
  }
  const starCenter=new T.Vector3(),muzzle=new T.Vector3(),endpoint=new T.Vector3(),coreMatrix=new T.Matrix4();
  function cable(start,end,t){
    const b=light.world(mat.makeTranslation(start.x,start.y,start.z),0x64d7ff);
    const x=end[0]-start.x,y=end[1]-start.y,z=end[2]-start.z;
    b.line(0,0,0,x,y,z,.064,.94);
    const u=(t*2)%1;
    b.flare(x*u,y*u,z*u,.21,.92);
    b.flare(x,y,z,.48,.96);
  }
  // Merkezler ve yarıçaplar simülasyondan gelir. Düşük ayarda telegraph ve
  // hedef sınırını koru, yalnızca ikincil motiflerin yoğunluğunu düşür.
  function zoneView([kind,x,y,z,age,r,dx,dy,dz,local],t,cam){
    if(kind==='portal'){portal(x,y,z,.16*Math.sin(t),1.55,t,false);return;}
    const color={star:0xffb234,dome:0x53ffae,magnet:0x995aff,storm:0xc1aaff,orbit:0x47ffeb,
      wire:0x47caff,blades:0x78eeff,void:0x4ef7cd,gravity:0x42ffc3}[kind];
    const b=light.world(mat.makeTranslation(x,y,z),color);
    if(kind==='star'){
      // İki avuç arasında biriken kor, atışla dışa açılır. Halkalar
      // yukarı ve aşağı nişan alırken de ışına dik kalır.
      const pov=local&&cam;
      const k=Math.min(1,age*.5),fire=Math.max(0,age-2);
      const release=Math.min(1,fire*6);
      const fade=Math.min(1,age*5,(7-age)*4);
      dir.set(dx,dy,dz).normalize();
      const size=starEmitter(endpoint,starCenter.set(x,y,z),dir,pov);
      const radius=(.23+.21*k+.15*release)*size;
      if(pov)q.copy(cam.quaternion);
      else q.setFromUnitVectors(zAxis,dir);
      const brush=light.world(mat.makeRotationFromQuaternion(q).setPosition(endpoint),0xff9021);

      const count=low?6:12;
      for(let i=0;i<count;i++){
        const phase=(age*1.8+i*.618)%1,a=i*tau/count+age*(1.5+k);
        const d=radius*(.42+1.46*(fire?phase:1-phase));
        const c=Math.cos(a),s=Math.sin(a),z=fire?phase*radius*(pov?-3:4):0;
        const w=radius*(fire?.028:.047);
        brush.line(d*c,d*s,z,d*(c*.84-s*.13),d*(s*.84+c*.13),z,w,fade*Math.sin(Math.PI*phase)*.86);
      }
      for(let i=0;i<3;i++){
        const a=i*tau/3+age*(2+2*k);
        brush.arc(0,0,0,radius*(1.33-.44*k+release*.33),a,1.38,radius*.064,fade*(.38+.41*k));
      }
      return;
    }
    if(kind==='dome'){
      const scale=r*Math.min(1,age*5,(8-age)*4);
      surfaces.dome(coreMatrix.makeScale(scale,scale,scale).setPosition(x,y,z));
      b.arc(0,-.7,0,scale,t,tau,.38,.95,'xz');
      for(let j=0;j<8;j++)b.arc(0,1,0,scale*.995,j*tau/8+t*.27,.57,.24,.48,'xz');
      return;
    }
    if(kind==='storm'||kind==='magnet'){
      // Cephede de zeminde de işaretin merkezi fiziksel temas noktası.
      const size=.94+.19*Math.sin(5*t);
      b.flare(0,.06,0,size,.76);
      b.arc(0,.07,0,size*1.35,t*2,tau,.09,.88,'xz');
      b.arc(0,0,0,size*1.35,-t*2,tau,.09,.8,'xy');
    }
    if(kind==='storm'){
      b.arc(0,12,0,9,t*1.5,5.8,.52,.24,'xz');
      b.arc(0,13,0,14,-t,4,.56,.15,'xz');
      return;
    }
    if(kind==='void'){
      const size=3.1*Math.min(1,age*2,6-age);
      if(core.count<core.instanceMatrix.count)core.setMatrixAt(core.count++,coreMatrix.makeScale(size,size,size).setPosition(x,y+1.3,z));
      for(let j=0;j<(low?4:8);j++){
        const k=(age*.83+j*.173)%1;
        b.arc(0,1.3+Math.sin(j)*k,0,2+(r-2)*(1-k)**2,t*5+j*3,2.1,.15,.71*k,'xz');
      }
    }
    if(kind==='orbit'){
      b.line(0,0,0,0,130,0,age<2?.19:.08,.59);
      b.arc(0,-.7,0,age<2?r*(1-age*.5):3,t,tau,.31,.93,'xz');
      for(let j=0;j<4;j++){
        const x=Math.cos(j*tau/4),z=Math.sin(j*tau/4);
        b.line(x*r,-.7,z*r,x*(r-4),-.7,z*(r-4),.22,.88);
      }
    }
    b.arc(0,-.72,0,r,t,tau,.17,.52,'xz');
    if(kind==='wire'){
      for(let j=0;j<12;j++){
        const a=j*tau/12;
        b.line(r*Math.cos(a),-1,r*Math.sin(a),r*Math.cos(a+.35),4,r*Math.sin(a+.35),.08,.64);
      }
      b.arc(0,4,0,r,-t,tau,.09,.76,'xz');
    }else if(kind==='blades'||kind==='magnet'||kind==='gravity'){
      for(let j=0;j<(low?4:7);j++){
        const blade=kind==='blades',u=t*(blade?11:3)+j*2;
        const h=blade?.76*Math.sin(u):((j*.58+t*2)%4)-.6;
        const width=r*(.72+.2*Math.sin(j+t));
        b.arc(0,h,0,width,u,1.8,blade?.17:.095,.79,'xz');
        b.line(width*Math.cos(u),h,width*Math.sin(u),r*Math.cos(u-.31),h+.21,r*Math.sin(u-.31),.12,.79);
      }
    }
  }
  function flash(f,age,t){
    const kind=f[0],storm=kind==='storm',tracer=kind==='tracer';
    const life=kind==='scar'?9:storm?.74:kind==='arc'?f[7]:tracer?.085:kind==='shards'?.32:.6;
    if(age>life)return false;
    const k=age/life,fade=1-k*k;
    const b=light.world(mat.makeTranslation(f[1],f[2],f[3]),storm||kind==='arc'?0xb08aff:
      tracer||kind==='skyfall'?0x56ffce:kind==='spikes'?0x70ffba:kind==='blades'?0x66dfff:kind==='nova'?f[5]||0x56ffce:0xff8029);
    if(kind==='skyfall'){
      const h=110*Math.max(0,1-k*7);
      b.line(0,h,0,0,124,0,2.6*fade,.48*fade);b.line(0,h,0,0,121,0,.72,fade);
      b.flare(0,h,0,5,fade);
    }else if(kind==='spikes'){
      for(let i=0;i<16;i++){
        const a=i*tau/16,r=f[4]*(i%2?.88:.56);
        const h=(3+2*Math.sin(i*19))*Math.sin(Math.PI*k)**.52;
        const dx=Math.cos(a)*r,dz=Math.sin(a)*r;
        surfaces.spike(coreMatrix.makeScale(1,h,1).setPosition(f[1]+dx,f[2]+h*.5,f[3]+dz));
        b.line(dx,0,dz,dx,h,dz,.34,.9*fade);
      }
    }else if(kind==='scar'){
      const r=f[4],n=low?6:11;
      for(let i=0;i<n;i++){
        const a=tau*i/n,x=r*Math.cos(a),z=r*Math.sin(a);
        b.line(x*.37,.043,z*.37,x,.04,z,.09,fade*.31);
        const w=r*(.18+.066*Math.sin(i*23))*Math.min(1,fade*3);
        basalt.put(coreMatrix.makeRotationY(i*.88).scale(dir.set(w,w*.42,w*.66)).setPosition(f[1]+x,f[2]+.015,f[3]+z));
      }
    }else if(kind==='rift'){
      const scale=Math.sin(Math.PI*k)**.7;
      for(let i=-1;i<=1;i++){
        const dx=f[5]*i*1.4,dz=-f[4]*i*1.4;
        const h=scale*(1.9-.75*Math.abs(i));
        basalt.put(coreMatrix.makeRotationX(i*.42).scale(dir.set(.78,h,.71)).setPosition(f[1]+dx,f[2]+.15,f[3]+dz));
        b.line(dx,-.3,dz,dx,h,dz,.34,fade*.64);
      }
    }else if(kind==='shieldEnd'){
      if(f[4]){
        for(let j=0;j<14;j++){
          const a=tau*j/14,r=1+2*k;
          b.line(Math.cos(a),.25,Math.sin(a),r*Math.cos(a),Math.sin(j*6)-k*k,r*Math.sin(a),.08,fade);
        }
      }else b.arc(0,.75-1.32*k,0,1.18*(1-k),0,tau,.05,fade,'xz');
    }else if(tracer){
      const x=f[4]-f[1],y=f[5]-f[2],z=f[6]-f[3];
      b.line(x*k,y*k,z*k,x,y,z,.049,fade);
      b.flare(x,y,z,.36,fade);
    }else if(storm||kind==='arc'){
      const x=storm?0:f[4]-f[1],y=storm?86:f[5]-f[2],z=storm?0:f[6]-f[3];
      const size=Math.min(3.3,Math.hypot(x,y,z)*.034);
      const seed=Math.floor(t*29)*13+f[1],n=storm?24:14;
      let a=0,c=0,d=0;
      for(let i=1;i<=n;i++){
        const s=i/n,w=size*Math.sin(s*Math.PI);
        const u=x*s+w*Math.sin(seed+i*71),v=y*s+.68*w*Math.cos(seed+i*23),h=z*s+w*Math.cos(seed+i*29);
        b.line(a,c,d,u,v,h,storm?.49:.126,fade);
        b.line(a,c,d,u,v,h,storm?1.49:.39,.27*fade);
        if(i%4===1)b.line(a,c,d,u+2*w,v-w,h-w,.16,fade*.73);
        a=u;c=v;d=h;
      }
      b.flare(x,y,z,storm?2:.71,fade);
      if(storm){
        b.flare(0,0,0,4,fade*(.73+.26*Math.cos(age*48)));
        b.arc(0,-.6,0,11*Math.sqrt(k),0,tau,.18,fade,'xz');
      }
    }else if(kind==='blades'){
      for(let i=0;i<3;i++){
        const a=i*tau/3;
        for(const sign of [-1,1]){
          const x=f[4]*Math.cos(a),z=f[4]*Math.sin(a);
          b.line(-x,-sign*4,-z,x,sign*4,z,.5*fade,.91*fade);
          b.flare(x*(k*2-1),sign*4*(k*2-1),z*(k*2-1),.85,fade);
        }
      }
    }else if(kind==='fault'){
      for(let i=0;i<12;i++){
        let x=0,z=0;
        for(let j=1;j<=8;j++){
          const a=i*tau/12+.094*Math.sin(i*13+j*33);
          const r=f[4]*Math.min(j/8,k*2),u=r*Math.cos(a),v=r*Math.sin(a);
          // Keep the near metre open. Only the travelling edge throws up a ridge.
          b.line(x,-.91,z,u,-.91,v,.14,fade*.73);
          if(j%2&&r>3.4){
            const ridge=Math.max(0,1-Math.abs(k*2-j/8)*3.2);
            b.line(u,-.89,v,u+.18,-.85+ridge*(.68+.33*Math.sin(i)),v,.16,fade*.64);
          }
          x=u;z=v;
          if(j/8>k*2)break;
        }
      }
    }else{
      const r=f[4]*Math.sqrt(k);
      for(let j=0;j<18;j++){
        const a=tau*j/18,x=r*Math.cos(a),z=r*Math.sin(a);
        b.line(x*.53,-.22,z*.53,x,k*(j%4),z,.19,fade);
      }
      b.arc(0,0,0,r,t,tau,.25,fade,'xz');
    }
    return true;
  }
  function step(state,dt,t,player,bots,remotes,cam,soft=false){
    if(!state)return;
    light.begin();solid.count=core.count=0;basalt.begin();surfaces.begin(t);
    core.material.uniforms.time.value=t;
    const p=state.player;
    if(cam)muzzle.set(.115,-.076,-.46).applyQuaternion(cam.quaternion).add(cam.position);
    else muzzle.copy(player).y+=.27;
    waves.step(state.sonic,soft);
    for(const zone of state.zones||[])zoneView(zone,t,cam);
    if(p.zip)cable(muzzle,p.zip,t);
    if(p.link){
      const b=light.world(mat.makeTranslation(muzzle.x,muzzle.y,muzzle.z),heroById(p.hero).color);
      const x=p.link[0]-muzzle.x,y=p.link[1]-muzzle.y,z=p.link[2]-muzzle.z;
      b.line(0,0,0,x,y,z,.14,.77);
      for(let i=0;i<6;i++){
        const k=(t*1.54+i/6)%1;
        b.flare(x*k,y*k,z*k,.31,.84);
      }
    }
    if(p.hook)cable(muzzle,p.hook,t);
    if(p.ward){
      const b=light.world(mat.makeRotationY(p.yaw||0).setPosition(player.x,player.y,player.z),0x67ffda);
      b.arc(0,.1,-1.32,1.17,t,tau*p.ward/100,.056,.95);
      b.flare(0,.1,-1.32,1.7,.21);
    }
    if(cam&&p.shotT>.21&&(p.hero==='volta'||p.hero==='pulse')){
      const b=light.world(mat.makeTranslation(muzzle.x,muzzle.y,muzzle.z),heroById(p.hero).color);
      b.flare(0,0,0,p.hero==='pulse'?.13:.085,.55*(p.shotT-.21)/.09);
    }
    for(let i=-1;i<state.bots.length;i++){
      const a=i<0?p:state.bots[i];
      const loc=a===p?player:bots.get(a.id)?.h.group.position;
      if(!loc)continue;
      if(a.hero==='esik')shield(loc,t,1);
      if(a.flight||a.rageT||a.ram||a.hero==='volta'&&a.ult){
        const b=light.world(mat.makeTranslation(loc.x,loc.y,loc.z),heroById(a.hero).color);
        const r=a.rageT?1.55:.86;
        for(let j=0;j<4;j++){
          const u=t*3+j*tau/4;
          b.arc(0,-.84+.09*Math.cos(u),0,r,u,1.11,.058,.76,'xz');
          if(a.flight)b.line(.38*Math.cos(u),-.79,.38*Math.sin(u),.2*Math.cos(u),-1.5-.45*Math.cos(u),.2*Math.sin(u),.084,.59);
        }
      }
      if(a.rock){
        const r=.25+a.rock*.72;
        const x=loc.x-Math.sin(a.yaw||0),z=loc.z-Math.cos(a.yaw||0),y=loc.y+(a.hero==='titan'?1.45:.5);
        const b=light.world(mat.makeTranslation(x,y,z),heroById(a.hero).color);
        if(a.hero==='titan')basalt.put(coreMatrix.makeRotationX(t).scale(dir.set(r,r,r)).setPosition(x,y,z));
        else b.flare(0,0,0,r*1.17,.84);
        b.arc(0,0,0,r,t*4,5,.06,.73,'xz');
      }
      if(a.hero==='pulse'&&a.powerT>0){
        const b=light.world(mat.makeTranslation(loc.x,loc.y,loc.z),0x55ffda);
        const strong=a.powerT>2.55;
        for(let k=0;k<3;k++)b.arc(0,k*.34-.34,0,.72,k*2-t*4,strong?5.45:2.7,strong?.056:.026,strong?.91:.47,'xz');
      }
      if(a.hook&&a!==p)cable(loc,a.hook,t);
      if(a.ward&&a!==p)shield(loc,t,a.ward/100);
      if(a.burst&&(a.hero==='vega'||a.hero==='vortex')){
        const b=light.world(mat.makeTranslation(loc.x,loc.y,loc.z),heroById(a.hero).color);
        const [x,y,z]=a.vel;
        for(let j=-1;j<=1;j++)b.line(0,.48*j,0,-x*.092,.48*j-y*.092,-z*.092,.16,.74);
        if(a.hero==='vortex')for(let j=0;j<3;j++)b.arc(0,j*.6-.6,0,1.25+j*.36,t*19+j*2,4,.16,.84,'xz');
      }
    }
    for(let i=events.length-1;i>=0;i--){
      const e=events[i],f=e.fx;
      e.age+=dt;if(e.age<0)continue;
      if(f[8]===true&&(f[0]==='arc'||f[0]==='tracer')){
        f[1]=muzzle.x;f[2]=muzzle.y;f[3]=muzzle.z;
      }
      if(f[0]==='gate'){
        if(e.age>.76){events.splice(i,1);continue;}
        const yaw=Math.atan2(f[4]-f[1],f[6]-f[3]),r=1.22*Math.sin(Math.PI*e.age/.76)**.39;
        portal(f[1],f[2],f[3],yaw,r,e.age,false);
        portal(f[4],f[5],f[6],yaw,r,e.age,true);
      }else{
        if(!flash(f,Math.min(e.age,e.first?.023:Infinity),t))events.splice(i,1);
        e.first=false;
      }
    }
    for(const [hero,x,y,z,age,index] of state.fields){
      const rule=skillRules[hero],k=age/(rule.period*(rule.hits.length-1));
      const prev=rule.radii[index-1],next=rule.radii[index];
      const r=prev+(next-prev)*Math.min(1,age/rule.period-index+1);
      const b=light.world(mat.makeTranslation(x,y,z),heroById(hero).color);
      b.arc(0,-.68,0,r,t,tau,.101,.85,'xz');
      b.arc(0,-.65,0,r*.94,t,tau,.042,.68,'xz');
      if(hero==='vortex'){
        // Çekim dıştan merkeze ilerler. Son kaldırmadan hemen önce yönü tersine çevir.
        const launch=k>.78;
        const cycle=launch?(k-.78)/.22:1-(k*2.56)%1;
        for(let j=0;j<12;j++){
          const a=j*tau/12+(launch?-1:1)*k*3;
          const d=r*(.14+.86*cycle),tail=d+(launch?-1.5:1.5);
          const x=Math.cos(a),z=Math.sin(a),y=launch?cycle*5.6-.6:-.55;
          b.line(x*tail,y-(launch?.95:0),z*tail,x*d,y,z*d,.083,.79);
          b.flare(x*d,y,z*d,.17,.78);
        }
        surfaces.cyclone(coreMatrix.makeScale(r,17.6,r).setPosition(x,y-.72,z));
        for(let i=0;i<6;i++){
          let u=0,v=0;
          for(let j=1;j<=22;j++){
            const s=j/22,a=t*9+i*tau/6+s*6;
            const size=r*(.17+.72*s*s),px=size*Math.cos(a),pz=size*Math.sin(a);
            b.line(u,(j-1)*.8-.72,v,px,j*.8-.72,pz,.18+s*.46,.73);
            u=px;v=pz;
          }
        }
      }
    }
    for(const [n,id,x,y,z,vx,vy,vz,ox,oy,oz,local,radius,missile] of state.shots){
      if(id==='vega')cable(local?muzzle:endpoint.set(ox,oy,oz),[x,y,z],t);
      const h=heroById(id),r=(radius??h.weapon.radius)*(id==='titan'||id==='esik'?1:.68);
      const u=t*7+n;
      q.setFromUnitVectors(zAxis,dir.set(vx,vy,vz).normalize());
      const b=light.world(mat.makeRotationFromQuaternion(q).setPosition(x,y,z),h.color);
      b.line(0,0,0,0,0,-Math.min(6,h.weapon.speed*.045),.085,.58);
      if(id!=='titan')b.flare(0,0,.1,r*1.43,.81);
      if(id==='pulse'){
        b.line(0,0,.5,0,0,-8,missile?.32:.082,.96);
        if(missile)b.flare(0,0,-.68,.72,.98);
        continue;
      }
      if(id==='vega')b.line(0,0,.55,0,0,-1.24,.062,1);
      else if(id==='vortex'){
        for(let i=0;i<3;i++)b.arc(0,0,-i*.15,r*1.48,u+i*2,2.7,.081,.84);
      }else if(id==='esik'){
        for(let i=0;i<6;i++){
          const a=i*tau/6+u;
          b.line(r*Math.cos(a),r*Math.sin(a),0,r*Math.cos(a+tau/3),r*Math.sin(a+tau/3),0,.038,.99);
        }
        b.arc(0,0,0,r*1.25,-u,tau,.047,.88);
      }else if(id==='titan'||id==='hukum'){
        b.arc(0,0,0,r*1.1,u,4.8,.044,.87);
        mat.makeRotationX(u).scale(dir.set(r,r*.92,r*.88)).setPosition(x,y,z);
        if(id==='titan'&&basalt.put(mat))continue;
        solid.setMatrixAt(solid.count,mat);
        solid.setColorAt(solid.count++,hue.setHex(id==='titan'?0x765141:0x095939));
      }else{
        b.flare(0,0,0,r,.98);
        for(let j=0;j<3;j++){
          const a=u*2+j*tau/3;
          const w=id==='volta'?r*1.15:r*.65;
          b.line(0,0,.25,Math.cos(a)*w,Math.sin(a)*w,0,.061,.95);
          b.line(Math.cos(a)*w,Math.sin(a)*w,0,0,0,-1,.055,.83);
        }
      }
    }
    solid.visible=solid.count>0;
    if(solid.visible){
      solid.instanceMatrix.needsUpdate=true;solid.instanceColor.needsUpdate=true;
    }
    basalt.finish();surfaces.finish();
    core.visible=core.count>0;
    if(core.visible)core.instanceMatrix.needsUpdate=true;
    light.finish();
  }
  const accepted=new Set(['skyfall','scar','rift','spikes','shieldEnd','gate','arc','storm','fault','nova','blades','tracer','shards']);
  return {step,basalt,waves,clear(){events.length=0;waves.step(null);},add(fx){
    if(!accepted.has(fx[0]))return false;
    if(events.length<48)events.push({fx,age:-(fx[0]==='storm'?fx[4]||0:fx[0]==='arc'?fx[9]||0:0),first:true});
    return true;
  },light};
}
