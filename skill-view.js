import * as T from './vendor/three.module.min.js';
import {heroById} from './roster.js?v=160';
import {heroLight} from './heroes/light.js?v=160';

// Geçit, çekim alanı, kalkan ve mermi izleri aynı ışık tamponunu paylaşır.
// Kaya ve havan çekirdekleri dönerek ilerleyen katı, örneklenmiş gövdelerdir.
export function skillView(scene,low){
  const light=heroLight(scene,low?900:1800);
  const solid=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.75,flatShading:true}),80);
  solid.count=0;solid.frustumCulled=false;solid.visible=false;scene.add(solid);
  const hue=new T.Color(),mat=new T.Matrix4(),dir=new T.Vector3(),q=new T.Quaternion();
  const zAxis=new T.Vector3(0,0,1),events=[];
  const tau=2*Math.PI;
  function portal(x,y,z,yaw,r,age,rev){
    const k=rev?-1:1;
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
    const b=light.world(mat.makeRotationY(t*.8).setPosition(p.x,p.y,p.z),0xffac33);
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
  function step(state,dt,t,player,bots,remotes){
    if(!state)return;
    light.begin();solid.count=0;
    if(state.player.anchor){
      const [x,y,z]=state.player.anchor;
      const b=light.world(mat.makeTranslation(x,y-.8,z),0x5effcd);
      b.arc(0,0,0,1.2,t,tau*state.player.returnT/3,.057,.97,'xz');
      b.arc(0,0,0,1,t,tau,.027,.84,'xz');
      b.flare(0,.32,0,.72,.36);
    }
    if(state.player.ward)shield(player,t,state.player.ward/42);
    for(const a of state.bots){
      const p=bots.get(a.id)?.h.group.position;
      if(!p)continue;
      if(a.ward)shield(p,t,a.ward/42);
      if(a.pins){
        const b=light.world(mat.makeTranslation(p.x,p.y+1.28,p.z),0x75ddff);
        for(let j=0;j<a.pins;j++)b.flare(.18*j-.08,0,0,.125,1);
      }
    }
    for(let i=events.length-1;i>=0;i--){
      const e=events[i],f=e.fx;
      e.age+=dt;
      if(f[0]==='gate'){
        if(e.age>.76){events.splice(i,1);continue;}
        const yaw=Math.atan2(f[4]-f[1],f[6]-f[3]),r=1.22*Math.sin(Math.PI*e.age/.76)**.39;
        portal(f[1],f[2],f[3],yaw,r,e.age,false);
        portal(f[4],f[5],f[6],yaw,r,e.age,true);
      }else{
        if(e.age>2){events.splice(i,1);continue;}
        const r=remotes.get(f[1]);
        if(r)shield(r.hero.group.position,t,1);
      }
    }
    for(const [hero,x,y,z,age,index] of state.fields){
      const well=hero==='esik',k=age/(well?.84:.88),r=well?13-7*k:11-3*index;
      const b=light.world(mat.makeTranslation(x,y,z),heroById(hero).color);
      b.arc(0,-.68,0,r,t,tau,.101,.85,'xz');
      b.arc(0,-.65,0,r*.94,t,tau,.042,.68,'xz');
      if(well){
        b.flare(0,0,0,1.7,.87);
        for(let j=0;j<5;j++){
          let a=t*6+j*tau/5,u=r*Math.cos(a),v=r*Math.sin(a);
          for(let n=1;n<=16;n++){
            const s=n/16,px=r*(1-s)*Math.cos(a+s*3),pz=r*(1-s)*Math.sin(a+s*3);
            b.line(u,s*2-.8,v,px,s*2-.675,pz,.074,.64);
            u=px;v=pz;
          }
        }
      }else{
        for(let j=0;j<4;j++){
          const a=j*Math.PI/2+age;
          b.line(r*Math.cos(a),-.66,r*Math.sin(a),0,-.66,0,.041,.67);
        }
        b.line(0,0,0,0,90,0,.07+Math.pow((age%.44)/.44,3)*.34,.64);
      }
    }
    for(const [n,id,x,y,z,vx,vy,vz] of state.shots){
      const h=heroById(id),r=h.weapon.radius*.58;
      const u=t*7+n;
      q.setFromUnitVectors(zAxis,dir.set(vx,vy,vz).normalize());
      const b=light.world(mat.makeRotationFromQuaternion(q).setPosition(x,y,z),h.color);
      b.line(0,0,0,0,0,-Math.min(6,h.weapon.speed*.045),.085,.58);
      b.flare(0,0,.1,r*1.43,.81);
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
        solid.setMatrixAt(solid.count,mat);
        solid.setColorAt(solid.count++,hue.setHex(id==='titan'?0x765141:0xff7825));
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
    light.finish();
  }
  return {step,add(fx){if(events.length<24)events.push({fx,age:0});},light};
}
