// Aynı metre ölçeği fizik, zemin işaretleri ve nişan için kullanılır.
export const rangeZone={minX:-80,maxX:80,minZ:-80,maxZ:80,ceiling:80};
export const rangeStart=[0,1,25];
export const rangeCamera={dist:5.9,up:2.45};
export function rangeAim(point,forward){
  point.addScaledVector(forward,5);
  point.y+=.25;
  return point;
}
// İlk hedef yakın dövüş içindir. Birbirine yakın üç hedef zincir ve alan
// hasarı alır. Uzak hedeflerin atış hatları öndekilerle kesişmez.
export const stations=[[0,20],[-10,15],[11,14],[-16,-8],[26,-30]];
export const targetHP=500;
export function trainingMap(){
  return {bounds:rangeZone,terrain:'flat',buildings:[],extension:[],roads:[],props:[],sites:[],blvd:[],trees:[],areas:[],groves:[]};
}

// Ölçümü fizik saatine bağla. Duraklama, düşük çizim hızı ve aynı karedeki
// birden fazla isabet sayaçları değiştirmesin.
export function trainingMeter(){
  const windowHits=[];
  const stats={total:0,second:0,resetAt:-10,previous:null,skills:{},targets:{},last:0,profile:'plain',anchor:false};
  return {
    stats,
    reset(now){
      windowHits.length=0;
      if(stats.total)stats.previous=stats.total;
      stats.skills={};stats.targets={};stats.last=0;
      stats.total=stats.second=0;
      stats.resetAt=now;
    },
    hit(b,amount,now,key='J'){
      stats.skills[key]=(stats.skills[key]||0)+amount;
      stats.targets[b.id]=(stats.targets[b.id]||0)+amount;
      stats.last=b.id;
      stats.total+=amount;
      stats.second+=amount;
      const last=windowHits.at(-1);
      if(last?.time===now)last.amount+=amount;
      else windowHits.push({time:now,amount});
      // Lazer ve seri atışlar tek bir yükselen sayı olarak görünür.
      b.damage=(now-b.hitAt<.19?b.damage:0)+amount;
      b.hitAt=now;
      b.hp-=amount;
      if(b.hp<=0)b.hp+=b.maxHp;
    },
    step(bots,now){
      while(windowHits.length && now-windowHits[0].time>=1)stats.second-=windowHits.shift().amount;
      if(!windowHits.length)stats.second=0;
      for(const b of bots)if(now-b.hitAt>=4)b.hp=b.maxHp;
    }
  };
}
