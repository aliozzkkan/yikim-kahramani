import * as T from './vendor/three.module.min.js';
import {jointStream} from './hero-stream.js?v=169';
import * as wgsl from './gpu-shaders.js?v=188';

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
    get samples(){return samples;},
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
      primitive:{cullMode:name==='solids'?'back':'none'},
      fragment:{module:source,entryPoint:'fs',targets:[{format,blend}]}});
  };
  const blend={color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
    alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
  const [spawn,step,light,trace,finish,draw,solids,trails]=await Promise.all([
    compute(dynamics,'launch'),compute(dynamics,'integrate'),compute(module('lighting'),'diffuse'),compute(module('transport'),'trace'),
    render('compose'),render('particles',blend),render('solids',blend),render('trails',blend)
  ]);
  ctx.configure({device,format,alphaMode:'opaque'});
  const usage=GPUBufferUsage,storage=usage.STORAGE|usage.COPY_DST;
  const buffer=(label,size,flags=storage)=>device.createBuffer({label,size,usage:flags});
  const uniform=buffer('Kamera',336,usage.UNIFORM|usage.COPY_DST);
  const poseBuffer=buffer('Eklem izleri',1024),stream=jointStream();
  const pool=buffer('Yıkım',capacity*64),events=buffer('Olaylar',groups*64);
  const visible=buffer('Görünür parçalar',capacity*8),args=buffer('Çizim',32,storage|usage.INDIRECT);
  const batch=burstQueue(),timer=gpuTimer(device);
  const group=(pipeline,...resources)=>device.createBindGroup({
    layout:pipeline.getBindGroupLayout(0),
    entries:resources.flatMap((item,binding)=>item?[{binding,resource:item instanceof GPUBuffer?{buffer:item}:item}]:[])
  });
  const init=group(spawn,null,pool,events);
  let movement,history=[],tracing,slot=0,valid=false;
  const lastView=new T.Matrix4(),sunUV=new T.Vector4();
  const cameraPos=new T.Vector3(),look=new T.Vector3(),lastPos=new T.Vector3(),lastLook=new T.Vector3();
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
  const matrix=new T.Matrix4(),screen=new T.Vector4(),wave=new T.Vector3();
  const values=new Float32Array(84),counts=new Uint32Array([6,0,0,0,12,0,0,0]);
  let source,reduced,illumination,composite,billboards,shards,ribbons,seconds=0,frames=0;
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
    movement=group(step,uniform,pool,null,visible,args,original);
    for(const map of history)map.destroy();
    const scale=tier===0?3:4;
    const size=tier<2?[Math.ceil(w/scale),Math.ceil(h/scale)]:[1,1];
    history=[0,1].map(()=>device.createTexture({label:'Zamansal ışık',size,format:'rgba16float',
      usage:u.STORAGE_BINDING|u.TEXTURE_BINDING}));
    const pair=history.map(map=>map.createView());
    tracing=pair.map((dest,i)=>group(trace,uniform,original,pair[1-i],dest));
    composite=pair.map(view=>group(finish,uniform,original,low,sampler,view));
    valid=false;
    ribbons=group(trails,uniform,poseBuffer,original);
    shards=group(solids,uniform,pool,visible,original);
    billboards=group(draw,uniform,pool,visible,original);
    // Ölçeği sınırlayarak dinamik çözünürlüğün kazancını koru.
    const ratio=Math.max(1,Math.min(1.26,innerWidth*devicePixelRatio/w,Math.sqrt(4200000/(w*h))));
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  function shock(x,y,z,power){
    if(waveAge<.17&&power<wavePower*.9)return;
    wave.set(x,y,z);wavePower=Math.min(3,power);waveAge=0;
  }
  function present(input,camera,tier,dt,soft,climate={},sun,hero,laser){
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
    camera.matrixWorld.toArray(values,32);
    lastView.toArray(values,48);
    values[64]=camera.projectionMatrix.elements[0];values[65]=focal;
    sunUV.set(sun?.x??0,sun?.y??1,sun?.z??0,0).applyMatrix4(matrix);
    values[66]=.5+.5*sunUV.x/Math.max(.1,sunUV.w);values[67]=.5-.5*sunUV.y/Math.max(.1,sunUV.w);
    values[68]=climate.wet||0;
    values[69]=sunUV.w>.12?(1-(climate.night||0))*(1-.86*(climate.rain||0)):0;
    values[70]=climate.dusk||0;
    cameraPos.setFromMatrixPosition(camera.matrixWorld);camera.getWorldDirection(look);
    values[71]=valid&&look.dot(lastLook)>.89&&cameraPos.distanceToSquared(lastPos)<36?1:0;
    lastPos.copy(cameraPos);lastLook.copy(look);lastView.copy(matrix);
    values[72]=sun?.x??0;values[73]=sun?.y??1;values[74]=sun?.z??0;values[75]=(frames*.618034)%1;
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
    values[83]=0;
    if(!soft&&laser?.intensity>0){
      screen.copy(laser.position);screen.w=1;screen.applyMatrix4(matrix);
      if(screen.w>.45&&screen.w<64){
        values[80]=.5+.5*screen.x/screen.w;values[81]=.5-.5*screen.y/screen.w;
        values[82]=Math.min(.23,.51*focal/screen.w);values[83]=screen.w;
      }
    }
    waveAge+=dt;
    values[29]=batch.extent;values[30]=canvas.width;values[31]=canvas.height;
    if(tier>=2)stream.reset();
    else if(stream.take(hero,seconds,soft))queue.writeBuffer(poseBuffer,64*stream.slot,stream.data);
    values[76]=stream.slot;values[77]=stream.length;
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
    if(tier<2)run(trace,tracing[slot],Math.ceil(history[slot].width/8),Math.ceil(history[slot].height/8));
    pass.end();
    const display=encoder.beginRenderPass({timestampWrites:measure?timer.end:undefined,colorAttachments:[{
      view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
    display.setPipeline(finish);display.setBindGroup(0,composite[slot]);display.draw(3);
    if(batch.extent){
      if(tier<2){display.setPipeline(solids);display.setBindGroup(0,shards);display.drawIndirect(args,16);}
      display.setPipeline(draw);display.setBindGroup(0,billboards);display.drawIndirect(args,0);
    }
    if(stream.length>1){
      display.setPipeline(trails);display.setBindGroup(0,ribbons);
      display.draw((stream.length-1)*18,3);
    }
    display.end();
    if(measure)timer.encode(encoder);
    queue.submit([encoder.finish()]);
    if(measure)timer.read();
    valid=tier<2;slot=1-slot;batch.advance(dt,tier);frames++;
  }
  return {present,shock,emit:batch.add,
    reset(){stream.reset();valid=false;batch.reset();waveAge=10;clear=true;},
    get samples(){return timer?.samples||0;},
    get cost(){return timer?.ms??null;},
    get stats(){return {frames,joints:stream.length,history:!!values[71],indirect:valid?[history[0].width,history[0].height]:null,postMs:timer?.ms??null,submitted:batch.submitted,capacity,scan:batch.extent,
      output:[canvas.width,canvas.height],light:reduced?[reduced.width,reduced.height]:null};},
    dispose(){
      for(const map of history)map.destroy();
      timer?.dispose();source?.destroy();reduced?.destroy();
      for(const b of [poseBuffer,uniform,pool,events,visible,args])b.destroy();
      ctx.unconfigure();
    }};
}
