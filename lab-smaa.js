// SMAA 1x, Three.js r170. The final neighbourhood pass is fused with
// the linear HDR composite in cinema.js, saving one full-size render target.
import * as T from './vendor/three.module.min.js';
import {SMAAEdgesShader,SMAAWeightsShader} from './vendor/SMAAShader.js';
import {resource} from './resources.js';

export function labAA(image,pixel){
  const edges=new T.WebGLRenderTarget(1,1,{depthBuffer:false,format:T.RGFormat});
  const weights=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const loader=new T.TextureLoader();
  function lookup(name,filter){
    const texture=loader.load(resource('assets/smaa-'+name+'.png').href);
    texture.flipY=false;texture.generateMipmaps=false;
    texture.minFilter=texture.magFilter=filter;
    return texture;
  }
  const area=lookup('area',T.LinearFilter),search=lookup('search',T.NearestFilter);
  const shader=(src,input,extra={})=>new T.ShaderMaterial({
    vertexShader:src.vertexShader,fragmentShader:src.fragmentShader,defines:src.defines,
    uniforms:{resolution:pixel,tDiffuse:input,...extra},toneMapped:false,depthTest:false,depthWrite:false
  });
  const edge=shader(SMAAEdgesShader,image);
  const weight=shader(SMAAWeightsShader,{value:edges.texture},{tArea:{value:area},tSearch:{value:search}});
  return {
    tex:weights.texture,
    draw(pass,w,h){
      if(!area.image||!search.image)return false;
      edges.setSize(w,h);weights.setSize(w,h);
      pass(edge,edges);pass(weight,weights);
      return true;
    },
    dispose(){for(const obj of [edge,weight,edges,weights,area,search])obj.dispose();}
  };
}
