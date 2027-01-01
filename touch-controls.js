// Joystick çıkışı birim diskte kalır. Parmak başlangıcındaki küçük titreşimler hareket üretmez.
export function stickVector(dx,dy,radius){
  const distance=Math.hypot(dx,dy);
  if(distance<.12*radius||radius<=0)return {x:0,y:0};
  const scale=Math.min(1,(distance/radius-.12)/.88)/distance;
  return {x:dx*scale,y:-dy*scale};
}

const icons={
  sonic:'M3 10v4m4-7v10m4-13v16m4-13q5 5 0 10m3-13q8 8 0 16',
  heat:'M2 12Q12 -1 22 12Q12 25 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14 10l7-7',
  rock:'M3 16 5 7 13 3 20 8 22 16 15 21 7 20ZM5 7l5 6 10-5m-10 5-3 7m3-7 5 8',
  hook:'M12 3a2 2 0 1 1 0 4 2 2 0 1 1 0-4m0 4v9a5 5 0 0 0 10 0v-5l-4 4M2 11h5M3 15h4',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',
  plasma:'M3 15 15 3h4l-2 5L6 18Zm7 4 9-9h3l-1 4-8 8Z',
  ring:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0m6-8v4m0 8v4M4 12h4m8 0h4',
  orb:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m5 0 4-6 4 6-4 6Z',
  punch:'M4 13V7a2 2 0 0 1 4 0V5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v7l-3 4v2H8v-2L3 15a2 2 0 0 1 3-3l3 2h4M8 7v3m4-5v5m4-3v4',
  power:'M12 1l2.6 7.5L22 12l-7.4 3.5L12 23l-2.6-7.5L2 12l7.4-3.5ZM4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2',
  slam:'M3 7h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M5 17h8a2.5 2.5 0 1 1-2 4',
  burst:'M12 7l4 5-4 5-4-5ZM12 2v2m0 16v2M2 12h3m14 0h3M4 4l3 3m10 10 3 3M20 4l-3 3M4 20l3-3',
  dash:'M4 4l8 8-8 8m9-16 8 8-8 8',
  pound:'M12 2v13M6 9l6 6 6-6M2 14l4 5h12l4-5M9 22h6',
  grab:'M4 11V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v9l3-3q4-2 2 2l-6 8H8l-4-6Z',
  up:'M12 21V7M5 14l7-7 7 7M5 8l7-6 7 6',
  down:'M12 3v14M5 10l7 7 7-7M5 22h14',
  lock:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5m5-3a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  parry:'M12 2 3 6v5q1 7 9 11 8-4 9-11V6ZM8 12l4-4 4 4m-4-4v9',
  more:'M4 11h2v2H4zm7 0h2v2h-2zm7 0h2v2h-2z',
  pause:'M7 5h2v14H7zM15 5h2v14h-2z',
  cam:'M2 6h13v12H2Zm13 4 7-4v12l-7-4Z',
  fast:'M3 11a9 9 0 0 1 18 0l-1 5H4ZM12 13l4-6M6 20h12',
  xray:'M2 12Q12 -1 22 12Q12 25 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  kick:'M3 4l4 11 8 5h6l-1-4-5-2-5-10M7 15l6-4M5 20h3',
};
// Kısa etiketler ekranı açık bırakır. Erişilebilir adlar seçim ekranındaki tam isimlerdir.
const labels={
  solar:['Lazer','heat','Hız','Dalga','Dalış','Tut'],
  titan:['Kaya','rock','Hücum','Sismik','Darbe','Tut'],
  vega:['Kanca','hook','Adım','Bıçak','Pençe','Zincir'],
  volta:['Şimşek','bolt','Sıçra','Alan','İniş','Metal'],
  pulse:['Plazma','plasma','İtki','Füze','Dalış','Kalkan'],
  esik:['Çember','ring','Geçit','Çekim','İniş','Kaldır'],
  hukum:['Küre','orb','Uçuş','Patlat','Kazık','Sömür']
};
const holds={slam:'KeyE',dash:'KeyV',grab:'KeyG',heat:'KeyF',xray:'KeyQ',up:'Space',down:'KeyC',fast:'ShiftLeft'};
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

export function createTouchPad({spec,kit,settings,duel,training,camera,playing,starting,send,look,action}){
  const pad={x:0,y:0,keys:new Set(),reset,update};
  const root=document.createElement('div');
  root.id='touch';
  root.style.setProperty('--fighter','#'+spec.color.toString(16).padStart(6,'0'));
  root.innerHTML='<div id="tStick" role="img" aria-label="Hareket çubuğu"><i></i></div><div id="tBtns"></div>';
  const stick=root.firstChild,knob=stick.firstChild,group=root.lastChild;
  const buttons={};
  const [weapon,icon,dash,slam,pound,grab]=labels[spec.id];
  const jump=spec.id==='pulse'?'Jet':spec.jump&&!['esik','volta'].includes(spec.id)?'Zıpla':'Yüksel';
  function button(k,name,full=name,art=k,parent=group){
    const b=buttons[k]=document.createElement('button');
    b.type='button';
    b.dataset.k=k;
    b.setAttribute('aria-label',full);
    b.title=full;
    if(icons[art])b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[art]+'"/></svg>';
    const label=document.createElement('span');
    label.textContent=name;b.dataset.label=name;
    b.append(label);parent.append(b);
    return b;
  }
  button('heat',weapon,spec.weapon.name,icon);
  button('up',jump);button('down','Alçal');button('punch','Yumruk');
  button('dash',dash,spec.dash,spec.id==='esik'?'ring':'dash');
  button('slam',slam,kit.e,spec.id==='solar'?'sonic':'burst');
  button('power','Ulti',spec.power);
  button('pound',pound,kit.x);
  button('grab',grab,kit.g,spec.id==='pulse'?'parry':'grab');
  if(duel)button('lock','Kilit','Hedef kilidi').setAttribute('aria-pressed','false');
  if(duel&&!training)button('parry','Kontra');
  // Menü aynı köşede açılır. Dokunma bitmeden düğmeyi gizlemek alttaki Ayarlar'ı da açar.
  button('pause','Dur','Duraklat').onclick=()=>{if(playing())action('pause');};
  button('more','Diğer','Ek kontroller').setAttribute('aria-expanded','false');
  const extra=document.createElement('div');extra.id='tExtra';group.append(extra);
  if(duel)button('kick','Tekme','Tekme','kick',extra);
  button('fast','Hızlı','Hızlan','fast',extra);
  if(!training)button('xray','Röntgen','Röntgen','xray',extra);
  if(camera)button('cam','Kamera','Kamera değiştir','cam',extra);
  if(training){
    const tools=document.createElement('div');tools.id='rangeTools';root.append(tools);
    button('reset','Sıfırla','Sıfırla',null,tools);
    button('home','Başa dön','Başa dön',null,tools);
  }
  document.body.append(root);
  document.body.classList.add('touch');
  const points=new Map();
  let stickId=null,lookId=null;
  function moveStick(p,x,y){
    const dx=x-p.x,dy=y-p.y;
    const v=stickVector(dx,dy,p.radius);
    pad.x=v.x;pad.y=v.y;
    const r=p.radius*.79;
    knob.style.transform='translate('+v.x*r+'px,'+(-v.y*r)+'px)';
  }
  function beginStick(p,e){
    const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
    const fixed=settings.touchStick==='fixed';
    stickId=e.pointerId;
    p.radius=r.width*.42;
    if(fixed){
      p.x=cx;p.y=cy;
      moveStick(p,e.clientX,e.clientY);
    }else{
      // Kenarda başlayan sürükleme de sıfırdan başlar. Görsel çubuğu ekran içinde tut.
      const x=clamp(p.x,r.width/2,innerWidth-r.width/2),y=clamp(p.y,r.height/2,innerHeight-r.height/2);
      stick.style.transform='translate('+(x-cx)+'px,'+(y-cy)+'px)';
    }
    stick.classList.add('active');
  }
  function finish(id){
    const p=points.get(id);
    if(!p)return;
    points.delete(id);
    if(id===stickId){
      stickId=null;pad.x=pad.y=0;
      knob.style.transform=stick.style.transform='';
      stick.classList.remove('active');
    }
    if(id===lookId)lookId=null;
    if(p.k){
      clearTimeout(p.timer);
      buttons[p.k].classList.remove('on','holding');
      pad.keys.delete(holds[p.k]);
    }
  }
  function reset(){
    for(const id of points.keys())finish(id);
    group.classList.remove('expanded');
    buttons.more.setAttribute('aria-expanded','false');
  }
  function cancel(){
    if(!points.size)return;
    reset();
    if(playing())send();
  }
  root.addEventListener('contextmenu',e=>e.preventDefault());
  root.addEventListener('pointerdown',e=>{
    if(e.button!==0||!playing()||e.target.closest('#coach'))return;
    const b=e.target.closest('button[data-k]'),k=b?.dataset.k;
    if(k==='pause')return;
    e.preventDefault();
    if(starting())return;
    const p={k,x:e.clientX,y:e.clientY};
    if(b){
      if(b.classList.contains('on'))return;
    }else{
      const side=settings.leftHand?innerWidth-p.x:p.x;
      const zone=settings.touchStick!=='fixed'&&side<innerWidth*.43&&p.y>innerHeight*.37;
      if(stickId===null&&(e.target.closest('#tStick')||zone))beginStick(p,e);
      else if(lookId===null)lookId=e.pointerId;
      else return;
    }
    root.setPointerCapture(e.pointerId);
    points.set(e.pointerId,p);
    if(!b){send();return;}
    b.classList.add('on');
    if(k==='more'){
      const open=group.classList.toggle('expanded');
      b.setAttribute('aria-expanded',String(open));
      return;
    }
    if(settings.holdReset&&(k==='reset'||k==='home')){
      b.classList.add('holding');
      p.timer=setTimeout(()=>{
        if(playing()&&points.get(e.pointerId)===p){action(k);send();}
        b.classList.remove('holding');
      },600);
      return;
    }
    if(k in holds)pad.keys.add(holds[k]);
    if(!(k in holds)||k==='slam'||k==='dash'||k==='grab')action(k);
    send();
  });
  // Yavaş çizilen karelerde de ilk hareket hemen işçiye ulaşsın.
  // Son örnek normal kare girdisiyle, bırakma ise beklemeden iletilir.
  let lastMotion=-Infinity;
  function motion(){
    const now=performance.now();
    if(now-lastMotion>=16){lastMotion=now;send();}
  }
  root.addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId);
    if(!p)return;
    if(e.pointerId===stickId){moveStick(p,e.clientX,e.clientY);motion();return;}
    // İkinci bir kamera parmağı gerekmeden ateş ederken de nişan alınabilir.
    if(e.pointerId!==lookId){
      if(lookId!==null||!(p.k in holds))return;
      if(Math.hypot(e.clientX-p.x,e.clientY-p.y)<6)return;
      lookId=e.pointerId;
    }
    const gain=settings.touchSens*.00006;
    look((e.clientX-p.x)*gain,(e.clientY-p.y)*gain);
    p.x=e.clientX;p.y=e.clientY;motion();
  });
  function release(e){
    if(!points.has(e.pointerId))return;
    finish(e.pointerId);
    if(playing())send();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(name,release);
  for(const name of ['resize','pagehide','blur'])window.addEventListener(name,cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  function charge(btn,value){
    const progress=Math.round((value||0)*100);
    if(btn.progress===progress)return;
    btn.progress=progress;
    btn.classList.toggle('charging',progress>0);
    btn.style.setProperty('--charge',progress+'%');
  }
  function update(P,lock,energy){
    if(buttons.lock&&buttons.lock.getAttribute('aria-pressed')!==String(!!lock))
      buttons.lock.setAttribute('aria-pressed',String(!!lock));
    buttons.grab.classList.toggle('idle',!P.canGrab);
    if(P.hero==='pulse'||P.hero==='vega'||P.hero==='titan'||P.hero==='hukum'){
      const jet=P.hero==='pulse';
      const name=jet?'JET %'+Math.round(energy.v):P.flight?'YÜKSEL':P.hero==='vega'?'ZIPLA ×'+P.jumps:'ZIPLA';
      if(buttons.up.lastChild.textContent!==name)buttons.up.lastChild.textContent=name;
      buttons.up.classList.toggle('idle',jet?energy.lock:!P.flight&&!P.jumps);
    }
    charge(buttons.heat,P.rock);charge(buttons.up,P.leap);
  }
  return pad;
}
