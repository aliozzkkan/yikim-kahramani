import * as T from './vendor/three.module.min.js';
import * as wgsl from './gpu-shaders.js?v=168';

// Kuyruk yalnızca olayları taşır. Bir grup 64 ayrı parçacık üretir.
// Başlangıç ve son daima grup sınırında, bir kare kendini ezemez.
const block=64,capacity=16384,groups=48;
export function burstQueue(){
  const data=new Float32Array(groups*16);
  let used=0,cursor=0,extent=0,seed=137,submitted=0,remaining=0,tier=1;
  function add(kind,x,y,z,n,power,radius,floor,r,g,b,vx=0,vz=0,gravity=22){
    // Küçük darbeler bütün sırayı doldurmasın. Büyük göçme ve
    // sıcak patlama için bütçenin son bölümünü ayır.
    const quota=[48,30,16,8][tier];
    const limit=kind===4?Math.floor(quota*.48):kind!==0&&radius<1?Math.floor(quota*.72):quota;
    if(used>=limit||!Number.isFinite(x+y+z+n+power+radius+floor+r+g+b+vx+vz+gravity))return false;
    let count=Math.min((limit-used)*block,Math.ceil(n*[1,.72,.48,.32][tier]));
    if(count<=0||radius<0)return false;
    submitted+=count;
    remaining=Math.max(remaining,kind===4?radius:3.55);
    while(count>0){
      const i=used++*16;
      data[i]=x;data[i+1]=y;data[i+2]=z;data[i+3]=power;
      data[i+4]=vx;data[i+5]=vz;data[i+6]=radius;data[i+7]=floor;
      data[i+8]=r;data[i+9]=g;data[i+10]=b;data[i+11]=kind;
      data[i+12]=cursor;data[i+13]=Math.min(block,count);
      data[i+14]=seed=(seed+863)%16777213;data[i+15]=gravity;
      extent=Math.max(extent,cursor+block);
      cursor=(cursor+block)%capacity;
      count-=block;
    }
    return true;
  }
  function reset(){
    used=cursor=extent=remaining=0;
  }
  return {data,add,reset,
    advance(dt,level){
      tier=level;used=0;
      remaining-=dt;
      if(remaining<=0)reset();
    },
    get count(){return used;},get extent(){return extent;},get submitted(){return submitted;}};
}

// Vertex ve compute aşamalarının bağları shader derlenirken ayrılır.
// Dinamik veriler kare başına bir sabit tampon ve en fazla 3 KiB olay.
// İsteğe bağlı zaman damgaları yalnızca WebGPU işlerini kapsar. CPU
// ölçümünü bekletmeden yarım saniye dolayında bir kez 16 bayt oku.
function gpuTimer(device){
  if(!device.features.has('timestamp-query'))return null;
  const querySet=device.createQuerySet({type:'timestamp',count:2});
  const flags=GPUBufferUsage;
  const resolve=device.createBuffer({size:16,usage:flags.QUERY_RESOLVE|flags.COPY_SRC});
  const result=device.createBuffer({size:16,usage:flags.COPY_DST|flags.MAP_READ});
  let average=null,busy=false,alive=true,samples=0;
  return {
    get ready(){return !busy&&alive;},
    begin:{querySet,beginningOfPassWriteIndex:0},end:{querySet,endOfPassWriteIndex:1},
    encode(encoder){
      encoder.resolveQuerySet(querySet,0,2,resolve,0);
      encoder.copyBufferToBuffer(resolve,0,result,0,16);
    },
    read(){
      busy=true;
      result.mapAsync(GPUMapMode.READ).then(()=>{
        if(!alive)return;
        const times=new BigUint64Array(result.getMappedRange());
        const ms=Number(times[1]-times[0])/1e6;
        result.unmap();
        if(ms>0&&ms<1000){
          average=average==null?ms:average*.7+ms*.3;
          samples++;
        }
      }).catch(()=>{}).finally(()=>{busy=false;});
    },
    get pressure(){return samples>=3&&average>7;},
    get ms(){return average==null?null:Math.round(average*100)/100;},
    dispose(){alive=false;querySet.destroy();result.destroy();resolve.destroy();}
  };
}

export async function createEffects(device,canvas){
  const format=navigator.gpu.getPreferredCanvasFormat();
  const ctx=canvas.getContext('webgpu');
  if(!ctx)throw Error('WebGPU canvas');
  const module=name=>device.createShaderModule({label:name,code:wgsl[name]});
  const dynamics=module('simulate');
  const compute=(source,name)=>device.createComputePipelineAsync({label:name,layout:'auto',
    compute:{module:source,entryPoint:name}});
  const render=(name,blend)=>{
    const source=module(name);
    return device.createRenderPipelineAsync({layout:'auto',label:name,
      vertex:{module:source,entryPoint:'vs'},
      fragment:{module:source,entryPoint:'fs',targets:[{format,blend}]}});
  };
  const [spawn,step,light,finish,draw]=await Promise.all([
    compute(dynamics,'launch'),compute(dynamics,'integrate'),compute(module('lighting'),'diffuse'),
    render('compose'),render('particles',{
      color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
      alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}})
  ]);
  ctx.configure({device,format,alphaMode:'opaque'});
  const usage=GPUBufferUsage,storage=usage.STORAGE|usage.COPY_DST;
  const buffer=(label,size,flags=storage)=>device.createBuffer({label,size,usage:flags});
  const uniform=buffer('Kamera',128,usage.UNIFORM|usage.COPY_DST);
  const pool=buffer('Yıkım',capacity*64),events=buffer('Olaylar',groups*64);
  const visible=buffer('Görünür parçalar',capacity*4),args=buffer('Çizim',16,storage|usage.INDIRECT);
  const batch=burstQueue(),timer=gpuTimer(device);
  const group=(pipeline,...resources)=>device.createBindGroup({
    layout:pipeline.getBindGroupLayout(0),
    entries:resources.flatMap((item,binding)=>item?[{binding,resource:item instanceof GPUBuffer?{buffer:item}:item}]:[])
  });
  const init=group(spawn,null,pool,events);
  const movement=group(step,uniform,pool,null,visible,args);
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
  const matrix=new T.Matrix4(),screen=new T.Vector4(),wave=new T.Vector3();
  const values=new Float32Array(32),counts=new Uint32Array([6,0,0,0]);
  let source,reduced,illumination,composite,billboards,seconds=0,frames=0;
  let waveAge=10,wavePower=0,clear=false;
  function resize(w,h,tier){
    const div=tier<1?2:tier===1?3:4;
    const a=Math.ceil(w/div),b=Math.ceil(h/div);
    if(source?.width===w&&source.height===h&&reduced.width===a&&reduced.height===b)return;
    source?.destroy();reduced?.destroy();
    const u=GPUTextureUsage;
    source=device.createTexture({label:'Renk ve uzaklık',size:[w,h],format:'rgba8unorm',
      usage:u.COPY_DST|u.TEXTURE_BINDING|u.RENDER_ATTACHMENT});
    reduced=device.createTexture({label:'Saçılma ve temas',size:[a,b],format:'rgba16float',
      usage:u.STORAGE_BINDING|u.TEXTURE_BINDING});
    const original=source.createView(),low=reduced.createView();
    illumination=group(light,uniform,original,low);
    composite=group(finish,uniform,original,low,sampler);
    billboards=group(draw,uniform,pool,visible,original);
    // Ölçeği sınırlayarak dinamik çözünürlüğün kazancını koru.
    const ratio=Math.max(1,Math.min(1.26,innerWidth*devicePixelRatio/w,Math.sqrt(4200000/(w*h))));
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  function shock(x,y,z,power){
    if(waveAge<.17&&power<wavePower*.9)return;
    wave.set(x,y,z);wavePower=Math.min(3,power);waveAge=0;
  }
  function present(input,camera,tier,dt,soft){
    const {width:w,height:h}=input;
    resize(w,h,tier);
    const queue=device.queue;
    queue.copyExternalImageToTexture({source:input},{texture:source,premultipliedAlpha:false},[w,h]);
    seconds+=dt;
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    matrix.toArray(values);
    values[16]=w;values[17]=h;values[18]=dt;values[19]=seconds;
    values[20]=tier;values[21]=soft?.42:1;values[22]=tier===0?.29:.4;
    const focal=values[23]=camera.projectionMatrix.elements[5];
    values[27]=0;
    if(!soft&&waveAge<.39){
      screen.set(wave.x,wave.y,wave.z,1).applyMatrix4(matrix);
      const depth=screen.w;
      if(depth>2.5 && depth<115){
        values[24]=.5+.5*screen.x/depth;values[25]=.5-.5*screen.y/depth;
        values[26]=(1+waveAge*27)*Math.sqrt(wavePower)*.5*focal/depth;
        values[27]=.0036*Math.min(1,wavePower)*(1-waveAge/.39)**2;
        values[28]=depth;
      }
    }
    waveAge+=dt;
    values[29]=batch.extent;values[30]=canvas.width;values[31]=canvas.height;
    queue.writeBuffer(uniform,0,values);
    const encoder=device.createCommandEncoder();
    if(clear){encoder.clearBuffer(pool);clear=false;}
    const measure=frames%30===8&&timer?.ready;
    const pass=encoder.beginComputePass(measure?{timestampWrites:timer.begin}:{});
    const run=(pipeline,bind,x,y=1)=>{
      pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(x,y);
    };
    if(batch.count){
      queue.writeBuffer(events,0,batch.data,0,batch.count*16);
      run(spawn,init,batch.count);
    }
    if(batch.extent){
      queue.writeBuffer(args,0,counts);
      run(step,movement,batch.extent/block);
    }
    run(light,illumination,Math.ceil(reduced.width/8),Math.ceil(reduced.height/8));
    pass.end();
    const display=encoder.beginRenderPass({timestampWrites:measure?timer.end:undefined,colorAttachments:[{
      view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
    display.setPipeline(finish);display.setBindGroup(0,composite);display.draw(3);
    if(batch.extent){
      display.setPipeline(draw);display.setBindGroup(0,billboards);display.drawIndirect(args,0);
    }
    display.end();
    if(measure)timer.encode(encoder);
    queue.submit([encoder.finish()]);
    if(measure)timer.read();
    batch.advance(dt,tier);frames++;
  }
  return {present,shock,emit:batch.add,
    reset(){batch.reset();waveAge=10;clear=true;},
    get overBudget(){return timer?.pressure;},
    get stats(){return {frames,postMs:timer?.ms??null,submitted:batch.submitted,capacity,scan:batch.extent,
      output:[canvas.width,canvas.height],light:reduced?[reduced.width,reduced.height]:null};},
    dispose(){
      timer?.dispose();source?.destroy();reduced?.destroy();
      for(const b of [uniform,pool,events,visible,args])b.destroy();
      ctx.unconfigure();
    }};
}
