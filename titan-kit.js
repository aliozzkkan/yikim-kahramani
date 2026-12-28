// Metre, saniye ve enerji. Ulti gücü saldırı çıktığı anda sabitlenir.
export const titan = Object.freeze({
  duration:8, cooldown:30, multiplier:2, growth:.24,
  rockTime:1.1, rockBonus:.65,
  ramSpeed:96, ramDrain:21, ramHit:25,
  jumpTime:1.15, jumpMin:23, jumpMax:79, heavyJump:.8,
  fissureRange:39, fissureStep:3, fissureSpeed:60, fissureRadius:3.5,
  fissureDamage:32, fissureCd:3.2,
});
export const titanForce=a=>a?.hero==='titan' && a.rageT>0?titan.multiplier:1;
export function titanScale(t){
  if(!(t>0))return 1;
  const k=Math.min(1,t/titan.growth,Math.max(0,titan.duration-t)/titan.growth);
  return 1+k*k*(3-2*k);
}
export function stone(weapon,k){
  if(!k)return weapon;
  const size=1+k*.7;
  return {...weapon,radius:weapon.radius*size,blast:weapon.blast*size,
    damage:weapon.damage*(1+titan.rockBonus*k),stress:weapon.stress*(1+k)};
}
// Ayakları sabit tut. Tuşa tek karede basıp bırakmak da küçük bir sıçramadır.
// Uçurumdan ayrılan, sersemleyen veya hücuma geçen oyuncu havada güç biriktiremez.
export function jumpInput(a,dt,ground,up,tap){
  const pressed=tap||up&&!a.jumpHeld;
  a.jumpHeld=up;
  if(a.stun||(!ground&&!a.grace)){a.leap=0;return 0;}
  if(!a.leap&&!pressed)return 0;
  if(up)a.leap=Math.min(1,(a.leap||0)+dt/titan.jumpTime);
  if(up&&a.leap<1-1e-8)return 0;
  const power=Math.min(1,Math.max(.001,a.leap||0));
  a.leap=0;
  return power;
}
