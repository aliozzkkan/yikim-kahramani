import * as T from '../vendor/three.module.min.js';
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

// Vuruşun tepe karesi sunucunun temas anına, geri tepme silahın atış
// aralığına kilitli. Kollar silahı taşırken ayaklar yürümeye devam eder.
export function sampleSuit(h,state,t,phase,limp,kick,contact,speed,fly,dt){
  const clips=suits[h.id]?.clips;
  if(!clips||!h.mesh.geometry.name)return;
  const p=h.suitPose??={joints:{},weights:{}},m=h.motion;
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
    u=phase<contact?phase/contact*5/18:(5+13*(phase-contact)/(1-contact))/18;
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
