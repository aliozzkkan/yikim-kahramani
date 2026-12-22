import {bridgeApproaches} from './terrain.js?v=6';

// Plan şehir ve simülasyon verilerinden yalnızca M açıldığında çizilir.
// Sahne ağacını taramaz, uçuş boyunca yeni doku ya da ek kamera gerektirmez.
const titles={istanbul:'İstanbul',manhattan:'Manhattan',hollywood:'Hollywood'};
const $=id=>document.getElementById(id);
const distance=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(1).replace('.',',')+' km';
const num=i=>String(i+1).padStart(2,'0');

export function setupCityMap(map,city,blocks,piers,player,online,toggle) {
  const dialog=$('cityMap'), plan=$('cityPlan'), ctx=plan.getContext('2d',{alpha:false});
  const dest=$('destination'), arrow=dest.querySelector('i'), target=dest.querySelector('span');
  target.lang=map==='istanbul'?'tr':'en';
  const places=[];
  const ramps=bridgeApproaches(city).map(pts=>pts.map(([x,,z])=>[x,z]));
  const add=(name,x,z)=>places.push({name,x,z});
  if(map==='istanbul'){
    const {a,b}=city.bridge;
    add('Boğaziçi Köprüsü',(a[0]+b[0])/2,(a[1]+b[1])/2);
    for(const p of piers)add(p.name+' İskelesi',p.x,p.z);
  }else if(map==='manhattan'){
    add('Times Square',-399,-285);
    add('Bryant Park',-28,42);
  }else add('Hollywood Bulvarı',0,0);
  for (const {cx,cz,spec:b} of blocks) if(b.lm && b.lm!=='bridge' && b.name)add(b.name,cx,cz);

  const {minX,minZ,maxX,maxZ}=city.bounds;
  const midX=(minX+maxX)*.5,midZ=(minZ+maxZ)*.5;
  const dist=p=>Math.hypot(player.pos.x-p.x,player.pos.z-p.z);
  let goal=null, hover=-1, scale=1, width=0, height=0, pins=[];
  // Noktaların altında kalacak mahalle ve ulaşım katmanını sakla.
  const sheet=document.createElement('canvas');
  const u=x=>width*.5+(x-midX)*scale,v=z=>height*.5+(z-midZ)*scale;
  function drawPlan(){
    const {width:w,height:h}=plan.getBoundingClientRect();
    if(!w||!h)return;
    width=w;height=h;
    const ratio=Math.min(2,Math.max(1.5,window.devicePixelRatio));
    plan.width=sheet.width=Math.round(w*ratio);
    plan.height=sheet.height=Math.round(h*ratio);
    scale=Math.min((w-35)/(maxX-minX),(h-35)/(maxZ-minZ));
    const g=sheet.getContext('2d',{alpha:false});
    g.setTransform(ratio,0,0,ratio,0,0);
    g.fillStyle='#101923';g.fillRect(0,0,w,h);
    g.save();g.translate(u(0),v(0));g.scale(scale,scale);
    const water=city.water;
    if(water){
      const {x0,z0,cell}=water;
      g.fillStyle='#124660';
      water.rows.forEach((row,j)=>{
        for(let k=0;k<row.length;k+=2)g.fillRect(x0+row[k]*cell,z0+j*cell,row[k+1]*cell,cell+1/scale);
      });
    }
    const path=pts=>{g.beginPath();for(const [x,z] of pts)g.lineTo(x,z);};
    for(const a of city.areas)if(a.k==='grass'){
      path(a.pts);g.fillStyle='#254a42';g.fill();
    }
    const line=(pts,size,c)=>{path(pts);g.strokeStyle=c;g.lineWidth=size;g.stroke();};
    g.lineCap=g.lineJoin='round';
    for(const r of city.roads){
      if(r.name?.includes('Tunnel'))continue;
      line(r.pts,Math.max(4,r.w*.8),r.w>=15?'#8f9fad':'#496071');
    }
    for(const b of blocks){
      const {x0,z0,nx,nz,ny,lm}=b.spec;
      if(lm==='bridge')continue;
      g.fillStyle=b.touched?'#fa644b':lm?'#e99855':ny>12?'#637887':ny>5?'#465a6a':'#324553';
      g.fillRect(x0,z0,nx*4,nz*4);
    }
    if(city.bridge){
      const road=[...ramps[0].slice().reverse(),...ramps[1]];
      line(road,city.bridge.width+11,'#091c2e');line(road,city.bridge.width,'#d4dee6');
    }
    g.strokeStyle='#7998b327';g.lineWidth=.6/scale;
    for(let i=-5000;i<=5000;i+=500){
      line([[i,-5000],[i,5000]],.6/scale,'#a6d8ff1a');
      line([[-5000,i],[5000,i]],.6/scale,'#a6d8ff1a');
    }
    g.restore();
    // Manhattan'ın oyun ekseni kuzeyden 29 derece dönüktür.
    g.save();g.translate(w-27,30);g.rotate((city.rot||0)*Math.PI/180);
    g.fillStyle='#d4e4ec';
    g.beginPath();g.moveTo(0,-9);g.lineTo(5,7);g.lineTo(0,4);g.lineTo(-5,7);g.fill();
    g.font='700 11px Inter';g.textAlign='center';g.fillText('K',0,-12);
    g.restore();
    g.fillStyle='#bdcbd9';g.font='600 10px Inter';
    g.fillText('500 m',14,h-20);g.fillRect(14,h-15,500*scale,2);
    g.textAlign='right';g.fillText('© OpenStreetMap',w-14,h-13);
    // Komşu girişler küçük ekranlarda da ayrı ayrı seçilebilsin.
    pins=[];
    for(const p of places){
      const x=u(p.x),y=v(p.z);
      let px=x,py=y;
      for(let i=0;i<110;i++){
        if(pins.every(q=>(px-q.x)**2+(py-q.y)**2>=26**2)
          && (px-u(player.pos.x))**2+(py-v(player.pos.z))**2>26**2)break;
        px=Math.max(14,Math.min(w-14,x+Math.cos(i*2.4)*(21+i*.65)));
        py=Math.max(14,Math.min(h-14,y+Math.sin(i*2.4)*(21+i*.65)));
      }
      if(px!==x||py!==y){
        line([[x,y],[px,py]],1.15,'#f4c688');
        g.fillStyle='#ffe4b6';g.fillRect(x-2,y-2,4,4);
      }
      pins.push({x:px,y:py});
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);drawPins();
  }
  function drawPins(){
    ctx.drawImage(sheet,0,0,width,height);
    const x=Math.max(12,Math.min(width-12,u(player.pos.x)));
    const y=Math.max(12,Math.min(height-12,v(player.pos.z)));
    const dot=(px,py,r,fill,stroke)=>{
      ctx.beginPath();ctx.arc(px,py,r,0,2*Math.PI);
      ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=stroke;ctx.stroke();
    };
    if(goal){
      const tx=u(goal.x),ty=v(goal.z);
      ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);
      ctx.lineWidth=1.8;ctx.strokeStyle='#63f9dc';ctx.stroke();ctx.setLineDash([]);
      dot(tx,ty,5,'#7dffe4','#121e2a');
    }
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 14px Barlow';
    pins.forEach(({x:px,y:py},i)=>{
      const hot=hover===i||goal===places[i];
      dot(px,py,hot?12:10.5,hot?'#ff892f':'#151e29','#ff9a4a');
      ctx.fillStyle=hot?'#0c121c':'#ffdab2';ctx.fillText(num(i),px,py+.4);
    });
    ctx.save();ctx.translate(x,y);ctx.rotate(-player.yaw);
    dot(0,0,10,'#0b1827bd','#8eeeff55');
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,8);ctx.lineTo(0,5);ctx.lineTo(-8,8);ctx.closePath();
    ctx.fillStyle='#7bedff';ctx.fill();ctx.strokeStyle='#0b1728';ctx.stroke();ctx.restore();
  }
  let padActive=false;
  function choose(p){goal=p;dest.hidden=!goal;toggle(padActive);}
  $('cityTitle').textContent=titles[map];
  $('onlineMap').hidden=!online;
  const list=$('cityStops');
  places.forEach((p,i)=>{
    const button=document.createElement('button');
    button.dataset.place=i;
    button.innerHTML='<b></b><span></span><small></small>';
    button.firstChild.textContent=num(i);button.children[1].textContent=p.name;
    button.onclick=()=>choose(p);
    button.onpointerenter=button.onfocus=()=>highlight(i);
    button.onpointerleave=button.onblur=()=>highlight(-1);
    list.appendChild(button);
  });
  function highlight(i){
    if(i===hover)return;
    if(hover>=0)list.children[hover].classList.remove('lit');
    hover=i;if(i>=0)list.children[i].classList.add('lit');
    if(dialog.open && pins.length)drawPins();
  }
  function find(e){
    const b=plan.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    const i=pins.findIndex(p=>(x-p.x)**2+(y-p.y)**2<13**2);
    return {i,x:midX+(x-width*.5)/scale,z:midZ+(y-height*.5)/scale};
  }
  plan.onpointermove=e=>highlight(find(e).i);
  plan.onpointerleave=()=>highlight(-1);
  plan.onclick=e=>{
    const {x,z,i}=find(e);
    if(i>=0)choose(places[i]);
    else choose({x,z,name:'İşaret'});
  };
  $('mapRemove').onclick=()=>choose(null);
  $('mapClose').onclick=$('mapOpen').onclick=()=>toggle();
  dialog.oncancel=e=>{e.preventDefault();toggle();};
  dialog.onclick=e=>{if(e.target===dialog)toggle();};
  addEventListener('resize',()=>{if(dialog.open)drawPlan();});
  function open(pad=false){
    padActive=pad;
    $('mapRemove').hidden=!goal;
    places.forEach((p,i)=>{list.children[i].lastChild.textContent=distance(dist(p));});
    dialog.showModal();list.scrollTop=0;
    drawPlan();
    if(pad)list.firstChild.focus();
  }
  function padMove(by,accept){
    padActive=true;
    const items=[...list.children];
    if(!$('mapRemove').hidden)items.push($('mapRemove'));
    const at=items.indexOf(document.activeElement);
    if(accept && at>=0)items[at].click();
    else if(by)items[(at+by+items.length)%items.length].focus();
  }
  let last=-1;
  function update(){
    if(!goal||dialog.open)return;
    const d=Math.round(dist(goal));
    if(d<23){goal=null;dest.hidden=true;return;}
    const angle=Math.atan2(goal.x-player.pos.x,player.pos.z-goal.z)+player.yaw;
    arrow.style.transform=`rotate(${angle}rad)`;
    if(last!==d||target.dataset.name!==goal.name){
      target.dataset.name=goal.name;target.textContent=goal.name+'  ·  '+distance(d);last=d;
    }
  }
  return {open,update,padMove};
}
