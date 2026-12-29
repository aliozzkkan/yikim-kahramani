import * as T from './vendor/three.module.min.js';

// Dört köşe de aynı parsel numarasına bakar. Detay geçişinde yalnız küçük
// RG8 tablosu değişir. Sabit panel matrisleri her karede yeniden kopyalanmaz.
const stride=256;
function table(width,height,format,type){
  const size=width*height*(format===T.RGFormat?2:4);
  const data=type===T.FloatType?new Float32Array(size):new Uint8Array(size);
  const tex=new T.DataTexture(data,width,height,format,type);
  tex.needsUpdate=true;
  return tex;
}

export function createFacadeLod(){
  const weights={value:null},profiles={value:null};
  let dirty=false;
  function init(buildings){
    const rows=Math.ceil((buildings.length+1)/stride);
    const data=table(stride*4,rows,T.RGBAFormat,T.FloatType);
    profiles.value=data;
    weights.value=table(stride,rows,T.RGFormat,T.UnsignedByteType);
    const c=new T.Color();
    buildings.forEach(({spec:b,colors},i)=>{
      const wall=b.facade==='curtain'?colors.metal:b.facade==='brick'||b.facade==='istC'?colors.brick:colors.wall;
      const albedo=(b.facade==='brick'||b.facade==='istC') ? .44 : b.facade==='curtain' ? .95 : .79;
      const offset=(i+1)*16,values=data.image.data;
      c.copy(wall).multiplyScalar(albedo).toArray(values,offset);
      values[offset+3]=b.lm&&!b.landmarkTrim?0:b.ny*3.2;
      values.set(b.opening,offset+4);
      c.setHex(b.colors.sign).toArray(values,offset+8);
      values[offset+11]=b.ground==='store'?1:b.ground==='lobby'?2:0;
      c.setHex(b.colors.trim).toArray(values,offset+12);
      values[offset+15]=b.style==='shutter'?1:b.style==='arcade'?2:b.style==='ribs'?3:b.style==='bay'?4:0;
    });
  }
  function set(id,detail,accent=detail){
    const arr=weights.value.image.data,k=(id+1)*2;
    const wall=Math.round(detail*255),trim=Math.round(accent*255);
    if(arr[k]!==wall||arr[k+1]!==trim){arr[k]=wall;arr[k+1]=trim;dirty=true;}
  }
  function flush(){
    if(dirty){weights.value.needsUpdate=true;dirty=false;}
  }
  function patch(mat,kind){
    const shell=kind==='shell',detail=kind==='panel'||kind==='accent';
    const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'|district-lod-'+kind;
    mat.defaultAttributeValues={...mat.defaultAttributeValues,aLot:[0]};
    mat.onBeforeCompile=function(sh,r){
      prev.call(this,sh,r);
      sh.uniforms.lodWeight=weights;
      if(shell)sh.uniforms.lotData=profiles;
      const vary='flat varying float vCoverage;\n'+(shell?profileVary:'');
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+vary+
        'attribute float aLot; uniform highp sampler2D lodWeight;\n'+
        (shell?'uniform highp sampler2D lotData;\n':''))
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          int lot=int(aLot+.5);
          ivec2 address=ivec2(lot%256,lot/256);
          vCoverage=texelFetch(lodWeight,address,0).${kind==='accent'?'g':'r'};
          ${shell?profileVertex:''}`);
      // Aynı piksel ya uzak kabuğa ya da gerçek panellere aittir. Zamanla
      // değişen rastgele sayı kullanılmaz. Cam da aynı maskeyi paylaşır.
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+vary+
        (shell?profileFragment:''))
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(vCoverage ${detail?'<1.':'>0.'}){
            float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
            if(threshold ${detail?'>=':'<'} vCoverage)discard;
          }`);
      if(shell){
        const cut='#include <alphamap_fragment>';
        sh.fragmentShader=sh.fragmentShader.replace(cut,`
          if(vWall.w>0.){
            float weight=1.-smoothstep(105.,310.,length(vLotPos.xyz-cameraPosition));
            if(weight>0.){
              vec4 matchColor=matchedSurface();
              ${sh.uniforms.roofs?`
              if(vLotPos.w>.5){
                // Üst döşemenin dünya koordinatı ve doku seçimi yakın modelle aynı.
                float level=min(vWall.w,vLotPos.y);
                float id=floor(4.*fract(floor(level+.001)*.3719));
                vec2 st=1.-abs(mod(vLotPos.xz/28.,2.)-1.);
                vec2 border=min(vLotUv,lotSize-vLotUv);
                float edge=min(border.x,border.y);
                vec3 surface=mix(matchColor.rgb,roof(st,id),.89);
                surface*=mix(.58,1.,smoothstep(.12,1.45,edge));
                matchColor.rgb=mix(vWall.rgb,surface,smoothstep(.16,.45,edge));
              }
              vec3 glow=matchColor.a*(vec3(.033,.048,.067)+dusk*vec3(.75,.37,.135)*
                smoothstep(.71,.78,fract(dot(floor(vec2(vLotUv.x/4.,vLotPos.y/3.2)),vec2(.147,.347))+vWall.r*31.)));
              // Ofis camında uzak modelin gökyüzünü ve komşu kule yansımalarını
              // koru. Taşıyıcı ve doğramanın üzerini yansımayla örtme.
              if(vOpening.x>3.4){
                matchColor.rgb=mix(matchColor.rgb,diffuseColor.rgb,.54*matchColor.a);
                glow+=totalEmissiveRadiance*matchColor.a*.65;
              }
              totalEmissiveRadiance=mix(totalEmissiveRadiance,glow,weight);`:''}
              diffuseColor.rgb=mix(diffuseColor.rgb,matchColor.rgb,weight);
            }
          }
          ${cut}`);
      }
    };
    return mat;
  }
  function bind(mesh,ids,kind='shell'){
    mesh.geometry.setAttribute('aLot',new T.InstancedBufferAttribute(Uint16Array.from(ids,i=>i+1),1));
    patch(mesh.material,kind);
  }
  return {init,bind,patch,set,flush};
}

const profileVary=`
flat varying vec4 vWall,vOpening,vSign,vTrim;
varying vec4 vLotPos;
varying vec2 vLotUv; flat varying vec2 lotSize;
`;
const profileVertex=`
  address.x*=4;
  vWall=texelFetch(lotData,address,0);
  vOpening=texelFetch(lotData,address+ivec2(1,0),0);
  vSign=texelFetch(lotData,address+ivec2(2,0),0);
  vTrim=texelFetch(lotData,address+ivec2(3,0),0);
  vec3 sizeLot=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vLotPos=vec4((instanceMatrix*vec4(position,1.)).xyz,normal.y);
  lotSize=sizeLot.xz;
  vLotUv=uv*vec2(abs(normal.x)>.5?sizeLot.z:sizeLot.x,sizeLot.z);
`;

// Türev tabanlı süzme, alt piksele düşen doğrama ve bantları yumuşatır.
// Cephe UV'si kutu ölçeğinden, kat yüksekliği dünyanın Y ekseninden gelir.
const profileFragment=`
float spanMask(float d,float halfSize,float aa){
  return 1.-smoothstep(halfSize-aa,halfSize+aa,abs(d));
}
vec4 matchedSurface(){
  vec3 p=vLotPos.xyz;
  if(abs(vLotPos.w)>.5){
    vec2 cell=abs(fract(p.xz*.25)-.5);
    float lines=smoothstep(.422,.46,max(cell.x,cell.y))*(1.-smoothstep(.02,.23,length(fwidth(p.xz*.25))));
    vec3 deck=vec3(.23,.215,.202)*mix(1.,.73,lines);
    return vec4(mix(deck,vWall.rgb,.13),0.);
  }
  float u=vLotUv.x;
  float x=abs(mod(u,4.)-2.),y=mod(p.y,3.2);
  float dx=clamp(fwidth(u)*.56,.012,.65),dy=clamp(fwidth(p.y)*.56,.012,.65);
  if(p.y>=vWall.w)return vec4(mix(vWall.rgb,vTrim.rgb,.26),0.);
  bool store=vSign.w>.5&&p.y<3.2;
  vec4 gap=store?(vSign.w>1.5?vec4(3.45,.22,2.75,0.):vec4(3.45,.385,2.09,0.)):vOpening;
  if(gap.x==0.){
    float post=spanMask(x-1.605,.11,dx);
    return vec4(mix(vWall.rgb,vTrim.rgb,post)*(.75+.25*smoothstep(.0,.35,y)),0.);
  }
  float h=(gap.z-gap.y)*.5,w=gap.x*.5;
  float off=x-gap.w,mid=y-(gap.z+gap.y)*.5;
  float pane=spanMask(off,w,dx)*spanMask(mid,h,dy);
  float frame=spanMask(off,w+.085,dx)*spanMask(mid,h+.09,dy);
  float beam=max(smoothstep(1.725-dx,1.725+dx,x),smoothstep(2.75-dy,2.75+dy,y));
  vec3 wall=vWall.rgb;
  if(vTrim.w==1. && !store){
    float shutter=spanMask(x-w-.34,.27,dx)*spanMask(mid,h,dy);
    wall=mix(wall,vSign.rgb*.73,shutter);
  }
  if(vTrim.w==2. && !store){
    float ridge=spanMask(y-2.63,.098,dy);
    wall=mix(wall,vTrim.rgb*.74,max(ridge,spanMask(x-1.7,.13,dx)));
  }
  if(vTrim.w==3. && !store)wall=mix(wall,vTrim.rgb*.64,spanMask(x-1.49,.14,dx));
  float ledge=spanMask(y-gap.y+.085,.084,dy)*spanMask(x,1.49,dx);
  if(vTrim.w==4. && !store)wall=mix(wall,vSign.rgb,ledge);
  float occlusion=.64+.36*smoothstep(.0,.38,min(y,abs(2.75-y)));
  wall=mix(wall*occlusion,vec3(.294,.278,.255),beam);
  float seed=fract(dot(floor(vec2(u/4.,p.y/3.2)),vec2(.347,.537))+vWall.x*17.);
  vec3 glass=mix(vec3(.018,.027,.041),vec3(.112,.128,.146),seed);
  glass*=.65+.35*smoothstep(.03,.22,h-mid);
  if(store){
    wall=mix(wall,vSign.rgb*.95,smoothstep(2.07-dy,2.07+dy,y));
    glass*=.64;
  }
  wall=mix(wall,vec3(.062,.058,.053),frame);
  glass=mix(glass,vec3(.20,.19,.174),spanMask(off,.04,dx)*.58);
  float rail=spanMask(abs(off)-w,.043,dx)*spanMask(mid,h+.05,dy);
  vec3 finish=mix(mix(wall,glass,pane),vTrim.rgb*.52,rail*.78);
  return vec4(finish*mix(.62,1.,smoothstep(0.,6.,p.y)),pane);
}
`;
