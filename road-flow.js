// Yolları çizimde kullanılan haritadan al. Düğümleri iki yönde paylaşan
// araçlar aynı kavşağın saatini kullanır. Uzak sürücüler beklemede kalır.
export function roadNetwork(roads) {
  const nodes=new Map(),lanes=[];
  function node([x,z]){
    const key=Math.round(x*2)+','+Math.round(z*2);
    if(!nodes.has(key))nodes.set(key,{x,z,exits:[],offset:Math.abs(Math.round(x*.7+z*.3))%18});
    return nodes.get(key);
  }
  for(const road of roads){
    if(road.c!=='major' || road.w<9 || /tunnel|tünel|köprü/i.test(road.name||''))continue;
    for(let i=1;i<road.pts.length;i++){
      const a=node(road.pts[i-1]),b=node(road.pts[i]);
      const length=Math.hypot(b.x-a.x,b.z-a.z);
      if(length<1)continue;
      for(const side of [1,-1]){
        const from=side===1?a:b,to=side===1?b:a;
        const dx=(to.x-from.x)/length,dz=(to.z-from.z)/length;
        const edge={from,to,length,dx,dz,offset:Math.min(3.4,road.w*.2)};
        from.exits.push(edge);lanes.push(edge);
      }
    }
  }
  for(const lane of lanes){
    const exits=lane.to.exits;
    lane.next=exits.reduce((best,l)=>{
      const dot=l.dx*lane.dx+l.dz*lane.dz;
      return !best||dot>best.dx*lane.dx+best.dz*lane.dz?l:best;
    },null);
    lane.end=lane.next?.to===lane.from;
  }
  return lanes;
}
export function redLight(lane,t) {
  if(lane.to.exits.length<3)return false;
  const phase=(t+lane.to.offset)%18;
  return Math.abs(lane.dx)>.7?phase>8:phase<9 || phase>17;
}
export function roadPosition(lane,d,out) {
  // Çıkmazda virajı iki şerit arasındaki yarım daireyle dön.
  const {length,offset,dx,dz,from}=lane;
  const along=Math.min(d,length);
  const arc=lane.end?Math.max(0,d-length)/offset:0;
  const x=along+Math.sin(arc)*offset,z=Math.cos(arc)*offset;
  out.x=from.x+x*dx-z*dz;out.z=from.z+x*dz+z*dx;
  out.yaw=Math.atan2(-dz,dx)+arc;
  return out;
}
export function driverStep(car,dt,time,player,gap) {
  const lane=car.lane, left=lane.length-car.distance;
  const p=car.point, x=player.x-p.x,z=player.z-p.z;
  const ahead=x*lane.dx+z*lane.dz;
  const blocked=player.y<2.85 && ahead>0 && Math.abs(x*lane.dz-z*lane.dx)<1.95;
  const light=redLight(lane,time) && left>=3.7;
  const free=Math.min(blocked?ahead-4:Infinity,light?left-4:Infinity,gap-6.5);
  const target=Math.min(car.cruise,lane.end && left<9?5:15,Math.sqrt(10*Math.max(0,free)));
  car.speed+=Math.max(-dt*10,Math.min(dt*3.2,target-car.speed));
  car.distance+=Math.max(0,Math.min(car.speed*dt,free));
  const limit=lane.length+(lane.end?Math.PI*lane.offset:0);
  if(car.distance>=limit){
    car.distance-=limit;
    car.lane=lane.next;
  }
  roadPosition(car.lane,car.distance,p);
}
