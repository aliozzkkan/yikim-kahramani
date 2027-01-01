// Ölçüler mm. Dış zırh yerine eklem merkezleri ve elin dinlenme açısı.
// Kürek kemiği, avuç, başparmak ve ayak bileği karaktere göre ayarlanır.
import {soleSlope} from './dynamics.js?v=169';
const builds={
  esik:   [219, 91,.91,.97,.18,1.19],
  hukum:  [307,125,1.34,1.19,.62,.66],
  solar:  [244, 96,1.00,1.00,.33,.95],
  titan:  [346,138,1.71,1.29,.66,.55],
  vega:   [207, 91,.86,.94,.16,1.25],
  volta:  [231,106,.94,1.04,.22,.84],
  vortex: [234, 88,.97,.96,.44,1.17],
  pulse:  [277,110,1.14,1.09,.55,.63]
};
export const anatomy=Object.fromEntries(Object.entries(builds).map(
  ([id,[shoulder,hip,arm,leg,rest,mobility]])=>[id,{shoulder,hip,arm,leg,rest,mobility}]));
const sides=[-1,1];
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};

// Pelvis, bel, göğüs kafesi ve boyun arasında kesintisiz ağırlık aktarımı.
// Donanım ve pelerin daha sonra eklenir, kendi bağlantılarında rijit kalır.
export function skinCore(m,root,waist,torso,neck){
  for(let i=0;i<m.xyz.length/3;i++){
    const y=m.xyz[i*3+1]*1000, v=i*4;
    const a=y<140?root:y<495?waist:torso;
    const b=y<140?waist:y<495?torso:neck;
    const f=y<140?smooth((y-28)/112):y<495?smooth((y-140)/174):smooth((y-582)/109);
    m.indices[v]=a;m.indices[v+1]=b;
    m.weights[v]=1-f;m.weights[v+1]=f;
  }
}

// Parmaklar avuca doğru, başparmak ise diğer dördünün karşısına katlanır.
// Yakın modelde üç boğum. Uzak modelde iki boğum tek kemikle bükülür.
export function buildHand(m,id,s,hand,{glove,trim,base,shell,light}){
  const heavy=id==='titan',tech=id==='pulse';
  const k=heavy?1.91:anatomy[id].arm;
  const palm=heavy?base:glove;
  m.loft(palm,[[-72,20,41],[-60,28,46],[-24,29,43],[-6,24,38],[11,22,28]]
    .map(([y,w,d])=>[y*k,w*k,d*k]),12,.68);
  m.oval(heavy?shell:base,s*22*k,-36*k,1*k,13*k,34*k,39*k,10,.65);
  if(tech)m.band(light,0,-56*k,0,29*k,6*k,45*k,10);
  for(let i=0;i<4;i++){
    const z=(i-1.5)*21.5*k, w=(i===3?9:10.6)*k;
    const lengths=[[38,24,18],[41,26,20],[38,25,19],[31,20,17]][i];
    let pivot=hand;
    for(let n=0;n<(m.lite?1:3);n++){
      const len=(m.lite?lengths[0]+lengths[1]*.65:lengths[n])*k;
      pivot=m.joint('digit'+s+':'+i+':'+n,pivot,n?0:s*4*k,
        n?-lengths[n-1]*k:(-59+Math.abs(i-1)*3)*k,n?0:z);
      m.loft(heavy?shell:glove,[[-len-3*k,.65*w,.7*w],[-len*.7,w,w],[0,1.1*w,w],[w*.63,.78*w,.8*w]],8,.74);
      if(!m.lite && n===0){
        m.oval(heavy?base:trim,s*w*.64,-len*.26,0,w*.8,len*.56,w*.85,6,.78);
      }
    }
  }
  const thumb=m.joint('thumb'+s,hand,-s*13*k,-17*k,-30*k);
  m.oval(palm,0,-16*k,0,16*k,30*k,15*k,9);
  m.joint('thumbTip'+s,thumb,0,-36*k,0);
  m.oval(heavy?shell:glove,0,-13*k,0,13*k,24*k,13*k,9);
  m.at(hand);
}

export function buildBoot(m,id,s,knee,{shell,trim,rubber,light,base}){
  const w=anatomy[id].leg, tech=id==='pulse',heavy=id==='titan',rapid=id==='vortex';
  const boot=heavy?base:tech?shell:rubber;
  const sole=heavy?base:rubber;
  const foot=m.joint('ankle'+s,knee,0,-399,0);
  const width=(heavy?72:58)*w;
  m.loft(boot,[[-72,1,89,-19],[-51,1.03,89,-20],[-19,.98,77,-13],
    [13,.85,56,-2],[38,.75,47,0]].map(([y,r,d,z])=>[y,r*width,d,z]),12,.65);
  m.band(sole,0,-77,-16,width,20,87,12,.48);
  m.band(heavy?shell:trim,0,-58,-18,width*1.04,6,89,12,.56);
  if(tech||rapid)m.band(light,0,-86,11,width*.75,7,48,9);
  if(!m.lite){
    m.oval(shell,s*width*.9,-8,4,11,21,22,9);
    m.oval(trim,s*width,-8,4,7,12,14,8);
    for(let j=0;j<3;j++)m.band(sole,0,-87,49-49*j,width*.88,6,13,8);
  }
  m.joint('toe'+s,foot,0,-52,-94);
  m.loft(heavy?shell:boot,[[-21,width,53,-38],[-4,width*1.02,51,-36],
    [9,width*.94,44,-30],[18,width*.74,29,-13]],12,.62);
  m.band(sole,0,-25,-39,width,20,53,10,.52);
  if(!m.lite)m.band(heavy?trim:shell,0,-14,-39,width*1.01,5,53,10,.56);
}

// İskeletten bir defa çöz. Animasyon döngüsünde kemik adı üretme.
export function bindAnatomy(h){
  const b=h.byName;
  const limbs=sides.map(s=>({
    s,plant:null,shoulder:b['clavicle'+s],thumb:b['thumb'+s],tip:b['thumbTip'+s],
    ankle:b['ankle'+s],toe:b['toe'+s],
    fingers:Array.from({length:4},(_,j)=>[0,1,2].map(k=>b['digit'+s+':'+j+':'+k]).filter(Boolean))
  }));
  return {limbs,waist:b.waist,neck:b.neck,stand:0,stride:0,forward:0,side:0,curl:[0,0],profile:anatomy[h.id]};
}

// Her ayağın basışının merkezini yarım adım öne tahmin et. Basış
// süresince dünya hedefini koru, havadaki ayağı tek bir yayda geri getir.
// Kökün sola/sağa salınımını ve dönüşünü her karede tersine uygula.
function strideLeg(h,limb,i,a,speed,rate,dy,ground){
  const root=h.root,yaw=h.group.rotation.y,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const scale=root.scale.y,pos=h.group.position,hip=h.legs[i].position.x;
  const lx=root.position.x+hip*scale,lz=root.position.z;
  const px=pos.x+cs*lx+sn*lz,pz=pos.z-sn*lx+cs*lz;
  const half=Math.min(1.48,.29*scale*rate/Math.max(.1,speed));
  const phase=(a.stride+i*Math.PI+Math.PI)%(2*Math.PI)-Math.PI;
  const contact=Math.abs(phase)<=half;
  const amp=Math.min(.29,speed*half/(rate*scale));
  const u=((phase<0?phase+Math.PI*2:phase)-half)/(Math.PI*2-2*half);
  const lift=contact?0:Math.sin(Math.PI*u)**2;
  const dist=contact?-phase/half*amp:(2*smooth(u)-1)*amp;
  let front=a.forward*dist,side=a.side*dist;
  if(contact){
    let p=limb.plant;
    if(!p||Math.hypot(p.x-px,p.z-pz)>.45*scale||Math.abs(p.y-ground)>.19){
      p=limb.plant={x:px+scale*(cs*side-sn*front),z:pz-scale*(sn*side+cs*front),y:ground};
      if(h.floorAt){
        const change=h.floorAt(p.x,p.z)-ground;
        if(Math.abs(change)<.13){
          p.y+=change;
          soleSlope(h.floorAt,p.x,p.z,p.y,yaw,p);
        }
      }
    }
    const dx=p.x-px,dz=p.z-pz;
    front=(sn*dx-cs*dz)/scale;side=(cs*dx+sn*dz)/scale;
  }else limb.plant=null;
  const height=dy+(ground-(limb.plant?.y??ground))/scale-lift*Math.min(.27,.09+speed*.014);
  const vertical=Math.hypot(height,side),reach=Math.min(.825,Math.hypot(vertical,front));
  const roll=Math.atan2(side,height),swing=Math.atan2(front,vertical);
  const thigh=Math.acos(clamp((reach*reach+.426**2-.399**2)/(.852*reach)));
  const calf=Math.acos(clamp((reach*reach+.399**2-.426**2)/(.798*reach)));
  h.legs[i].rotation.set(thigh+swing,0,roll,'ZXY');
  h.knees[i].rotation.set(-thigh-calf,0,0);
  limb.ankle.rotation.set(calf-swing-.32*lift+(limb.plant?.pitch||0),0,
    -roll+(limb.plant?.roll||0),'XZY');
  limb.toe.rotation.set(.24*lift,0,0);
}

export function bodyPose(h,state,dt,response,fly,limp,kick){
  const a=h.body,{waist,neck,profile}=a,m=h.motion;
  const power=m.cast,swing=m.attack,alive=1-limp;
  const ease=(node,x,y,z)=>{
    const r=node.rotation;
    r.x+=(x-r.x)*response;r.y+=(y-r.y)*response;r.z+=(z-r.z)*response;
  };
  const lean=alive*profile.mobility;
  const target=(state.ground || state.planted) && !state.held && !state.knock &&
    !state.pound && !kick && fly<.1 && Math.abs(state.tilt||0)<.17?1:0;
  a.stand+=(target-a.stand)*(state.preview?1:1-Math.exp(-dt*19));
  const planted=state.kick?0:a.stand*alive;
  // Desteği sağ bacakta tut. Çekiş sırasında kök yüksekliği gövdeyi
  // yere bağlar, geriye savrulan dizin ikinci kez öne çıkmasını önler.
  if(state.kick&&state.ground&&!state.knock){
    const plant=-(state.soleDrop||1)+(.893-.052*Math.sin(Math.PI*state.kick/.46))*h.root.scale.y;
    h.root.position.y=plant;
  }
  // Bel göğüs dönüşüne ters yönde eşlik eder, bakış hedefte kalır.
  ease(neck,.075*m.breath*m.idle*lean,.13*m.turn*lean,-.09*m.bank*lean);
  // Adım boyu ve fazı yer hızına bağlı. Yan adımda diz havaya kalkar,
  // karşı kol öne gelir. Havalanırken stride etkisini bırak.
  const vx=state.vel?.[0]||0,vz=state.vel?.[2]||0;
  const speed=Math.hypot(vx,vz),yaw=h.group.rotation.y;
  const k=1/Math.max(2.2,speed),gain=1-Math.exp(-dt*16);
  a.forward+=((-vx*Math.sin(yaw)-vz*Math.cos(yaw))*k-a.forward)*gain;
  a.side+=((vx*Math.cos(yaw)-vz*Math.sin(yaw))*k-a.side)*gain;
  const rate=Math.min(25,3.75*speed,10+.91*speed)*(h.id==='titan'?.88:h.id==='vortex'?1.08:1);
  if(planted>.05)a.stride=(a.stride+rate*dt)%(2*Math.PI);
  const travel=clamp(Math.hypot(a.forward,a.side));
  const standingY=-(state.soleDrop||1)+(.426+.399+.09-.012)*h.root.scale.y;
  const shift=Math.sin(a.stride)*travel*planted;
  h.root.position.x+=.036*shift+.04*a.side*planted;
  ease(waist,(-.074*m.breath*m.idle-.15*m.land+.076*m.brake)*lean,
    (-.22*swing*m.hand-.16*m.bank-.18*kick)*lean+.09*shift*a.forward,
    -.095*m.bank*lean-.22*m.sx-.039*shift);
  // Solar'ın arka ayağı vuruş tarafında parmak ucuna basar. Gövde
  // öne çıktığında iki ayağın da dünya konumunu ters kinematik korur.
  const heavy=h.id==='titan';
  const strike=!kick?planted*(heavy?1.22:h.solarPose?1:.73):0;
  const press=strike*swing,load=strike*m.load;
  const upper=state.strike==='uppercut'||h.solarPose?.action==='Uppercut';
  const advance=(upper?.053:.094)*press-.042*load;
  h.root.position.z-=advance;
  h.root.position.x+=m.hand*(.035*load-.023*press);
  waist.rotation.y+=m.hand*((heavy?.39:.28)*press-.19*load);
  if(heavy){
    const compression=clamp((state.land||0)/.32);
    waist.rotation.x-=.21*Math.sin(compression*Math.PI);
    h.torso.rotation.y+=m.hand*(.13*m.returning-.16*load)*planted;
    h.head.rotation.y-=.13*m.hand*press;
  }
  const bend=clamp((upper?.51:.25)*load+.083*press+(h.titanPose?.weight?h.titanPose.bend:0)+.16*Math.abs(m.sx)+.14*Math.abs(m.sz)+(heavy?.63:.39)*m.land+.15*m.brake+.12*swing+(h.id==='titan'?.1:.035));
  // İki parçalı bacağın hedefe ulaşması için kosinüs teoremi.
  const running=planted>.94&&speed>1&&travel>.6&&!state.preview&&!m.attack&&!state.burst;
  const ground=h.group.position.y-h.drop;
  const dy=(running?.742+.024*Math.cos(a.stride*2)-bend*.055:
    .825-bend*.15-travel*(.036+.014*Math.cos(a.stride*2)))-(h.dynamics?.lower||0);
  h.root.position.y+=planted*(standingY-(.825-dy)*h.root.scale.y-h.root.position.y);
  for(let i=0;i<2;i++){
    const limb=a.limbs[i],s=limb.s;
    const reaching=s===m.hand?swing:0;
    const raised=clamp(.62*reaching+.44*power+.55*fly+.26*(state.parry||0));
    ease(limb.shoulder,.025*m.breath*lean,s*(.25*reaching+.1*raised-.11*m.load)*lean,
      s*(.17*raised-.027*m.idle)*lean);
    const staff=h.id==='volta' && s===1;
    const closed=staff||state.held||state.grip||state.pound;
    const open=(h.id==='solar'&&(state.sonic||state.sonicBeat||state.ult))||(m.shot>0 && ['esik','pulse','vega'].includes(h.id))||(h.id==='pulse' && (state.laser||power>.3)) || (h.id==='volta' && !staff && power>.15);
    const curl=closed?.94:open?.06:clamp(profile.rest+.95*reaching+.41*m.load+.2*fly+.28*power-.24*limp);
    a.curl[i]+=(curl-a.curl[i])*(state.preview?1:1-Math.exp(-dt*(reaching?52:22)));
    const grip=a.curl[i];
    for(let j=0;j<4;j++){
      const chain=limb.fingers[j],f=clamp(grip+(.06*j-.05)*(1-grip));
      chain[0].rotation.set((1-f)*(1.5-j)*.087,0,-s*(.075+f*(chain.length===1?1.64:1.21)));
      if(chain.length>1){
        chain[1].rotation.z=-s*(.12+1.49*f);
        chain[2].rotation.z=-s*(.09+.97*f);
      }
    }
    limb.thumb.rotation.set(.68-grip*.57,s*.33,-s*(.54+.29*grip));
    limb.tip.rotation.set(-grip*.92,0,-s*(.12+grip*.74));
    if(running){
      strideLeg(h,limb,i,a,speed,rate,dy,ground);
      continue;
    }
    limb.plant=null;
    const thigh=h.legs[i].rotation,knee=h.knees[i].rotation;
    if(thigh.order!=='XYZ'){
      thigh.reorder('XYZ');limb.ankle.rotation.reorder('XYZ');
    }
    const pushOff=s===m.hand?press:0;
    let footPitch=0,footRoll=-s*.07;
    if(planted){
      const step=s*Math.cos(a.stride);
      if(h.floorAt&&planted>.8&&!state.kick){
        const offset=h.legs[i].position.x*h.root.scale.y;
        soleSlope(h.floorAt,h.group.position.x+Math.cos(yaw)*offset,
          h.group.position.z-Math.sin(yaw)*offset,ground,yaw,limb);
      }else limb.pitch=limb.roll=0;
      const height=dy-.044*pushOff-(.12+.078*clamp(speed/20))*travel*Math.max(0,s*Math.sin(a.stride));
      const front=-step*(.18+.128*clamp(speed/23))*a.forward-advance;
      const side=-step*.148*a.side+s*.04*(load+press);
      const reach=Math.min(.825,Math.hypot(height,front,side));
      const swingAngle=Math.atan2(front,height);
      const hip=Math.acos(clamp((reach*reach+.426**2-.399**2)/(2*reach*.426)));
      const shin=Math.acos(clamp((reach*reach+.399**2-.426**2)/(2*reach*.399)));
      footPitch=shin-swingAngle-.31*pushOff+limb.pitch;footRoll+=limb.roll-Math.atan2(side,height);
      limb.shoulder.rotation.x+=step*.127*a.forward*planted*response*(1-swing);
      thigh.x+=(hip+swingAngle-thigh.x)*planted;
      knee.x+=(-hip-shin-knee.x)*planted;
      thigh.z+=(-footRoll-thigh.z)*planted;
      thigh.y+=(-s*.095-thigh.y)*planted;
    }
    if(state.kick&&i===0){
      // Bilek, topuk uzadığında kavalın çizgisini izler.
      limb.ankle.rotation.set(-.21*kick,.03,-.04);
      limb.toe.rotation.x=.14*kick;
      continue;
    }
    ease(limb.ankle,planted*footPitch+(1-planted)*(-.62*fly-.23*kick+.12*m.brake-.07*m.breath),
      -s*.035,footRoll*planted+.09*m.bank);
    ease(limb.toe,.31*pushOff+.19*m.brake+.22*m.land-.105*fly,0,0);
  }
}
