import { resource } from './resources.js';
import * as THREE from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Büyük ekranların görseli bir kez yüklenir. Bant ve tarama çizgileri ekran
// kartında hareket eder. Her bina ayrı bir video ya da doku yüklemez.
function marqueeTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=1536; canvas.height=1024;
  const ctx=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=2;
  const campaigns=[
    ['#ff4625','#891235','FLUX','BROADWAY  /  LIVE'],
    ['#61aaff','#18174e','MIRA','THE NEW YORK SHOW'],
    ['#fb9e17','#c02052','NYC','LIVE AT 45TH'],
    ['#45f2db','#063558','TIDE','SOUND OF THE CITY'],
    ['#6c41ff','#23015b','PULSE','MIDNIGHT  /  CLUB'],
    ['#f44762','#4a184e','JAZZ','BROADWAY  ·  8 PM']
  ];
  function paint(i,image) {
    const [light,base,title,legend]=campaigns[i];
    ctx.save();ctx.translate(i%3*512,Math.floor(i/3)*512);
    ctx.beginPath();ctx.rect(0,0,512,512);ctx.clip();
    const grad=ctx.createLinearGradient(150,8,400,494);
    grad.addColorStop(0,light);grad.addColorStop(1,base);
    ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
    if(image) {
      const w=image.width,h=image.height;
      ctx.drawImage(image,w-h*.99,0,h*.99,h,0,0,512,512);
      const fade=ctx.createLinearGradient(0,190,0,475);
      fade.addColorStop(0,'#06081900');fade.addColorStop(1,'#0c0b21e6');
      ctx.fillStyle=fade;ctx.fillRect(0,190,512,322);
    } else {
      ctx.strokeStyle='#fff9d266';ctx.lineWidth=4;
      for(let j=0;j<22;j++){
        ctx.beginPath();
        ctx.ellipse(260,170+j*.6,68+9*j,70+2*j,i+j*.13,0,Math.PI*2);
        ctx.stroke();
      }
      ctx.fillStyle='#FFFFFF';ctx.textAlign='center';ctx.font='900 148px Barlow,sans-serif';
      ctx.fillText(title,256,215,410);
    }
    ctx.fillStyle='white';ctx.textAlign='center';
    ctx.font='900 italic 96px Barlow,sans-serif';
    ctx.fillText(image?image.dataset.title:'NEW YORK',256,394,475);
    ctx.font='bold 26px Inter,sans-serif';ctx.fillText(legend,256,451,464);
    ctx.fillStyle=light;ctx.fillRect(20,480,472,10);
    ctx.restore();texture.needsUpdate=true;
  }
  campaigns.forEach((_,i)=>paint(i));
  ['solar','volta','pulse'].forEach((id,j)=>{
    const image=new Image();image.dataset.title=id.toUpperCase();
    image.onload=()=>paint(j*2,image);
    image.src=resource('assets/art/'+id+'.webp').href;
  });
  return texture;
}

function timesSquare(scene,blocks) {
  const panels=[], slots=new Map();
  const yaw=new THREE.Quaternion(), up=new THREE.Vector3(0,1,0);
  blocks.forEach(({spec:b,cx,cz},id)=>{
    if(!b.tsq || b.ny<3)return;
    const w=4*b.nx, d=4*b.nz;
    // Yedinci Cadde'ye bakan panolar ve yan sokaklara dönen kısa yüzler.
    const facingX=cx < -399 ? 1 : -1;
    const facingZ=cz < -279 ? 1 : -1;
    const make=(nx,nz,width) => {
      const h=Math.min(b.ny*3.2-3.55,18+id%7*2.8);
      const n=Math.max(1,Math.round(width/14));
      for(let i=0;i<n;i++){
        const span=(width-.9)/n;
        const shift=(i-(n-1)/2)*span;
        const p=new THREE.Vector3(cx + nx*(w*.5+.88)+nz*shift,3.45+h/2,cz+nz*(d*.5+.88)-nx*shift);
        const matrix=new THREE.Matrix4().compose(p,yaw.setFromAxisAngle(up,Math.atan2(nx,nz)),new THREE.Vector3(span-.17,h,1));
        panels.push({matrix,tile:(id+i+Number(!!nz)*2)%6});
      }
    };
    const first=panels.length;
    if(Math.abs(cx+399)<88)make(facingX,0,d);
    if(Math.abs(cz+279)<77||Math.abs(cz+279)>100)make(0,facingZ,w);
    if(panels.length>first)slots.set(id,[first,panels.length-first]);
  });
  const geo=new THREE.PlaneGeometry(), tile=new Float32Array(panels.length);
  const time={value:0};
  const mat=new THREE.MeshBasicMaterial({map:marqueeTexture(),toneMapped:false});
  mat.onBeforeCompile=sh=>{
    sh.uniforms.showTime=time;
    sh.vertexShader='attribute float adTile; varying float signId;\n'+sh.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n signId=adTile;');
    sh.fragmentShader='varying float signId; uniform float showTime;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      vec2 at=vec2(mod(signId,3.),1.-floor(signId/3.));
      vec3 ad=texture2D(map,(at+.008+.984*p)/vec2(3.,2.)).rgb;
      float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
      float sweep=1.-smoothstep(.0,.11,abs(p.y-fract(showTime*.21+.175*signId)*1.35+.16));
      float stripe=smoothstep(.1,.4,fract(p.x*8.-showTime*.8))*step(p.y,.035);
      float leds=1.-.12*(.5+.5*sin(p.y*830.))*(1.-smoothstep(.001,.007,fwidth(p.y)));
      diffuseColor.rgb=mix(vec3(.008),ad*leds*(1.08+.28*sweep)+stripe*vec3(.63,.3,.1),smoothstep(.009,.013,edge));
    `);
  };
  const board=new THREE.InstancedMesh(geo,mat,panels.length);
  geo.setAttribute('adTile',new THREE.InstancedBufferAttribute(tile,1));
  panels.forEach(({matrix,tile:t},i)=>{board.setMatrixAt(i,matrix);tile[i]=t;});
  board.name='Times Square · LED';
  board.computeBoundingSphere();scene.add(board);
  return {
    update(t){time.value=t;},
    remove(id){
      const slot=slots.get(id);
      if(!slot)return;
      const [start,n]=slot;
      board.instanceMatrix.array.fill(0,start*16,(start+n)*16);
      board.instanceMatrix.addUpdateRange(start*16,n*16);
      board.instanceMatrix.needsUpdate=true;
      slots.delete(id);
    },
  };
}

// Küçük bezemeler tek yüzeyde birleştirilir. Bina hasar görünce ayrıntılı
// fizik modelindeki kirişler, paneller ve çatı nesneleri görünür kalır.
export function decorateCity(scene,blocks,map){
  const details=new Map();
  const screens=map==='manhattan'?timesSquare(scene,blocks):null;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.16});
  function build({spec:b,cx,cz},i){
    if(!['empire','chrysler','palace','spire'].includes(b.lm))return;
    const parts=[],width=b.nx*4,depth=b.nz*4,top=b.ny*3.2;
    function add(geo,x,y,z,c,ry=0){
      const color=new THREE.Color(c);
      const attr=geo.attributes.position;
      const rgb=new Float32Array(attr.count*3);
      for(let j=0;j<attr.count;j++)color.toArray(rgb,j*3);
      geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      geo.rotateY(ry).translate(x,y,z);
      parts.push(geo);
    }
    const box=(w,h,d,x,y,z,c,ry=0)=>add(new THREE.BoxGeometry(w,h,d),x,y,z,c,ry);
    const stone=0xddd0b2,trim=0xe9e3cc,steel=0xa4b8c9,dark=0x243443;
    if(b.lm==='chrysler'){
      // Üst üste binen yarım kemerler ve çelik taçtaki koyu pencere dilimleri.
      for(let k=0;k<6;k++){
        const r=11.95-k*1.46, h=top+k*4.15-.06;
        for(let j=0;j<4;j++){
          const a=j*Math.PI/2;
          const addFace=(g,x,y,z,c)=>add(g,x*Math.cos(a)+z*Math.sin(a),h+y,z*Math.cos(a)-x*Math.sin(a),c,a);
          addFace(new THREE.CylinderGeometry(r,r,.33,22,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2),0,0,r,steel);
          addFace(new THREE.TorusGeometry(r,.35,5,20,Math.PI),0,0,r+.21,trim);
          for(let n=1;n<8;n++){
            const angle=n*Math.PI/8;
            addFace(new THREE.ConeGeometry(r*.099,r*.29,3).rotateZ(angle-Math.PI/2),r*.76*Math.cos(angle),r*.76*Math.sin(angle),r+.21,dark);
          }
        }
      }
      add(new THREE.CylinderGeometry(.28,2.2,35,10),0,top+43,0,steel);
    }else if(b.lm==='empire'){
      for(const s of [-1,1]) {
        for(let n=-2;n<=2;n++){
          box(1.1,112,1,n*4,136,s*14.04,trim);
          box(1,112,1.1,s*20.03,136,n*4,trim);
        }
        for(let n=-4;n<=4;n++){
          box(.67,9.5,.9,n*2,top+3,s*7.1,stone);
          box(.9,9.5,.67,s*9.12,top+3,n*1.5,stone);
        }
      }
      for(let k=0;k<6;k++) {
        const r=5-k*.5;
        add(new THREE.CylinderGeometry(r,r,.6,16),0,top+14+k*3,0,k%2?dark:steel);
      }
      add(new THREE.CylinderGeometry(.18,.9,39,9),0,top+53,0,steel);
    }else if(b.lm==='spire'){
      for(const s of [-1,1]){
        const r=width/2-3.8;
        box(.75,20,depth-8,s*r,top-10,0,steel);
        box(1.1,7,1.1,s*r,top+3.5,0,trim);
      }
    }else{
      const terminal=map==='manhattan', roof=terminal?0x547875:0x63594f;
      box(width+1.6,.94,depth+1.6,0,top+.4,0,trim);
      box(width+1,1.85,depth+1,0,top+1.7,0,roof);
      box(width-3,1.1,depth-3,0,top+2.95,0,roof);
      for(const y of [top*.45,top-.4])box(width+1.6,.58,depth+1.6,0,y,0,stone);
      for(const side of [-1,1]){
        for(let k=0;k<=b.nx;k++) {
          const x=4*k-width*.5;
          box(.73,top,.85,x,top/2,side*(depth/2+.42),trim);
          box(1.1,.71,1.1,x,top-.9,side*(depth/2+.5),stone);
          if(k<b.nx) {
            const r=1.38,h=terminal?11:3;
            box(r*2,h,.24,x+2,1+h/2,side*(depth/2+.34),dark);
            add(new THREE.TorusGeometry(r,.24,4,12,Math.PI),x+2,h+1,side*(depth/2+.4),trim);
            box(.12,h,.3,x+2,1+h/2,side*(depth/2+.44),stone);
          }
        }
        for(let k=0;k<=b.nz;k++)box(.78,top,.8,side*(width/2+.36),top/2,k*4-depth/2,trim);
        if(terminal){
          const z=side*(depth/2+1.2);
          add(new THREE.CylinderGeometry(3,3,.82,24).rotateX(Math.PI/2),0,top-5,z,0xffdf87);
          add(new THREE.TorusGeometry(3,.32,6,24),0,top-5,z,0x926542);
          box(.21,2,.18,0,top-4,side*(depth/2+1.65),dark);
          box(1.55,.18,.18,.79,top-5,side*(depth/2+1.65),dark);
        }
      }
    }
    const mesh=new THREE.Mesh(mergeGeometries(parts),mat);
    mesh.position.set(cx,0,cz);mesh.castShadow=mesh.receiveShadow=true;
    mesh.name=b.name||b.lm;scene.add(mesh);details.set(i,mesh);
  }
  blocks.forEach(build);
  return {
    update(t){screens?.update(t);},
    remove(i){
      screens?.remove(i);
      const mesh=details.get(i);
      if(!mesh)return;
      scene.remove(mesh);mesh.geometry.dispose();details.delete(i);
    }
  };
}
