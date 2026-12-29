// Çözünürlüğü tek bir yavaş kareye göre değiştirme. Yük uzun süre
// yüksek kalıyorsa kaliteyi düşür, toparlanmayı daha uzun izle.
export function frameBudget() {
  let sec=0,total=0,late=0,good=0,cool=0,scale=1,ema=16.67,lastDrop=0,stalls=0;
  function reset(initialScale=1) {
    sec=total=late=good=lastDrop=stalls=0;cool=.45;scale=initialScale;ema=16.67;
  }
  function observe(ms,tier,minTier,software) {
    if(!Number.isFinite(ms)||ms<2)return;
    // Bir pencere geçişinde kaliteyi koru. Üst üste çok ağır kareleri
    // örneklemden atmak düşük donanımda toparlanmayı önler.
    stalls=ms>120?stalls+1:0;
    if(ms>350 && stalls<3)return;
    const dt=Math.min(.1,ms/1000);
    ema+=(Math.min(ms,110)-ema)*(1-Math.exp(-dt*4));
    cool=Math.max(0,cool-dt);
    sec+=dt;total++;
    if(ms>20)late++;
    if(sec<.63 && stalls<3)return;
    const fraction=late/total,period=sec;
    sec=late=total=0;
    if(cool>0)return;
    if(stalls>=3 || (ema>19 && fraction>.22)){
      good=0;
      // Hızlı yük artışında gölge ve ayrıntı maliyetini hemen indir.
      if(tier<3 && (ema>30 || scale<=.85)){
        scale=1;cool=stalls>=3?.6:1.7;lastDrop=1;
        return {tier:tier+1,scale};
      }
      const floor=software ? .85:tier===3 ? .79:.84;
      if(scale>floor){
        scale=Math.max(floor,Math.round((scale-.08)*100)/100);cool=1;
        return {tier,scale};
      }
      return;
    }
    if(ema<17.5 && fraction<.065)good+=period;
    else good=0;
    if(good>3 && scale<1) {
      scale=Math.min(1,Math.round((scale+.08)*100)/100);
      good=0;cool=1;
      return {tier,scale};
    }
    if(good>(lastDrop?14:7) && tier>minTier && !software){
      good=lastDrop=0;cool=2.2;
      return {tier:tier-1,scale};
    }
  }
  return {observe,reset,get ema(){return ema;}};
}
