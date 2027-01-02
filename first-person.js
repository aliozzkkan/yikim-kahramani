import * as T from './vendor/three.module.min.js';
import {makeHero} from './fighters.js';
import {buildViewMesh} from './pov-gloves.js?v=174';

export function viewArms(scene,hero,drawFirst=false){
  const h=makeHero(hero.id),mesh=h.mesh;
  mesh.geometry=buildViewMesh(h);
  // Bileği ayrı taşı. Öne uzanırken dirsekteki boyuna ölçek avucu,
  // parmakları ve eldeki donanımı esnetmesin.
  mesh.add(...h.elbows,...h.hands);
  const shin=h.knees[0],boot=h.body.limbs[0].ankle;
  mesh.add(shin);
  mesh.castShadow=false;mesh.frustumCulled=false;
  mesh.name='Birinci şahıs';mesh.renderOrder=drawFirst?-9:4;
  // Yakın derinlik aralığı. Parmaklar birbirini örter, duvar dibinde bile
  // silahın namlusu kesilmez. İkinci bir ekran geçişi gerekmez.
  const compile=mesh.material.onBeforeCompile;
  const focal=1/Math.tan(74*Math.PI/360);
  mesh.material.customProgramCacheKey=()=>'view-arms';
  mesh.material.onBeforeCompile=sh=>{
    compile(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
        // Kameranın görüş açısını yalnızca bu modelde telafi et.
        // Ekran oranı korunur. Poz ve şehir aynı karede çizilir.
        gl_Position.xy *= ${focal.toFixed(8)} / projectionMatrix[1][1];
        gl_Position.z=-gl_Position.w+.09*(gl_Position.w-.1);`);
    // Aynı kumaşa 30 cm mesafeden bakıldığında doku kabartması azalır.
    sh.fragmentShader=sh.fragmentShader.replace('mix(.00042*grain,mix(.008,.0038,basalt)*chips,rock)',
      'mix(.000115*grain,mix(.003,.0018,basalt)*chips,rock)');
  };
  scene.add(h.group);
  const axis=new T.Vector3(0,-1,0),aim=new T.Vector3(),point=new T.Vector3();
  const heavy=h.id==='titan',mage=h.id==='esik',staff=h.id==='volta';
  let carry=0,release=0,holding=false;
  const goal=new T.Vector3(),alignStaff=new T.Quaternion();
  let guard=0,phase=0,drop=0,turn=0,move=0;
  const curl=[.86,.86];
  let breathPitch=0,oldPitch=null;
  const direction=new T.Vector3();
  return (visible,cam,dt,p,speed)=>{
    h.group.visible=visible;
    if(!visible){holding=false;carry=release=breathPitch=0;oldPitch=null;return;}
    const stone=p.rubbleKg>0,car=p.heldCar>=0||stone;
    if(holding&&!car)release=1;
    holding=car;
    release=Math.max(0,release-dt*3.6);
    carry+=((p.held?1:0)-carry)*(1-Math.exp(-dt*(car?17:12)));
    const launch=Math.sin(Math.PI*release);
    const fire=p.shotT>0&&h.id==='pulse'?Math.min(1,p.shotCd/.075):0;
    const m=hero.motion,k=1-Math.exp(-18*dt);
    const sun=hero.solarPose,heat=sun?.light||0;
    const flare=sun?.kickback||0;
    const free=sun?(1-carry)*(1-guard)*(1-drop)*(1-m.attack):0;
    const star=(sun?.star||0)*free,releaseBeam=star*(sun?.release||0);
    const voice=(sun?.voice||0)*free*(1-star),pulse=voice*(sun?.beat||0);
    const open=Math.max(star,voice);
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
    const ratio=Math.min(1,cam.aspect/1.4),zoom=.9;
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
    if(sun)mesh.material.emissive.setRGB(.094*heat+.074*star,.029*heat+.033*star+.07*pulse,.006*heat+.13*pulse);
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
      const rest=mage?.41+.07*Math.sin(.34*phase+side):h.id==='vega'&&!i?.64:.98;
      const grip=carry>.04||release>0?.11+.12*carry:staff&&i?.82:Math.max(punch,rest-.86*cast-.17*guard-.35*drop);
      const close=sun?Math.max(punch,.9*straight*(1-open),grip-.17*heat-.88*open):Math.max(grip,fault,.84*ram);
      curl[i]+=(close-curl[i])*(1-Math.exp(-dt*35));
      const fingers=h.body.limbs[i];
      const clenched=T.MathUtils.clamp(curl[i],0,1),spread=1-clenched;
      for(let j=0;j<4;j++){
        const f=T.MathUtils.clamp(clenched+(j-1)*.032,0,1);
        const fist=staff&&i?0:f*f;
        const [a,b,c]=fingers.fingers[j];
        const arc=(j-1.5)*.046;
        a.rotation.set(-arc*(1+2*spread),side*arc*1.3,-side*(.06+1.12*f+.35*fist));
        b.rotation.z=-side*(.08+1.48*f+.23*fist);
        c.rotation.z=-side*(.1+1.02*f-.12*fist);
      }
      // Başparmak önce avuçtan açılır, sonra işaret parmağının üzerine kapanır.
      fingers.thumb.rotation.set(.73-.61*clenched,side*.18,-side*(.72+.12*clenched));
      fingers.tip.rotation.set(-.31-.58*clenched,side*.18,side*(.1+.33*clenched));
      // Bileği hedefte tutup dirseği vuruş yönünün gerisine yerleştir.
      const x=(i?.264:.245)+.03*load-.143*straight-.09*guard+.024*pump+.025*drop;
      const y=(i?-.205:-.179)+.009*m.breath+.098*straight+.102*guard+.041*sweep
        -.059*load-.115*drop-.066*m.land-.05*m.kick+.021*pump;
      const z=-.342-.128*straight+.044*load+.023*guard+.02*pump;
      point.set((side*x+.024*turn-.13*m.sx)*ratio*zoom,y*zoom,z+.065*m.sz);
      if(i){
        point.z+=.038*fire;
        point.y+=.022*fire;
        if(staff)point.x+=.024*m.shot*Math.sin(phase*4);
        if(p.hook)point.y+=.105;
      }
      if(h.id==='vega'&&m.cast)point.x-=side*.033*m.cast;
      if(mage)point.y+=side*.053*m.cast*Math.sin(phase*3);
      if(heavy){
        const up=.16*m.shot*Math.max(0,((p.shotT||0)-.13)/.17);
        point.x+=side*(.044*castStone+.106*fault-.061*ram+.023*roll)*ratio*zoom;
        point.y+=(up+.042*lift-.155*fault+(i?.115:-.044)*ram-.025*roll)*zoom;
        point.z+=.036*roll-.071*castStone-.045*fault;
      }
      if(sun){
        const chamber=lead?m.load:0;
        const shock=(sun.collision||0)/.52,land=(sun.landing||0)/.52;
        const absorb=Math.sin(shock*Math.PI)*shock+.47*Math.sin(land*Math.PI);
        const squat=Math.sin(Math.PI*Math.min(1,(sun.hoist||0)*1.54));
        point.x+=side*ratio*zoom*(.061*absorb-.032*squat);
        point.y+=zoom*(.126*absorb-.079*squat-.024*sun.gForce);
        point.z+=.09*absorb+.055*squat+.026*sun.gForce;
        const follow=lead?m.returning:0;
        const guardHand=lead?0:m.attack;
        // Garddaki el yüzü korur. Aparkatın yayı başın önünden yükselir.
        point.x+=side*zoom*ratio*(.054*heat+.035*chamber+.048*soar-.052*guardHand-.027*punch);
        point.y+=zoom*((i?-.034:.042)*heat-.043*flare+.043*guardHand+.043*sweep-.019*follow+.023*soar*m.bank);
        point.z+=.046*chamber-.036*punch+.027*flare+.018*follow;
        if(p.pound){
          point.x+=side*.04*(1-sun.dive)*ratio;
          point.z-=sun.dive*(i?.085:.023);
          point.y+=(i?.015:-.012)*zoom;
        }
        if(sun.grasp>.001){
          point.lerp(goal.set(side*.143*ratio*zoom,(-.078+.012*side)*zoom,-.405+.025*side),sun.grasp);
        }
        point.x-=side*sun.rush*.034*ratio;
        point.z-=sun.rush*(i?.06:.01);
        if(open>.001){
          // Parmakları açıp iki eli hizala. B'de avuçlar önce yaklaşır,
          // ateşle birlikte ileri uzanır. E'de bilek her darbede geri gelir.
          const apart=.225-.083*star+.061*releaseBeam+.04*pulse;
          point.lerp(goal.set(side*apart*ratio*zoom,(-.143-.01*star-.033*pulse)*zoom,
            -.39-.092*releaseBeam+.056*pulse+.031*flare),open);
        }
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
      if(sun?.cover&&side<0)point.lerp(goal.set(-.098*ratio,.076,-.37),sun.cover*free*(1-heat));
      if(sun){
        point.x-=.021*sun.follow*heat;
        point.y+=heat*(.062*sun.sight-.014*side*sun.follow);
        point.z+=.022*side*sun.follow*heat;
      }
      if(stone){
        const lever=p.gripSide||0;
        point.lerp(goal.set(side*.284*ratio+.055*lever,-.184-.052*(sun?.carryLoad||0)-side*.064*lever,-.5+.072*side*lever),carry);
      }
      point.lerp(goal.set(side*.124*ratio,.02,-.59),launch);
      const scale=(heavy?.72:h.id==='hukum'?.96:1.06)*Math.max(.68,ratio)*(1-.13*carry);
      const length=scale+straight*.28+guard*.18+carry*1.28+launch*.55;
      aim.set(-side*(.36+.19*guard+.15*straight)*ratio,.65-.22*straight+.16*guard+.15*sweep,-.65-.35*straight).normalize();
      aim.lerp(goal.set(-side*.35,.95,-.25),carry).lerp(goal.set(-side*.36,.22,-1),launch).normalize();
      if(stone)aim.lerp(goal.set(-side*.37,.36,-.81),carry).normalize();
      elbow.scale.set(scale,length,scale);
      hand.scale.setScalar(scale*(heavy?1:1.1));
      elbow.position.copy(point).addScaledVector(aim,-.255*length);
      elbow.quaternion.setFromUnitVectors(axis,aim);
      elbow.rotateY(side*(.61+.04*punch-.14*cast+.35*guard));
      hand.rotation.set(-.08+.51*cast+.09*m.recoil,side*(.14+.39*guard),side*(.08+.18*load));
      if(sun){
        hand.rotation.x+=.53*open+.21*pulse-.12*sun.dive;
        hand.rotation.z+=side*(.4*sun.grasp-.17*sun.rush);
        hand.rotation.y+=side*(.35*voice+.49*star-.32*releaseBeam);
        hand.rotation.z+=side*(.35*open+.16*pulse+.12*heat);
      }
      if(heavy&&weight){
        elbow.rotateZ(side*(ram*.57+roll*.15));
        hand.rotation.x+=.34*castStone-.23*fault-.14*roll;
        hand.rotation.z+=side*(.32*ram+.27*lift);
      }
      if(sun){
        elbow.rotateY(side*(.07*punch-.22*heat));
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
      const turnWrist=staff&&i?.12:1.11*(1-carry)*(1-launch)*(1-.02*cast)*(1-.34*punch)*(1-.26*guard);
      hand.rotateY(side*turnWrist);
      hand.position.set(0,-.255*length,0).applyQuaternion(elbow.quaternion).add(elbow.position);
      hand.quaternion.premultiply(elbow.quaternion);
      if(staff&&i){
        // Asanın başı kameranın önünde kalsın. Bileği döndürürken
        // parmaklar ve kristaller aynı kavrama merkezini izler.
        direction.set(0,0,-1).applyQuaternion(hand.quaternion);
        goal.set((.16+.06*guard+.025*m.breath)*ratio,.94-.42*straight,-.31-.61*straight).normalize();
        hand.quaternion.premultiply(alignStaff.setFromUnitVectors(direction,goal));
      }
      if(i&&h.byName.rotor)h.byName.rotor.rotation.y+=dt*m.shot*22;
    }
  };
}
