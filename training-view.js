import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {rangeStart,rangeZone,stations} from './training.js?v=166';

function texture(size,paint){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  paint(canvas.getContext('2d'),size);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function floor(scene){
  // Bir metrelik ızgara, beş metrede bir artı ve her on metrede kalın çizgi.
  const tile=texture(1024,(ctx,n)=>{
    ctx.fillStyle='#425164';
    ctx.fillRect(0,0,n,n);
    for(let i=0;i<=10;i++){
      const p=n*i/10;
      ctx.fillStyle=i%5?'#506074':'#768ea2';
      const w=i%5?2:4;
      ctx.fillRect(p-w/2,0,w,n);
      ctx.fillRect(0,p-w/2,n,w);
    }
    for(let i=0;i<=2;i++)for(let j=0;j<=2;j++){
      const x=i*n/2,y=j*n/2;
      ctx.fillStyle='#adcbda';
      ctx.fillRect(x-22,y-3,44,6);
      ctx.fillRect(x-3,y-22,6,44);
    }
    ctx.strokeStyle='#2c3849';ctx.lineWidth=7;
    ctx.strokeRect(0,0,n,n);
  });
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.repeat.set(64,64);
  const plane=new T.Mesh(new T.PlaneGeometry(640,640).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({roughness:.78,metalness:.08,map:tile,emissive:0x111a28}));
  plane.receiveShadow=true;
  scene.add(plane);
  const border=new T.Mesh(new T.RingGeometry(1,1.004,4,1,Math.PI/4).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xff9443}));
  border.scale.setScalar(rangeZone.maxX*Math.SQRT2);
  border.position.y=.02;
  scene.add(border);
  // Döşemeye basılı istasyonları ortak doku atlasında tut.
  const marks=[],atlas=texture(1024,ctx=>{
    for(let i=0;i<=stations.length;i++){
      ctx.save();
      ctx.translate((i%3+.5)*340,(Math.floor(i/3)+.5)*340);
      const color=i?'#ff8c38':'#4de5fd';
      const ring=(r,width,ink,start=0,end=2*Math.PI)=>{
        ctx.lineWidth=width;ctx.strokeStyle=ink;
        ctx.beginPath();ctx.arc(0,0,r,start,end);ctx.stroke();
      };
      const shade=ctx.createRadialGradient(0,0,0,0,0,145);
      shade.addColorStop(0,'#030911f8');shade.addColorStop(1,'#0f1c2e66');
      ctx.fillStyle=shade;ctx.beginPath();ctx.arc(0,0,145,0,Math.PI*2);ctx.fill();
      ring(142,4,color);
      ring(101,2,'#94a3b3');
      for(let j=0;j<4;j++){
        ring(131,11,color,.14,1.43);
        ctx.fillStyle='#f1f7ff';
        ctx.fillRect(-4,-158,8,40);
        ctx.rotate(Math.PI/2);
      }
      for(let j=0;j<40;j++){
        ctx.fillRect(-1,105,2,9);
        ctx.rotate(Math.PI/20);
      }
      ctx.textAlign='center';ctx.font='bold 53px sans-serif';
      ctx.fillText(i?'0'+i:'▲',0,85);
      ctx.restore();
    }
  });
  [[rangeStart[0],rangeStart[2]],...stations].forEach(([x,z],i)=>{
    const g=new T.PlaneGeometry(3.6,3.6).rotateX(-Math.PI/2);
    const uv=g.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,(i%3+uv.getX(j))*340/1024,
      1-(Math.floor(i/3)+1-uv.getY(j))*340/1024);
    marks.push(g.rotateY(Math.atan2(-x,rangeStart[2]-z)).translate(x,.012,z));
  });
  const pads=new T.Mesh(mergeGeometries(marks),new T.MeshBasicMaterial({
    map:atlas,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }));
  scene.add(pads);
}

// İnsan boyundaki mafsallı eğitim maketi. Göğüs ve sırttaki hedefler aynı
// kapsülün merkezini işaretler. Beş gövde tek çizim çağrısını paylaşır.
function mannequin(){
  const parts=[];
  const black=0x162030,steel=0x51647b,white=0xeff3ed,orange=0xff5417;
  function part(geo,color,x,y,z,rot=0){
    const g=geo.toNonIndexed().rotateZ(rot).translate(x,y,z);
    const count=g.attributes.position.count;
    const colors=new T.BufferAttribute(new Float32Array(count*3),3);
    const c=new T.Color(color);
    for(let i=0;i<count;i++)colors.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',colors);
    parts.push(g);
  }
  const box=(x,y,z,w,h,d,c,r)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,r);
  const shell=(x,y,z,w,h,d,c,r)=>part(new T.SphereGeometry(1,w>.14?16:10,w>.14?10:7).scale(w,h,d),c,x,y,z,r);
  const sleeve=(x,y,z,top,bottom,h,c,r)=>part(new T.CylinderGeometry(top,bottom,h,12),c,x,y,z,r);
  sleeve(0,.035,0,.47,.52,.07,steel);
  sleeve(0,.082,0,.42,.46,.035,black);
  sleeve(0,.42,0,.039,.06,.72,steel);
  for(const s of [-1,1]){
    box(s*.158,.155,.027,.178,.112,.28,black);
    sleeve(s*.15,.353,0,.088,.067,.31,white,s*.05);
    sleeve(s*.15,.32,0,.087,.086,.037,orange,s*.05);
    shell(s*.144,.53,0,.085,.09,.088,black);
    sleeve(s*.123,.723,0,.114,.083,.306,white,-s*.1);
    shell(s*.29,1.41,0,.12,.12,.123,orange);
    sleeve(s*.316,1.255,0,.086,.069,.229,white,s*.14);
    shell(s*.339,1.108,0,.074,.076,.074,black);
    sleeve(s*.362,.96,.015,.087,.058,.225,orange,s*.12);
    shell(s*.377,.798,.02,.068,.084,.075,steel);
  }
  shell(0,.902,0,.228,.14,.146,steel);
  sleeve(0,1.02,0,.164,.14,.245,black);
  sleeve(0,1.04,0,.168,.163,.03,orange);
  part(new T.CylinderGeometry(.28,.17,.41,12).scale(1,1,.7),white,0,1.296,0);
  sleeve(0,1.512,0,.11,.195,.081,steel);
  sleeve(0,1.581,0,.069,.08,.09,black);
  shell(0,1.755,0,.154,.185,.156,white);
  shell(0,1.76,.045,.158,.085,.139,black);
  box(0,1.758,.185,.123,.029,.012,orange);
  for(const s of [-1,1]){
    shell(s*.147,1.747,0,.028,.07,.067,orange);
    for(const [radius,c,z] of [[.175,black,.18],[.15,orange,.194],[.098,white,.206],[.065,orange,.218]]){
      part(new T.CylinderGeometry(radius,radius,.022,32).rotateX(Math.PI/2),c,0,1.316,s*z);
    }
  }
  return mergeGeometries(parts);
}

const number=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1});
function write(node,value){if(node.textContent!==value)node.textContent=value;}
export function trainingView(scene,camera){
  floor(scene);
  const models=new T.InstancedMesh(mannequin(),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.48,metalness:.18,emissive:0x141219
  }),stations.length);
  const transform=new T.Object3D(),point=new T.Vector3(),me=new T.Vector3(),tint=new T.Color();
  const display=document.getElementById('rangeStats'),marker=document.getElementById('hitmarker');
  display.hidden=false;
  const summary=document.getElementById('rangeBreakdown');
  const hook=new T.Mesh(new T.TorusGeometry(1.6,.14,8,32),new T.MeshStandardMaterial({color:0x54efff,emissive:0x126a99}));
  hook.position.set(0,13,5);hook.visible=false;scene.add(hook);
  const [total,recent]=display.querySelectorAll('b');
  const tags=stations.map(([x,z],i)=>{
    transform.position.set(x,0,z);
    transform.rotation.y=Math.atan2(rangeStart[0]-x,rangeStart[2]-z);
    transform.updateMatrix();
    models.setMatrixAt(i,transform.matrix);
    models.setColorAt(i,tint.set(0xffffff));
    const tag=document.createElement('div');
    tag.className='mannequin';
    tag.innerHTML='<span></span><div><i></i></div><b></b>';
    tag.hidden=true;
    document.getElementById('targets').append(tag);
    return tag;
  });
  models.castShadow=models.receiveShadow=true;
  scene.add(models);
  return (state,lock)=>{
    if(!state?.training)return;
    camera.updateMatrixWorld(true);
    const now=state.game.elapsed;
    const stats=state.training;
    hook.visible=stats.anchor;
    summary.hidden=!stats.total&&!stats.previous&&!stats.anchor&&stats.profile==='plain';
    const id=lock||stats.last;
    const split=Object.entries(stats.skills).map(([k,v])=>k+' '+number.format(v)).join('   ');
    const rule={plain:'',armor:'Zırh %11',block:'Kül ×0,74'}[stats.profile];
    const delta=stats.total-stats.previous;
    const previous=stats.previous?'Önceki '+number.format(stats.previous)+(stats.total?'  ('+(delta>0?'+':'')+number.format(delta)+')':''):'';
    write(summary,[rule, id?'0'+id+' · '+number.format(stats.targets[id]||0):'',split,
      previous,stats.anchor?'↑ Kanca 13 m':''].filter(Boolean).join('   /   '));
    write(total,number.format(stats.total));
    write(recent,number.format(stats.second));
    display.classList.toggle('renewed',now-stats.resetAt<.6);
    me.fromArray(state.player.pos);
    let hit=false;
    for(const [i,b] of state.bots.entries()){
      const tag=tags[i],age=now-b.hitAt;
      const chain=state.player.hero==='volta'&&state.player.powerT>0&&b.damage>0;
      if(chain&&tag.dataset.chain!==String(b.hitAt)){
        tag.dataset.chain=b.hitAt;
        tag.animate([{filter:'brightness(2.4)'},{filter:'brightness(1)'}],{duration:300,delay:i*42});
      }
      const flash=Math.max(0,1-6*age);
      hit ||= age<.16;
      models.setColorAt(i,tint.setRGB(1+flash*2.6,1-flash*.53,1-flash*.65));
      point.fromArray(b.pos);
      const distance=me.distanceTo(point);
      point.y+=1.09;
      point.project(camera);
      const locked=lock===b.id;
      tag.hidden=Math.abs(point.x)>.98||Math.abs(point.y)>.95||Math.abs(point.z)>1;
      if(tag.hidden)continue;
      const x=Math.round((point.x+1)*innerWidth/2),y=Math.round((1-point.y)*innerHeight/2);
      tag.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-100%)';
      tag.classList.toggle('locked',locked);
      const health=locked?'  ·  '+Math.ceil(b.hp)+' can':'';
      write(tag.firstChild,'0'+b.id+'  ·  '+Math.round(distance)+' m'+health);
      tag.children[1].firstChild.style.transform='scaleX('+b.hp/b.maxHp+')';
      const pop=tag.lastChild;
      pop.hidden=age>1.05;
      if(!pop.hidden){
        write(pop,'−'+number.format(b.damage));
        pop.style.opacity=Math.min(1,(1.05-age)*4);
        pop.style.transform='translate(-50%,-'+Math.round(age*26)+'px)';
      }
    }
    models.instanceColor.needsUpdate=true;
    marker.classList.toggle('hit',hit);
  };
}
