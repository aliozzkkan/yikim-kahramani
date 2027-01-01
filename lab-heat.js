// Isı birikimi oyun ölçeğinde boyutsuzdur. Kalıcı hasar ve geçici
// yumuşama ayrı tutulur. Sabit adımda da 30/60 Hz girdide de aynı çözüm.
const rate={col:1.32,beam:1.68,slab:2.15,plaster:6.3,partition:7.7,deck:2.8,wood:4.85,metal:3.24};
export function warm(part,material,dt,flux=1){
  const decay=material==='wood'?.74:1.17;
  const a=Math.exp(-dt*decay);
  const t=part.temperature||0;
  part.temperature=Math.min(1,t*a+(1-a)*rate[material]*flux/decay);
  return part.temperature;
}
export function soften(part,t){
  // Rijitlik çözümünü sadece ısı bandı değiştiğinde yenile.
  const reduction=Math.floor(t*5)*.054;
  if((part.softening||0)===reduction)return;
  part.softening=reduction;
  part.B.supportDirty=true;
}
export function dissipate(items,dt){
  for(const part of items){
    if(part.state&&part.state!=='static'||part.alive===false){
      items.delete(part);
      continue;
    }
    if(part.warming){part.warming=false;continue;}
    part.temperature*=Math.exp(-dt*1.17);
    if(part.temperature<.005){
      part.temperature=0;items.delete(part);
    }
    if(part.B)soften(part,part.temperature);
  }
}
