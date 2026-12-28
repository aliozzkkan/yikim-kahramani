// Kameradan çıkmış nesnelerde Three.js bekleyen aralığı henüz tüketmemiş
// olabilir. Önceki değişiklikleri kapsa, her tampon için tek aralık tut.
export function uploadSpan(attribute,first,last){
  if(first>last)return;
  const stride=attribute.itemSize;
  const pending=attribute.updateRanges[0];
  if(pending){
    const start=Math.min(first*stride,pending.start);
    pending.count=Math.max((last+1)*stride,pending.start+pending.count)-start;
    pending.start=start;
  }else attribute.addUpdateRange(first*stride,(last-first+1)*stride);
  attribute.needsUpdate=true;
}
