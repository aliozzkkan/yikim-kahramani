import * as T from '../vendor/three.module.min.js';
import {kickPhase} from '../combat.js?v=167';
import {rigAsset} from './rig-asset.js?v=166';

const asset=rigAsset('Solar · Şafak','assets/solar.glb?v=167',
  ['Kick','Breath','Hover','Takeoff','Cruise','Sunrush','Brake','Jab','Cross','Uppercut','Focus','Ray','Helios']);
export const {load:loadSolar,skin:solarSkin}=asset;
const clamp=v=>Math.max(0,Math.min(1,v));
const ease=(x,lo,hi)=>T.MathUtils.smoothstep(x,lo,hi);
const q=new T.Quaternion(),tilt=new T.Quaternion(),axis=new T.Vector3(1,0,0);
const order=new T.Euler();

// Aynı iskelet üzerinde uçuş, yumruk ve bakış katmanlarını örnekle.
// Sağa ve sola atılan yumruklar aynı temas anını paylaşır.
function sample(p,name,u,weight=1,mirror=false,flight=0){
  const clip=asset.clips[name];
  for(const lane of clip.tracks){
    const key=mirror?lane.bone.replace(/-?1$/,s=>s==='1'?'-1':'1'):lane.bone;
    const joint=p.bones[key]??=new T.Quaternion();
    q.fromArray(lane.sample.evaluate(clamp(u)*clip.duration)).normalize();
    if(mirror){q.y=-q.y;q.z=-q.z;}
    let mix=weight;
    if(flight){
      if(key.startsWith('leg')||key.startsWith('knee'))mix*=1-flight;
      if(key.startsWith('arm'))q.premultiply(tilt.setFromAxisAngle(axis,flight*1.3));
      if(key==='head')q.premultiply(tilt.setFromAxisAngle(axis,flight*1.15));
    }
    if(mix>=1)joint.copy(q);else joint.slerp(q,mix);
  }
}

export function sampleSolar(h,state,t,phase,limp,kick,dt,fly,speed){
  if(!asset.clips||!h.mesh.geometry.name)return;
  const m=h.motion,p=h.solarPose??={bones:{},joints:{},laserAge:0,light:0,flight:0,
    accel:0,brake:0,drive:0,combo:0,lastPhase:1};
  const ground=state.planted||(state.ground&&Math.abs(state.tilt||0)<.32);
  const drive=ground?0:Math.max(fly,ease(speed,6,23)*.85);
  const blend=state.preview?1:1-Math.exp(-dt*18);
  const firing=!!state.laser;
  p.light+=((firing?1:0)-p.light)*(1-Math.exp(-(firing?37:12)*dt));
  p.laserAge=firing?p.laserAge+dt:0;
  if(drive>.4&&p.drive<=.4&&(!state.preview||state.transition)){p.accel=.33;p.brake=0;}
  if(p.drive>=.55&&drive<.55&&(!state.preview||state.transition)){p.brake=.36;p.accel=0;}
  p.drive=drive;
  p.flight+=(drive-p.flight)*blend;
  p.accel=Math.max(0,p.accel-dt);
  p.brake=Math.max(0,p.brake-dt);
  const held=state.held||state.caught||state.grip||state.parry||state.pound||state.slamCd>.81;
  p.weight=held?0:(1-limp)*(ground&&speed>1&&phase===1&&!firing&&!state.powerT?.33:.96);
  if(phase<p.lastPhase-.12&&!held)p.combo=(p.combo+1)%2;
  p.lastPhase=phase;
  p.action='';
  if(!p.weight)return;
  p.base=ground?'Breath':'Hover';
  const loop=name=>(t/asset.clips[name].duration)%1;
  sample(p,p.base,loop(p.base));
  if(p.flight>.005){
    const boost=state.dash?clamp(.55+.15*(state.dashLevel||1)):ease(speed,41,84);
    sample(p,'Cruise',loop('Cruise'),p.flight);
    if(boost)sample(p,'Sunrush',loop('Sunrush'),boost*p.flight);
    if(p.flight>.45)p.base=boost>.5?'Sunrush':'Cruise';
  }
  if(p.accel>0){
    p.base='Takeoff';
    sample(p,p.base,.21+.79*(1-p.accel/.33),ease(p.accel,0,.09));
  }else if(p.brake>0){
    p.base='Brake';
    sample(p,p.base,.16+.84*(1-p.brake/.36),ease(p.brake,0,.13));
  }
  // Güç, yakın dövüş ve lazer için fizik işçisinin zamanını izle.
  if(state.kick>0){
    p.action='Kick';
    p.weight=1-limp;
    sample(p,'Kick',kickPhase(state.kick));
  }else if(state.powerT>0){
    p.action='Helios';
    const u=1-state.powerT/.55;
    sample(p,p.action,u,1-ease(u,.86,1),false,p.flight*.83);
  }else if(phase<1){
    p.action=state.strike==='uppercut'?'Uppercut':p.combo?'Jab':'Cross';
    const peak=p.action==='Jab'?.25:4/14;
    const u=phase<.25?phase*peak/.25:peak+(1-peak)*(phase-.25)/.75;
    sample(p,p.action,u,1-ease(u,.67,1),m.hand<0,p.flight);
  }else if(firing){
    p.action=p.laserAge<.15?'Focus':'Ray';
    sample(p,p.action,p.action==='Focus'?p.laserAge/.15:(p.laserAge-.15)/asset.clips.Ray.duration%1,
      1-p.flight*.36,false,p.flight*.46);
  }
  for(const key in p.bones){
    const v=p.joints[key]??=new T.Euler();
    v.setFromQuaternion(p.bones[key]);
    // Kol, dik eksenin ötesine geçerken yanlış yöne dönmesin.
    if(key.startsWith('arm')&&v.x< -2)v.x+=Math.PI*2;
  }
  const j=p.joints;
  j.torso.z-=.19*m.bank*p.flight;
  j.head.z+=.13*m.bank*p.flight;
  if(p.action==='Helios'){
    const age=.55-state.powerT;
    const shock=Math.sin(27*Math.max(0,age-.085))*Math.exp(-5*Math.max(0,age-.085));
    j.torso.x+=.23*shock;j.head.x-=.14*shock;
  }
  if(!p.action){
    const pitch=clamp(-(state.tilt||0)/1.57);
    j.head.x+=(pitch-1)*p.flight*.88;
    for(const s of [-1,1]){
      j['kit'+s].z-=.16*m.bank*p.flight;
      j['arm'+s].z+=.22*m.bank*p.flight;
    }
  }
}

// Çıkışlar, yüzün ışıklı gözleriyle aynı yerel koordinatlarda.
// Hedefe bakarken boynun yan ve düşey hareketine anatomik sınır koy.
const inverse=new T.Quaternion(),dir=new T.Vector3(),center=new T.Vector3();
export function aimSolar(h,end,weight=1){
  if(!h.solarPose||!weight)return;
  h.head.getWorldPosition(center);
  h.head.parent.getWorldQuaternion(inverse).invert();
  dir.copy(end).sub(center).normalize().applyQuaternion(inverse);
  const yaw=T.MathUtils.clamp(Math.atan2(-dir.x,-dir.z),-1.15,1.15);
  const pitch=T.MathUtils.clamp(Math.asin(T.MathUtils.clamp(dir.y,-1,1)),-1.1,1.54);
  order.set(pitch,yaw,0,'YXZ');
  h.head.quaternion.slerp(q.setFromEuler(order),clamp(weight));
  h.head.updateWorldMatrix(false,true);
}
