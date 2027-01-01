// Yüzey düzleminde en yakın çekirdeğin hücresini, yarı düzlemlere kırparak
// üret. Yan yüzlerde sıva altında görünen tuğlanın kesiti ayrı renktedir.
// Aynı köşe listesi işçide dışbükey çarpışma kabuğunu da tanımlar.
const seeds=[[-.365,-.19],[-.12,-.38],[.28,-.235],[.04,.01],[-.285,.274],[.13,.31],[.405,.145]];
export function bisect(points,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],cut=(dx*(a[0]+b[0])+dy*(a[1]+b[1]))/2;
  const zone=([x,y])=>x*dx+y*dy-cut;
  const next=[];
  for(let i=0;i<points.length;i++){
    const p=points[i],q=points[(i+1)%points.length],u=zone(p),v=zone(q);
    if(u<=0)next.push(p);
    if((u<=0)!==(v<=0)){
      const t=u/(u-v);
      next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
    }
  }
  return next;
}
export const cells=seeds.map((a,i)=>{
  let p=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
  for(const b of seeds)if(b!==a)p=bisect(p,a,b);
  let cx=0,cy=0,area=0;
  p.forEach(([x,y],j)=>{
    const [u,v]=p[(j+1)%p.length],w=x*v-y*u;
    cx+=(x+u)*w;cy+=(y+v)*w;area+=w;
  });
  cx/=3*area;cy/=3*area;
  const vertices=p.map(([x,y])=>[(x-cx)*.988,(y-cy)*.988]);
  return {name:'masonry'+i,cx,cy,vertices,area:area/2};
});
export function hull(cell,size){
  const coords=[];
  for(const z of [-.5,.5])for(const [x,y] of cell.vertices)coords.push(x*size.x,y*size.y,z*size.z);
  return new Float32Array(coords);
}
