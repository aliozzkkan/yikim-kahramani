// Yalnızca kahraman ekranı açıldığında yüklenir.
import * as THREE from 'three';
import {heroById} from './roster.js?v=186';
import {solarRays} from './solar-rays.js?v=187';
import {heroLight} from './heroes/light.js?v=166';
import { makeHero, poseHero,prepareHero } from './fighters.js';


let preview,selection=0;
export async function show(canvas, heroId,listenToMove) {
  if (preview && preview.canvas !== canvas) hide();
  preview ??= createPreview(canvas,listenToMove);
  const ticket=++selection;
  await prepareHero(heroId);
  if(ticket===selection)preview.select(heroId);
}

export function hide() {
  selection++;
  preview?.dispose();
  preview = null;
}

function createPreview(canvas,listenToMove) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
  camera.position.z = 4;
  const lights=heroLight(scene,320),rays=solarRays(scene);
  const laserEnd=new THREE.Vector3();
  // Yumuşak temas gölgesi, yalnız ayakların zemine bastığı pozlarda.
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.1,.24),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;void main(){
      float r=dot(v,v);
      float a=.58*exp(-r*5.)+.38*exp(-dot(v*vec2(1.,3.),v*vec2(1.,3.))*10.);
      gl_FragColor=vec4(.002,.004,.011,a);
    }`
  }));
  shadow.position.set(0,-.995,-.52);scene.add(shadow);
  const moves=Array.from(document.querySelectorAll('#moves button'));
  let mode=moves.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.move||'idle';
  let age=0;
  scene.add(new THREE.HemisphereLight(0xe3ecff, 0xb58b73, 1.85));
  function light(color, intensity, x, y, z) {
    const lamp = new THREE.DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  light(0xffe1bf, 3.9, -2, 3, 2);
  light(0x8bdcff, 5.1, 2, 1, -2);
  light(0xffc07d, 2.4, -2, 0, -1);

  const events = new AbortController();
  const zoom=document.getElementById('closeup');
  let close=zoom.getAttribute('aria-pressed')==='true';
  zoom.addEventListener('click',()=>{
    close=!close;
    zoom.setAttribute('aria-pressed',String(close));
    zoom.querySelector('b').textContent=close?'Tam boy':'Yakın plan';
    dirty=true;
  },{signal:events.signal});
  for(const button of moves)button.addEventListener('click',()=>{
    for(const b of moves)b.setAttribute('aria-pressed',String(b===button));
    mode=button.dataset.move;
    if(actor)listenToMove(actor.id,mode);
    age=0;dirty=true;
    yaw=Math.PI-(mode==='flight'||mode==='mobility'?1.06:mode==='strike'||mode==='laser'?.73:.37);
    tilt=0;
  },{signal:events.signal});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const style = { touchAction: canvas.style.touchAction, cursor: canvas.style.cursor };
  Object.assign(canvas.style, { touchAction: 'none', cursor: 'grab' });
  let actor, drag, yaw, tilt, time = 0, last = 0, frame = 0, dirty = true;
  const textures = new Map();
  const listen = (name, fn) => canvas.addEventListener(name, fn, { signal: events.signal });
  listen('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, tilt };
  });
  listen('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 6 / canvas.clientWidth;
    tilt = THREE.MathUtils.clamp(drag.tilt + (e.clientY - drag.y) / canvas.clientHeight, -.31, .31);
    dirty = true;
  });
  listen('lostpointercapture', () => { drag = null; canvas.style.cursor = 'grab'; });
  const resize = new ResizeObserver(() => { dirty = true; });
  resize.observe(canvas);

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (document.hidden || now-last < 1000/30-.5 || (!dirty && reduced.matches)) return;
    if (dirty) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio, 1.5, 900 / w, 720 / h, Math.sqrt(360000 / (w*h)));
      const width = Math.round(w*ratio), height = Math.round(h*ratio);
      if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
      const aspect = w/h, titan = actor.id === 'titan';
      const action=mode==='idle'?1:1.18;
      const half = close ? Math.max(titan?.52:.404,(titan?.67:.43)/aspect)
        : Math.max(titan ? 1.2 : 1.11,(actor.cloth ? 1.04 : .9) / aspect)*action;
      camera.position.y = mode==='power' && actor.id==='solar' ? .15 : titan ? .10 : -.022;
      Object.assign(camera, { left: -half*aspect, right: half*aspect, top: half, bottom: -half });
      camera.updateProjectionMatrix();
      dirty = false;
    }
    const dt = reduced.matches ? 0 : Math.min(.075, (now-last)/1000);
    last = now;
    time += dt;
    age+=dt;
    const phase=reduced.matches?(mode==='power'?.4:mode==='laser'?.073:.18):age%2.4;
    const leap=mode==='flight'&&['vega','titan','hukum'].includes(actor.id);
    const mobility=mode==='mobility',solar=actor.id==='solar';
    const flight=mode==='flight'&&!leap||mobility&&solar;
    const rush=mobility?Math.max(0,1-phase/1.21):0;
    const burst=(actor.id==='vega'?.21:actor.id==='volta'?.28:.34)*rush;
    const cycle=age%4.2;
    const fly=flight?(solar&&!reduced.matches?THREE.MathUtils.smoothstep(cycle,0,.82)*(1-THREE.MathUtils.smoothstep(cycle,3.24,4.16)):1):0;
    const laser=solar&&mode==='laser'&&(reduced.matches||phase<1.78);
    const dash=solar&&flight&&(mobility||cycle>1.66&&cycle<3.13);
    const arc=leap?Math.sin(phase*Math.PI/2.4):0;
    actor.group.position.y=arc*.22;
    const turn=fly*Math.sin(time*1.91);
    actor.group.rotation.set(tilt-1.32*fly,yaw+.085*Math.sin(time*.82),.38*turn,'YXZ');
    const strike=mode==='strike',power=mode==='power';
    const at=strike?(reduced.matches?.078:phase%1.2):10;
    const punch=at<.3?1-at/.3:at>.44&&at<.72?1-(at-.44)/.28:0;
    const powerT=power?Math.max(0,.55-phase*.58):0;
    const weapon=mode==='laser'&&!solar;
    const interval=heroById(actor.id).weapon.period;
    const shotT=weapon&&phase<1.75?Math.max(0,.3-phase%interval):0;
    const speed=leap?20:fly*(dash?92:32+turn*9);
    poseHero(dt,speed,fly,time,actor,punch,{
      burst:solar||actor.id==='hukum'?0:burst,flight:actor.id==='hukum'&&rush>0,wardT:0,
      shotT,shotCd:shotT?interval-phase%interval:0,hook:weapon&&actor.id==='vega'&&phase<1.3,
      preview:true,transition:!reduced.matches&&flight,laser,dash,dashLevel:3,planted:!flight&&!leap,powerT,tilt:-1.32*fly,
      jumps:leap?0:undefined,thrust:(leap||rush>0)&&actor.id==='pulse',
      vel:[-Math.sin(yaw)*speed,leap?27*Math.cos(phase*Math.PI/2.4):0,-Math.cos(yaw)*speed],
      strike:at>.44?'uppercut':'jab',kick:at>.74?1.2-at:0,
    });
    rays.begin(time);
    if(laser){
      laserEnd.set(.06*Math.sin(4*time),.71+.18*Math.sin(2*time),-3.6).applyQuaternion(actor.group.quaternion);
      rays.trace(actor,laserEnd);
    }
    rays.finish();
    shadow.visible=!close && mode==='idle';
    if(close){
      actor.head.getWorldPosition(camera.position);
      camera.position.y-=actor.id==='titan'?.18:.135;
      camera.position.x*=.62;camera.position.z=4;
    }else camera.position.x=0;
    lights.begin();lights.draw(actor);lights.finish();
    renderer.render(scene, camera);
  }

  function release() {
    if (!actor) return;
    actor.mesh.geometry.dispose();
    actor.dispose();
  }
  return {
    canvas,
    select(id) {
      if (actor?.id === id) return;
      if(actor)listenToMove(actor.id,'idle');
      release();
      actor = makeHero(id);
      // Ana oyunla paylaşılan tampon ve dokuların ömrünü etkileme.
      actor.mesh.geometry = actor.mesh.geometry.clone();
      const material = actor.mesh.material, compile = material.onBeforeCompile;
      material.userData.env={dir:new THREE.Vector3(-.7,.44,.56),direct:new THREE.Color(1,.61,.31),
        bounce:new THREE.Color(.38,.56,.85),wet:0};
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(material, shader, renderer);
        for (const uniform of Object.values(shader.uniforms)) {
          const tex = uniform.value;
          if (!tex?.isDataTexture) continue;
          if (!textures.has(tex)) textures.set(tex, tex.clone());
          uniform.value = textures.get(tex);
        }
      };
      scene.add(actor.group);
      yaw = Math.PI - (mode==='flight'||mode==='mobility'?1.06:mode==='strike'||mode==='laser'?.73:.37);
      age=0;
      tilt = 0;
      dirty = true;
      cancelAnimationFrame(frame);
      draw(performance.now());
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      events.abort();lights.dispose();rays.dispose();shadow.geometry.dispose();shadow.material.dispose();
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      Object.assign(canvas.style, style);
      release();
      for (const texture of textures.values()) texture.dispose();
      renderer.setSize(1, 1, false);
      renderer.dispose();
    },
  };
}
