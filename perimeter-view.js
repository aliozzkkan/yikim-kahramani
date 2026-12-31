import * as THREE from './vendor/three.module.min.js';
import {edgeX,sides,warningLevel} from './flight-zone.js?v=182';

// Her kesitte iki köşe paylaşılır. Sol ve sağ duvar ile tavan aynı
// köşelerde kırılır. Her yüz, kesit sayısından bağımsız tek çizimdir.
function sectionStrip(zone,axis,sign){
  const points=[],indices=[];
  for(const [z,left,right] of zone.sections){
    const i=points.length/3;
    if(axis==='y')points.push(left,zone.ceiling,z,right,zone.ceiling,z);
    else {
      const x=sign<0?left:right;
      points.push(x,-16,z,x,zone.ceiling,z);
    }
    if(i===0)continue;
    if(axis==='x'&&sign>0)indices.push(i-2,i,i-1,i-1,i,i+1);
    else indices.push(i-2,i-1,i,i-1,i+1,i);
  }
  const strip=new THREE.BufferGeometry();
  strip.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  strip.setIndex(indices);
  return strip;
}

// Eğik duvarlarda X farkı mesafeyi olduğundan uzun gösterir. Kenarları
// bir kez hazırla, uyarı için en yakın nokta ve dik yaklaşma hızını kullan.
function sectionEdges(zone,sign){
  const side=sign<0?1:2;
  return zone.sections.slice(1).map((row,i)=>{
    const z=zone.sections[i][0],x=zone.sections[i][side];
    const dx=row[side]-x,dz=row[0]-z,length=Math.hypot(dx,dz);
    return {x,z,dx,dz,invSq:1/(length*length),nx:-sign*dz/length,nz:sign*dx/length};
  });
}

// Yakında beliren çizgiler dünya koordinatlarına sabitlenir. Kaplama yalnız
// kahramanın yakın çevresinde görünür, kentin geri kalanını örtmez.
export function perimeterView(scene,zone,cue=document.getElementById('returnCue'),boundary='Şehir sınırı') {
  const arrow=cue.querySelector('i'),label=cue.querySelector('b'),tip=cue.querySelector('span');
  const centerX=(zone.minX+zone.maxX)/2, centerZ=(zone.minZ+zone.maxZ)/2;
  const width=zone.maxX-zone.minX,depth=zone.maxZ-zone.minZ,height=zone.ceiling+16;
  const geometry=new THREE.PlaneGeometry(1,1);
  const player=new THREE.Vector3();
  const compact=width<200||!!zone.sections;
  const edges=zone.sections&&[sectionEdges(zone,-1),sectionEdges(zone,1)];
  const walls=sides.map(({key,axis,sign})=>{
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.FrontSide,
      uniforms:{hero:{value:player},intensity:{value:0}},
      vertexShader:`varying vec3 world;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          world=p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`uniform vec3 hero;uniform float intensity;varying vec3 world;
        float stroke(vec2 coord){
          vec2 pix=max(fwidth(coord),vec2(.0001));
          vec2 dist=abs(fract(coord-.5)-.5)/pix;
          return (1.-smoothstep(.35,1.6,min(dist.x,dist.y)))*(1.-smoothstep(.22,.5,max(pix.x,pix.y)));
        }
        void main(){
          vec3 d=world-hero;
          vec2 q=world.${axis==='x'?'zy':axis==='z'?'xy':'xz'};
          float r=length(d.${axis==='x'?'zy':axis==='z'?'xy':'xz'});
          float fade=(1.-smoothstep(60.,310.,r))*intensity;
          float band=1.-smoothstep(.08,.76,abs(mod(q.y+10.,20.)-10.));
          float chevrons=1.-smoothstep(.1,.36,abs(abs(mod(q.x,5.)-2.5)*.24-abs(mod(q.y+10.,20.)-10.)));
          float a=fade*(.048+.15*stroke(q/5.)+.36*stroke(q/20.)+.56*band*chevrons);
          gl_FragColor=vec4(mix(vec3(.25,.89,1.),vec3(1.,.54,.15),smoothstep(.38,.86,intensity)),a);
        }`
    });
    // Yalnız içeriden dışarı bakarken çiz. Geri dönüş sırasında kamera
    // karakterin arkasında kalıp sınırı aşsa da ızgara şehri örtmez.
    const strip=zone.sections&&axis!=='z';
    const mesh=new THREE.Mesh(strip?sectionStrip(zone,axis,sign):geometry,material);
    if(!strip){
      mesh.position.set(centerX,zone.ceiling-height/2,centerZ);
      mesh.position[axis]=zone[key];
      if(axis==='x')mesh.rotation.y=-sign*Math.PI/2;
      if(axis==='y')mesh.rotation.x=Math.PI/2;
      if(axis==='z' && sign===1)mesh.rotation.y=Math.PI;
      mesh.scale.set(axis==='x'?depth:width,axis==='y'?depth:height,1);
      if(zone.sections){
        const left=edgeX(zone,zone[key],1),right=edgeX(zone,zone[key],2);
        mesh.position.x=(left+right)/2;
        mesh.scale.x=right-left;
      }
    }
    mesh.visible=false;
    scene.add(mesh);
    return mesh;
  });
  let last='';
  return (pos,vel,yaw)=>{
    player.copy(pos);
    let strength=0, nearest=0, up=false, returnX=0, returnZ=0;
    for(let i=0;i<sides.length;i++){
      const {axis,key,sign}=sides[i];
      const wall=walls[i];
      let distance=Math.max(0,(zone[key]-pos[axis])*sign),outward=vel[axis]*sign;
      let nx=0,nz=0;
      if(edges&&axis==='x'){
        let best=Infinity;
        for(const e of edges[sign<0?0:1]){
          const dx=pos.x-e.x,dz=pos.z-e.z;
          const t=Math.max(0,Math.min(1,(dx*e.dx+dz*e.dz)*e.invSq));
          const d2=(dx-t*e.dx)**2+(dz-t*e.dz)**2;
          if(d2<best){best=d2;nx=e.nx;nz=e.nz;}
        }
        distance=Math.sqrt(best);
        outward=-nx*vel.x-nz*vel.z;
      }else if(edges&&axis==='z'){
        const over=Math.abs(pos.x-wall.position.x)-wall.scale.x/2;
        if(over>0)distance=Math.hypot(distance,over);
        nz=-sign;
      }
      const level=compact?Math.max(0,1-distance/Math.min(19,7+Math.max(0,outward)*.22)):warningLevel(distance,outward);
      wall.visible=level>0;
      wall.material.uniforms.intensity.value=level;
      returnX+=nx*level;
      returnZ+=nz*level;
      if(level>strength){strength=level;nearest=distance;up=axis==='y';}
    }
    cue.hidden=strength===0;
    if(cue.hidden)return;
    const txt=(up?'İrtifa sınırı':boundary)+'  ·  '+Math.round(nearest)+' m';
    if(txt!==last){
      label.textContent=last=txt;
      tip.textContent=up?'Alçal': 'Merkeze dön';
    }
    cue.classList.toggle('near',strength>.67);
    const a=up?Math.PI:(edges?Math.atan2(returnX,-returnZ):Math.atan2(centerX-pos.x,pos.z-centerZ))+yaw;
    arrow.style.transform='rotate('+a+'rad)';
  };
}
