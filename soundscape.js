// Ses bütçesi: malzeme sesleri 8, ağır çarpışmalar 14 kanala kadar çıkabilir.
// Son dört kanal oyuncu darbeleri ve yetenekler için ayrıldı.
import {effectsFor} from './effect-library.js?v=166';
const LIGHT = 8, HEAVY = 14, PRIORITY = 18;
const effects = {
  // kazanç, yinelenme aralığı (sn), kanal sınırı, referans uzaklığı (m)
  brick:  [.36,.065,LIGHT,12], glass: [.48,.088,LIGHT,18],
  sizzle: [.27,.085,LIGHT,11], cut: [.39,.092,LIGHT,15],
  crack:  [.50,.075,LIGHT,19], zap: [.36,.08,LIGHT,20],
  punch:  [.89,.046,PRIORITY,24], swing: [.34,.071,HEAVY,14],
  boom:   [.84,.09,HEAVY,44], rumble:[.59,.18,HEAVY,40],
  slam:   [.83,.14,PRIORITY,29], sonic:[.91,.24,PRIORITY,40],
  horn:   [.19,3,LIGHT,22], ferry:[.15,8,LIGHT,74], siren:[.13,10,LIGHT,42],
};
const power=[.72,.1,PRIORITY,31];
const strike=[.82,.063,PRIORITY,22],boost=[.49,.19,PRIORITY,26];
for(const name of ['fuel','kinetic','marine','rocket','electric'])
  effects[name]=[.82,name==='rocket'?.038:.098,HEAVY,name==='marine'?69:44];
function mixFor(name){
  return effects[name] || (name.startsWith('strike-')?strike:name.startsWith('boost-')?boost:power);
}
const ramp = (param,value,t,dt=.1) => param.setTargetAtTime(value,t,dt);
function move(panner,at) {
  if(panner.positionX) {
    panner.positionX.value=at.x; panner.positionY.value=at.y; panner.positionZ.value=at.z;
  } else panner.setPosition(at.x,at.y,at.z);
}

// Sadece aynı dronu ardışık iki kez örneklediğimizde radyal hız güvenilir.
export function doppler(previous,range,elapsed) {
  if(elapsed<=0 || elapsed>.35 || !Number.isFinite(previous))return 1;
  const closing=Math.max(-60,Math.min(60,(previous-range)/elapsed));
  return 343/(343-closing);
}

export function soundscape(ctx,master,camera,terrain,map,occlusion) {
  let bank=new Map();
  const active=new Set(), last=new Map(), pool=[];
  const world=ctx.createBiquadFilter();
  world.type='lowpass'; world.frequency.value=18500; world.Q.value=.5;
  world.connect(master);
  const ambience=ctx.createGain();
  ambience.connect(world);
  let previousDrone, previousRange, previousTime=0, lastCover=0;
  let dialogueUntil=0;
  const dry=ctx.createGain(), echoes=ctx.createGain();
  // Dış cephe ve dar sokak arasında sürekli geçiş. Sönümlemeden
  // sonra çapraz kanala giden kuyruk iki kulağa farklı zamanda gelir.
  const canyon=ctx.createGain();
  canyon.gain.value=0;
  echoes.connect(canyon);
  for(const pan of [-1,1]){
    const delay=ctx.createDelay(.6),low=ctx.createBiquadFilter(),stereo=ctx.createStereoPanner(),feedback=ctx.createGain();
    delay.delayTime.value=pan<0?.268:.339;
    stereo.pan.value=pan*.83;low.type='lowpass';low.frequency.value=1720;
    feedback.gain.value=.23;
    canyon.connect(delay);delay.connect(low);low.connect(stereo);stereo.connect(world);
    low.connect(feedback);feedback.connect(delay);
  }
  dry.connect(world);
  dry.connect(echoes);
  // İki sokak cephesinden farklı gecikmelerle gelen ilk yansımalar.
  for(const [delay,pan,level,hz] of [[.078,-.65,.17,3280],[.183,.68,.11,2010]]) {
    const tap=ctx.createDelay(.25), wall=ctx.createBiquadFilter(), g=ctx.createGain(), stereo=ctx.createStereoPanner();
    tap.delayTime.value=delay; wall.type='lowpass'; wall.frequency.value=hz;
    g.gain.value=level; stereo.pan.value=pan;
    echoes.connect(tap); tap.connect(wall); wall.connect(g); g.connect(stereo); stereo.connect(world);
  }
  // Arabellek dışındaki düğümler bir kez kurulur. Patlama sırasında yeni bir
  // süzgeç, yankı zinciri veya konumsal ses düğümü oluşturulmaz.
  function channel(destination) {
    const pan=ctx.createPanner(), level=ctx.createGain(), low=ctx.createBiquadFilter();
    pan.panningModel='equalpower'; pan.distanceModel='inverse'; pan.rolloffFactor=.91;
    low.type='lowpass'; low.Q.value=.59;
    level.connect(low); low.connect(pan); pan.connect(destination);
    return {pan,level,low};
  }
  for(let i=0;i<PRIORITY;i++) pool.push(channel(dry));
  const motor=channel(ambience);
  motor.pan.refDistance=12;
  motor.level.gain.value=0;
  motor.low.frequency.value=3360;
  function loop(name,to,offset=0) {
    const src=ctx.createBufferSource();
    src.buffer=bank.get(name); src.loop=true;
    src.connect(to); src.start(0,offset);
    return src;
  }
  const beds=[];
  let motorLoop, nextUpdate=0, nextStreet=5, duckUntil=0, priorityUntil=0, muted=false;
  function load(samples) {
    bank=samples;
    for(const name of terrain.hasWater ? ['city','coast'] : ['city']) {
      const gain=ctx.createGain(); gain.gain.value=0; gain.connect(ambience);
      for(const side of [-1,1]) {
        const pan=ctx.createStereoPanner(); pan.pan.value=side*.75;
        pan.connect(gain);
        loop(name,pan,side>0?0:2.713);
      }
      beds.push({gain:gain.gain,name});
    }
    motorLoop=loop('rotor',motor.level);
  }
  effectsFor(ctx).then(load).catch(()=>{ /* Anlık sentez devam eder. */ });

  function play(name,pos,size=1) {
    if(!bank.has(name)) return false;
    if(muted||ctx.state!=='running'||document.hidden) return true;
    const at=pos||camera.position;
    const d=camera.position.distanceTo(at);
    if(!Number.isFinite(d)||d>465) return true;
    const [gain,gap,limit,radius]=mixFor(name);
    const now=ctx.currentTime;
    if(active.size>=limit || now-(last.get(name)??-10)<gap) return true;
    last.set(name,now);
    const lane=pool.pop(), source=ctx.createBufferSource();
    active.add(lane);
    const strength=Math.max(.55,Math.min(3,size));
    const delay=Math.max(0,Math.min(.42,(d-17)/343));
    const rate=(.94+Math.random()*.12)*Math.pow(strength,-.18);
    move(lane.pan,at);
    lane.pan.refDistance=radius;
    const cover=occlusion(camera.position,at);
    lastCover=cover;
    lane.low.frequency.value=(1100+15800/(1+.019*d))*(1-.79*cover);
    const street=name==='siren'||name==='ferry'||name==='horn';
    // Yakın oyuncu darbesi başladığında arkadaki enkazı kısa süre bastır.
    // Var olan kanalları da yumuşakça indir, ardından özgün seviyeye dön.
    const priority=limit===PRIORITY&&d<24;
    lane.background=limit<PRIORITY&&d>12;
    lane.baseGain=gain*Math.sqrt(strength)*(1-.43*cover)*(street?ambientLevel:1);
    lane.level.gain.cancelScheduledValues(now);
    lane.level.gain.value=lane.baseGain;
    if(priority){
      priorityUntil=now+.17;
      for(const other of active)if(other.background){
        const level=other.level.gain;
        level.cancelScheduledValues(now);
        ramp(level,other.baseGain*.48,now,.015);
        ramp(level,other.baseGain,priorityUntil,.085);
      }
    }else if(lane.background&&now<priorityUntil){
      lane.level.gain.value*=.48;
      ramp(lane.level.gain,lane.baseGain,priorityUntil,.085);
    }
    source.buffer=bank.get(name);
    source.playbackRate.value=rate;
    source.connect(lane.level);
    source.onended=()=>{
      source.disconnect();
      active.delete(lane);
      pool.push(lane);
    };
    source.start(now+delay);
    if(limit>LIGHT && d<60) duckUntil=now+.54;
    return true;
  }

  let ambientLevel=1;
  function tick(drones) {
    const t=ctx.currentTime;
    if(!motorLoop || t<nextUpdate || ctx.state!=='running' || muted) return;
    nextUpdate=t+.07;
    const p=camera.position;
    const h=Math.max(0,p.y-terrain.terrainH(p.x,p.z));
    const sea=terrain.waterAt(p.x,p.z), underwater=sea>.5&&p.y< -1.2;
    const above=1/(1+h*.012), duck=t<duckUntil ? .34:1;
    const speech=t<dialogueUntil;
    ramp(ambience.gain,ambientLevel*(speech?.26:1),t,speech?.035:.28);
    ramp(dry.gain,speech?.56:1,t,speech?.04:.22);
    ramp(world.frequency,underwater?510:18500,t,.058);
    ramp(echoes.gain,.25+above*.75,t);
    const enclosure=map==='manhattan'?.16:map==='istanbul'?.092:.068;
    ramp(canyon.gain,enclosure*above*(1-sea*.78),t,.32);
    for(const bed of beds) {
      const volume=bed.name==='coast'?sea*.13:(1-sea*.66)*(map==='manhattan' ? .087:.062);
      ramp(bed.gain,volume*duck*above,t,.36);
    }
    // Sadece en yakın pervane duyulur. Hız ve uzaklığa bağlı perde ve ses.
    let nearest=null, range=76*76;
    for(const obj of drones) {
      if(!obj.visible) continue;
      const d=p.distanceToSquared(obj.position);
      if(d<range) {nearest=obj;range=d;}
    }
    if(nearest) {
      move(motor.pan,nearest.position);
      const d=Math.sqrt(range), cover=occlusion(p,nearest.position);
      const pitch=nearest===previousDrone?doppler(previousRange,d,t-previousTime):1;
      ramp(motorLoop.playbackRate,pitch*(.95+.038*Math.sin(t*1.44)),t,.08);
      ramp(motor.low.frequency,3360-2480*cover,t,.07);
      previousRange=d;
      previousTime=t;
    }
    previousDrone=nearest;
    ramp(motor.level.gain,nearest ? .135*duck:0,t,.13);
    if(t>nextStreet) {
      nextStreet=t+8+Math.random()*15;
      const a=Math.random()*Math.PI*2, r=32+Math.random()*52;
      const pos={x:p.x+r*Math.cos(a),y:p.y-h+3,z:p.z+r*Math.sin(a)};
      if(h<135) play(sea>.5?'ferry':Math.random()<.37?'siren':'horn',pos);
    }
  }
  return {
    play,tick,
    mute(value){ muted=value; },
    setAmbience(value){ ambientLevel=Math.max(0,Math.min(1,value/100)); },
    dialogue(duration){ dialogueUntil=Math.max(dialogueUntil,ctx.currentTime+duration); },
    get stats(){return {samples:bank.size, active:active.size, capacity:PRIORITY,ambientLevel,lastCover};},
  };
}
