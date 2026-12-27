import {lockScore} from './combat.js';
import * as THREE from './vendor/three.module.min.js';
import {chapters, chapterFor, focusPoint} from './campaign.js?v=166';

const $=id=>document.getElementById(id);
const write=(node,s)=>{ if(node.textContent!==s)node.textContent=s; };
const target=new THREE.Vector3(),ndc=new THREE.Vector3(),axis=new THREE.Vector3();
const clamp=THREE.MathUtils.clamp;

// Bir düzlemde ince halkalar, akan kademeler ve kenarda ışıma.
function field(color) {
  const mat=new THREE.ShaderMaterial({
    uniforms:{t:{value:0},tint:{value:new THREE.Color(color)},charge:{value:0}},
    vertexShader:`varying vec2 p;
      void main(){p=(uv-.5)*2.4;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float t,charge;uniform vec3 tint;varying vec2 p;
      void main(){
        float r=length(p),a=atan(p.y,p.x);
        float arc=step(.2,fract(a*1.90986-t*.16));
        float tick=step(.92,fract(a*15.27887+t*.25));
        float rim=abs(r-.99);
        float core=smoothstep(.97,1.,cos(a*3.+t*1.7));
        float energy=.93*exp(-rim*88.)+.39*exp(-rim*16.);
        energy+=arc*.65*exp(-abs(r-1.06)*112.)+tick*.8*smoothstep(.86,.87,r)*(1.-smoothstep(.93,.94,r));
        energy+=core*exp(-rim*24.)*1.2+.48*exp(-abs(r-charge)*42.)*step(.001,charge);
        gl_FragColor=vec4(tint+vec3(.42)*smoothstep(.87,1.6,energy),energy);
        #include <colorspace_fragment>
      }`,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4),mat);
}
function storyView(scene,camera,map) {
  const c=chapterFor(map), n=chapters.indexOf(c);
  const gate=field(0x36f7dc), pulse=field(0xff3321);
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(1),new THREE.MeshStandardMaterial({
    color:0x152432,metalness:.55,roughness:.23,emissive:0x087e91,flatShading:true}));
  const cage=new THREE.LineSegments(new THREE.EdgesGeometry(core.geometry),new THREE.LineBasicMaterial({color:0xcefff8}));
  cage.scale.setScalar(1.13);core.add(cage);
  const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.085,.4,45,8,1,true),
    new THREE.MeshBasicMaterial({color:0x46ffe0,transparent:true,opacity:.48,depthWrite:false,blending:THREE.AdditiveBlending}));
  const dangerWall=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,44,1,true),
    new THREE.MeshBasicMaterial({color:0xff342c,transparent:true,opacity:.15,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true}));
  dangerWall.material.forceSinglePass=true;
  scene.add(gate,pulse,core,pillar,dangerWall);
  const main=$('storyHUD'),objective=$('directive'),intro=$('chapterIntro'),pointer=$('zonePointer'),bar=$('bossBar'),danger=$('danger');
  main.hidden=false;
  let stage='',entered=0;
  return (state,t)=>{
    const s=state.story;
    if(!s||s.stage==='intro')return;
    if(stage!==s.stage) {
      stage=s.stage;entered=state.game.elapsed;
      intro.hidden=stage==='guards';
      intro.firstElementChild.textContent=stage==='signal'?'KIRILMA HATTI   /   0'+(n+1)+'   ·   '+c.city:'BÖLÜM SONU';
      intro.children[1].textContent=stage==='signal'?c.title:c.boss;
      intro.lastElementChild.textContent=stage==='signal'?c.brief:c.reveal;
      intro.getAnimations().forEach(a=>a.cancel());
      if(!intro.hidden)intro.animate([{opacity:0},{opacity:1}],{duration:380});
    }
    const since=state.game.elapsed-entered;
    if(since>(stage==='signal'?5:2.6) || stage==='signal' && s.index>0)intro.hidden=true;
    const boss=state.bots.find(b=>b.boss);
    objective.hidden=!!boss;
    gate.visible=!!s.target;
    pointer.hidden=!gate.visible;
    core.visible=pillar.visible=gate.visible && n!==0;
    if(gate.visible) {
      target.fromArray(s.target);
      const range=target.distanceTo(axis.fromArray(state.player.pos));
      const size=[7.5,18,4.8][n];
      gate.position.copy(target);
      gate.scale.setScalar(size);
      if(n===1)gate.rotation.set(-Math.PI/2,0,0);
      else gate.lookAt(camera.position);
      gate.material.uniforms.t.value=t;
      gate.material.uniforms.charge.value=n===1?s.charge/12:n===2?s.charge:0;
      core.position.copy(target);
      core.rotation.set(t*.54,t*.67,t*.29);
      core.scale.setScalar((n===1?1.3:2.15)+Math.sin(t*4)*.14);
      pillar.position.copy(target);pillar.position.y-=22.5;
      ndc.copy(target).applyMatrix4(camera.matrixWorldInverse);
      const behind=ndc.z>=0;
      if(behind){ndc.z=-Math.max(.1,ndc.z);ndc.x=Math.sign(ndc.x||1)*1000;}
      ndc.applyMatrix4(camera.projectionMatrix);
      const x=clamp((ndc.x+1)*innerWidth/2,56,innerWidth-56);
      const y=clamp((1-ndc.y)*innerHeight/2,innerHeight*.23,innerHeight*.74);
      const offset=Math.abs(x-innerWidth*.5)<54 && Math.abs(y+42-innerHeight*.5)<36 ? 70 : 0;
      pointer.style.transform='translate('+Math.round(x+offset)+'px,'+Math.round(y)+'px) translate(-50%,42px)';
      write(pointer,(behind||Math.abs(ndc.x)>1?ndc.x>0?'↗ ':'↖ ':'◇ ')+Math.ceil(range)+' m');
      write(objective.firstChild,c.goal);
      const p=n===1?s.charge/12:(s.index+s.charge)/3;
      write(objective.children[1],n===1?(s.inZone?'Yayın sürüyor  ':'Alana dön  ')+Math.floor(s.charge)+' / 12 sn':(s.index+1)+' / 3');
      objective.lastElementChild.style.transform='scaleX('+p+')';
    } else if(!boss){
      write(objective.firstChild,'Muhafızları durdur');
      write(objective.children[1],state.game.leftBots+' kaldı');
      objective.lastElementChild.style.transform='scaleX(1)';
    }
    bar.hidden=!boss;
    if(boss){
      write(bar.firstChild,c.boss+(s.rage?'  /  ÖFKE':''));
      write(bar.children[1],Math.ceil(boss.hp)+' / '+boss.maxHp);
      bar.lastElementChild.style.transform='scaleX('+boss.hp/boss.maxHp+')';
    }
    const w=s.warning;
    danger.hidden=!w;
    pulse.visible=dangerWall.visible=!!w;
    if(w){
      pulse.position.fromArray(w.center);
      pulse.rotation.x=-Math.PI/2;
      pulse.scale.setScalar(w.radius);
      pulse.material.uniforms.t.value=t*2;
      pulse.material.uniforms.charge.value=1-w.time/w.duration;
      dangerWall.position.copy(pulse.position);
      dangerWall.scale.set(w.radius,w.kind===0?8:w.kind===1?62:13,w.radius);
      dangerWall.material.opacity=.08+.15*(1-w.time/w.duration);
      const safe=w.inside===false;
      const counter=w.time<=.36 && w.counter;
      danger.classList.toggle('safe',safe||counter);
      const cue=counter?'Şimdi kontra yap':safe?'Güvendesin':w.cue||c.hint;
      write(danger,cue+'   ·   '+w.time.toFixed(1)+' sn');
    }
  };
}
export function encounters(scene,camera,map,mode,player,settings) {
  const story=mode==='hikaye'?storyView(scene,camera,map):null;
  const streak=$('streak'),hint=$('combatHint');
  const names={jab:'Direkt',uppercut:'Aparkat',kick:'Bitirici tekme',spike:'Yere çakma',throw:'Fırlatma'};
  let lock=0;
  function findTarget(st){
    if(lock===-1)return st.story?.target;
    return st.bots.find(b=>b.id===lock && b.hp>0)?.pos;
  }
  return {
    get lock(){return lock;},
    unlock(){lock=0;},
    aimPoint(st,forward,out){
      const pt=lock && st && findTarget(st);
      if(pt)focusPoint(out,target.fromArray(pt),player.pos,forward);
      return out;
    },
    toggle(st){
      if(lock){const switchToFoe=lock===-1 && st?.story?.inZone;lock=0;if(!switchToFoe)return;}
      if(!st)return;
      if(st.story?.target && !st.story.inZone){lock=-1;return;}
      let best=Infinity;
      for(const b of st.bots){
        const training=mode==='antrenman';
        const ray=target.fromArray(b.pos).sub(training?camera.position:player.pos);
        const d=ray.length(), angle=1-ray.normalize().dot(camera.getWorldDirection(axis));
        const score=lockScore(1-angle,d,b.covered,training);
        if(b.hp>0 && score<best){ lock=b.id;best=score; }
      }

    },
    aim(st,dt){
      if(!lock || !st)return;
      if(st.player.grip){lock=0;return;}
      let pos=findTarget(st);
      if(!pos){
        lock=0;
        this.toggle(st);
        pos=findTarget(st);
        if(!pos)return;
      }
      const dir=target.fromArray(pos).sub(player.pos);
      if(lock===-1 && st.story?.inZone && dir.length()<9)return;
      const yaw=Math.atan2(-dir.x,-dir.z), pitch=Math.atan2(dir.y,Math.hypot(dir.x,dir.z));
      const diff=yaw-player.yaw, k=1-Math.exp(-dt*14);
      player.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*k;
      player.pitch+=(clamp(pitch,-1.44,1.44)-player.pitch)*k;
    },
    draw(st,t,battle){
      if(!st)return;
      if(story)story(st,t);
      const p=st.player;
      for(const [id,actor] of battle.bots)actor.tag.classList.toggle('locked',id===lock);
      streak.hidden=!p.chain;
      if(p.chain){
        write(streak.firstChild,p.chain+'×');
        write(streak.children[1],names[p.strike]+'  ·  '+(mode==='antrenman'?p.damage.toLocaleString('tr-TR'):p.damage));
        streak.lastElementChild.style.transform='scaleX('+p.chainTime/1.65+')';
      }
      const touch=document.body.classList.contains('touch');
      const txt=p.grip ? (touch?'TUT  Fırlat   /   ÇAKIL  Yere indir':'G  Fırlat    ·    X  Yere çak') :
        st.story?.inZone && lock<=0 ? (touch?'Çubuğu bırak   ·   KİLİT ile rakibe dön':'W’yi bırak   ·   L ile kilidi değiştir') :
        mode==='antrenman' ? (touch||st.training?.online?'':lock?'L   Kilidi bırak    ·    T   Kamera':st.game.elapsed<14?'L   Kilitlen    ·    J J K   Seri vuruş    ·    T   Kamera':'') :
        lock ? (touch?'Kilit etkin':'L   ·   Kilidi bırak') :
        st.story?.target?(touch?'KİLİT  /  Çubukla ilerle':'L   Hedefe kilitlen    ·    W   İlerle') :
        mode==='mahalle' && st.game.elapsed<10 ? (touch?'KİLİT ile rakip seç':'L   Hedefe kilitlen    ·    T   Kamera') :
        st.bots.length && st.game.elapsed<17 && mode!=='mahalle' ? (touch?'Yaklaş ve üç kez vur':'L   Kilitlen    ·    J J K   Seri vuruş    ·    G   Yakala'):'';
      hint.hidden=!txt || !!st.story?.warning;
      if(txt)write(hint,touch?txt:txt.replace(/\b[A-Z]\b/g,k=>settings.bind[k]||k));
    }
  };
}
