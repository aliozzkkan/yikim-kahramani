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

// Otomatik modda önce pahalı ışık geçişini bırak. Art arda ölçülen
// yük sürerse WebGL2'ye dön. Eski zaman damgası yeniden denemeyi kilitlemesin.
export function graphicsBudget(){
  let level=0,slow=0,good=0,high=0,last=0,wait=0;
  return function decide(tier,ms,sample,gpuMs){
    const dt=ms>0&&ms<500?Math.min(100,ms):0;
    if(tier>1){level=2;good=slow=high=0;wait=1600;last=sample;return level;}
    if(sample!==last){
      last=sample;
      high=gpuMs>7?high+1:Math.max(0,high-1);
    }
    slow=ms>36?slow+dt:Math.max(0,slow-2*dt);
    good=ms<24&&dt>0?good+dt:0;
    if(level===2){
      wait=Math.max(0,wait-dt);
      if(!wait&&good>=1400){level=1;slow=high=good=0;}
    }else if(slow>950||high>=3){
      level++;slow=high=good=0;wait=12000;
    }else if(level===1&&good>4200&&(!gpuMs||gpuMs<4.8)){
      level=0;good=0;
    }
    return level;
  };
}

export function hybridRenderer(renderer,cinema,settings,software,compact){
  const source=renderer.domElement;
  const mode=settings.graphics;
  const manual=mode==='hybrid';
  const gl=renderer.getContext();
  let reason=graphicsPolicy(mode,{secure:window.isSecureContext,gpu:!!navigator.gpu,software,compact,
    hdr:renderer.extensions.has('EXT_color_buffer_float'),alpha:gl.getContextAttributes()?.alpha});
  const hint=document.getElementById('graphicsHint');
  let device,canvas,fx,capture,active=false,closed=false,protection=0;
  const decide=graphicsBudget();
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
        navigator.gpu.requestAdapter({powerPreference:'high-performance'}),import('./gpu-effects.js?v=188')]);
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
  function render(scene,camera,tier,dt,ms,climate,sun,hero){
    if(fx&&!manual){
      const level=decide(tier,ms,fx.samples,fx.cost);
      if(level!==protection){
        protection=level;
        reason=level===2?'Performans koruması':level===1?'Hafif efektler':'';
        describe();
      }
    }
    if(fx&&protection<2){
      try{
        if(!capture){
          cinema.release?.();
          capture=sceneCapture(renderer);
        }
        capture.draw(scene,camera);
        fx.present(source,camera,protection===1?2:tier,dt,settings.softFX,climate,sun,hero,scene?.userData?.laser);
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
    get stats(){return {mode,backend:status(),protection,pending,reason,fallback,...fx?.stats};}};
}
