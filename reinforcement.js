// Local metres in the section plane. The values are effective gameplay
// parameters. One record represents one exposed length, not an entire bar.
export function cage(w,kind){
  const bars=[];
  function layer(vertical,n,z,r,cover){
    const span=(vertical?w.width:w.height)-2*cover;
    for(let i=0;i<n;i++)bars.push({vertical,k:span*(i/(n-1)-.5),z,r,gaps:[]});
  }
  if(kind==='slab'){
    layer(true,12,.044,.011,.08);
    layer(false,12,.016,.011,.08);
    layer(false,10,-.055,.012,.08);
  }else{
    const z=w.depth*.5-.052;
    for(const face of [z,-z])layer(kind==='col',kind==='col'?4:3,face,.016,.059);
    const span=kind==='col'?w.height:w.width;
    layer(kind!=='col',Math.round(span/.207),z+.021,.008,.073);
  }
  w.bars=bars;
}

// Intersect actual broken polygon edges with the reinforcement grid. Two
// holes on the same rod stay independent until their cut intervals touch.
export function expose(w,cells,x,y){
  for(const b of w.bars){
    const a=b.vertical?0:1,u=1-a;
    for(const c of cells){
      if(Math.abs(c.p[a]-b.k)>.28)continue;
      let lo=Infinity,hi=-Infinity;
      for(const {a:p,b:q} of c.edges)if((p[a]>b.k)!==(q[a]>b.k)){
        const t=p[u]+(q[u]-p[u])*(b.k-p[a])/(q[a]-p[a]);
        lo=Math.min(t,lo);hi=Math.max(t,hi);
      }
      if(hi-lo<.0001)continue;
      const v=b.vertical?y:x;
      let g={lo,hi,temp:.43,neck:0,broken:false,age:0,spot:Math.max(lo,Math.min(v,hi))};
      for(let j=b.gaps.length-1;j>=0;j--){
        const old=b.gaps[j];
        if(old.hi<g.lo-.001||old.lo>g.hi+.001)continue;
        if(old.broken||!g.broken&&old.temp>=g.temp){g.spot=old.spot;g.age=old.age;}
        g.temp=Math.max(g.temp,old.temp);g.neck=Math.max(g.neck,old.neck);
        g.broken||=old.broken;
        g.lo=Math.min(g.lo,old.lo);g.hi=Math.max(g.hi,old.hi);
        b.gaps.splice(j,1);
      }
      b.gaps.push(g);
    }
  }
}
export function heatBars(w,x,y,dt,power){
  if(!w.bars)return;
  for(const b of w.bars){
    const offset=Math.abs((b.vertical?x:y)-b.k);
    const v=b.vertical?y:x;
    for(const g of b.gaps){
      const dist=Math.hypot(offset,Math.max(g.lo-v,0,v-g.hi));
      const focus=Math.max(0,1-dist/(power>1?.32:.115));
      if(!focus||g.broken)continue;
      g.spot=Math.min(g.hi,Math.max(g.lo,v));
      g.temp=Math.min(1.2,g.temp+dt*power*focus*5.2*(.016/b.r));
      g.neck+=dt*power*focus*Math.max(0,g.temp-.52)*6;
    }
  }
}
export function advanceSteel(w,dt,stress,tear){
  let count=0,active=false;
  for(const b of w.bars)for(const g of b.gaps){
    g.age+=dt;
    g.temp*=Math.exp(-dt*(g.broken?.66:.51));
    if(!g.broken){
      // Transfer the hanging weight to the remaining section. Yielding
      // accelerates as steel heats up and the cross section contracts.
      const hanging=w.failure&&g.hi>=w.failure.at-.19&&g.lo<=w.failure.at+.19&&b.vertical===w.failure.vertical;
      const load=hanging?1.7+Math.min(1,stress):g.loose?1.4:.14*Math.min(1,stress);
      const yieldStrength=Math.max(.08,1-.89*g.temp*g.temp)*(1-.74*g.neck);
      g.neck+=dt*1.95*Math.max(0,load-yieldStrength)*(.016/b.r);
      if(g.neck>=1){
        g.broken=true;g.age=0;g.neck=1;tear(b,g);
      }else if(hanging)count++;
    }
    active||=g.temp>.015||g.age<.45||!!g.loose&&!g.broken;
  }
  return {count,active};
}

// Decaying spatial heat with a narrow molten tip. A fast sweep over cold
// concrete won't open a channel. Cutting along a hot lip needs less heat.
export function dose(e,x,y,now,dt,flux){
  const grid=e.spots??=new Map();
  const i=Math.round(x*8),j=Math.round(y*8),key=i*1024+j;
  let t=0;
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const s=grid.get(key+dx*1024+dy);
    if(s)t=Math.max(t,s.t*Math.exp(-1.37*(now-s.at)-40*((s.x-x)**2+(s.y-y)**2)));
  }
  const prev=e.hotTip;
  if(prev&&now-prev.at<.105&&Math.hypot(prev.x-x,prev.y-y)<.29&&prev.t>=1)t=Math.max(t,.99);
  const rate=e.type==='col'?2.94:e.type==='beam'?3.68:6.3;
  t=Math.min(1.24,t+dt*flux*rate);
  if(grid.size>=160&&!grid.has(key))grid.delete(grid.keys().next().value);
  e.hotTip={t,x,y,at:now};grid.set(key,e.hotTip);
  return t;
}

export function beamCapacity(w,groups){
  let capacity=0;
  for(const group of groups){
    const sides=group.reduce((r,c)=>r|c.sides,0);
    if((sides&3)!==3)continue;
    const areas=new Float64Array(w.nx);
    for(const c of group)areas[c.i%w.nx]+=c.area;
    capacity+=Math.min(...areas)/(w.dx*w.height);
  }
  return Math.min(1,capacity);
}

// Transfer the exposed end only if its root is still embedded in this
// specific fragment. Emit in fragment coordinates so it rotates with it.
export function tornEnds(w,group,u,v){
  const data=[];
  for(const b of w.bars)for(const g of b.gaps){
    if(g.hi-g.lo<.04)continue;
    for(const sign of [-1,1]){
      const root=sign<0?g.lo:g.hi;
      const t=root+sign*.014;
      const x=b.vertical?b.k:t,y=b.vertical?t:b.k;
      if(!group.some(c=>Math.abs(x-c.p[0])<.23&&Math.abs(y-c.p[1])<.23&&
        c.edges.every(({a,b})=>(x-a[0])*(b[1]-a[1])<=(y-a[1])*(b[0]-a[0])+1e-7)))continue;
      const along=b.vertical?v:u;
      const a=root-along+sign*.019;
      const tip=root-along-sign*Math.min(.14,(g.hi-g.lo)*.43);
      data.push(+b.vertical,b.k-(b.vertical?u:v),b.z,Math.min(a,tip),Math.max(a,tip),
        b.r,g.temp,.66,sign<0?2:3,1,tip);
    }
  }
  return new Float32Array(data);
}
