import {Vector3,MathUtils} from '../vendor/three.module.min.js';

// Tepki süresi, öne yüklenme, gövde yatışı, yeri karşılama, dirsek açıklığı.
// Ağırlık merkezi hızlı kahramanlarda da bileklerden önce hareket eder.
export const responses={
  titan:  [.18,.34,.18,.42,.36],
  solar:  [.11,.19,.35,.22,.13],
  vega:   [.067,.28,.44,.32,.38],
  volta:  [.14,.13,.26,.16,.27],
  vortex: [.059,.43,.49,.25,.43],
  pulse:  [.145,.24,.31,.33,.22],
  esik:   [.16,.12,.23,.17,.49],
  hukum:  [.19,.23,.16,.38,.21]
};
const unit=x=>MathUtils.clamp(x,-1,1);
const smooth=MathUtils.smoothstep;
export function createDynamics(h){
  const [tau,lean,roll,knee,spread]=responses[h.id];
  const head=h.head.rotation,chest=h.torso.rotation,waist=h.body.waist.rotation;
  const joints=[h.head,h.torso,h.body.waist,...h.arms,...h.elbows,...h.hands,...h.legs,...h.knees];
  const base=joints.map(b=>b.quaternion.clone());
  const last=new Vector3();
  let applied=false,seen=false,grounded=false,oldY=0,vx=0,vz=0,age=1,energy=0,spin=0;
  return {
    forward:0,side:0,lower:0,settle:0,brace:0,lag:0,
    restore(){
      if(applied)for(let i=0;i<base.length;i++)joints[i].quaternion.copy(base[i]);
      applied=false;
    },
    sample(dt,s,fly,limp){
      const m=h.motion,v=s.vel;
      const x=v?.[0]||0,y=v?.[1]||0,z=v?.[2]||0;
      const onFloor=!!(s.ground||s.planted);
      const reset=!seen||s.preview||s.respawn||last.distanceToSquared(h.group.position)>144||dt>.16;
      if(reset){vx=x;vz=z;energy=0;age=1;spin=0;this.side=this.forward=0;}
      last.copy(h.group.position);seen=true;
      // İnişten önce dizleri hazırla. Yükü hız kesildiğinde al, geri
      // açılmayı inişin itiş evresinden daha uzun tut.
      if(!reset&&onFloor&&!grounded&&oldY< -3){
        age=0;energy=smooth(-oldY,3,38);
      }
      age+=dt;grounded=onFloor;oldY=y;
      const phase=age/(.045+tau*.26);
      const settle=energy*phase*Math.exp(1-phase)*(onFloor?1:0);
      const floor=!onFloor&&h.floorAt&&y< -3?h.floorAt(last.x,last.z):null;
      const distance=floor==null?Infinity:last.y-(s.soleDrop||1)-floor;
      const brace=distance>=-.08&&y< -3?(1-smooth(distance/(-y),.014,.18))*smooth(-y,3,21):0;
      const yaw=h.group.rotation.y,sn=Math.sin(yaw),cs=Math.cos(yaw);
      const dx=x-vx,dz=z-vz;
      const response=1-Math.exp(-dt/tau);
      vx+=dx*response;vz+=dz*response;
      const gain=1-Math.exp(-dt/(tau*.44));
      this.forward+=(unit((-dx*sn-dz*cs)/13)-this.forward)*gain;
      this.side+=(unit((dx*cs-dz*sn)/11)-this.side)*gain;
      spin+=(m.turn-spin)*response;
      const free=(s.preview||s.held||s.caught||s.knock||s.kick||s.pound||s.grip||s.parry||s.hook)?0:1-limp;
      this.lag=spin*free;
      this.settle=settle*free;this.brace=brace*free;
      this.lower=(knee*settle*.27+.035*Math.abs(this.side))*free;
      this.free=free*(1-Math.max(m.attack,m.shot,m.cast,m.load))*(s.laser?.21:1);
      this.fly=fly;
    },
    apply(s,t){
      const m=h.motion,free=this.free;
      if(free<.001)return;
      for(let i=0;i<base.length;i++)base[i].copy(joints[i].quaternion);
      applied=true;
      const sprint=smooth(Math.hypot(s.vel?.[0]||0,s.vel?.[2]||0),4,21);
      const run=sprint*(grounded?1:0);
      const bank=roll*(this.side*.86+this.lag*(.42+.61*sprint))*free;
      const drive=lean*(this.forward+.36*run)*free;
      const landing=knee*(this.brace*.8+this.settle)*free;
      const pivot=this.lag*free;
      const pumping=run*Math.sin(h.body.stride-.45)*free;
      // Omuz ve kalça karşı fazda. Boyun, yön değişiminde bakışı sabitler.
      waist.y-=pivot*.21+pumping*.086;
      waist.z+=bank*.29;
      chest.z+=bank*.69;
      chest.y+=pivot*.28+pumping*.14;
      chest.x-=drive+landing*.85;
      head.z-=bank*.7;head.x+=drive*.72+landing*.5;
      head.y+=.13*(m.turn-1.42*this.lag)*free;
      for(let i=0;i<2;i++){
        const side=i?1:-1,arm=h.arms[i].rotation,wrist=h.hands[i].rotation;
        const trail=side*(drive-.19*landing);
        arm.z+=side*(spread*landing+Math.abs(drive)*.31)-bank*.24;
        arm.x+=.54*drive+side*.27*pumping;
        h.elbows[i].rotation.x+=.83*landing+.19*side*pumping;
        wrist.z+=side*bank*.32+trail*.16;
        if(!grounded){
          h.legs[i].rotation.x+=landing*(i?.94:1.43);
          h.knees[i].rotation.x-=1.64*landing;
        }
        switch(h.id){
          case 'titan': arm.x-=1.17*landing;arm.z+=side*.36*landing;break;
          case 'solar': arm.z+=side*.33*Math.abs(bank)*this.fly;wrist.x-=.52*drive;break;
          case 'vega': arm.y-=side*.49*bank;arm.x+=side*.58*landing;break;
          case 'volta': if(i){arm.x-=.62*drive;wrist.z-=bank*.72;}break;
          case 'vortex': arm.x+=.42*side*pumping;arm.z-=1.06*bank;break;
          case 'pulse': h.elbows[i].rotation.x+=.41*Math.abs(drive);arm.y+=bank*.52;break;
          case 'esik': wrist.y+=side*free*.17*Math.sin(2.7*t+side);arm.z+=side*.55*landing;break;
          case 'hukum': if(!i){arm.x+=Math.max(0,-drive)*1.33;arm.y+=.42*landing;}break;
        }
      }
    }
  };
}

// Yerel ayak eksenlerinde topuk-burun ve iç-dış kenar seviyeleri.
// Kopuk kenarı, suya geçişi ve zeminden uzak çatıları eğim sayma.
export function soleSlope(sample,x,z,y,yaw,out){
  const sn=Math.sin(yaw),cs=Math.cos(yaw);
  function slope(dx,dz){
    const a=sample(x+dx,z+dz)-y,b=sample(x-dx,z-dz)-y;
    return Math.abs(a)<.1&&Math.abs(b)<.1?MathUtils.clamp(Math.atan2(a-b,.36),-.31,.31):0;
  }
  out.pitch=slope(-sn*.18,-cs*.18);
  out.roll=slope(cs*.18,-sn*.18);
}
