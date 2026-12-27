import * as T from '../vendor/three.module.min.js';
import {salvo,arcInterval} from '../combat.js?v=167';
import {skillRules} from '../roster.js?v=166';
import {rigAsset} from './rig-asset.js?v=166';
const names={vega:'Vega · Kırağı',volta:'Volta · Fırtına',vortex:'Vortex · Girdap',
  pulse:'Pulse · Türbin',esik:'Eşik · Usturlap',hukum:'Hüküm · Kuşatma'};
const required=['Breath','Air','Rush','Strike','Fire','Power','Guard','Kick','Stop','Flinch','Land','Signature'];
const suits=Object.fromEntries(Object.entries(names).map(([id,name])=>
  [id,rigAsset(name,'assets/'+id+'.glb?v=166',required)]));
export const loadSuit=(id,bytes,lite)=>suits[id].load(bytes,lite);
export const suitSkin=(id,bones,lite)=>suits[id].skin(bones,lite);
const clamp=x=>Math.max(0,Math.min(1,x));
const q=new T.Quaternion();
const smooth=T.MathUtils.smoothstep;
const ray=new T.Vector3(),goal=new T.Vector3(),hand=new T.Vector3();
const world=new T.Quaternion(),turn=new T.Quaternion();
const peaks={vega:7.75,volta:8.5,vortex:7.75,pulse:6.5,esik:8,hukum:7.75};

// Vuruşun tepe karesi sunucunun temas anına, geri tepme silahın atış
// aralığına kilitli. Kollar silahı taşırken ayaklar yürümeye devam eder.
export function sampleSuit(h,state,t,phase,limp,kick,contact,speed,fly,dt){
  const clips=suits[h.id]?.clips;
  if(!clips||!h.mesh.geometry.name)return;
  const p=h.suitPose??={joints:{},weights:{}},m=h.motion;
  // Bir önceki karenin güç pozunu karıştırıcıya geri besleme. Aksi
  // halde aynı hedefe bakan bilek 120 Hz'de 30 Hz'den çok döner.
  if(p.applied){
    for(const [rotation,base] of p.overlay)rotation.copy(base);
    p.applied=false;
  }
  p.weight=(state.held||state.caught||state.grip||state.pound||
    state.slamCd>.81||state.parry||state.windup)?0:1-limp;
  if(!p.weight){p.action='';return;}
  const ground=state.planted||state.ground;
  const moving=ground?smooth(speed,.5,6):0;
  let name=ground?'Breath':'Air',u=t/clips[name].duration%1;
  const gate=h.id==='esik'&&state.moveCd>5.12;
  const rush=state.burst||state.thrust||gate;
  const id=h.id;
  p.stop=Math.max(0,(p.stop||0)-dt);
  p.brake=ground?Math.max(speed,(p.brake||0)-dt*20):0;
  if(speed<3&&p.brake>4&&!state.preview){p.stop=.32;p.brake=0;}
  const signature=state.hook||id==='volta'&&m.age<.45||id==='pulse'&&m.age<.38||
    id==='vortex'&&ground&&speed>25&&Math.abs(m.bank)>.21||
    id==='esik'&&state.collapse>0||id==='hukum'&&state.ward>0;
  if(state.kick>0){
    name='Kick';u=1-state.kick/.46;
  }else if(state.hit>.05&&!state.knock){
    name='Flinch';u=1-state.hit;p.weight=.88;
  }else if(signature&&phase===1&&(m.age>.235||state.hook)){
    name='Signature';
    u=state.hook?.28+.064*Math.sin(t*8):id==='pulse'?.2+.34*Math.abs(Math.sin((m.age-.235)*33)):
      id==='volta'?clamp((m.age-.235)/.215):id==='esik'?clamp(1-state.collapse/.42):.31+.065*Math.sin(t*7);
  }else if(m.age<.55){
    name='Power';u=m.age/.55;
  }else if(phase<1){
    name='Strike';
    // Bilek, zırhlı omuzdan daha geç ileri gelir. Her klibin el
    // erişiminin en yüksek olduğu kareyi aynı fizik anına yerleştir.
    const peak=peaks[id];
    u=(phase<contact?phase/contact*peak:peak+(18-peak)*(phase-contact)/(1-contact))/18;
  }else if(state.hook||state.shotT>0){
    name='Fire';
    const elapsed=.3-state.shotT;
    u=state.hook?2/14:elapsed<.1?(1+elapsed*30)/14:(4+50*(elapsed-.1))/14;
  }else if(rush){
    name='Rush';
    const duration=h.id==='vega'?.21:h.id==='volta'?.28:.34;
    u=state.burst?1-state.burst/duration:gate?1-(state.moveCd-5.12)/.38:.41+Math.sin(t*8)*.09;
  }else if(ground&&state.land>0){
    name='Land';u=1-state.land/.32;
  }else if(ground&&p.stop){
    name='Stop';u=1-p.stop/.32;
  }else if(state.wardT>0||m.guard){
    name='Guard';u=.5+Math.sin(t*6)*.13;
  }
  p.action=name;
  const clip=clips[name],flip=name==='Strike'&&m.hand<0||name==='Flinch'&&state.impactX<0;
  if(name!==p.last){p.joints={};p.last=name;}
  for(const lane of clip.tracks){
    const key=flip?lane.mirror:lane.bone;
    q.fromArray(lane.sample.evaluate(clamp(u)*clip.duration)).normalize();
    if(flip){q.y=-q.y;q.z=-q.z;}
    const joint=p.joints[key]??=new T.Euler();
    joint.setFromQuaternion(q);
    const lower=key.startsWith('leg')||key.startsWith('knee');
    let weight=lower?1-moving:name==='Breath'?1-moving*.89:1;
    if(name==='Kick')weight=1;
    if(name==='Flinch'){
      joint.x*=state.impactZ<0?-1:1;
      joint.z*=.5+Math.abs(state.impactX||0);
    }
    if(fly){
      if(key==='head')joint.x+=1.13*fly;
      if(name==='Fire'||name==='Strike'){
        if(key.startsWith('arm'))joint.x+=1.24*fly;
        if(lower)weight*=1-fly;
      }
    }
    if(key==='torso'){
      joint.z-=m.bank*(id==='vortex'?.55:ground?.12:.24);
      if(state.hook)joint.x+=.21*Math.sin(t*6);
    }
    if(id==='vega'&&state.hook&&key==='arm1')joint.x+=.33*(state.tension??clamp(speed/35))-.14;
    if(id==='pulse'&&name==='Signature'&&key.startsWith('arm'))joint.x+=.2*Math.sin(u*11);
    p.weights[key]=weight;
  }
}

function skillJoints(h){
  const {head,torso,hands,arms,kit,elbows,body}=h;
  let nodes;
  switch(h.id){
    case 'vega': nodes=[arms[1],torso,body.waist,head];break;
    case 'volta': nodes=[head,body.neck,torso,hands[0],elbows[1]];break;
    case 'pulse': nodes=[kit[0],kit[1],body.limbs[0].shoulder,body.limbs[1].shoulder,torso];break;
    case 'vortex': nodes=[body.waist,head,...arms];break;
    case 'esik': nodes=[...hands,...arms,kit[0],kit[1],head];break;
    case 'hukum': nodes=[elbows[0],body.waist,hands[1],head,torso];break;
  }
  return nodes.map(node=>[node.rotation,new T.Euler()]);
}
function savePose(h){
  const p=h.suitPose;
  p.overlay??=skillJoints(h);
  for(const [rotation,base] of p.overlay)base.copy(rotation);
  p.applied=true;
}

// Blender pozundan sonra hedefe ve zamana bağlı küçük eklemleri çöz.
// Saldırı zamanları, hasarı hesaplayan fizik işçisiyle ortak.
export function followSkill(h,s,dt){
  const m=h.motion,age=m.age,id=h.id;
  if(s.knock||s.caught||s.held||s.kick||s.grip||s.pound)return;
  if(id==='vega'&&(s.hook||s.release)){
    savePose(h);
    if(s.hook){
      const arm=h.arms[1];
      arm.getWorldPosition(ray);
      goal.fromArray(s.hook).sub(ray).normalize();
      h.hands[1].getWorldPosition(hand).sub(ray).normalize();
      arm.parent.getWorldQuaternion(world).invert();
      turn.setFromUnitVectors(hand.applyQuaternion(world),goal.applyQuaternion(world));
      const pull=clamp(s.tension||0);
      world.identity();
      turn.rotateTowards(world,Math.max(0,turn.angleTo(world)-.96-.25*pull));
      arm.quaternion.premultiply(turn);
      h.torso.rotation.z-=.16*pull;
    }else if(s.release){
      const recoil=Math.sin(Math.PI*s.release/.7);
      h.body.waist.rotation.y+=recoil*.38;
      h.head.rotation.y-=recoil*.2;
    }
  }else if(id==='volta'&&s.chainAim){
    savePose(h);
    h.head.getWorldPosition(ray);
    goal.fromArray(s.chainAim).sub(ray).normalize();
    h.group.getWorldQuaternion(world).invert();
    goal.applyQuaternion(world);
    const yaw=T.MathUtils.clamp(Math.atan2(-goal.x,-goal.z),-.92,.92);
    h.head.rotation.y+=yaw*.6;h.body.neck.rotation.y+=yaw*.16;
    h.torso.rotation.y+=yaw*.25;
    const spark=age<5*arcInterval?Math.sin(Math.PI*(age%arcInterval)/arcInterval):0;
    h.hands[0].rotation.x-=.38*spark;
    h.elbows[1].rotation.x+=.13*spark;
  }else if(id==='pulse'&&age<.26){
    savePose(h);
    for(let i=0;i<3;i++){
      const u=(age-i*salvo.step)/.112;
      if(u<0||u>=1)continue;
      const push=Math.sin(Math.PI*Math.sqrt(u))*(1-u);
      const side=i%2;
      h.kit[side].rotation.x+=push*.29;
      h.body.limbs[side].shoulder.rotation.x-=push*.19;
      h.torso.rotation.y+=push*(side?.16:-.16);
      h.torso.rotation.x+=push*.12;
    }
  }else if(id==='vortex'){
    const lean=m.bank*smooth(Math.hypot(s.vel?.[0]||0,s.vel?.[2]||0),7,28);
    if(!lean)return;
    savePose(h);
    h.body.waist.rotation.z-=lean*.26;
    h.head.rotation.z+=lean*.12;
    h.arms[lean>0?0:1].rotation.z+=lean*.6;
  }else if(id==='esik'&&s.collapse){
    savePose(h);
    const seal=smooth(.42-s.collapse,0,.42);
    for(let i=0;i<2;i++){
      const side=i?1:-1;
      h.hands[i].rotation.y+=side*.82*seal;
      h.arms[i].rotation.z-=side*.38*seal;
      h.kit[i].rotation.z+=side*seal*1.5;
    }
    h.head.rotation.x-=.22*seal;
  }else if(id==='hukum'&&(s.ward||s.cage||m.shieldLoad>.001)){
    savePose(h);
    const load=s.ward?1-s.ward/skillRules.hukum.shield:0;
    const guard=h.motion.shieldLoad||0;
    m.shieldLoad=guard+(load-guard)*(1-Math.exp(-dt*21));
    h.elbows[0].rotation.x+=.58*m.shieldLoad;
    h.body.waist.rotation.z-=.17*m.shieldLoad;
    const t=skillRules.hukum.period*(skillRules.hukum.hits.length-1);
    if(s.cage>0){
      const lock=Math.max(0,t+.16-s.cage)%skillRules.hukum.period;
      const recoil=Math.exp(-10*lock);
      h.hands[1].rotation.y+=.47*recoil;h.head.rotation.x-=.14*recoil;
      h.torso.rotation.x-=.17*recoil;
    }
  }
}
