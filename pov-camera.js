// Perspektif kameranın dikey açısı. Ekran oranı yatay açıyı belirler.
export const DEFAULT_FOV=82;
export function povFov(value){
  return Number.isFinite(value)?Math.max(60,Math.min(110,Math.round(value))):DEFAULT_FOV;
}
export function povTarget(settings,speed,held){
  const base=povFov(settings.povFov);
  if(!settings.povSpeed)return base;
  return Math.max(60,Math.min(110,base+Math.min(11,speed*.13)-(held?2:0)));
}
export function povShortcut(e){
  if(e.ctrlKey||e.metaKey||e.altKey)return 0;
  if(e.key==='+'||e.code==='Equal'||e.code==='NumpadAdd')return 2;
  if(e.key==='-'||e.code==='Minus'||e.code==='NumpadSubtract')return -2;
  return 0;
}
