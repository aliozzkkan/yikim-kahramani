import {plazaPoint,plazaYaw,origin,akmZ,squareBoxes} from './taksim-layout.js?v=182';
import {bridgeApproaches} from './terrain.js?v=182';
import {zones,areaLabel,contains} from './flight-zone.js?v=182';
import {paintSite} from './recreation.js?v=166';

// Plan şehir ve simülasyon verilerinden yalnızca M açıldığında çizilir.
// Sahne ağacını taramaz, uçuş boyunca yeni doku ya da ek kamera gerektirmez.
const titles={istanbul:'İstanbul',manhattan:'Manhattan',hollywood:'Hollywood'};
const $=id=>document.getElementById(id);
const distance=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(1).replace('.',',')+' km';
const num=i=>String(i+1).padStart(2,'0');

export function setupCityMap(map,city,blocks,piers,player,online,toggle) {
  const dialog=$('cityMap'), plan=$('cityPlan'), ctx=plan.getContext('2d',{alpha:false});
  const dest=$('destination'), arrow=dest.querySelector('i'), target=dest.querySelector('span');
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
  }else if(city.lab){
    add('Sahil Han · Giriş',0,9.5);
    add('Sağ köşe',11,9);
    add('Gözlem noktası',...city.spawns[0]);
  }else if(city.istiklal){
    add('Cumhuriyet Anıtı',...plazaPoint(0,6));
    add('AKM · Ana giriş',...plazaPoint(0,akmZ+1.5));
    add('Taksim Camii · Maksem',...plazaPoint(-17,51));
    add('Gezi Parkı · Merdivenler',...plazaPoint(-50,-168));
    add('T2 · Taksim',-14.6,-671.35);
    add('Taksim Metro',...plazaPoint(-29,-114));
    add('Mis Sokağı',-16,-394);
    add('T2 · Hüseyin Ağa Camii',-5.5,-271.41);
    add('Yeşilçam Sokağı',-11,-207);
    add('Atlas Pasajı',6,-134);
    add('Halep Pasajı',-10,-137);
    add('Mephisto',5,-155);
    add('Balo Sokağı',-13,-93);
    add('Turnacıbaşı Sokağı',22,-93);
    add('Galatasaray Meydanı',4,33);
    add('T2 · Galatasaray Lisesi',1.12,19);
    add('Çiçek Pasajı',-7,-26.6);
    add('Sahne Sokağı',-17,-12.5);
    add('Tokatlıyan Oteli',-12,-64);
    add('Yeni Çarşı Caddesi',22,51);
    add('Hamalbaşı Caddesi',-20,53);
  }else if(city.neighborhood){
    add('Kül Meydanı',0,0);
    for(const b of city.buildings.slice(16,20))add(b.name,b.x0+b.nx*2,b.z0+b.nz*2);
    for(const {name,x,z} of city.areas)add(name,x,z);
  }else add('Hollywood Bulvarı',0,0);
  for (const {cx,cz,spec:b} of blocks) if(b.lm && b.lm!=='bridge' && b.name)add(b.name,cx,cz);

  places.push(...city.sites);
  const zone=city.neighborhood?city.bounds:zones[map],{minX,minZ,maxX,maxZ}=zone;
  $('cityScale').textContent=city.neighborhood?
    Math.round(city.area??(maxX-minX)*(maxZ-minZ)).toLocaleString('tr-TR')+' m²  /  '+zone.ceiling+' m tavan':'Uçuş alanı  ·  '+areaLabel(zone)+'  /  '+zone.ceiling+' m tavan';
  const midX=(minX+maxX)*.5,midZ=(minZ+maxZ)*.5;
  const dist=p=>Math.hypot(player.pos.x-p.x,player.pos.z-p.z);
  let goal=null, hover=-1, scale=1, width=0, height=0, pins=[];
  // Noktaların altında kalacak mahalle ve ulaşım katmanını sakla.
  const sheet=document.createElement('canvas');
  let zoom=1, cx=midX, cz=midZ;
  const u=x=>width*.5+(x-cx)*scale,v=z=>height*.5+(z-cz)*scale;
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  function limitView(){
    const dx=Math.max(0,(maxX-minX-(width-55)/scale)*.5);
    const dz=Math.max(0,(maxZ-minZ-(height-55)/scale)*.5);
    cx=clamp(cx,midX-dx,midX+dx);
    cz=clamp(cz,midZ-dz,midZ+dz);
  }
  function boundary(g,screen){
    g.beginPath();
    if(zone.outline){
      for(const [x,z] of zone.outline)g.lineTo(screen?u(x):x,screen?v(z):z);
      g.closePath();
    }else g.rect(screen?u(minX):minX,screen?v(minZ):minZ,
      (maxX-minX)*(screen?scale:1),(maxZ-minZ)*(screen?scale:1));
  }
  function drawPlan(){
    const {width:w,height:h}=plan.getBoundingClientRect();
    if(!w||!h)return;
    width=w;height=h;
    const ratio=Math.min(2,Math.max(1.5,window.devicePixelRatio));
    plan.width=sheet.width=Math.round(w*ratio);
    plan.height=sheet.height=Math.round(h*ratio);
    scale=zoom*Math.min((w-55)/(maxX-minX),(h-55)/(maxZ-minZ));
    limitView();
    $('zoomOut').disabled=zoom===1;
    $('zoomIn').disabled=zoom===5;
    plan.classList.toggle('magnified',zoom>1);
    const g=sheet.getContext('2d',{alpha:false});
    g.setTransform(ratio,0,0,ratio,0,0);
    g.fillStyle='#090f18';g.fillRect(0,0,w,h);
    g.strokeStyle='#17202b';g.lineWidth=1;
    g.beginPath();
    for(let k=-h;k<w;k+=12){g.moveTo(k,h);g.lineTo(k+h,0);}
    g.stroke();
    g.save();g.translate(u(0),v(0));g.scale(scale,scale);
    const dx=maxX-minX,dz=maxZ-minZ;
    boundary(g,false);g.clip();
    g.fillStyle='#131f2b';g.fillRect(minX,minZ,dx,dz);
    if(map==='hollywood'&&!city.neighborhood){
      g.fillStyle='#274339';g.fillRect(minX,minZ,dx,city.bounds.minZ-minZ);
      g.lineWidth=1/scale;g.strokeStyle='#496555';
      for(let i=0;i<8;i++){
        g.beginPath();
        for(let x=minX;x<=maxX;x+=10)g.lineTo(x,minZ+30+i*48+26*Math.cos(x*.007)+17*Math.sin(x*.016+i*.5));
        g.stroke();
      }
    }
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
    for (const {type,w,d,x,z} of city.sites)if(w){
      g.save();g.translate(x-w/2,z-d/2);paintSite(g,type,w,d);g.restore();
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
    if(city.istiklal){
      g.save();g.translate(...origin);g.rotate(-plazaYaw);
      g.fillStyle='#544337';g.fillRect(-64,akmZ,113,-akmZ+48);
      for(const [x,y,z,w,h,d,a=0] of squareBoxes){
        g.save();g.translate(x,z);g.rotate(-a);
        g.fillStyle=z===-168?'#40815a':z<akmZ?'#b56345':'#455a67';g.fillRect(-w/2,-d/2,w,d);g.restore();
      }
      for(const [r,col] of [[23,'#668652'],[12,'#d5946c'],[4,'#724134']]){
        g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fillStyle=col;g.fill();
      }
      g.restore();
      for(const track of city.rails)line(track,.85,'#ef9f73');
      line([[-31,-26.6],[-7,-26.6]],2.6,'#cda367');
      g.fillStyle='#284337';g.fillRect(12,12,26,33);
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
    const left=u(minX),top=v(minZ),bw=dx*scale,bh=dz*scale;
    g.lineWidth=1.6;g.strokeStyle='#57d8ca';
    g.setLineDash([7,4]);boundary(g,true);g.stroke();g.setLineDash([]);
    g.strokeStyle='#c8fff3';g.lineWidth=2.4;
    if(!zone.outline)for(const sx of [0,1])for(const sy of [0,1]){
      const x=left+bw*sx,y=top+bh*sy;
      g.beginPath();g.moveTo(x+(sx?-11:11),y);g.lineTo(x,y);g.lineTo(x,y+(sy?-11:11));g.stroke();
    }
    // Manhattan'ın oyun ekseni kuzeyden 29 derece dönüktür.
    g.save();g.translate(w-27,30);g.rotate((city.rot||0)*Math.PI/180);
    g.fillStyle='#d4e4ec';
    g.beginPath();g.moveTo(0,-9);g.lineTo(5,7);g.lineTo(0,4);g.lineTo(-5,7);g.fill();
    g.font='700 11px Inter';g.textAlign='center';g.fillText('K',0,-12);
    g.restore();
    g.fillStyle='#bdcbd9';g.font='600 10px Inter';
    const metres=[1000,500,250,100,50,25].find(m=>m*scale<Math.min(w*.27,110))||10;
    g.fillText(distance(metres),14,h-13);g.fillRect(14,h-10,metres*scale,2);
    g.textAlign='right';g.fillText('© OpenStreetMap',w-14,h-13);
    // Komşu girişler küçük ekranlarda da ayrı ayrı seçilebilsin.
    pins=[];
    for(const p of places){
      const x=u(p.x),y=v(p.z);
      if(x<0||y<0||x>w||y>h){pins.push({x:-100,y:-100});continue;}
      let px=x,py=y;
      for(let i=0;i<110;i++){
        if((px>=60||py>=178) && px>11 && py>11 && px<w-11 && py<h-11
          && pins.every(q=>(px-q.x)**2+(py-q.y)**2>=26**2)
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
    if(city.neighborhood&&match){
      ctx.save();
      boundary(ctx,true);ctx.clip();
      if(city.istiklal){
        const t=city.tramAt(match.game.elapsed);
        ctx.save();ctx.translate(u(t.x),v(t.z));ctx.rotate(-t.yaw);
        ctx.fillStyle='#bd291e';ctx.strokeStyle='#ffe2b0';ctx.lineWidth=1.4;
        ctx.fillRect(-3,-7,6,14);ctx.strokeRect(-3,-7,6,14);ctx.restore();
      }
      if(match.game.phase){
        ctx.beginPath();ctx.arc(u(match.game.ringX??0),v(match.game.ringZ??0),scale*match.game.radius,0,Math.PI*2);
        ctx.lineWidth=2;ctx.strokeStyle='#58e3ee';ctx.stroke();
        ctx.rect(0,0,width,height);ctx.fillStyle='#dd462e52';ctx.fill('evenodd');
      }
      for(const b of match.bots)if(b.hp>0)dot(u(b.pos[0]),v(b.pos[2]),4,'#ff634b','#190b0b');
      ctx.restore();
    }
    if(goal){
      const tx=u(goal.x),ty=v(goal.z);
      ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);
      ctx.lineWidth=1.8;ctx.strokeStyle='#63f9dc';ctx.stroke();ctx.setLineDash([]);
      dot(tx,ty,5,'#7dffe4','#121e2a');
    }
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 14px Barlow';
    pins.forEach(({x:px,y:py},i)=>{
      if(px<0)return;
      const hot=hover===i||goal===places[i];
      dot(px,py,hot?12:10.5,hot?'#ff892f':'#151e29','#ff9a4a');
      ctx.fillStyle=hot?'#0c121c':'#ffdab2';ctx.fillText(num(i),px,py+.4);
    });
    if(hover>=0 && pins[hover]?.x>0){
      const pin=pins[hover],name=places[hover].name;
      ctx.font='600 12px Inter';const tw=ctx.measureText(name).width+18;
      const tx=clamp(pin.x,tw/2+3,width-tw/2-3),ty=pin.y>47?pin.y-30:pin.y+30;
      ctx.fillStyle='#090e19f5';ctx.fillRect(tx-tw/2,ty-12,tw,24);
      ctx.fillStyle='#fff2e1';ctx.fillText(name,tx,ty);
    }
    ctx.save();ctx.translate(x,y);ctx.rotate(-player.yaw);
    dot(0,0,10,'#0b1827bd','#8eeeff55');
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,8);ctx.lineTo(0,5);ctx.lineTo(-8,8);ctx.closePath();
    ctx.fillStyle='#7bedff';ctx.fill();ctx.strokeStyle='#0b1728';ctx.stroke();ctx.restore();
  }
  let padActive=false;
  function choose(p){
    goal=p;dest.hidden=!goal;toggle(padActive);
    update();
  }
  $('cityTitle').textContent=city.neighborhood?(city.name??'Kül Meydanı'):titles[map];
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
    return {i,x:cx+(x-width*.5)/scale,z:cz+(y-height*.5)/scale};
  }
  let paint=0;
  function schedule(){
    if(!paint)paint=requestAnimationFrame(()=>{paint=0;if(dialog.open)drawPlan();});
  }
  function magnify(k,x=cx,z=cz){
    const next=clamp(zoom*k,1,5);
    cx=x+(cx-x)*zoom/next;cz=z+(cz-z)*zoom/next;
    zoom=next;schedule();
  }
  $('zoomIn').onclick=()=>magnify(1.5);
  $('zoomOut').onclick=()=>magnify(1/1.5);
  $('planReset').onclick=()=>{zoom=1;cx=midX;cz=midZ;schedule();};
  $('planLocate').onclick=()=>{zoom=Math.max(zoom,2.5);cx=player.pos.x;cz=player.pos.z;schedule();};
  plan.onwheel=e=>{
    e.preventDefault();
    const {x,z}=find(e);magnify(Math.exp(-e.deltaY*.002),x,z);
  };
  // Sürükleme veya iki parmakla ölçekleme bitince işaret bırakma.
  const pointers=new Map();
  let drag=false,noticeTimer;
  function gap(){
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  plan.onpointerdown=e=>{
    if(e.button!==0)return;
    if(!pointers.size)drag=false;else drag=true;
    plan.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY});
  };
  plan.onpointermove=e=>{
    const p=pointers.get(e.pointerId);
    if(!p){highlight(find(e).i);return;}
    const pinch=pointers.size===2,old=pinch?gap():0;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(Math.hypot(e.clientX-p.ox,e.clientY-p.oy)>6)drag=true;
    p.x=e.clientX;p.y=e.clientY;
    if(!drag)return;
    highlight(-1);
    if(pinch && old>1){
      const [a,b]=pointers.values();
      const at=find({clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2});
      magnify(gap()/old,at.x,at.z);
    }else if(zoom>1){cx-=dx/scale;cz-=dy/scale;schedule();}
  };
  plan.onpointerleave=()=>highlight(-1);
  plan.onpointercancel=plan.onlostpointercapture=e=>pointers.delete(e.pointerId);
  plan.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||drag)return;
    const {x,z,i}=find(e);
    if(i>=0)choose(places[i]);
    else if(contains(zone,x,z))choose({x,z,name:'İşaret'});
    else {
      const note=$('planNotice');
      note.hidden=false;note.textContent='Uçuş sınırının içinde bir nokta seç';
      clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{note.hidden=true;},1900);
    }
  };
  $('mapRemove').onclick=()=>choose(null);
  $('mapClose').onclick=$('mapOpen').onclick=()=>toggle();
  dialog.oncancel=e=>{e.preventDefault();toggle();};
  dialog.onclick=e=>{if(e.target===dialog)toggle();};
  addEventListener('resize',()=>{if(dialog.open)drawPlan();});
  function open(pad=false){
    padActive=pad;zoom=city.istiklal?2.4:1;
    cx=city.istiklal?player.pos.x:midX;cz=city.istiklal?player.pos.z:midZ;pointers.clear();$('planNotice').hidden=true;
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
  let match;
  function update(st){
    match=st;
    if(!goal||dialog.open)return;
    const d=Math.round(dist(goal));
    if(d<(city.neighborhood?3:23)){goal=null;dest.hidden=true;return;}
    const angle=Math.atan2(goal.x-player.pos.x,player.pos.z-goal.z)+player.yaw;
    arrow.style.transform=`rotate(${angle}rad)`;
    if(last!==d||target.dataset.name!==goal.name){
      target.lang=city.neighborhood||map==='istanbul'||goal.type||goal.name==='İşaret'?'tr':'en';
      target.dataset.name=goal.name;target.textContent=goal.name+'  ·  '+distance(d);last=d;
    }
  }
  return {open,update,padMove};
}
