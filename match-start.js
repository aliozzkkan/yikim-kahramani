// Yalnız görünür, duraklatılmamış kareler bu saate girer.
// İlk karedeki derleme maliyetini sürekli bir FPS düşüşü olarak ölçme.
export function matchStart(){
  let samples=[],frames=0,slow=false,number=null,elapsed=0;
  return {
    get number(){return number;},
    get slow(){return slow;},
    get active(){return number!==0;},
    // Tam sahneyle çizilen karelerin sürelerini bir sonraki rAF'te al.
    sample(ms){
      if(number!==null||++frames<=2||!Number.isFinite(ms)||ms<1)return;
      samples.push(ms);
      if(samples.length<3)return;
      const median=samples.sort((a,b)=>a-b)[1];
      samples=[];
      slow=median>90;
      return median;
    },
    begin(){number=3;},
    advance(ms){
      if(!number)return;
      // Uzun bir takılma, kullanıcı görmeden iki rakam birden atlamasın.
      elapsed+=Math.max(0,Math.min(ms,200));
      if(elapsed>=1000){number--;elapsed-=1000;}
    }
  };
}

// Otomatik kalitede ilk çatışmadan önce sürekli yavaş çizime tepki ver.
// Kısa yükleme sıçramaları ve kullanıcının elle seçtiği kalite değişmez.
export function openingQuality(ms,tier,software){
  if(ms<48)return;
  if(tier<3)return {tier:Math.min(3,tier+(ms>=85?2:1)),scale:1};
  return {tier,scale:software?.85:.79};
}
