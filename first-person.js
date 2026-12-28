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
  // Sol kaval ile ayak da aynı iskelet ve çizim çağrısını kullanır.
  const shin=h.knees[0],boot=h.body.limbs[0].ankle;
  shin.traverse(b=>belongs.add(mesh.skeleton.bones.indexOf(b)));
  mesh.add(shin);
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
  let carry=0,release=0,holding=false;
  const goal=new T.Vector3();
  let guard=0,phase=0,drop=0,turn=0,move=0;
  const curl=[.55,.55];
  let breathPitch=0,oldPitch=null;
  const direction=new T.Vector3();
  return (visible,cam,dt,p,speed)=>{
    h.group.visible=visible;
    if(!visible){holding=false;carry=release=breathPitch=0;oldPitch=null;return;}
    const car=p.heldCar>=0;
    if(holding&&!car)release=1;
    holding=car;
    release=Math.max(0,release-dt*3.6);
    carry+=((p.held?1:0)-carry)*(1-Math.exp(-dt*(car?17:12)));
    const launch=Math.sin(Math.PI*release);
    const fire=p.shotT>0&&h.id==='pulse'?Math.min(1,p.shotCd/.075):0;
    const m=hero.motion,k=1-Math.exp(-18*dt);
    const sun=hero.solarPose,heat=sun?.light||0;
    const flare=heat*Math.exp(-15*(sun?.laserAge||0));
    const soar=(sun?.flight||0)*(1-carry)*(1-guard)*(1-drop)*(1-heat);
    guard+=((p.parry||p.ward?1:0)-guard)*k;
    drop+=(Math.min(1,(p.hit||0)*.62+(p.knock||0)+(p.stun||0)) -drop)*k;
    turn+=(m.turn-turn)*k;
    move+=((p.ground?Math.min(1,speed/12):0)-move)*k;
    const dynamics=hero.dynamics;
    const pitch=cam.getWorldDirection(direction).y;
    const tilt=oldPitch==null?0:T.MathUtils.clamp((pitch-oldPitch)/Math.max(.008,dt),-2,2);
    oldPitch=pitch;
    breathPitch+=(tilt-breathPitch)*(1-Math.exp(-dt*(heavy?9:16)));
    phase+=dt*(6+Math.min(10,speed*.74));
    h.group.position.copy(cam.position);h.group.quaternion.copy(cam.quaternion);
    const ratio=Math.min(1,cam.aspect/1.4),zoom=Math.tan(cam.fov*Math.PI/360)/.84;
    const push=m.kick||0;
    // Diz alt kenardan girer. Darbede ayak hedefin hemen altındadır.
    // İkinci bir ekran geçişi veya model gerektirmez.
    shin.position.set(-.135*ratio*zoom,(-.93+.55*push)*zoom,-.27-.19*push);
    shin.rotation.set(.72+1.19*push,-.095*ratio,.06);
    shin.scale.setScalar((heavy?.97:.87)*Math.max(.74,ratio));
    boot.rotation.set(-.16*push,0,-.055);
    h.body.limbs[0].toe.rotation.x=.09*push;
    mesh.material.userData.wear.value=1-p.hp/p.maxHp;
    mesh.material.userData.glow.value=1+2*m.cast+1.3*m.shot+heat*2;
    if(sun)mesh.material.emissive.setRGB(.16*heat,.051*heat,.006*heat);
    for(let i=0;i<2;i++){
      const side=i?1:-1, lead=m.hand===side,elbow=h.elbows[i],hand=h.hands[i];
      const punch=lead?m.attack:0,load=lead?m.load:0;
      const cast=Math.max(p.hook&&i?1:0,m.cast*(i||mage||heavy?1:.55),m.shot*(i?1:.2),p.grip?.87:0);
      const straight=Math.max(punch,cast,p.pound?1:0,sun?soar*(i?.86:p.dash?.74:.16):m.fly*(i?.84:.25));
      const sweep=(p.strike==='uppercut'?punch:0);
      const pump=side*move*Math.cos(hero.body.stride-.26);
      // Blender'daki omuz ve dirsek hareketini nişangâhı açık bırakacak
      // şekilde kamera uzayına yansıt. Araç taşıma ve karşı hamle öncelikli.
      const pose=hero.titanPose||hero.suitPose;
      const weight=(pose?.weight||0)*(1-guard)*(1-drop)*(1-carry);
      const upper=weight&&pose.joints['arm'+side],fore=weight&&pose.joints['elbow'+side];
      const lift=upper?Math.min(1,Math.max(0,upper.x*.48))*weight:0;
      const roll=fore?Math.sin(fore.x-.74)*weight:0;
      const ram=pose?.name==='Ram'?Math.max(0,roll):0;
      const castStone=pose?.name==='Cast'?lift:0;
      const fault=pose?.name==='Fault'?pose.bend*weight:0;
      const grip=carry>.04||release>0?.11+.12*carry:staff&&i?1:Math.max(punch,.79-.78*cast-.16*guard-.35*drop);
      const close=sun?Math.max(punch,.9*straight,grip-.55*heat):Math.max(grip,fault,.84*ram);
      curl[i]+=(close-curl[i])*(1-Math.exp(-dt*35));
      const fingers=h.body.limbs[i];
      for(let j=0;j<4;j++){
        const f=Math.min(1,curl[i]+j*.036);
        const [a,b,c]=fingers.fingers[j];
        a.rotation.set((1-f)*(1.5-j)*.16,0,-side*(.09+1.16*f));
        b.rotation.z=-side*(.15+1.45*f);c.rotation.z=-side*(.1+.97*f);
      }
      fingers.thumb.rotation.set(.62-close*.51,side*.44,-side*(.5+.33*close));
      fingers.tip.rotation.set(-close*.95,0,-side*(.14+close*.78));
      // Bileğin hedefinden geriye doğru dirseği kur. Yumrukta uzayan ön
      // kol aynı uzunlukta kalır, geri çekilmede omuz ters yöne döner.
      const x=(i?.257:.235)+.03*load-.16*straight-.09*guard+.024*pump+.025*drop;
      const y=(i?-.206:-.185)+.009*m.breath+.116*straight+.102*guard+.041*sweep
        -.059*load-.115*drop-.066*m.land-.05*m.kick+.021*pump;
      const z=-.34-.095*straight+.044*load+.023*guard+.02*pump;
      point.set((side*x+.024*turn-.13*m.sx)*ratio*zoom,y*zoom,z+.065*m.sz);
      if(i){
        point.z+=.038*fire;
        point.y+=.022*fire;
        if(staff)point.x+=.024*m.shot*Math.sin(phase*4);
        if(p.hook)point.y+=.105;
      }
      if(h.id==='vega'&&m.cast)point.x-=side*.18*m.cast;
      if(mage)point.y+=side*.053*m.cast*Math.sin(phase*3);
      if(heavy){
        const up=.16*m.shot*Math.max(0,((p.shotT||0)-.13)/.17);
        point.x+=side*(.044*castStone+.106*fault-.061*ram+.023*roll)*ratio*zoom;
        point.y+=(up+.042*lift-.155*fault+(i?.115:-.044)*ram-.025*roll)*zoom;
        point.z+=.036*roll-.071*castStone-.045*fault;
      }
      if(sun){
        const chamber=lead?m.load:0;
        const follow=lead?m.returning:0;
        const guardHand=lead?0:m.attack;
        // Garddaki el yüzü korur. Aparkatın yayı başın önünden yükselir.
        point.x+=side*zoom*ratio*(.054*heat+.035*chamber+.048*soar-.052*guardHand-.027*punch);
        point.y+=zoom*((i?-.034:.042)*heat-.043*flare+.043*guardHand+.043*sweep-.019*follow+.023*soar*m.bank);
        point.z+=.046*chamber-.094*punch+.027*flare+.018*follow;
      }
      if(hero.suitPose&&weight){
        const extend=weight*Math.max(m.cast,m.attack,m.shot);
        const open=Math.sin(upper.z)*extend;
        point.x+=ratio*zoom*(.134*open+side*.046*roll);
        point.y+=zoom*(.092*lift-.04*roll-.026*weight);
        point.z+=.047*roll-.064*extend;
      }
      // Omuz, gövdenin hız değişimini önce karşılar. Bilekler ağırlık
      // aktarımını daha geç tamamlar. Etki vuruşun temasında sıfırlanır.
      if(dynamics){
        const loose=dynamics.free*(1-guard)*(1-drop)*(1-carry);
        const landing=dynamics.settle,pre=dynamics.brace;
        const step=move*Math.sin(hero.body.stride*2-.48);
        point.x+=ratio*zoom*loose*(-.032*dynamics.side+.032*side*pre+.011*side*step);
        point.y+=zoom*loose*(.047*pre-.089*landing-.016*breathPitch-.012*step);
        point.z+=loose*(.038*dynamics.forward+.017*side*dynamics.lag+.045*landing);
      }
      point.x+=side*.074*push*ratio;
      point.y+=.055*push;
      point.lerp(goal.set(side*.312*ratio*zoom,p.held&&!car?.015:heavy?.127:.147,-.42),carry);
      point.lerp(goal.set(side*.124*ratio,.02,-.59),launch);
      const scale=(heavy?.72:h.id==='hukum'?.96:1.06)*Math.max(.68,ratio)*(1-.13*carry);
      const length=scale+straight*.45+guard*.18+carry*1.28+launch*.55;
      aim.set(-side*(.36+.19*guard-.16*straight)*ratio,.65-.51*straight+.16*guard+.15*sweep,-.65-.35*straight).normalize();
      aim.lerp(goal.set(-side*.35,.95,-.25),carry).lerp(goal.set(-side*.36,.22,-1),launch).normalize();
      elbow.scale.set(scale,length,scale);
      hand.scale.y=scale/length;
      elbow.position.copy(point).addScaledVector(aim,-.255*length);
      elbow.quaternion.setFromUnitVectors(axis,aim);
      elbow.rotateY(side*(.61+.92*punch-.45*cast+.35*guard));
      hand.rotation.set(-.16+.31*cast+.09*m.recoil,side*(.14+.39*guard),side*(.08+.18*load));
      if(heavy&&weight){
        elbow.rotateZ(side*(ram*.57+roll*.15));
        hand.rotation.x+=.34*castStone-.23*fault-.14*roll;
        hand.rotation.z+=side*(.32*ram+.27*lift);
      }
      if(sun){
        elbow.rotateY(side*(.53*punch-.42*heat));
        hand.rotation.z+=side*(.39*heat+.31*sweep+.13*soar);
        hand.rotation.x+=.16*flare-.18*punch;
      }
      if(hero.suitPose&&weight){
        const wrist=pose.joints['hand'+side];
        hand.rotation.x+=wrist.x*weight*.42;
        elbow.rotateZ(upper.z*weight*.18);
        h.kit[i].quaternion.copy(hero.kit[i].quaternion);
      }
      if(staff && i)hand.rotation.x+=.4;
      if(i)hand.rotation.x+=fire*.18;
      if(dynamics){
        hand.rotation.x+=dynamics.free*(.146*breathPitch+.21*dynamics.settle);
        hand.rotation.z+=dynamics.free*(.19*dynamics.side+.17*dynamics.lag);
      }
      hand.rotation.x+=(.53-hand.rotation.x)*carry;
      hand.rotation.z+=side*.37*carry;
      hand.rotation.y-=side*.67*carry;
      if(i&&h.byName.rotor)h.byName.rotor.rotation.y+=dt*m.shot*22;
    }
  };
}
