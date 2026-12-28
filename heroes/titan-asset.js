import * as T from '../vendor/three.module.min.js';
import {kickPhase} from '../combat.js?v=171';
import {rigAsset} from './rig-asset.js?v=166';

const asset=rigAsset('Titan · Ocak','assets/titan.glb?v=167',
  ['Kick','Hammer','Stride','Fault','Leap','Brace','Cast','Ram','Breath']);
export const {load:loadTitan,skin:titanSkin}=asset;

// Her karede yalnız etkin çekimi örnekle. Yerde ayak kilidi, havada
// gövde yönü ve darbelerin ikincil salınımı oyun tarafından çözülür.
const q=new T.Quaternion();
const saturate=x=>Math.min(1,Math.max(0,x));
export function sampleTitan(h,state,t,phase,limp,kick,dt){
  if(!asset.clips||!h.mesh.geometry.name)return;
  const m=h.motion, pose=h.titanPose??={joints:{},weight:0,clock:0};
  const vy=state.vel?.[1]||0;
  const speed=Math.hypot(state.vel?.[0]||0,state.vel?.[2]||0);
  let name='Breath',u=t/asset.clips.Breath.duration%1,w=.85,mirror=false;
  if(state.held||state.caught||state.grip||state.parry||state.pound||limp>.55){
    pose.weight=0;pose.name='';return;
  }
  if(state.ram){
    name='Ram';u=.47+.08*Math.sin(t*22);w=1;
  }else if(state.rock){
    name='Cast';u=.08+.29*state.rock;w=1;
  }else if(state.leap){
    name='Brace';u=.61-.49*state.leap;w=1;
  }else if(state.seismic){
    name='Fault';u=1-state.seismic/.55;
  }else if(state.kick>0){
    name='Kick';u=kickPhase(state.kick);w=1;
  }else if(state.powerT>0){
    name='Fault';u=1-state.powerT/.55;
  }else if(state.burst){
    name='Ram';u=1-state.burst/.34;
  }else if(phase<1){
    name='Hammer';u=phase<.5?phase*2/3:(1+4*(phase-.5))/3;mirror=m.hand<0;
  }else if(state.shotT>0){
    name='Cast';u=1-state.shotT/.3;
  }else if(!state.ground&&!state.planted&&state.jumps!==undefined){
    name='Leap';u=.47-vy/96;
  }else if(state.land>0){
    name='Brace';u=1-state.land/.32;
  }else if(speed>1&&state.ground){
    name='Stride';u=(h.body.stride/(2*Math.PI)+.5)%1;
    w=saturate(speed/8)*.92;
  }
  if(name!==pose.name){
    pose.clock=0;
    pose.name=name;
    pose.joints={};
  }
  pose.clock+=dt;
  pose.weight=w*(1-limp)*(state.preview?1:saturate(pose.clock*(name==='Breath'?8:34)));
  const clip=asset.clips[name];
  for(const lane of clip.tracks){
    const key=mirror?lane.bone.replace(/-?1$/,s=>s==='1'?'-1':'1'):lane.bone;
    q.fromArray(lane.sample.evaluate(saturate(u)*clip.duration));
    if(mirror){q.y=-q.y;q.z=-q.z;}
    const joint=pose.joints[key]??=new T.Euler();
    joint.setFromQuaternion(q);
  }
  pose.bend=name==='Fault'?Math.sin(Math.PI*saturate(u*1.21))*.87:name==='Brace'?.58*(1-u):0;
}
