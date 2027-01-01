import {missingEnergy} from './combat.js?v=185';
import * as THREE from 'three';
import {chapterFor} from './campaign.js?v=171';
import {kits,heroById,skillRules} from './roster.js?v=186';
import {makeHero,poseHero} from './fighters.js';

const el=id=>document.getElementById(id);
const write=(target,message)=>{if(target.textContent!==message) target.textContent=message;};
const cameraVector = new THREE.Vector3(), predicted = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

// Uzak rakip ekran dışına çıktığında yönünü ve uzaklığını kenarda göster.
function locate(tag, at, camera, distance) {
  const p=cameraVector.copy(at);
  p.y+=1.65+distance*.032;
  p.applyMatrix4(camera.matrixWorldInverse);
  const behind=p.z>=-.1;
  if(behind){p.x=Math.abs(p.x)<.001?1:p.x;p.z=-Math.max(1,Math.abs(p.z));}
  p.applyMatrix4(camera.projectionMatrix);
  const outside=behind || Math.abs(p.x)>.86 || Math.abs(p.y)>.79;
  if(outside){
    if(behind && Math.abs(p.x)<1) p.x=Math.sign(p.x)||1;
    const k=Math.max(.01,Math.abs(p.x)/.86,Math.abs(p.y)/.79);
    p.x/=k;p.y/=k;
  }
  const x=clamp((p.x+1)*innerWidth*.5,58,innerWidth-58),y=clamp((1-p.y)*innerHeight*.5,40,innerHeight-70);
  tag.style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-100%)`;
  tag.classList.toggle('outside',outside);
  if(outside)tag.style.setProperty('--angle',Math.atan2(-p.y,p.x)+'rad');
}
function mount(b,scene,chapter){
  const h=makeHero(b.hero,{lite:!b.boss});
  if(b.boss){
    h.mesh.material.color.setHex(0x754e79);
    h.beamColor=chapter.hue;
    const seal=new THREE.Group();
    h.group.add(seal); seal.position.set(0,.46,.32);
    const crystal=new THREE.OctahedronGeometry(1);
    const mat=new THREE.MeshBasicMaterial({color:chapter.hue});
    const shards=new THREE.InstancedMesh(crystal,mat,12);
    const tr=new THREE.Object3D();
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      if(b.hero==='titan'){
        tr.position.set(Math.sin(a)*.81,.25+Math.abs(Math.cos(a))*.59,Math.cos(a)*.42);
        tr.rotation.z=-Math.sin(a)*.7;tr.scale.set(.12,.35+.14*Math.cos(2*a),.16);
      }else if(b.hero==='pulse'){
        tr.position.set((i%2?1:-1)*(.55+.055*(i>>1)),.82-.155*(i>>1),.09);
        tr.rotation.z=i%2?-1.05:1.05;tr.scale.set(.085,.39,.11);
      }else{
        tr.position.set(Math.sin(a)*.75,Math.cos(a)*.75,0);
        tr.rotation.z=-a;tr.scale.set(.047,i%3?.128:.29,.06);
      }
      tr.updateMatrix();shards.setMatrixAt(i,tr.matrix);
    }
    seal.add(shards);h.seal=seal;
    const dispose=h.dispose;
    h.dispose=()=>{crystal.dispose();mat.dispose();dispose();};
  }
  scene.add(h.group);
  const tag=document.createElement('div');
  tag.className=b.boss?'target boss':'target';
  tag.innerHTML='<span></span><meter min="0" max="1"></meter><i></i><small></small>';
  el('targets').append(tag);
  return {h,tag,initial:true,poseAge:0,lastHp:b.maxHp};
}
export function battleView(scene,camera,heroId,mode,map){
  const duel=mode==='mahalle'||mode==='arena'||mode==='hikaye',chapter=chapterFor(map);
  const bots=new Map(), active=duel||mode==='antrenman'||mode==='cok';
  const roster=heroById(heroId), hp=el('hpValue'), life=el('health'), damage=el('damage'), msg=el('roundMsg');
  const [weapon,dash,slam,power,dive,grab,parry]=el('readout').children;
  parry.hidden=!duel;
  const touchParry=document.querySelector('[data-k=parry]');
  const touchPower=document.querySelector('[data-k="power"]'), touchSlam=document.querySelector('[data-k="slam"]');
  el('callsign').textContent=roster.name;
  const kit=kits[heroId];
  const touchGrab=document.querySelector('[data-k=grab]'),touchDive=document.querySelector('[data-k=pound]');
  const touchLabel=(button,label)=>write(button.lastElementChild,label||button.dataset.label);
  dive.children[1].textContent=kit.x;
  grab.children[1].textContent=kit.g;
  slam.children[1].textContent=kit.e;
  power.children[1].textContent=roster.power;
  weapon.children[1].textContent=roster.weapon.name;
  dash.children[1].textContent=roster.dash;
  const touchWeapon=document.querySelector('[data-k=heat]');
  const touchDash=document.querySelector('[data-k=dash]');
  hp.hidden=life.hidden=!active;
  function cooldown(row,t){
    row.classList.toggle('cool',t>.01);
    write(row.lastElementChild,t>.01?t.toFixed(1)+' sn':'Hazır');
  }
  const marker=el('hitmarker');
  let markUntil=0;
  const statusBox=el('signatureStatus'),reticle=el('cross');
  function signature(P,online){
    if(P.suppressed)return 'Mutlak Hâkimiyet · Uçuş kapalı';
    if(P.rock||P.leap)return (P.leap?'Sıçrayış':roster.weapon.name)+'  %'+Math.round((P.leap||P.rock)*100);
    if(P.sonic)return 'Ses Dalgası · '+P.sonic.toFixed(1)+' sn';
    if(P.marks)return 'İşaretli hedef  '+P.marks.length+' / 6  ·  E bırak';
    if(P.ward)return 'Ön kalkan  '+Math.ceil(P.ward)+' / 100';
    if(P.hidden)return 'Gizlisin · Hareket edebilirsin';
    if(P.ram)return 'Hücum · Durdurmak için V';
    if(P.rageT)return 'Mutlak Öfke ×2  ·  '+P.rageT.toFixed(1)+' sn';
    if(P.ult){
      if(heroId==='solar'&&P.ult>5)return 'Yıldız Hüzmesi · '+(P.ult-5).toFixed(1)+' sn sonra';
      if(heroId==='pulse'&&P.ult>6)return 'İşaretlendi · '+(P.ult-6).toFixed(1)+' sn sonra';
      return roster.power+'  ·  '+P.ult.toFixed(1)+' sn';
    }
    if(P.anchor||P.release){
      if(P.anchor)cameraVector.fromArray(P.anchor).sub(camera.position);
      else cameraVector.fromArray(P.vel);
      cameraVector.transformDirection(camera.matrixWorldInverse);
      const dir=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(4*Math.atan2(cameraVector.x,-cameraVector.z)/Math.PI)+8)%8];
      return P.anchor?dir+'  Geçit · '+P.returnT.toFixed(1)+' sn':dir+'  Kanca bırakıldı';
    }
    if(heroId==='vortex'){
      const ratio=Math.min(1,Math.hypot(P.vel[0],P.vel[2])/roster.boost);
      const bonus=Math.round(skillRules.vortex.bonus*100*ratio);
      if(statusBox.dataset.bonus!==String(bonus)){
        statusBox.dataset.bonus=bonus;reticle.classList.add('speedRing');reticle.style.setProperty('--speed',ratio+'turn');
      }
      return 'Burgu  +%'+bonus;
    }
    if(P.link)return kit.g+'  ·  '+P.linkT.toFixed(1)+' sn';
    if(heroId==='pulse'&&P.shotCd>.15)return 'Plazma soğuyor';
    if(heroId==='pulse'&&P.heat)return 'Isı  %'+Math.ceil(P.heat*100);
    if(heroId==='hukum')return (P.flight?'Uçuş açık':'Zırh')+'  ·  Yük %'+Math.round(P.capacitor);
    if(heroId==='vega'&&P.still>.25)return 'Gizlenme  '+(5-P.still).toFixed(1)+' sn';
    return online?'Çevrimiçi prova':'';
  }
  function step(st,dt,now,motionGuard){
    if(!st)return;
    const P=st.player, G=st.game;
    const warning=heroId==='pulse'&&st.shots.some(s=>!s[11]&&s[13]&&Math.hypot(s[2]-P.pos[0],s[3]-P.pos[1],s[4]-P.pos[2])<75);
    const note=warning?'Füze yaklaşıyor · G kalkan':signature(P,st.training?.online);
    statusBox.hidden=!note;if(note)write(statusBox,note);
    const collapse=P.gravity;
    const held=P.held||P.grip;
    const useGrab=held?'Fırlat':P.link?'Bağlı':P.liftObjects?'Bırak':P.ward?'Koru':'';
    const gCd=useGrab?0:P.gCd;
    cooldown(slam,collapse?0:P.slamCd);cooldown(power,P.powerCd);
    cooldown(dive,0);cooldown(grab,gCd);
    if(collapse)write(slam.lastElementChild,'Yere çarp');
    if(P.pound)write(dive.lastElementChild,'İnişte');
    if(useGrab)write(grab.lastElementChild,useGrab);
    if(touchGrab){
      touchLabel(touchGrab,useGrab||(gCd>.01?Math.ceil(gCd)+' sn':''));
      touchGrab.classList.toggle('cool',gCd>.01);
    }
    const rapid=roster.weapon.period>0&&roster.weapon.period<.1;
    const shooting=rapid&&P.shotT>.19&&P.shotCd<.1;
    cooldown(weapon,P.hook||shooting?0:P.shotCd);
    cooldown(dash,P.returnT||heroId==='vega'&&P.charges?0:P.moveCd);
    const status=P.returnT?'Geri dön '+P.returnT.toFixed(1):P.flight||P.ram?'Durdur':heroId==='vega'&&P.charges?P.charges+' / 3':'';
    if(status)write(dash.lastElementChild,status);
    if(P.hook)write(weapon.lastElementChild,'Bağlı');
    if(shooting||st.laser?.on)write(weapon.lastElementChild,'Ateş');
    const blocked=Math.max(P.knock,P.stun,P.respawn);
    if(blocked){
      for(const row of [weapon,dash,power,slam,grab,dive]){
        row.classList.add('cool');
        write(row.lastElementChild,'Bekle');
      }
    }
    if(touchWeapon){
      touchLabel(touchWeapon,P.hook?'Bağlı':P.shotCd>.15&&!shooting?P.shotCd.toFixed(1)+' sn':'');
      touchWeapon.classList.toggle('cool',!!blocked||(!P.hook&&!shooting&&P.shotCd>.15));
    }
    if(touchDash){
      touchLabel(touchDash,P.returnT?'Dön '+Math.ceil(P.returnT):status||(P.moveCd?P.moveCd.toFixed(1)+' sn':''));
      touchDash.classList.toggle('cool',!!blocked||!!P.moveCd&&!status);
    }
    if(touchPower) {
      touchLabel(touchPower,P.powerCd>.01?Math.ceil(P.powerCd)+' sn':'');
      touchLabel(touchSlam,collapse?'Çarp':P.slamCd>.01?Math.ceil(P.slamCd)+' sn':'');
      touchPower.classList.toggle('cool',!!blocked||P.powerCd>.01);
      touchSlam.classList.toggle('cool',!!blocked||!collapse&&P.slamCd>.01);
      touchDive.classList.toggle('cool',!!blocked);
    }
    {
      for(const [row,button,key,cd] of [
        [weapon,touchWeapon,'weapon',P.shotCd],[dash,touchDash,'move',P.moveCd],
        [slam,touchSlam,'slam',P.slamCd],[power,touchPower,'power',P.powerCd],
        [dive,touchDive,'dive',P.pound?1:0]]){
        const low=!blocked&&cd<=.01&&missingEnergy(roster,P,st.energy,key);
        if(button&&!!button.dataset.low!==!!low){
          if(low)button.dataset.low='1';else delete button.dataset.low;
        }
        if(!low)continue;
        row.classList.add('cool');
        write(row.lastElementChild,'Enerji az');
        button?.classList.add('cool');
      }
    }
    if(!active)return;
    write(hp,Math.ceil(P.hp)+' / '+P.maxHp);
    life.firstChild.style.transform=`scaleX(${P.hp/P.maxHp})`;
    damage.style.opacity=Math.max(P.hit*.82,P.hp<.22*P.maxHp?.32:0);
    const hint= G.outside?'Çemberin dışındasın · Meydana dön':G.phase===3 && mode==='mahalle'?'Son düello · Can azalıyor':P.respawn>0 ? `Yeniden doğuş · ${Math.ceil(P.respawn)}` :
      G.waveT>0 ? `Sonraki dalga · ${Math.ceil(G.waveT)}` :
      P.stun>0 ? 'Sersemledin' : P.knock>.1 ? 'Savruldun' : mode==='mahalle'&&!G.lab&&G.elapsed<3.5 ? 'Rakibe dön · '+(touchParry?'KONTRA':parry.firstElementChild.textContent+' ile kontra yap') : '';
    write(msg,hint || (P.counter>0?'Kontra · E hazır':P.parry>0?'Savunma':''));
    msg.classList.toggle('counter',P.counter>0);
    if(!duel)return;
    cooldown(parry,P.parryCd);
    const unavailable=!!(P.held||P.grip||P.dash||P.pound||P.knock||P.stun||st.energy.lock||st.energy.v<8);
    if(!P.parryCd && unavailable) write(parry.lastElementChild,st.energy.v<8?'Enerji az':'Bekle');
    if(touchParry){
      touchLabel(touchParry,P.parryCd?P.parryCd.toFixed(1)+' sn':'');
      touchParry.classList.toggle('cool',P.parryCd>0||unavailable);
    }
    let alert=false;
    camera.updateMatrixWorld(true);
    const age=clamp((performance.timeOrigin+performance.now()-st.tw)/1000,0,.075);
    for(const b of st.bots){
      if(!bots.has(b.id))bots.set(b.id,mount(b,scene,chapter));
      const actor=bots.get(b.id), {h,tag}=actor;
      const g=h.group,speed=Math.hypot(...b.vel);
      // Yüksek hızlı bir darbe veya duvar temasında eski taraftan yeni
      // konuma doğru yumuşatma karakteri sağlam yüzeyin içine taşıyabilir.
      if(b.contact)g.position.fromArray(b.pos);
      else {
        predicted.fromArray(b.pos).addScaledVector(cameraVector.fromArray(b.vel),age);
        g.position.lerp(predicted,actor.initial||actor.contact||g.position.distanceToSquared(predicted)>2.25?1:1-Math.exp(-42*dt));
        motionGuard.limit(g.position,b.pos,b.hero,b.yaw,b.tilt);
      }
      actor.contact=b.contact;
      g.rotation.set(b.tilt,b.yaw,0,'YXZ');
      if (b.hp<actor.lastHp && (mode!=='mahalle'||b.mine)){
        markUntil=now+.17;
        marker.classList.toggle('ko',b.hp<=0);
      }
      // Kök dönüşümü, konum ve hedefleme her karede güncel kalır.
      // Uzakta yalnızca sakin hareketleri seyrek örnekle. Kısa bir temas
      // veya bekleme süresinin ilk karesi bir sonraki örneğe kalmasın.
      const distance=camera.position.distanceTo(g.position);
      const urgent=actor.initial||actor.lastHp!==b.hp||b.incoming!=null||b.knock||b.powerT||
        b.laser||b.shotT||b.punchAnim||b.kick||b.parry||b.burst||b.thrust||b.hook||b.wardT;
      const interval=distance>90?1/15:distance>38?1/30:0;
      actor.poseAge+=dt;
      if(urgent||actor.poseAge+.0001>=interval){
        poseHero(actor.poseAge,speed,clamp((speed-4)/18,0,1),now+b.id,h,b.laser?0:b.punchAnim,b);
        actor.poseAge=0;
      }
      actor.lastHp=b.hp;
      actor.initial=false;
      if(h.seal) {
        h.seal.rotation.z=b.hero==='volta'?now*(st.story.rage?2:.6):.05*Math.sin(now*5);
        h.seal.scale.setScalar((st.story.rage?1.28:1)+.09*Math.sin(now*6));
        h.mesh.material.emissive.lerp(h.seal.children[0].material.color,st.story.rage ? .42:.17);
      }
      g.visible=!b.hidden;
      const radar=heroId==='pulse'||heroId==='vega'&&b.hp<b.maxHp*.3;
      tag.hidden=b.hp<=0||b.hidden;
      if(tag.hidden)continue;
      if(!radar&&mode==='mahalle' && b.incoming===null && distance>31 && !tag.classList.contains('locked')){
        tag.hidden=true;continue;
      }
      locate(tag,g.position,camera,distance);
      const soon=b.incoming!==null && b.incoming<=.36;
      alert ||= soon;
      tag.classList.toggle('obstructed',!!b.covered&&!radar);
      tag.classList.toggle('threat',b.incoming!==null);
      tag.classList.toggle('imminent',soon);
      tag.style.setProperty('--windup',b.windup);
      write(tag.lastChild,P.marks?.includes(b.id)?'İşaretli':b.static?b.static+' / 5 yük':b.attackType||(b.covered?'Siper':''));
      write(tag.firstChild,`${b.incoming!==null&&b.windup>.15?'! ':''}${b.boss?chapter.boss:heroById(b.hero).name} · ${Math.round(distance)} m`);
      tag.children[1].value=b.hp/b.maxHp;
    }
    const ready=alert&&!P.parryCd&&!unavailable;
    parry.classList.toggle('ready',ready);
    touchParry?.classList.toggle('ready',ready);
    marker.classList.toggle('hit',now<markUntil);
    for(const [id,o] of bots)if(!st.bots.some(b=>b.id===id)){
      o.tag.remove();o.h.dispose();bots.delete(id);
    }
  }
  return {step,bots};
}
