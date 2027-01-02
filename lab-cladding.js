// Koru 24 Blender modülleri. Birbirinin aynı profiller tek bir geometriyi
// paylaşır. Sağ ve sol dikme farklı kolonlarla birlikte yer değiştirebilir.
export const skins={
  labWindow:'labStone',labBalcony:'labSlats',labFins:'labSlats',
  labShop:null,labCafe:null,labCup:null,labCross:null,labRx:null
};
export const cladding=['labStone','labSlats','labPierL','labPierR','labJambL','labJambR'];
export function posts(name){
  return skins[name]?['labPierL','labPierR']:['labJambL','labJambR'];
}

// Sınırlar tools/lab-building.py içindeki upper, lintel ve shop ölçüleridir.
// Her üçgen tek gruba girer. Kutuların arka ve yan yüzleri de birlikte kalır.
export function skinIndices(name,geometry){
  const {position:p}=geometry.attributes,index=geometry.index.array;
  const skin=skins[name],[left,right]=posts(name);
  const groups={[name]:[],[left]:[],[right]:[]};
  if(skin)groups[skin]=[];
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const x=p.getX(a),y=p.getX(b),z=p.getX(c);
    const side=Math.min(x,y,z)>0?1:Math.max(x,y,z)<0?-1:0;
    const low=Math.min(x*side,y*side,z*side),high=Math.max(x*side,y*side,z*side);
    const top=Math.max(p.getY(a),p.getY(b),p.getY(c));
    let key=name;
    if(side&&top<=(skin?2.711:2.421)){
      const post=skin?low>1.65:low>1.63&&
        (high>low||[1.7,2,1.6315,1.7285,1.7755,1.7945].some(x=>Math.abs(x-low)<.0001));
      if(post)key=side<0?left:right;
      else if(skin&&low>1.002&&high<1.652)key=skin;
    }
    groups[key].push(a,b,c);
  }
  return groups;
}
