// Kare zamanları, oyun saati 50 ms ile sınırlanmadan önce ölçülür.
// 0.5 ms aralıklı sabit sayaçlar uzun maçta dizi büyütmez.
export function frameMeter(){
  const bins=new Uint32Array(4002);
  let count=0,total=0,worst=0,long=0;
  function percentile(p){
    let left=Math.ceil(count*p);
    for(let i=0;i<bins.length-1;i++)if((left-=bins[i])<=0)return i*.5;
    return worst;
  }
  return {
    sample(ms){
      if(!(ms>0&&Number.isFinite(ms)))return;
      bins[Math.min(bins.length-1,Math.round(ms*2))]++;
      count++;total+=ms;worst=Math.max(ms,worst);
      if(ms>50)long++;
    },
    reset(){bins.fill(0);count=total=long=worst=0;},
    read(){return {count,seconds:total/1000,fps:total?count*1000/total:0,p50:percentile(.5),
      p95:percentile(.95),p99:percentile(.99),worst,long};}
  };
}
