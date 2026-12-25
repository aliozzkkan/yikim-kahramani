// Aynı bölüm tanımı menüde, simülasyonda ve maç sonunda kullanılır.
export const chapters = [
  {
    map:'hollywood', city:'Hollywood', title:'Kayıp Frekans', boss:'Fay', body:'titan',
    startTime:0, challenge:'Üçlü vuruş serisi yap', earned:r=>r.maxChain>=3,
    brief:'Bulvardaki üç kesintinin kaynağı aynı. Rölelerden uç, sinyalin izini sür.',
    goal:'Üç halkadan sırayla geç', reveal:'Sinyali Fay kesti. Darbe alanından yükselerek kaç.',
    ending:'Fay sustu. Gelen son iletide Boğaz’daki acil durum frekansı var.',
    hint:'Kırmızı dalgadan yükselerek kaç', hue:0xff673c,
    route:[[38,9,0],[95,15,-2],[162,24,0]],
  },
  {
    map:'istanbul', city:'İstanbul', title:'Son Yayın', boss:'Yankı', body:'volta',
    startTime:41, challenge:'Bir saldırıyı kontrayla karşıla', earned:r=>r.counters>=1,
    brief:'Boğaz’daki verici tahliye rotasını yayınlıyor. Bağlantıyı koru.',
    goal:'Vericinin yanında 12 saniye kal', reveal:'Yayın ulaştı. Yankı koordinatlarını kilitledi.',
    ending:'Tahliye hattı açık. Yankı’nın aldığı emirler Manhattan’dan geliyor.',
    hint:'İşaretli alandan yana kaç', hue:0xce92ff, route:[[46,19,0]],
  },
  {
    map:'manhattan', city:'Manhattan', title:'Sıfır Noktası', boss:'Karartı', body:'pulse',
    startTime:247, challenge:'En az yarı canla bitir', earned:r=>r.health>=.5,
    brief:'Karartı şehirlere giden gücü emiyor. Çekirdeklerini lazerle erit veya içlerinden uç.',
    goal:'Üç çekirdeği lazerle ya da temasla kır', reveal:'Karartı’nın kalkanı çöktü. Salvodan uzaklaş.',
    ending:'Elektrik geri geldi. Üç şehir yeniden birbirine bağlı. Bu kez telsizde yalnızca teşekkürler var.',
    hint:'Salvo boyunca yer değiştir', hue:0xff426e,
    route:[[35,10,0],[84,15,1],[142,19,-4]],
  },
];
export function chapterFor(map){ return chapters.find(c=>c.map===map) || chapters[0]; }
const integer=(v,max)=>Math.min(max,Math.max(0,Math.floor(+v||0)));
export function heroRank(xp) {
  const value=integer(xp,300);
  const level=1+Math.floor(value/100);
  return {level,hp:level>=2?20:0,regen:level>=3?5:0,recharge:level>=4 ? .8 : 1};
}
export function readProgress(raw,hero) {
  const data=raw?.[hero];
  const xp=integer(data?.xp,300);
  return {xp,open:Math.max(1,integer(data?.open,3)),cleared:integer(data?.cleared,7),badges:integer(data?.badges,7),...heroRank(xp)};
}
export function reward(progress,chapter,result) {
  const id=chapters.indexOf(chapter);
  const gain=result.won?100:Math.min(40,(result.kills||0)*10+(result.stage==='boss'?20:0));
  const xp=Math.min(300,progress.xp+gain);
  const open=result.won?Math.max(progress.open,Math.min(3,id+2)):progress.open;
  const cleared=result.won?progress.cleared|(1<<id):progress.cleared;
  const badges=progress.badges | (result.won && chapter.earned(result) ? 1<<id : 0);
  return {xp,open,cleared,badges,...heroRank(xp)};
}
export const perks=['','Başlangıç','+20 azami can','Saniyede +5 enerji','Özel güç bekleme süresi −%20'];
export const campaignKey='yikim.campaign.v1';

// Kamera ve fizik aynı noktaya bakmalı. Arkadaki bir hedefe dönerken
// kamera önce gövdeye eşlik eder, görüş açısı daralınca hedefi ortalar.
export function focusPoint(out,target,pos,forward) {
  const x=target.x-pos.x, y=target.y-pos.y, z=target.z-pos.z;
  const length=Math.hypot(x,y,z);
  if(length<1)return out;
  const alignment=(x*forward.x+y*forward.y+z*forward.z)/length;
  return out.lerp(target,Math.max(0,Math.min(1,(alignment-.91)/.08)));
}
