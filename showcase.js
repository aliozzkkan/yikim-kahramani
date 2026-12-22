// Yalnızca kahraman ekranı açıldığında yüklenir.
import * as THREE from 'three';
import { makeHero, poseHero } from './fighters.js';

let preview;
export function show(canvas, heroId) {
  if (preview && preview.canvas !== canvas) hide();
  preview ??= createPreview(canvas);
  preview.select(heroId);
}

export function hide() {
  preview?.dispose();
  preview = null;
}

function createPreview(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
  camera.position.z = 4;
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
      const half = Math.max(titan ? 1.23 : 1.06, (actor.cloth ? 1.03 : .72) / aspect);
      camera.position.y = titan ? .10 : -.022;
      Object.assign(camera, { left: -half*aspect, right: half*aspect, top: half, bottom: -half });
      camera.updateProjectionMatrix();
      dirty = false;
    }
    const dt = reduced.matches ? 0 : Math.min(.075, (now-last)/1000);
    last = now;
    time += dt;
    actor.group.rotation.set(tilt, yaw + .085*Math.sin(time*.82), 0);
    poseHero(dt, 0, 0, time, actor, 0, { preview: true });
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
      release();
      actor = makeHero(id);
      // Ana oyunla paylaşılan tampon ve dokuların ömrünü etkileme.
      actor.mesh.geometry = actor.mesh.geometry.clone();
      const material = actor.mesh.material, compile = material.onBeforeCompile;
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
      yaw = Math.PI - .37;
      tilt = 0;
      dirty = true;
      cancelAnimationFrame(frame);
      draw(performance.now());
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      events.abort();
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      Object.assign(canvas.style, style);
      release();
      for (const texture of textures.values()) texture.dispose();
      renderer.setSize(1, 1, false);
      renderer.dispose();
    },
  };
}
