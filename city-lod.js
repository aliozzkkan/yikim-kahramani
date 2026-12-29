// Kat sınırları ve pencere boşlukları fizik modelinden gelir. Çizim uzaklığı
// değişse de kat numarası, kolon aralığı ve çatı tabanı aynı kalır.
export function sections(spec) {
  const result=[];
  for(let lo=0,hi;lo<spec.ny;lo=hi){
    const plan=spec.foot[lo];
    hi=lo+1;
    while(hi<spec.ny&&plan.every((v,k)=>v===spec.foot[hi][k]))hi++;
    result.push({lo,hi,plan});
  }
  return result;
}

export function aperture(st,panelWidth,clearHeight){
  let base=0;
  for(let r=0;r<st.rows.length;r++){
    const cells=[];
    for(let c=0;c<st.cols;c++)if(st.win(c,r))cells.push(c);
    if(cells.length){
      let top=base+st.rows[r];
      for(let j=r+1;j<st.rows.length&&st.win(cells[0],j);j++)top+=st.rows[j];
      const twin=cells.length===2&&cells[1]-cells[0]>1;
      const pitch=panelWidth/st.cols;
      return [pitch*(twin?1:cells.length),base*clearHeight,top*clearHeight,twin?pitch:0];
    }
    base+=st.rows[r];
  }
  return [0,0,0,0];
}

// LOD kararında kat sayısını değil kameraya en yakın cepheyi kullan.
// Yaklaşma ve uzaklaşma eşiği ayrı. Eşik üzerinde durulursa geçiş biter.
export function detailStep(b,distance,limit,visible,dt) {
  if(b.touched||b.cellKey==='kopru'){
    b.detailWanted=true;
    return 1;
  }
  if(!visible){
    b.detailWanted=false;
    return 0;
  }
  const band=Math.min(14,limit*.24);
  b.detailWanted=distance<limit+(b.detailWanted?band:0);
  const goal=b.detailWanted?1:0;
  // İlk karede henüz geçiş yapılacak bir önceki görüntü bulunmaz.
  if(b.detail==null)return goal;
  const step=Math.min(.08,dt)/.24;
  return goal?Math.max(Math.min(1,(limit-distance)/Math.max(band,1)),Math.min(1,b.detail+step))
             :Math.max(0,b.detail-step);
}

export function aerialNear(altitude,clearance,heroRange,pov){
  // 24 bit derinlikte 700 m'de 0,1 m'lik yakın düzlem yaklaşık 29 cm
  // belirsizlik üretir. Uçuşta boş mesafeyi derinlik hassasiyetine ayır.
  const h=Math.max(0,altitude-40);
  const target=.1+Math.min(3.1,h*h*.000009);
  return Math.max(.1,Math.min(target,clearance*.35,pov?Infinity:heroRange*.48));
}
