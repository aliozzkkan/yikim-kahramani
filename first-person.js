import * as T from './vendor/three.module.min.js';
import {makeHero} from './fighters.js';

// Dirsek altındaki üçgenleri paylaşılan karakter tamponundan seç. Bağlanma
// matrisleri korunur. Ana modelin kemiği ve indeks dizisi değiştirilmez.
export function viewArms(scene,hero){
  const h=makeHero(hero.id),mesh=h.mesh;
  const src=mesh.geometry,indices=[],belongs=new Set();
  for(const elbow of h.elbows){
    elbow.traverse(b=>belongs.add(mesh.skeleton.bones.indexOf(b)));
    mesh.add(elbow);
  }
  const tri=src.index.array,bone=src.attributes.skinIndex;
  for(let i=0;i<tri.length;i+=3)
    if(belongs.has(bone.getX(tri[i])) && belongs.has(bone.getX(tri[i+1])) && belongs.has(bone.getX(tri[i+2])))
      indices.push(tri[i],tri[i+1],tri[i+2]);
  const geo=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(src.attributes))geo.setAttribute(name,attr);
  geo.setIndex(indices);
  mesh.geometry=geo;
  mesh.castShadow=false;mesh.frustumCulled=false;
  mesh.name='Birinci şahıs';mesh.renderOrder=4;
  // Yakın derinlik aralığı. Parmaklar birbirini örter, duvar dibinde bile
  // silahın namlusu kesilmez. İkinci bir ekran geçişi gerekmez.
  const compile=mesh.material.onBeforeCompile;
  mesh.material.customProgramCacheKey=()=>'view-arms';
  mesh.material.onBeforeCompile=sh=>{
    compile(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z=mix(-gl_Position.w,gl_Position.z,.045);');
  };
  scene.add(h.group);
  const axis=new T.Vector3(0,-1,0),aim=new T.Vector3(),point=new T.Vector3();
  const heavy=h.id==='titan',mage=h.id==='esik',staff=h.id==='volta';
  let guard=0,phase=0,drop=0,turn=0,move=0;
  const curl=[.55,.55];
  return (visible,cam,dt,p,speed)=>{
    h.group.visible=visible;
    if(!visible)return;
    const m=hero.motion,k=1-Math.exp(-18*dt);
    guard+=((p.parry||p.ward?1:0)-guard)*k;
    drop+=(Math.min(1,(p.hit||0)*.62+(p.knock||0)+(p.stun||0)) -drop)*k;
    turn+=(m.turn-turn)*k;
    move+=((p.ground?Math.min(1,speed/12):0)-move)*k;
    phase+=dt*(6+Math.min(10,speed*.74));
    h.group.position.copy(cam.position);h.group.quaternion.copy(cam.quaternion);
    const ratio=Math.min(1,cam.aspect/1.4),zoom=Math.tan(cam.fov*Math.PI/360)/.84;
    mesh.material.userData.wear.value=1-p.hp/p.maxHp;
    mesh.material.userData.glow.value=1+2*m.cast+1.3*m.shot;
    for(let i=0;i<2;i++){
      const side=i?1:-1, lead=m.hand===side,elbow=h.elbows[i],hand=h.hands[i];
      const punch=lead?m.attack:0,load=lead?m.load:0;
      const cast=Math.max(m.cast*(i||mage||heavy?1:.55),m.shot*(i?1:.2),p.grip?.87:0);
      const straight=Math.max(punch,cast,p.pound?1:0,m.fly*(i?.84:.25));
      const sweep=(p.strike==='uppercut'?punch:0);
      const pump=side*move*Math.cos(phase);
      const grip=staff&&i?1:Math.max(punch,.79-.78*cast-.16*guard-.35*drop);
      curl[i]+=(grip-curl[i])*(1-Math.exp(-dt*35));
      const fingers=h.body.limbs[i];
      for(let j=0;j<4;j++){
        const f=Math.min(1,curl[i]+j*.036);
        const [a,b,c]=fingers.fingers[j];
        a.rotation.set((1-f)*(1.5-j)*.16,0,-side*(.09+1.16*f));
        b.rotation.z=-side*(.15+1.45*f);c.rotation.z=-side*(.1+.97*f);
      }
      fingers.thumb.rotation.set(.62-grip*.51,side*.44,-side*(.5+.33*grip));
      fingers.tip.rotation.set(-grip*.95,0,-side*(.14+grip*.78));
      // Bileğin hedefinden geriye doğru dirseği kur. Yumrukta uzayan ön
      // kol aynı uzunlukta kalır, geri çekilmede omuz ters yöne döner.
      const x=(i?.257:.235)+.03*load-.16*straight-.09*guard+.024*pump+.025*drop;
      const y=(i?-.206:-.185)+.009*m.breath+.116*straight+.102*guard+.041*sweep
        -.059*load-.115*drop-.066*m.land-.05*m.kick+.021*pump;
      const z=-.34-.095*straight+.044*load+.023*guard+.02*pump;
      point.set((side*x+.024*turn-.13*m.sx)*ratio*zoom,y*zoom,z+.065*m.sz);
      const scale=(heavy?.72:h.id==='hukum'?.96:1.06)*Math.max(.68,ratio);
      const length=scale+straight*.45+guard*.18;
      aim.set(-side*(.36+.19*guard-.16*straight)*ratio,.65-.51*straight+.16*guard+.15*sweep,-.65-.35*straight).normalize();
      elbow.scale.set(scale,length,scale);
      hand.scale.y=scale/length;
      elbow.position.copy(point).addScaledVector(aim,-.255*length);
      elbow.quaternion.setFromUnitVectors(axis,aim);
      elbow.rotateY(side*(.61+.92*punch-.45*cast+.35*guard));
      hand.rotation.set(-.16+.31*cast+.09*m.recoil,side*(.14+.39*guard),side*(.08+.18*load));
      if(staff && i)hand.rotation.x+=.4;
    }
  };
}
