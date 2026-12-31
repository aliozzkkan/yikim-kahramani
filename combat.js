// Zamanlar saniye cinsinden, tam ve düşük ayrıntılı iskeletlerde aynı.
const peak={solar:.05,titan:.10,vega:.05,volta:5/60,vortex: .05,pulse:4/60,esik:4/60,hukum:4/60};
export const contactTime=(id,kick)=>kick?.15:peak[id]??.067;
// Tekmenin 14 karelik klibinde 5. kareyi fizik temasına sabitle.
export function kickPhase(remaining){
  const seconds=.46-remaining,hit=contactTime('',true);
  return seconds<=hit?5/14*seconds/hit:(5+9*(seconds-hit)/(.46-hit))/14;
}
// Simülasyon ve izler aynı çıkış ile varış sürelerini kullanır (sn).
export const salvo={step:.056,life:.39,impact:.625};
export const arcInterval=.042;
export const pressureRange=2.4;
export const sunlightRegen=6;
export const price={dive:20,power:12,slam:15,parry:8,move:7,boost:20,punch:2,kick:5};
// Dokunmatik düğmeler ve simülasyon aynı enerji eşiklerini kullanır.
export const energyCost=(spec,key)=>spec.energy?.[key]??price[key];
export function missingEnergy(spec,p,energy,key){
  if((key==='move'&&(p.returnT||p.dash||p.flight||p.ram))||(key==='weapon'&&p.hook))return false;
  if(key==='move'&&spec.id==='hukum')return !p.domain&&!!(energy.lock||energy.lockout||energy.v<=0);
  const slot=key==='move'&&(spec.beam||spec.id==='pulse')?'boost':key;
  const n=key==='weapon'?(spec.beam?0:spec.weapon.cost):energyCost(spec,slot);
  return energy.lock||energy.lockout||energy.v<n||energy.v<=0;
}
export function lockScore(dot,meters,blocked,training){
  if(dot<.24)return Infinity;
  return (blocked?1e4:0)+(training?1-dot+meters*.00001:meters+24*(1-dot));
}
