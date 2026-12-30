import {trackSampler,wagon} from './tramvay.js';
import * as T from '../../vendor/three.module.min.js';

// x doğu, -z kuzey. Yalnız plandaki bina halkalarını yükselt.
// Sabit yüzleri tek tamponda birleştir. Boşta sürekli bir çizim döngüsü yok.
export function makeDistrict(canvas,data){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,3500);
  const bg=0xe6dfd0;
  scene.background=new T.Color(bg);
  const xyz=[],rgb=[],c=new T.Color();
  function tri(a,b,d,tint){
    xyz.push(...a,...b,...d);
    c.set(tint);for(let i=0;i<3;i++)rgb.push(c.r,c.g,c.b);
  }
  function quad(a,b,d,e,tint){tri(a,b,d,tint);tri(a,d,e,tint);}
  function ribbon(p,w,y,tint){
    for(let k=2;k<p.length;k+=2){
      const [x,z,X,Z]=p.slice(k-2,k+2),dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
      if(!len)continue;
      const u=w*.5*dz/len,v=-w*.5*dx/len;
      quad([x-u,y,z-v],[X-u,y,Z-v],[X+u,y,Z+v],[x+u,y,z+v],tint);
    }
  }
  for(const r of data.streets)ribbon(r.p,r.name==='İstiklal Caddesi'?10:2.2,0,0xf4eee2);
  const edges=[];
  for(const b of data.buildings){
    const path=[],roof=[],base=[],shadow=[],h=b.h;
    for(let i=0;i<b.p.length;i+=2){
      const [x,z]=[b.p[i],b.p[i+1]];
      path.push(new T.Vector2(x,z));
      roof.push([x,h,z]);base.push([x,.06,z]);shadow.push([x+h*.26,.035,z+h*.17]);
    }
    const faces=T.ShapeUtils.triangulateShape(path,[]);
    const ccw=T.ShapeUtils.area(path)>0?1:-1;
    for(const [i,j,k] of faces){
      tri(roof[i],roof[j],roof[k],h>23?0xf3e6cc:0xfff9ed);
      tri(shadow[i],shadow[j],shadow[k],0xc7bead);
    }
    for(let i=0;i<path.length;i++){
      const j=(i+1)%path.length,a=path[i],b=path[j];
      const side=ccw*((b.x-a.x)*.5-(b.y-a.y)*.8)/(a.distanceTo(b)||1);
      quad(base[i],base[j],roof[j],roof[i],side>.45?0xd5c8b1:side>-.3?0xb1a996:0x918779);
      quad(base[i],base[j],shadow[j],shadow[i],0xc7bead);
      edges.push(...roof[i],...roof[j]);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  scene.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
  const outline=new T.BufferGeometry();
  outline.setAttribute('position',new T.Float32BufferAttribute(edges,3));
  const borders=new T.LineSegments(outline,new T.LineBasicMaterial({color:0xbcae98,transparent:true,opacity:.58}));
  scene.add(borders);
  // Turda kırmızı harita işaretinin yerine taş arasına gömülü iki rayı göster.
  // Kıvrımlarda bir önceki ve sonraki doğrunun normallerinin açıortayını kullan.
  function track(width,offset,tint){
    const points=[],indices=[];
    for(const line of data.tracks){
      let prev=null;
      const direction=i=>new T.Vector2(line[i+2]-line[i],line[i+3]-line[i+1]).normalize();
      for(let i=0;i<line.length;i+=2){
        const next=i+2<line.length?direction(i):prev;
        const bisector=next.clone().add(prev||next).normalize();
        const gain=1/Math.max(.5,bisector.dot(next));
        const k=points.length/3;
        for(const u of [offset-width/2,offset+width/2]){
          points.push(line[i]+bisector.y*gain*u,.16,line[i+1]-bisector.x*gain*u);
        }
        if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
        prev=next;
      }
    }
    const rail=new T.BufferGeometry();
    rail.setAttribute('position',new T.Float32BufferAttribute(points,3));rail.setIndex(indices);
    const mesh=new T.Mesh(rail,new T.MeshBasicMaterial({color:tint,side:T.DoubleSide}));
    scene.add(mesh);
    return mesh;
  }
  const flatRoute=track(6,0,0xc63723),local=track(.85,0,0xc63723);
  const rails=[track(.131,-.5,0x5a5552),track(.131,.5,0x5a5552)];
  const stops=new T.Group();
  scene.add(stops);
  const stopColor=new T.MeshBasicMaterial({color:0xba2718});
  for(const [x,z] of data.stops){
    const dot=new T.Mesh(new T.CylinderGeometry(1.6,1.6,.18,20),stopColor);
    dot.position.set(x,.29,z);stops.add(dot);
  }
  const marker=new T.Group();
  const circle=new T.Mesh(new T.CircleGeometry(3.5,36),new T.MeshBasicMaterial({color:0xffffff}));
  const pin=new T.Mesh(new T.CircleGeometry(2.64,36),stopColor);
  const stem=new T.Mesh(new T.CylinderGeometry(.26,.26,22,8),stopColor);
  stem.position.y=11;circle.position.y=22;pin.position.y=22;
  marker.add(stem,circle,pin);scene.add(marker);
  const tram=wagon(),route=trackSampler(data.tracks[0]);
  const front=new T.Vector3(),rear=new T.Vector3();
  const sun=new T.DirectionalLight(0xfff3dc,1.7);
  sun.position.set(-1,2,1);
  scene.add(tram,sun,new T.HemisphereLight(0xffffff,0xffeed7,1.97));
  let oldW=0,oldH=0;
  function draw({x,z,wide,overhead,angle,slot,travel}){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return true;
    const riding=travel!==null;
    tram.visible=riding;marker.visible=!riding;
    if(riding){
      const s=route.km[slot]+travel;
      if(s>=route.length-4.4)return false;
      route.at(s,tram.position);
      route.at(s+2.2,front);route.at(s-2.2,rear);
      tram.rotation.y=Math.atan2(front.x-rear.x,front.z-rear.z);
      x=tram.position.x;z=tram.position.z;
    }
    if(w!==oldW||h!==oldH){
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      renderer.setSize(w,h,false);oldW=w;oldH=h;
    }
    const r=w/h,span=wide?Math.max(1060,1120/r):riding?Math.max(29,40/r):Math.max(102,151/r);
    const yaw=overhead?0:angle+(riding?tram.rotation.y+.35:wide?.65:-.28);
    const elevation=overhead?Math.PI/2:riding?1.05:.89;
    const at=new T.Vector3(wide?320:x,wide?0:riding?1.6:5,wide?-1360:z);
    camera.position.setFromSphericalCoords(1500,Math.PI/2-elevation,yaw).add(at);
    camera.up.set(0,0,-1);
    if(!overhead)camera.up.set(0,1,0);
    camera.lookAt(at);
    Object.assign(camera,{left:-r*span/2,right:r*span/2,top:span/2,bottom:-span/2});
    camera.updateProjectionMatrix();
    marker.position.set(x,0,z);
    marker.scale.setScalar(wide?7:1);
    circle.quaternion.copy(camera.quaternion);pin.quaternion.copy(camera.quaternion);
    circle.position.y=wide?0.04:22;
    pin.position.copy(circle.position).addScaledVector(camera.position.clone().sub(at).normalize(),.1);
    stem.visible=!wide&&!overhead;
    flatRoute.visible=wide;
    // Genel görünümde yüksek bina ve durakların arkasında güzergâhı kaybetme.
    flatRoute.position.y=0;
    flatRoute.material.depthTest=false;
    flatRoute.renderOrder=1;
    circle.material.depthTest=pin.material.depthTest=!wide;
    circle.renderOrder=2;pin.renderOrder=3;
    local.visible=stops.visible=!wide&&!riding;
    for(const rail of rails)rail.visible=riding;
    borders.visible=!wide;
    renderer.render(scene,camera);
    return true;
  }
  return draw;
}
