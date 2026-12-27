import {styles} from './index.js?v=166';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};

// Güç animasyonunun başlangıcını simülasyon saatinden al. Çok kısa
// vuruşlarda iki çizim arasına düşen temas pozu en az bir kez görünür.
export function makeMotion(id){
  const style=styles[id];
  const channels=Object.create(null);
  for(const name of ['torso','head','arm-1','arm1','elbow-1','elbow1','hand-1','hand1',
      'leg-1','leg1','knee-1','knee1','kit-1','kit1'])channels[name]=new Float32Array(3);
  const poses=Object.values(channels);
  const m={
    sx:0,sz:0,vx:0,vz:0,impact:0,
    channels,style,turn:0,yaw:null,fall:0,land:0,age:10,cast:0,attack:0,
    rot(name,x=0,y=0,z=0){
      const r=channels[name];
      r[0]+=x;r[1]+=y;r[2]+=z;
    },
    update(h,dt,t,state,fly,attack,limp,hand,phase,contact,kick){
      for(const xyz of poses)xyz.fill(0);
      // Darbe tek karelik bir hız değişimidir. Sönümlü yay çözümünü
      // doğrudan zamanda örnekle, düşük kare hızında da kararlı kalır.
      const mass=h.body.profile.arm;
      if(state.hitSeq && state.hitSeq!==this.impact){
        this.impact=state.hitSeq;
        this.vx=Math.max(-10,Math.min(10,this.vx+9*state.impactX/mass));
        this.vz=Math.max(-10,Math.min(10,this.vz+8*state.impactZ/mass));
      }
      const w=15/Math.sqrt(mass),decay=Math.exp(-w*.67*dt);
      const sn=Math.sin(dt*w),cs=Math.cos(dt*w),damp=.67*w;
      const x0=this.sx,z0=this.sz;
      const ux=(this.vx+damp*x0)/w,uz=(this.vz+damp*z0)/w;
      this.sx=(this.sx*cs+ux*sn)*decay;
      this.sz=(this.sz*cs+uz*sn)*decay;
      this.vx=(ux*cs-x0*sn)*w*decay-damp*this.sx;
      this.vz=(uz*cs-z0*sn)*w*decay-damp*this.sz;
      const yaw=h.group.rotation.y;
      const delta=this.yaw===null?0:yaw-this.yaw;
      this.yaw=yaw;
      const rate=Math.atan2(Math.sin(delta),Math.cos(delta))/Math.max(.008,dt);
      this.turn+=(Math.max(-1,Math.min(1,rate*.24))-this.turn)*(1-Math.exp(-dt*9));
      const vy=state.vel?.[1]||0;
      // Düşey hızın kesildiği bir temas çatı veya köprü de olabilir.
      if(this.fall>5 && (state.ground || (state.contact && Math.abs(vy)<1.5)))
        this.land=clamp(this.fall/32);
      this.fall=Math.max(0,-vy);
      this.land*=Math.exp(-dt*7);
      const duration=id==='pulse'?3:.55;
      const age=state.powerT>0?Math.max(0,duration-state.powerT):10;
      this.age=age;
      this.guard=id==='pulse'?smooth((state.powerT||0)*3):0;
      this.coil=smooth(age/.055)*(1-smooth((age-.055)/.105));
      this.cast=age<.55?smooth((age+.04)/.15)*(1-smooth((age-.22)/.33)):0;
      this.recoil=age<.55?Math.sin(Math.max(0,age-.095)*17)*Math.exp(-4.4*age):0;
      this.time=t;
      this.attack=attack;
      this.hand=hand;
      this.fly=fly;
      this.shot=state.hook?1:Math.sin(clamp((state.shotT||0)/.30)*Math.PI*.84);
      this.cycle=clamp((state.shotCd||0)/.075)**2;
      this.idle=(1-fly)*(1-attack)*(1-this.cast)*(1-this.shot);
      this.bank=h.slip*.45+this.turn*.55;
      this.breath=Math.sin(t*style.tempo);
      this.brake=h.brake;
      this.offset=0;
      this.kick=kick;
      // Omuz temastan önce gerilir. Dirsek ve bilek darbeden sonra
      // gövdeden farklı bir eğriyle toplanır.
      this.load=phase<contact && !state.kick?Math.sin(Math.PI*phase/contact):0;
      this.returning=phase>contact && phase<1 && !state.kick?Math.sin(Math.PI*(phase-contact)/(1-contact)):0;
      const mix=(1-limp)*(state.held||state.pound||state.grip||state.parry?0:1);
      if(!mix)return;
      if(!state.kick)style.move(this);
      const leap=!state.ground && !state.planted && !state.knock && !state.pound && !state.dash && state.jumps!==undefined;
      const jumping=leap?(.55+.45*clamp(Math.abs(vy)/17))*(1-this.cast):0;
      const run=h.body.stand*clamp(Math.hypot(state.vel?.[0]||0,state.vel?.[2]||0)/13)*(1-this.cast);
      const lift=clamp(.5+vy/28);
      const heavy=id==='titan'||id==='hukum';
      const free=(1-this.shot)*(1-attack);
      this.rot('torso',-.16*run-.15*jumping+.18*this.shot,.18*run*Math.sin(h.body.stride));
      this.rot('head',.1*run+.12*jumping);
      for(const s of [-1,1]){
        const pump=s*Math.cos(h.body.stride-.26)*run;
        const high=s<0 ? .85 : id==='vega'?.55:-.34;
        this.rot('leg'+s,jumping*(high+.35*lift));
        this.rot('knee'+s,-jumping*(s<0?.87:.58));
        this.rot('arm'+s,free*(pump*(heavy?.62:.94)+jumping*(heavy?1.54*lift-.53:.78*s*lift-.1)),
          0,s*free*jumping*(id==='esik'?1.28-lift:.48*(1-lift)));
        this.rot('elbow'+s,free*(run*.49+jumping*.29));
        if(id==='hukum'&&s===-1&&state.ward)this.rot('arm-1',.78,.33,-.42);
        if(id==='esik')this.rot('kit'+s,jumping*.46,0,this.shot*1.61*s);
        if(id==='titan')this.rot('arm'+s,this.shot*(state.shotT>.21?1.1:-.24));
        if(id==='hukum'||id==='pulse')this.rot('kit'+s,0,this.shot*s*1.25);
      }
      const fire=this.shot,shock=fire*this.cycle;
      if(id==='pulse'){
        this.rot('arm1',.21*shock,-.12*fire,.09*fire);
        this.rot('elbow1',.13*shock);
        this.rot('torso',.08*shock,-.32*fire);
      }else if(id==='volta'){
        this.rot('arm-1',fire*1.13,0,-.28*fire);
        this.rot('hand1',-.49*fire,.17*fire*Math.sin(t*37));
        this.rot('torso',-.12*fire,.31*fire);
      }else if(id==='vega'){
        const hang=state.hook?1:0;
        this.rot('arm1',.72*hang,.19*fire);
        this.rot('torso',.35*hang,0,this.bank*hang*.64);
        this.rot('leg1',-.63*hang);
        this.rot('knee-1',-.91*hang);
        for(const s of [-1,1])this.rot('arm'+s,this.cast,.83*s*this.cast,.64*s*this.recoil);
      }else if(id==='hukum'){
        this.rot('torso',.33*fire,.28*fire);
        this.rot('elbow1',.42*fire);
        this.rot('arm-1',1.09*fire,.41*fire);
      }else if(id==='vortex'){
        this.rot('torso',-.32*fire,fire*.72*Math.sin(11*(state.shotT||0)));
        this.rot('arm-1',.68*fire,0,-.86*fire);
        this.rot('hand1',0,1.8*fire);
      }else if(id==='esik'){
        this.rot('arm-1',.91*fire,0,-.52*fire);
        this.rot('hand-1',0,1.27*fire);
      }
      if(state.burst){
        this.rot('torso',id==='titan'?-.64:-.26,id==='titan'?-.63:0,id==='vega'?.47:0);
        this.rot('head',.29);
      }
      if(attack || this.load || this.returning || kick)style.strike(this);
      // Kafa dönüşü önden başlatır, kalça ve bacaklar arkadan izler.
      this.rot('head',-.16*this.land,.32*this.turn,-.14*this.bank);
      this.rot('torso',-.28*this.land,.12*this.turn,.19*this.bank*fly);
      for(let s=-1;s<=1;s+=2){
        this.rot('leg'+s,.65*this.land-.18*this.bank*s,0,-.16*this.bank*fly);
        this.rot('knee'+s,-1.04*this.land-.17*Math.max(0,this.bank*s));
      }
      this.offset=(this.offset-.16*this.land)*mix;
      if(mix<1)for(const xyz of poses)for(let i=0;i<3;i++)xyz[i]*=mix;
    }
  };
  return m;
}
