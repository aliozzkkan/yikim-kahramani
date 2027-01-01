// Single KTX2 source. Transcode only the requested mip chain and send native
// blocks directly to the renderer. No decoded 4096² RGBA copy on the main thread.
import * as T from './vendor/three.module.min.js';
import {resource} from './resources.js';
function transcode(){
  self.onmessage=async({data})=>{
    let file;
    try {
      importScripts(data.js);
      const lib=await self.BASIS({wasmBinary:data.wasm});
      lib.initializeBasis();
      file=new lib.KTX2File(new Uint8Array(data.bytes));
      if(!file.isValid()||!file.startTranscoding())throw Error('KTX2 header');
      const levels=[];
      for(let i=0;i<file.getLevels();i++){
        const width=Math.max(1,file.getWidth()>>i),height=Math.max(1,file.getHeight()>>i);
        if(width>data.max)continue;
        const dst=new Uint8Array(file.getImageTranscodedSizeInBytes(i,0,0,data.fmt));
        if(!file.transcodeImage(dst,i,0,0,data.fmt,0,-1,-1))throw Error('KTX2 mip '+i);
        levels.push({width,height,data:dst});
      }
      postMessage({levels},levels.map(l=>l.data.buffer));
    }catch(e){postMessage({error:String(e)});}
    finally {file?.close();file?.delete();}
  };
}
export async function mineral(renderer,mobile){
  const ext=renderer.extensions;
  const bc=ext.has('WEBGL_compressed_texture_s3tc');
  if(!bc&&!ext.has('WEBGL_compressed_texture_etc'))return null;
  const read=async path=>{
    const r=await fetch(resource(path));
    if(!r.ok)throw Error(path);
    return r.arrayBuffer();
  };
  let url,worker,timer;
  try{
    const [wasm,bytes]=await Promise.all([read('vendor/basis_transcoder.wasm'),read('assets/koru.ktx2')]);
    const js=resource('vendor/basis_transcoder.js').href;
    url=URL.createObjectURL(new Blob(['('+transcode.toString()+')()'],{type:'application/javascript'}));
    worker=new Worker(url);
    const max=Math.min(renderer.capabilities.maxTextureSize,mobile?2048:4096);
    const levels=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('KTX2 timeout')),7000);
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.levels);
      worker.postMessage({js,bytes,wasm,max,fmt:bc?2:0},[bytes,wasm]);
    });
    const tex=new T.CompressedTexture(levels,levels[0].width,levels[0].height,bc?T.RGB_S3TC_DXT1_Format:T.RGB_ETC2_Format);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=mobile?2:4;
    tex.minFilter=T.LinearMipmapLinearFilter;tex.name='Koru PBR';
    tex.needsUpdate=true;
    return tex;
  }catch(e){console.warn('Koru PBR',e);return null;}
  finally {clearTimeout(timer);worker?.terminate();if(url)URL.revokeObjectURL(url);}
}
