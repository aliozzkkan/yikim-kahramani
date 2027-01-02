import * as T from '../vendor/three.module.min.js';
import {kickPhase} from '../combat.js?v=171';
import {sonic} from '../solar-kit.js?v=186';
import {rigAsset} from './rig-asset.js?v=166';

const asset=rigAsset('Solar · Şafak','assets/solar.glb?v=188',
  ['Kick','Breath','Hover','Takeoff','Cruise','Sunrush','Brake','Jab','Cross','Uppercut','Focus','Ray','Helios','Lift','Launch','Sonic','Dive','Crash','Touchdown']);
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
    accel:0,brake:0,drive:0,combo:0,lastPhase:1,voice:0,beat:0,star:0,load:0,release:0,dive:0,grasp:0,rush:0};
  const ground=state.planted||(state.ground&&Math.abs(state.tilt||0)<.32);
  const lost=Math.max(0,(p.lastVelocity||0)-speed);
  p.lastVelocity=speed;
  if(state.crash>0&&(p.lastImpact||0)<state.crash)p.collision=.52;
  p.lastImpact=state.crash||0;
  p.collision=Math.max(0,(p.collision||0)-dt);
  if(ground&&p.air&&lost>8)p.landing=.52;
  p.landing=Math.max(0,(p.landing||0)-dt);
  p.air=!ground;
  const drive=ground?0:Math.max(fly,ease(speed,6,23)*.85);
  const blend=state.preview?1:1-Math.exp(-dt*18);
  const firing=!!state.laser;
  const yaw=state.yaw||0,delta=yaw-(p.turnFrom??yaw);
  p.turnFrom=yaw;
  const slew=T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta))/Math.max(.01,dt),-3,3);
  p.follow=T.MathUtils.lerp(p.follow||0,firing?slew:0,1-Math.exp(-dt*11));
  p.sight=T.MathUtils.lerp(p.sight||0,firing?T.MathUtils.clamp(state.pitch||0,-1.18,1.18):0,1-Math.exp(-dt*16));
  p.lever=T.MathUtils.lerp(p.lever||0,state.gripSide||0,1-Math.exp(-dt*13));
  p.light+=((firing?1:0)-p.light)*(1-Math.exp(-(firing?37:12)*dt));
  p.laserAge=firing?p.laserAge+dt:0;
  // Ses darbeleri ve hüzmenin yükleme anı fizik saatini izler. Düşük
  // kare hızında da isabet ile pozun evresi birbirinden uzaklaşmaz.
  const speaking=state.sonic>0||state.sonicBeat>0;
  const pulse=1-(state.sonicBeat||0)/sonic.interval;
  p.voice+=((speaking?1:0)-p.voice)*(1-Math.exp(-dt*(speaking?36:14)));
  p.beat=speaking?Math.sin(Math.PI*ease(pulse,0,1))*(1-pulse)*1.68:0;
  const ult=state.ult||0;
  p.load=ult?ease(7-ult,0,2):0;
  p.release=ult?ease(5-ult,0,.16):0;
  p.star=ult?ease(7-ult,0,.26)*ease(ult,0,.26):0;
  p.kickback=(firing?Math.sin(32*p.laserAge)*Math.exp(-11*p.laserAge):0)
    +(ult?Math.sin(23*Math.max(0,5-ult))*Math.exp(-5*Math.max(0,5-ult)):0);
  p.rush+=((state.dash?ease(speed,38,320):0)-p.rush)*blend;
  p.grasp+=((state.grip?1:0)-p.grasp)*(1-Math.exp(-dt*28));
  p.dive=state.pound?Math.min(1,p.dive+12*dt):0;
  if(drive>.4&&p.drive<=.4&&(!state.preview||state.transition)){p.accel=.33;p.brake=0;}
  if(p.drive>=.55&&drive<.55&&(!state.preview||state.transition)){p.brake=.36;p.accel=0;}
  p.drive=drive;
  p.flight+=(drive-p.flight)*blend;
  p.accel=Math.max(0,p.accel-dt);
  p.brake=Math.max(0,p.brake-dt);
  m.dustGuard=Math.max(0,(m.dustGuard||0)-dt*1.73);
  p.cover=(p.cover||0)+(m.dustGuard-(p.cover||0))*(1-Math.exp(-dt*21));
  const carrying=state.rubbleKg>0;
  const release=state.castRubble||0;
  p.hoist=carrying?Math.min(1,(p.hoist||0)+dt*1.75):0;
  p.gForce=((p.gForce||0)+(Math.min(1,lost/68)-(p.gForce||0))*(1-Math.exp(-dt*25)));
  p.carryLoad=clamp((state.rubbleKg||0)/1100);
  const held=(state.held&&!carrying)||state.caught||state.parry||state.seismic>0;
  p.weight=held?0:(1-limp)*(ground&&speed>1&&phase===1&&!firing&&!ult&&!speaking&&!state.grip&&!state.pound&&!state.powerT?.33:.96);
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
  if(state.pound){
    p.action='Dive';
    sample(p,'Dive',p.dive*.75+.25,.92);
  }else if(carrying||release){
    p.action=carrying?'Lift':'Launch';
    sample(p,p.action,carrying?p.hoist:1-release/.38,.96);
  }else if(state.grip){
    p.action='Grasp';
    sample(p,'Focus',.65,.79,false,p.flight);
  }else if(state.kick>0){
    p.action='Kick';
    p.weight=1-limp;
    sample(p,'Kick',kickPhase(state.kick));
  }else if(ult){
    p.action='Helios';
    // Aradaki kareleri tutarak göğüste topla, ikinci saniyede açıl.
    const u=ult>5?(.17*ease(7-ult,0,.52)):.17+.33*ease(5-ult,0,.42);
    sample(p,'Helios',u,p.star,false,p.flight*.88);
  }else if(state.powerT>0){
    p.action='Helios';
    const u=1-state.powerT/.55;
    sample(p,p.action,u,1-ease(u,.86,1),false,p.flight*.83);
  }else if(phase<1){
    p.action=state.strike==='uppercut'?'Uppercut':p.combo?'Jab':'Cross';
    const peak=p.action==='Jab'?.25:4/14;
    const u=phase<.25?phase*peak/.25:peak+(1-peak)*(phase-.25)/.75;
    sample(p,p.action,u,1-ease(u,.67,1),m.hand<0,p.flight);
  }else if(speaking&&!firing){
    p.action='Sonic';
    sample(p,'Sonic',.25+.39*ease(pulse,0,1),p.voice*.92,false,p.flight*.72);
  }else if(firing){
    p.action=p.laserAge<.15?'Focus':'Ray';
    sample(p,p.action,p.action==='Focus'?p.laserAge/.15:(p.laserAge-.15)/asset.clips.Ray.duration%1,
      1-p.flight*.36,false,p.flight*.46);
  }
  if(!p.action&&p.collision>0){
    p.action='Crash';
    sample(p,'Crash',1-p.collision/.52,ease(p.collision,0,.14));
  }else if(!p.action&&p.landing>0){
    p.action='Touchdown';
    sample(p,'Touchdown',1-p.landing/.52,ease(p.landing,0,.17));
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
  if(p.action==='Helios'&&!ult){
    const age=.55-state.powerT;
    const shock=Math.sin(27*Math.max(0,age-.085))*Math.exp(-5*Math.max(0,age-.085));
    j.torso.x+=.23*shock;j.head.x-=.14*shock;
  }
  const ray=p.action==='Ray'||p.action==='Focus';
  const voice=(p.action==='Sonic'||!p.action)?p.voice:0;
  const star=p.action==='Helios'?p.star:0;
  if(ray||voice>.001||star){
    const recoil=p.kickback+.72*voice*p.beat;
    const tension=ray?p.light*(.74+.26*ease(p.laserAge,.1,1.5)):0;
    const reach=star*p.release;
    const aim=T.MathUtils.clamp(state.pitch||0,-1.15,1.25)*Math.max(voice,star);
    j.torso.x+=.32*aim+.18*recoil-.11*voice-.08*reach;
    j.torso.y*=1-.87*Math.max(voice,star);
    j.torso.x+=.29*p.sight*tension;
    j.torso.y-=.092*p.follow*tension;
    j.torso.z-=.043*p.follow*tension;
    j.head.x+=.59*aim+.12*voice-.12*recoil-.05*tension;
    for(const s of [-1,1]){
      const arm=j['arm'+s],elbow=j['elbow'+s],hand=j['hand'+s];
      // Omuz açılırken ön kol gövdenin geri tepmesini karşılar.
      const press=voice*(.69+.31*p.beat);
      arm.y+=tension*(.047*p.follow+s*.10*p.sight);
      elbow.x+=.09*s*p.follow*tension;
      arm.x+=tension*(.18*p.sight-.049*s*p.follow)+press*.86+.24*tension-.22*recoil;
      arm.z+=s*(.43*press+.13*tension);
      elbow.x+=.26*voice+.21*tension-.21*recoil;
      hand.z+=s*(.25*press+.12*tension);
      if(star){
        arm.x+=(.52+.78*p.release+1.22*p.flight-.19*recoil-arm.x)*star;
        arm.z+=(s*(.3-.18*p.release)-arm.z)*star;
        elbow.x+=(1.65-1.38*p.release+.14*recoil-elbow.x)*star;
        hand.x+=star*(.28+.14*p.load);
      }
      arm.x+=.65*aim;
      j['kit'+s].z-=s*(.19*tension+.38*press+.17*reach);
      j['knee'+s].x-=(.105*press+.09*tension+.18*reach)*(1-p.flight);
    }
  }
  if(p.action==='Lift'||p.action==='Launch'){
    // Ağırlık merkezi çift elle öne taşınır. Atışta önce bacak,
    // sonra omuz ve en son bilek açılır.
    const load=p.carryLoad;
    const initial=carrying?ease(p.hoist,.32,.71):ease(release,.16,.32);
    const blendWeight=initial*.82;
    const original=p.saved??={};
    for(const key in j)(original[key]??=new T.Euler()).copy(j[key]);
    const reach=carrying?0:Math.sin(Math.PI*(1-release/.38));
    const pitch=T.MathUtils.clamp(state.pitch||0,-.8,.82);
    j.torso.x=-.13-.14*load+.37*reach;
    j.torso.z=.09*reach-.19*p.lever*(.39+load);j.head.x=.13+.11*load-.21*reach+.42*pitch;
    for(const s of [-1,1]){
      j['arm'+s].set(2.42+pitch*.46+reach*.33,s*.11,s*(.36-.21*reach));
      j['arm'+s].y+=.13*p.lever;
      j['elbow'+s].x=.58+.24*load-.47*reach+.19*s*p.lever;
      j['hand'+s].z=s*(.61-.39*reach);
      j['knee'+s].x=-.27-.28*load+.23*reach;
      j['leg'+s].x=.24+.18*load+s*.14;
      j['kit'+s].z=-s*(.34+reach*.12);
    }
    // Preserve the authored lift and throw arcs. Only bias the hold
    // towards the loaded grip as the arms reach the object's mass centre.
    for(const key in original){
      const a=original[key],b=j[key];
      b.x=a.x+(b.x-a.x)*blendWeight;
      b.y=a.y+(b.y-a.y)*blendWeight;
      b.z=a.z+(b.z-a.z)*blendWeight;
    }
    if(!carrying)p.weight*=ease(release,0,.13);
  }
  if(p.action==='Dive'||p.action==='Grasp'){
    // Dalışta omuzları kapatıp sağ yumruğu öne al. Kavramada rakibi
    // iki elle çekerken dirsekleri ve dizleri aynı anda kilitleme.
    const dive=p.action==='Dive';
    if(dive&&p.dive<.96)return;
    j.torso.x=dive?-.085:-.19;
    j.torso.y=dive?.12:-.12;
    j.head.x=dive?.28:.16;
    for(const s of [-1,1]){
      const lead=s===1;
      const draw=p.grasp*(.68+.11*Math.sin(t*6));
      j['arm'+s].set(dive?(lead?3.02:2.82):1.63-.36*draw+p.flight,
        s*(dive?.08:.22),s*(dive?.13:.22+draw*.1));
      j['elbow'+s].x=dive?(lead?.08:.33):.26+.55*draw;
      j['knee'+s].x=dive?-.12-(lead?.36:0)*(1-p.dive):lead?-.57:-.21;
      j['leg'+s].x=dive?.05*s:lead?.45:-.16;
      j['kit'+s].z=-s*(dive?.1:.36);
    }
  }
  if(!p.action){
    // Yakın göçmede çeneyi indir, yön değiştiren gövdeyle sol kolu siper et.
    if(p.cover>.002){
      const guard=p.cover;
      j['arm-1'].x+=guard*1.12;j['arm-1'].z-=guard*.39;
      j['elbow-1'].x+=guard*1.34;j['hand-1'].z-=guard*.35;
      j.head.x-=guard*.33;j.head.y-=guard*.34;
      j.torso.x-=guard*.19;j.torso.y+=guard*.31;
      j['knee1'].x-=guard*.21;
    }
    const pitch=clamp(-(state.tilt||0)/1.57);
    j.head.x+=(pitch-1)*p.flight*.88;
    if(ground)j.torso.x-=.34*m.land;
    for(const s of [-1,1]){
      j['kit'+s].z-=.16*m.bank*p.flight;
      j['arm'+s].z+=.22*m.bank*p.flight;
      j['arm'+s].x-=p.rush*(s<0?.18:.02);
      j['kit'+s].z+=s*.12*p.rush;
      j['leg'+s].x+=.12*s*p.rush*m.bank;
      // Darbe sonrası ağırlığı tek dizde karşılayıp yeniden yüksel.
      if(ground&&m.land>0){
        j['leg'+s].x+=m.land*(s<0?.82:.25);
        j['knee'+s].x-=m.land*(s<0?1.09:.54);
      }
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
