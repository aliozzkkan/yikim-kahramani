import * as T from './vendor/three.module.min.js';

// Alan başına 8 bit. Göz uzaklığını logaritmik saklayarak 10 cm ile 409 m
// arasında yaklaşık aynı bağıl hassasiyeti koru. Renk dönüşümü yalnız burada.
const pack=`
  uniform sampler2D colorMap,depthMap;
  uniform vec2 clipRange;
  varying vec2 st;
  void main(){
    float z=texture2D(depthMap,st).r;
    float nearZ=clipRange.x,farZ=clipRange.y;
    float depth=nearZ*farZ/(farZ-z*(farZ-nearZ));
    float code=.32+.68*clamp(log2(max(.1,depth)*10.)/12.,0.,1.);
    gl_FragColor=vec4(texture2D(colorMap,st).rgb,code);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function sceneCapture(renderer){
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  const clipRange=new T.Vector2();
  const material=new T.ShaderMaterial({uniforms:{colorMap:{value:target.texture},
    depthMap:{value:target.depthTexture},clipRange:{value:clipRange}},
    vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:pack,depthTest:false,depthWrite:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  const lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
  return {
    draw(scene,camera){
      const {width,height}=renderer.domElement;
      target.setSize(width,height);
      clipRange.set(camera.near,camera.far);
      const auto=renderer.info.autoReset;
      if(auto)renderer.info.reset();
      renderer.info.autoReset=false;
      try{
        renderer.setRenderTarget(target);
        renderer.render(scene,camera);
        renderer.setRenderTarget(null);
        renderer.render(quad,lens);
      }finally{
        renderer.setRenderTarget(null);renderer.info.autoReset=auto;
      }
    },
    dispose(){quad.geometry.dispose();material.dispose();target.dispose();}
  };
}

export function graphicsPolicy(mode,{secure,gpu,software,compact,hdr,alpha}){
  if(mode==='webgl')return 'WebGL2 seçildi';
  if(!secure||!gpu)return 'WebGPU kullanılamıyor';
  if(!hdr||!alpha)return 'Renk ve derinlik aktarımı desteklenmiyor';
  if(mode!=='hybrid'&&(software||compact))return 'Hafif çizim';
  return '';
}

export function hybridRenderer(renderer,cinema,settings,software,compact){
  const source=renderer.domElement;
  const mode=settings.graphics;
  const manual=mode==='hybrid';
  const gl=renderer.getContext();
  let reason=graphicsPolicy(mode,{secure:window.isSecureContext,gpu:!!navigator.gpu,software,compact,
    hdr:renderer.extensions.has('EXT_color_buffer_float'),alpha:gl.getContextAttributes()?.alpha});
  const hint=document.getElementById('graphicsHint');
  let device,canvas,fx,capture,active=false,closed=false,slow=0,paused=false;
  let pending=false,fallback=false;
  const status=()=>active?'WebGL2 + WebGPU':'WebGL2';
  function describe(){
    hint.textContent=pending?'WebGPU hazırlanıyor…':status()+(reason?' · '+reason:'');
  }
  function enable(on){
    if(active===on)return;
    active=on;
    // İki tuval aynı anda gösterilmez. HUD, giriş ve kamera ortaktır.
    source.style.display=on?'none':'';
    canvas.hidden=!on;
    if(!on){capture?.dispose();capture=null;fx?.reset();}
    describe();
  }
  function stop(why,err){
    if(closed)return;
    closed=true;pending=false;reason=why;
    if(err)console.warn('WebGPU',err);
    enable(false);
    capture?.dispose();capture=null;
    fx?.dispose();fx=null;
    canvas?.remove();
    device?.destroy();
    describe();
  }
  async function start(){
    pending=true;describe();
    const timer=setTimeout(()=>stop('WebGPU zaman aşımı'),manual?90000:18000);
    try{
      const [adapter,{createEffects}]=await Promise.all([
        navigator.gpu.requestAdapter({powerPreference:'high-performance'}),import('./gpu-effects.js?v=168')]);
      if(closed)return;
      if(!adapter)return stop('WebGPU aygıtı bulunamadı');
      fallback=!!(adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter);
      if(fallback&&!manual)return stop('Yazılım çizimi');
      const requiredFeatures=adapter.features.has('timestamp-query')?['timestamp-query']:[];
      device=await adapter.requestDevice({requiredFeatures});
      clearTimeout(timer);
      if(closed){device.destroy();return;}
      device.lost.then(()=>stop('WebGPU bağlantısı kesildi'));
      device.addEventListener('uncapturederror',e=>{
        e.preventDefault();stop('WebGPU çizim hatası',e.error);
      });
      canvas=document.createElement('canvas');
      canvas.id='hybridView';canvas.hidden=true;
      canvas.style.cssText='width:100vw;height:100vh';
      source.after(canvas);
      const result=await createEffects(device,canvas);
      if(closed){result.dispose();return;}
      fx=result;pending=false;describe();
    }catch(error){
      stop('WebGPU başlatılamadı',error);
    }finally{clearTimeout(timer);}
  }
  if(!reason)start();else describe();
  window.addEventListener('pagehide',e=>{if(!e.persisted)stop('');});
  function render(scene,camera,tier,dt,ms){
    // Otomatik seçimde iki düşük kalite kademesi ek aktarım yapmaz.
    if(fx&&!manual){
      slow=ms>36&&ms<2000?slow+Math.min(ms,100):Math.max(0,slow-30);
      if(!paused&&(tier>1||slow>1700||fx.overBudget)){
        paused=true;reason='Performans koruması';describe();
      }
      if(paused&&tier===0&&slow===0&&!fx.overBudget){paused=false;reason='';}
    }
    if(fx&&!paused){
      try{
        if(!capture){
          cinema.release?.();
          capture=sceneCapture(renderer);
        }
        capture.draw(scene,camera);
        fx.present(source,camera,tier,dt,settings.softFX);
        enable(true);
        return;
      }catch(err){stop('WebGPU aktarım hatası',err);}
    }
    enable(false);
    cinema.render(scene,camera,tier);
  }
  return {render,
    emit(...data){return active&&fx.emit(...data);},
    shock(x,y,z,power){if(active)fx.shock(x,y,z,power);},
    reset(){fx?.reset();},
    get active(){return active;},get name(){return status();},
    get stats(){return {mode,backend:status(),pending,reason,fallback,...fx?.stats};}};
}
