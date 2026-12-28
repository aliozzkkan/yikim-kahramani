import * as T from './vendor/three.module.min.js';

// Ses duvarı ince yoğuşma şeritlerine ayrılır. Yakın düzlem ve
// nişangâh etrafındaki saydamlık, koninin içinden de yolu açık tutar.
export function vaporMat(ring=false){
  const mat=new T.MeshBasicMaterial({color:0xd8ecff,transparent:true,side:T.DoubleSide,
    depthWrite:false,forceSinglePass:true,blending:T.AdditiveBlending});
  mat.customProgramCacheKey=()=>ring?'vapor-ring':'vapor-cone';
  mat.onBeforeCompile=sh=>{
    const vary='varying vec2 mistUV; varying vec3 mistEye;';
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+vary)
      .replace('#include <project_vertex>',`#include <project_vertex>
        mistUV=uv;mistEye=mvPosition.xyz;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+vary)
      .replace('#include <opaque_fragment>',`
        float u=mistUV.x*6.2831853;
        float v=mistUV.y;
        float angle=length(mistEye.xy)/max(.1,-mistEye.z);
        float veil=smoothstep(.63,3.2,-mistEye.z)*mix(.075,1.,smoothstep(.036,.31,angle));
        float wisps=.49+.21*sin(u*13.+sin(u*7.)+v*12.)+.19*sin(u*29.-v*8.)+.11*sin(u*47.+v*4.);
        ${ring?`
          float profile=pow(abs(cos(v*6.2831853)),2.);
          diffuseColor.a*=veil*(.13+.57*profile)*(.34+.66*wisps);`:`
          float shoulder=v+.036*sin(9.*u)+.078*wisps;
          float profile=smoothstep(.04,.25,shoulder)*(1.-smoothstep(.18,.81,shoulder));
          diffuseColor.a*=veil*profile*(.11+.29*wisps);`}
        #include <opaque_fragment>`);
  };
  return mat;
}
