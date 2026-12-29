const names={W:'İleri',A:'Sol',S:'Geri',D:'Sağ',J:'Yumruk',K:'Tekme',F:'Silah',B:'Özel güç',V:'Hareket',E:'Alan yeteneği',X:'Dalış',Z:'Kontra',G:'Destek yeteneği',T:'Kamera',L:'Kilit',Q:'Röntgen',C:'Alçal',R:'Sıfırla',M:'Harita / başa dön'};
export function mappedKey(code,bindings){
  if(!/^Key[A-Z]$/.test(code))return code;
  const key=Object.keys(names).find(k=>(bindings[k]||k)===code[3]);
  return key?'Key'+key:'';
}
export function preferences(settings,save){
  const select=document.getElementById('chooseAction');
  const button=document.getElementById('assignKey'),msg=document.getElementById('keyNotice');
  let waiting=false;
  function paint(){
    const key=select.value;
    button.textContent=waiting?'Tuşa bas':settings.bind[key]||key;
    for(const el of document.querySelectorAll('#readout kbd, #rangeStats kbd,#pKeys kbd,#powerInfo kbd')){
      const initial=el.dataset.binding??=el.textContent;
      if(names[initial])el.textContent=settings.bind[initial]||initial;
    }
  }
  for(const [key,title] of Object.entries(names))select.add(new Option(title,key));
  select.value='J';
  select.onchange=()=>{waiting=false;msg.textContent='';paint();};
  button.onclick=()=>{waiting=!waiting;paint();};
  document.getElementById('panel').addEventListener('close',select.onchange);
  document.getElementById('clearKeys').onclick=()=>{settings.bind={};save();select.onchange();};
  document.addEventListener('keydown',e=>{
    if(!waiting)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.code==='Escape'){select.onchange();return;}
    if(!/^Key[A-Z]$/.test(e.code)){msg.textContent='A–Z arasında bir tuş seç.';return;}
    const prev=mappedKey(e.code,settings.bind).slice(3),name=select.value;
    if(prev&&prev!==name){
      msg.textContent=names[prev]+' zaten bu tuşu kullanıyor.';
      return;
    }
    settings.bind[name]=e.code[3];save();select.onchange();
    msg.textContent=names[name]+' · '+e.code[3];
  },true);
  return paint;
}

export function practiceHints(spec,settings,touch){
  const el=document.getElementById('coach'),progress=document.getElementById('coachText');
  let step=0;
  const k=key=>settings.bind[key]||key;
  const weapon=touch?document.querySelector('#tBtns [data-k=heat]').dataset.label:k('F')+' · '+spec.weapon.name;
  const done=()=>{el.hidden=true;step=4;};
  const skip=document.getElementById('skipCoach');
  skip.onclick=done;
  if(touch){
    document.getElementById('touch').append(el);
    skip.addEventListener('touchstart',e=>{e.stopPropagation();e.preventDefault();done();},{passive:false});
  }
  if(!touch){
    skip.textContent='Atla · ⌫';
    document.addEventListener('keydown',e=>{if(!el.hidden&&e.code==='Backspace'&&!document.body.classList.contains('menu')){e.preventDefault();done();}});
  }
  return (s,lock)=>{
    if(step>=4||!settings.guide||!s?.training){el.hidden=true;return;}
    const p=s.player;
    if(step===0&&Math.hypot(p.pos[0],25-p.pos[2])>.28)step++;
    if(step===1&&(lock||settings.onlineRules))step++;
    if(step===2&&s.training.skills.F)step++;
    if(step===3&&(s.training.skills.B||p.powerCd>0)){done();return;}
    const text=[
      (touch?'Joystick':[k('W'),k('A'),k('S'),k('D')].join(' '))+' ile hareket et',
      (touch?'KİLİT':k('L'))+' ile mankeni seç',
      weapon+' ile vur',
      (touch?'Ulti':k('B')+' · '+spec.power)+' kullan'
    ][step];
    const line=(settings.onlineRules?'':(step+1)+' / 4    ')+text;
    if(progress.textContent!==line)progress.textContent=line;
    el.hidden=false;
  };
}
