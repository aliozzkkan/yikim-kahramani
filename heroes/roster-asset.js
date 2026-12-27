import * as T from '../vendor/three.module.min.js';
import {rigAsset} from './rig-asset.js?v=164';
const names={vega:'Vega · Kırağı',volta:'Volta · Fırtına',vortex:'Vortex · Girdap',
  pulse:'Pulse · Türbin',esik:'Eşik · Usturlap',hukum:'Hüküm · Kuşatma'};
const required=['Breath','Air','Rush','Strike','Fire','Power','Guard'];
const suits=Object.fromEntries(Object.entries(names).map(([id,name])=>
  [id,rigAsset(name,'assets/'+id+'.glb?v=164',required)]));
export const loadSuit=(id,bytes,lite)=>suits[id].load(bytes,lite);
export const suitSkin=(id,bones,lite)=>suits[id].skin(bones,lite);
const clamp=x=>Math.max(0,Math.min(1,x));
const q=new T.Quaternion();
const smooth=T.MathUtils.smoothstep;

// Vuruşun tepe karesi sunucunun temas anına, geri tepme silahın atış
// aralığına kilitli. Kollar silahı taşırken ayaklar yürümeye devam eder.
export function sampleSuit(h,state,t,phase,limp,kick,contact,speed,fly){
  const clips=suits[h.id]?.clips;
  if(!clips||!h.mesh.geometry.name)return;
  const p=h.suitPose??={joints:{},weights:{}},m=h.motion;
  p.weight=(state.held||state.caught||state.grip||state.pound||state.kick||kick||
    state.slamCd>.81||state.parry||state.windup)?0:1-limp;
  if(!p.weight){p.action='';return;}
  const ground=state.planted||state.ground;
  const moving=ground?smooth(speed,.5,6):0;
  let name=ground?'Breath':'Air',u=t/clips[name].duration%1;
  const gate=h.id==='esik'&&state.moveCd>5.12;
  const rush=state.burst||state.thrust||gate;
  if(m.age<.55){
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
  }else if(state.wardT>0||m.guard){
    name='Guard';u=.5+Math.sin(t*6)*.13;
  }
  p.action=name;
  const clip=clips[name],flip=name==='Strike'&&m.hand<0;
  for(const lane of clip.tracks){
    const key=flip?lane.mirror:lane.bone;
    q.fromArray(lane.sample.evaluate(clamp(u)*clip.duration)).normalize();
    if(flip){q.y=-q.y;q.z=-q.z;}
    const joint=p.joints[key]??=new T.Euler();
    joint.setFromQuaternion(q);
    const lower=key.startsWith('leg')||key.startsWith('knee');
    let weight=lower?1-moving:name==='Breath'?1-moving*.89:1;
    if(fly){
      if(key==='head')joint.x+=1.13*fly;
      if(name==='Fire'||name==='Strike'){
        if(key.startsWith('arm'))joint.x+=1.24*fly;
        if(lower)weight*=1-fly;
      }
    }
    if(key==='torso')joint.z-=m.bank*(ground?.12:.24);
    p.weights[key]=weight;
  }
}
