const scenes=[
  ['01-galatasaray','Galatasaray Meydanı','SABAH  ·  AÇIK MEYDAN',37,
    'Lise kapısıyla kültür merkezinin arasındaki açıklık ana dövüş alanı. Tramvayın çift hatta ayrıldığı yerde cadde kıvrılıyor. Köşeyi dönen oyuncu görüşten çıkabiliyor.'],
  ['02-cicek','Çiçek Pasajı','YAĞMUR SONRASI  ·  GECE',40,
    'Islak taşlar pasajın ışıklarını yansıtıyor. Sahne Sokağı’na giren oyuncu tramvay hattındaki uzun görüş çizgisinden çıkıp yakın dövüşe geçebiliyor.'],
  ['03-antuan','Sent Antuan','ÖĞLEDEN SONRA  ·  AVLU',28,
    'Giriş kemeri caddeyle geride kalan avluyu birbirine bağlıyor. Açık alandan basamaklara geçerken görüş daralıyor. Yapının cephesi yön bulmayı kolaylaştırıyor.'],
  ['04-narmanli','Narmanlı Han','GÜN BATIMI  ·  ÇATI HATTI',15,
    'Alçak han cephesi, bitişiğindeki yüksek apartmanlar ve avlu girişi aynı kadrajda. Çatıda hareket eden oyuncu ile raylarda ilerleyen rakip birbirini görebiliyor.'],
  ['05-tunel','Tünel Meydanı','KIŞ SABAHI  ·  SON DURAK',6,
    'Metrohan önündeki dar dönüş ve son durak alanı. Galip Dede Caddesi yönünden yaklaşırken son anda açılan meydan, kısa menzilli bir final için uygun.']
];
const byId=id=>document.getElementById(id);
const status=byId('planStatus'),nav=byId('thumbs');
let index=0,view,data,overhead=false,wide=false,angle=0;
function renderMap(){
  if(!data||!view)return;
  const origin=data.geo,slot=scenes[index][3]*2,[x,z]=data.tracks[0].slice(slot,slot+2);
  const lat=(origin.lat0-z/origin.mLat).toFixed(5),lon=(origin.lon0+x/origin.mLon).toFixed(5);
  byId('coord').textContent=lat+'° K   '+lon+'° D';
  byId('coord').href='https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=19/'+lat+'/'+lon;
  byId('mode').textContent=overhead?'3B maket':'Üstten bak';
  byId('route').textContent=wide?'Yakına dön':'Tüm hat kesiti';
  view({x,z,wide,overhead,angle,slot:slot/2,travel});
}
const ride=byId('ride');
let travel=null,then=0,frame=0;
function stopRide(){
  travel=null;
  cancelAnimationFrame(frame);
  ride.textContent='T2 · Tramvayı izle';
  ride.setAttribute('aria-pressed','false');
}
function tick(now){
  if(travel===null)return;
  if(now-then>=32){
    travel+=Math.min(100,now-then)*.006;
    then=now;
    if(!view({x:0,z:0,wide,overhead,angle,slot:scenes[index][3],travel})){
      stopRide();renderMap();return;
    }
  }
  frame=requestAnimationFrame(tick);
}
ride.onclick=()=>{
  if(travel!==null){stopRide();renderMap();return;}
  wide=false;travel=0;then=performance.now();
  ride.textContent='Turu bitir';
  ride.setAttribute('aria-pressed','true');
  renderMap();frame=requestAnimationFrame(tick);
};
function select(i){
  stopRide();
  index=(i+scenes.length)%scenes.length;
  const [file,name,light,,story]=scenes[index];
  byId('title').textContent=name;
  byId('light').textContent=light;
  byId('number').textContent=file.slice(0,2);
  byId('story').textContent=story;
  byId('photo').href=file+'.png';
  byId('mainImage').src=file+'.webp';
  byId('mainImage').alt=name+' • '+light;
  for(const [j,b] of Array.from(nav.children).entries())b.setAttribute('aria-current',String(j===index));
  history.replaceState(null,'','#'+file);
  angle=0;
  renderMap();
}
scenes.forEach(([file,name],i)=>{
  const button=document.createElement('button');
  button.setAttribute('aria-label',name);
  button.innerHTML='<img alt="" src="'+file+'.webp"><b>'+file.slice(0,2)+'</b><span>'+name+'</span>';
  button.onclick=()=>select(i);
  nav.append(button);
});
byId('back').onclick=()=>select(index-1);
byId('next').onclick=()=>select(index+1);
addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')select(index+(e.key==='ArrowRight'?1:-1));
});
byId('mode').onclick=()=>{overhead=!overhead;renderMap();};
byId('route').onclick=()=>{stopRide();wide=!wide;angle=0;renderMap();};
select(Math.max(0,scenes.findIndex(a=>'#'+a[0]===location.hash)));
let drag=null,queued=false;
const canvas=byId('district');
canvas.onpointerdown=e=>{
  if(e.button!==0||overhead)return;
  canvas.setPointerCapture(e.pointerId);
  drag=[e.pointerId,e.clientX,angle];
};
canvas.onpointermove=e=>{
  if(drag?.[0]!==e.pointerId)return;
  angle=drag[2]-(e.clientX-drag[1])*.012;
  if(!queued)requestAnimationFrame(()=>{queued=false;renderMap();});
  queued=true;
};
canvas.onlostpointercapture=()=>{drag=null;};
async function start(){
  data=await fetch('plan.json').then(r=>r.json());
  try{
    const model=await import('./maket.js');
    view=model.makeDistrict(canvas,data);ride.hidden=false;
  }catch(error){
    console.warn(error);
    byId('mode').hidden=true;
    const flat=canvas.cloneNode();
    canvas.replaceWith(flat);
    view=drawPlan(flat,data);
  }
  status.hidden=true;
  new ResizeObserver(renderMap).observe(document.querySelector('.map'));
  renderMap();
}
start().catch(()=>{status.textContent='Harita yüklenemedi. Görselleri incelemeye devam edebilirsin.';});

// WebGL bulunmayan cihazda aynı veriyi kuzey yukarı gelecek şekilde göster.
function drawPlan(flat,city){
  const ctx=flat.getContext('2d');
  return ({x,z,wide})=>{
    const w=flat.width=flat.clientWidth*2,h=flat.height=flat.clientHeight*2;
    const scale=wide?Math.min(w/980,h/1060):Math.min(w/137,h/109);
    ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(wide?-320:-x,wide?1360:-z);
    function path(p){
      ctx.beginPath();ctx.moveTo(p[0],p[1]);
      for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);
    }
    ctx.fillStyle='#afaa99';
    for(const b of city.buildings){path(b.p);ctx.fill();}
    ctx.strokeStyle=ctx.fillStyle='#c83523';ctx.lineWidth=wide?7:1;
    for(const p of city.tracks){path(p);ctx.stroke();}
    ctx.beginPath();ctx.arc(x,z,wide?18:3,0,Math.PI*2);ctx.fill();
  };
}
