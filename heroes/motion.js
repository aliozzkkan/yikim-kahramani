import {styles} from './index.js?v=158';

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
    channels,style,turn:0,yaw:null,fall:0,land:0,age:10,cast:0,attack:0,
    rot(name,x=0,y=0,z=0){
      const r=channels[name];
      r[0]+=x;r[1]+=y;r[2]+=z;
    },
    update(h,dt,t,state,fly,attack,limp,hand,phase,contact,kick){
      for(const xyz of poses)xyz.fill(0);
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
      this.idle=(1-fly)*(1-attack)*(1-this.cast);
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
