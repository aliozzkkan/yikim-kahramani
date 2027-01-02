// Kısa laboratuvar pistinde 0,21 sn'de ses eşiği, 0,29 sn'de 450 m/sn.
// Etkin kütle ve kırılma işi oyun ölçeğindedir. Kalan enerji hızın karesidir.
export const labAcceleration=1350,sonicSpeed=343;
export function transferEnergy(v,kind,tonnes=0,cosine=1,remaining=1,dive=false){
  const base=kind==='glass'?26:kind==='frame'?214:kind==='fixture'?
    Math.min(116,26+tonnes*147):kind==='partition'?86:101;
  const work=base*Math.sqrt(Math.max(.12,remaining))*(dive?.84:1)/Math.max(.18,cosine);
  const residual=Math.max(0,v*v-work*work);
  return {perforates:v>=work,exit:Math.sqrt(residual),damage:.0098*v*v*cosine*cosine/Math.max(.3,remaining)};
}
