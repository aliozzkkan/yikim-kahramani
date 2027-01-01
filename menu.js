import {istiklalArea} from './istiklal.js?v=182';
import {districtArea} from './neighborhood.js?v=182';
import {DEFAULT_FOV,povFov} from './pov-camera.js?v=174';
import { chapters,chapterFor,readProgress,reward,campaignKey,perks } from './campaign.js?v=171';
import { resource } from './resources.js';
import { kits, playableHeroes, playableHero, isPlayable } from './roster.js?v=186';
import {zones,areaLabel} from './flight-zone.js?v=188';
import { mapFromUrl } from './terrain.js?v=8';

const $ = id => document.getElementById(id);
const panel = $('panel');
const maps = {
  hollywood: ['Hollywood', 'Los Angeles · Hollywood Bulvarı', 'capitol-records'],
  istanbul: ['İstanbul', 'Boğaz · 15 Temmuz Şehitler Köprüsü', 'istanbul-bogaz'],
  manhattan: ['Manhattan', 'New York · Midtown', 'manhattan-midtown'],
};
const modes = {
  mahalle: ['Mahalle kapışması', `Taksim, İstiklal ve Kül Meydanı’nda ${playableHeroes.length} kahraman savaşır. Tek başına bir binayı sınamak için Yıkım Laboratuvarı’nı seç.`],
  hikaye:['Kırılma Hattı','Hikâye · Üç şehri karanlıktan kurtar. Bölüm sonu rakiplerini yen, kahramanını güçlendir.'],
  antrenman: ['Antrenman', 'Test sahası · Boş alandaki beş sabit mankene vur. Hasarını ölç, yeteneklerini yenile ve süresiz çalış.'],
  arena: ['Arena', 'Bire bir düello için rakibini seç veya üç dalgada altı kahramanı yen.'],
  cok: ['Çok oyunculu', '10 kişilik şehir. Yumruk ve kahraman güçleri açık. Tekme, kilit ve kontra kapalı. Ayarlardan çevrimiçi prova yapabilirsin.'],
  gorev: ['Kurtarma görevi', 'Lois’i yardım çağrısının yönünden bul. Bulunduğu kat çökerse görev biter. Kulaklık önerilir.'],
  serbest: ['Serbest yıkım', 'Süre sınırı olmadan oyna, sokakları keşfet ve şehrin altını üstüne getir.'],
  yaris: ['Yıkım yarışı', 'İki dakikada en yüksek puanı topla. Art arda yıktığın binalarla çarpanı 10’a çıkar.'],
};
const icons = {
  hikaye:'M3 7l9-5 9 5v6l-9 9-9-9zM6 9l6-3 6 3-6 8z',
  mahalle:'M2 21V9h6V3h8v9h6v9zM11 7h2m-2 4h2M5 13h1m-1 4h1m12-1h1M11 21v-5h2v5',
  antrenman:'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 11v2m-1-1h2',
  arena:'M3 3l4 1 12 13-2 2L4 7zM14 20l6-6m-2 4 4 4M14 8l3-4 4-1-1 4-4 4M11 14l-5 5-2-2 5-5M3 14l7 7m-4-3-4 4',
  map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6 3V5',
  next:'M9 5l7 7-7 7', close:'M5 5l14 14M19 5 5 19',play:'M5 2l16 10L5 22z',
  info:'M12 2a10 10 0 1 0 .01 0M12 11v6M12 7v.4', bolt:'M14 1 4 14h7l-1 9 10-14h-7z',
  leave:'M10 3H3v18h7m-1-9h12m-5-5 5 5-5 5',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  volume:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6M22 9l-6 6',
  gear:'M10 2h4l.6 2.7 2.6 1.5 2.6-.8 2 3.4-2 2v2.4l2 2-2 3.4-2.6-.8-2.6 1.5L14 22h-4l-.6-2.7-2.6-1.5-2.6.8-2-3.4 2-2v-2.4l-2-2 2-3.4 2.6.8 2.6-1.5zM12 8.5a3.5 3.5 0 1 0 .01 0',
  cok:'M10 4a4 4 0 1 0 .01 0M2 21v-2q0-5 8-5t8 5v2M16 4q6 3 0 8m3 3q3 1 3 6',
  gorev:'M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0M12 1v4m0 14v4M1 12h4m14 0h4',
  serbest:'M4 21l5-9-7-4 8-1 5-6-1 8 8 2-6 4 2 7-7-5z',
  yaris:'M12 6a8 8 0 1 0 .01 0M12 2v4m-3-4h6m3 6 2-2m-8 8 3-4',
};
const icon = id => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[id]}"/></svg>`;
for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
const read = key => { try {return JSON.parse(localStorage.getItem(key)) || {};} catch {return {};} };
import {preferences} from './preferences.js?v=178';
export const settings = {graphics:'auto',bind:{},hudSize:100,softFX:false,touchFull:false,touchStick:'auto',touchSens:100,fairDuel:false,leftHand:false,holdReset:true,guide:true,onlineRules:false,vstyle:'real',light:'cycle',weather:'auto',autoQuality:true,quality:1,viewDist:1,civilians:false,drones:true,music:true,
  practice:'plain',anchor:false,volume:70,ambience:85,sensitivity:100,povFov:DEFAULT_FOV,povSpeed:true,shake:true,playerName:'',zorluk:1,...read('yikim.settings')};
settings.povFov=povFov(settings.povFov);
function save() { try {localStorage.setItem('yikim.settings',JSON.stringify(settings));} catch {} }
const localFile = location.protocol === 'file:';
const query = new URLSearchParams(localFile && location.hash.startsWith('#mod=') ? location.hash.slice(1) : location.search);
const mode = query.get('mod');
if(!['auto','hybrid','webgl'].includes(settings.graphics))settings.graphics='auto';
if(['clear','auto','rain','storm'].includes(query.get('hava'))) settings.weather=query.get('hava');
if(['day','dusk','night','cycle'].includes(query.get('isik'))) settings.light=query.get('isik');
export const sel = {mode:Object.hasOwn(modes,mode) ? mode : 'mahalle',map:mapFromUrl(location.href),
  diff:[0,1,2].includes(settings.zorluk) ? settings.zorluk : 1,hero:playableHero(query.get('hero') || settings.hero).id};
import {labArea} from './lab.js?v=188';
const districts={
  lab:['Yıkım Laboratuvarı','Koru 24 · Kafeden çatıya çık, daireleri keşfet ve taşıyıcıları sınayıp binayı yenile.',labArea,'lab-187.jpg'],
  taksim:['Taksim Meydanı','Cumhuriyet Anıtı’nda başla. AKM’nin fuayesine veya T2 raylarını izleyerek İstiklal’e ulaş.',istiklalArea,'istiklal/taksim-182.jpg'],
  istiklal:['İstiklal Caddesi','Beyoğlu · Galatasaray’dan başla, pasajların içinden geç ve rayları Taksim Meydanı’na kadar izle.',istiklalArea,'istiklal/arena-181.jpg'],
  kul:['Kül Meydanı','Dört kavşak, çatılar, dükkânlar ve otoparklar arasında savaş.',districtArea,'kul-meydani.jpg']
};
sel.district=Object.hasOwn(districts,query.get('harita'))?query.get('harita'):'kul';
const selectedMap=()=>sel.mode==='mahalle'&&sel.district!=='kul'?sel.district:sel.map;
const districtImage=id=>'url("'+resource('docs/'+districts[id][3])+'")';
sel.rival=isPlayable(query.get('rakip'))?query.get('rakip'):'';
for(const h of playableHeroes)$('rival').add(new Option('Düello · '+h.name,h.id));
$('rival').onchange=()=>{sel.rival=$('rival').value;refreshMenu();};
const profile=()=>readProgress(read(campaignKey),sel.hero);
export function career(){return profile();}
function selectChapter(){
  if(sel.mode==='mahalle'||sel.mode==='antrenman')sel.map='hollywood';
  const available=profile().open;
  if(sel.mode==='hikaye' && chapters.indexOf(chapterFor(sel.map))>=available)
    sel.map=chapters[available-1].map;
}
function chooseHero(id){
  sel.hero=playableHero(id).id;
  if(sel.mode==='hikaye')sel.map=chapters[profile().open-1].map;
  refreshMenu();
}
if(sel.mode==='hikaye' && !query.has('harita'))sel.map=chapters[profile().open-1].map;
selectChapter();
export function finishChapter(result){
  const raw=read(campaignKey), progress=profile(), chapter=chapterFor(sel.map);
  const next=reward(progress,chapter,result);
  let saved=true;
  try {localStorage.setItem(campaignKey,JSON.stringify({...raw,[sel.hero]:next}));} catch {saved=false;}
  const more=result.won && chapters[chapters.indexOf(chapter)+1];
  if(more && saved){
    $('again').textContent='SONRAKİ BÖLÜM';
    $('again').onclick=()=>{
      const url=new URL(location.href);
      const params=new URLSearchParams(localFile?url.hash.slice(1):url.search);
      params.set('harita',more.map);
      if(localFile)url.hash=params;else url.search=params;
      history.replaceState(null,'',url); reloadMatch();
    };
  }
  return saved ? ('Sv. '+next.level+(next.xp>progress.xp?'   +'+(next.xp-progress.xp)+' TP':'')+'   ·   '+perks[next.level]) : 'Tarayıcı kayda izin vermedi';
}
let game, loading = false, applied, previousVolume = 70;
const paintKeys=preferences(settings,()=>{save();refreshMenu();});
export function useTouchPad(){
  return settings.touchStick==='auto' ? matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints>0 && matchMedia('(hover: none)').matches) : settings.touchStick!=='off';
}
const volatile = () => [useTouchPad(),sel.hero,selectedMap(),sel.mode,sel.diff,sel.mode==='arena'?sel.rival:'',sel.mode==='arena'&&sel.rival&&settings.fairDuel,settings.vstyle,settings.light,settings.weather,settings.drones,settings.graphics].join('/');
const art = id => `url("${resource('assets/art/' + id + '.webp')}")`;
const city = id => `url("${resource('docs/' + maps[id][2] + '.jpg')}")`;
const focus = {solar:'69.5% 7%',titan:'69.3% 7%',vega:'69% 10%',volta:'76% 6%',
  vortex:'80% 5%',pulse:'78% 6%',esik:'78.6% 5%',hukum:'74% 4%'};
for (const h of playableHeroes) {
  const b=document.createElement('button');
  b.className='face'; b.title=h.name; b.setAttribute('aria-label',h.name);
  b.style.setProperty('--face',art(h.id)); b.style.setProperty('--focus',focus[h.id]);
  b.onclick=()=>chooseHero(h.id);
  $('portraits').append(b);
}
function pick(group,id) {
  if(group==='map') sel.map=id; else {sel.mode=id;if(id==='mahalle'||id==='antrenman')sel.map='hollywood'; if(id==='hikaye')sel.map=chapters[profile().open-1].map;}
  panel.close();refreshMenu();
}
import {title as masteryTitle} from './mastery.js?v=171';
const milestones=read('yikim.personal');
let saveRecord=0;
function flushRecords(){
  clearTimeout(saveRecord);saveRecord=0;
  try{localStorage.setItem('yikim.personal',JSON.stringify(milestones));}catch{}
}
addEventListener('pagehide',()=>{if(saveRecord)flushRecords();});
export function personalBest(id,value){
  if(!value||value<=(milestones[id]||0))return;
  milestones[id]=value;
  if(!saveRecord)saveRecord=setTimeout(flushRecords,1500);
}
const records=read('yikim.best');
for (const [group,list] of [['map',maps],['mode',modes]]) {
  for(const [id,[name,description]] of Object.entries(list)) {
    const b=document.createElement('button'); b.className='card '+group;b.dataset[group]=id;
    if(group==='map') b.style.setProperty('--map',city(id));
    b.innerHTML=`${group==='map'?'':icon(id)}<span><b>${name}</b><small>${description}</small></span>`;
    b.onclick=()=>pick(group,id);$(group+'Cards').append(b);
  }
}
for(const [id,[name,desc]] of Object.entries(districts)){
  const b=document.createElement('button');
  b.className='card map';b.dataset.district=id;
  b.style.setProperty('--map',districtImage(id));
  b.innerHTML='<span><b>'+name+'</b><small>'+desc+'</small></span>';
  b.onclick=()=>{sel.district=id;panel.close();refreshMenu();};
  $('mapCards').append(b);
}
export function refreshMenu(){
  const h=playableHero(sel.hero);
  document.documentElement.style.setProperty('--hero','#'+h.color.toString(16).padStart(6,'0'));
  $('art').style.backgroundImage=art(h.id);
  if(!$('details').hidden) preview();
  $('who').firstElementChild.textContent=h.name;
  $('signature').lastElementChild.textContent=h.power+'  ·  '+h.move;
  for(const [i,el] of [...$('portraits').children].entries()){
    const selected=h===playableHeroes[i];el.classList.toggle('on',selected);el.setAttribute('aria-pressed',selected);
    if(selected) $('identity').style.cssText=el.style.cssText;
  }
  $('role').textContent=h.role.toLocaleUpperCase('tr-TR');
  $('details').querySelector('h2').textContent=h.name;
  $('attributes').innerHTML=[['Can',h.hp,200],['Hareket hızı',h.speed,40,' m/sn'],['Temel yumruk',h.damage,45],['Shift hızı',h.boost,90,' m/sn']]
    .map(([label,value,max,unit=''])=>`<div>${label}<b>${value}${unit}</b><i style="--pct:${100*value/max}%"></i></div>`).join('');
  const kit=kits[h.id];
  const row=(key,name,note='')=>`<div><kbd data-binding="${key}">${key}</kbd><b>${name}</b><span>${note}</span></div>`;
  $('powerInfo').innerHTML=row('F',h.weapon.name,h.weapon.range+' m')+row('V',h.dash,kit.v)+
    row('E',kit.e)+row('B',h.power,h.cooldown+' sn')+'<p>'+h.description+'</p>'+
    row('X',kit.x)+row('G',kit.g)+'<p class="skillTip">'+kit.hold+'</p><p>'+h.passive+'</p>';
  paintKeys();
  $('keyMove').textContent=h.id==='hukum'?'V ile uç, Boşluk ile yüksel, C ile alçal':h.move+(['vega','titan'].includes(h.id)?' / Hızlı düşüş':' / Alçal');
  $('keyWeapon').textContent=h.weapon.name+' · '+h.weapon.range+' m';
  $('keyDash').textContent=h.dash+' · '+kit.v;
  $('keyPower').textContent=h.power+' · '+h.description;
  $('keyExtra').textContent=kit.e;
  $('keyDive').textContent=kit.x;
  $('keyGrab').textContent=kit.g;
  $('keyTip').textContent=kit.hold+' · '+h.passive;
  document.querySelector('[data-move="flight"]').textContent=['titan','vega','hukum'].includes(h.id)?'Sıçrayış':'Uçuş';
  const shotPreview=document.querySelector('[data-move="laser"]');
  shotPreview.textContent={solar:'Lazer',titan:'Kaya',vega:'Kanca',volta:'Ark',vortex:'Burgu',
    pulse:'Plazma',esik:'Çember',hukum:'Küre'}[h.id];
  shotPreview.title=h.weapon.name;
  const mobility=document.querySelector('[data-move="mobility"]');
  mobility.textContent={solar:'Hız',titan:'Omuz',vega:'Adım',volta:'Adım',vortex:'Dalış',
    pulse:'İtki',esik:'Geçit',hukum:'Uçuş'}[h.id];
  mobility.title=h.dash;
  $('rivalRow').hidden=sel.mode!=='arena';
  $('rival').value=sel.rival;
  const duel=sel.mode==='arena'&&sel.rival;
  $('modeTitle').innerHTML=modes[sel.mode][0]+(sel.mode==='arena'?'<em>'+(duel?(settings.fairDuel?'Eşit düello':'Bire bir'):'Botlara karşı')+'</em>':'');
  $('modeIcon').innerHTML=icon(sel.mode);
  const story=sel.mode==='hikaye', progress=profile(), chapter=chapterFor(sel.map);
  $('mapCaption').textContent=story?'BÖLÜM 0'+(chapters.indexOf(chapter)+1)+'  /  '+chapter.city.toLocaleUpperCase('tr-TR'):'HARİTA';
  $('mastery').hidden=false;
  $('mastery').querySelector('span').textContent='Seviye '+progress.level+'   ·   '+perks[progress.level]+'   ·   '+progress.xp+' TP';
  $('mastery').querySelector('i').hidden=!story;
  if(!story)$('mastery').querySelector('span').textContent='Rekor  /  '+masteryTitle(h.id,milestones[h.id]);
  $('mastery').style.setProperty('--xp',progress.level===4?1:(progress.xp%100)/100);
  for(const [i,c] of chapters.entries()){
    const el=document.querySelector('[data-map="'+c.map+'"]');
    el.disabled=story&&i>=progress.open;
    const mastered=story && !!(progress.badges & (1<<i));
    el.classList.toggle('mastered',mastered);
    const title='0'+(i+1)+'  /  '+c.city+' · '+c.title;
    el.querySelector('b').textContent=story ? (mastered?'★ ':'')+title : c.city;
    let detail=areaLabel(zones[c.map])+' · '+maps[c.map][1];
    if(story){
      detail=c.brief+'   ·   ☆ '+c.challenge;
      if(el.disabled)detail='Önce '+chapters[i-1].title+' bölümünü tamamla.';
      else if(mastered)detail='Ustalık yıldızı kazanıldı';
      else if(progress.cleared & (1<<i))detail='✓ Tamamlandı   ·   ☆ '+c.challenge;
    }
    el.querySelector('small').textContent=detail;
  }
  const badge=progress.badges & (1<<chapters.indexOf(chapter));
  $('mapTitle').textContent=story?(badge?'★ ':'')+chapter.title:maps[sel.map][0];$('mapSelect').style.setProperty('--map',city(sel.map));
  $('mapSelect').disabled=sel.mode==='antrenman';
  if(sel.mode==='antrenman'){
    $('mapTitle').textContent='Test sahası';
    $('mapCaption').textContent='5 SABİT MANKEN  /  SÜRESİZ';
    $('mapSelect').style.setProperty('--map','url("'+resource('docs/test-sahasi.jpg')+'")');
  }else if(sel.mode==='mahalle'){
    const [name,,area]=districts[sel.district];
    $('mapTitle').textContent=name;
    $('mapCaption').textContent=sel.district==='lab'?'6 KAT  /  RAKİPSİZ  /  SÜRESİZ':area.toLocaleString('tr-TR')+' M²  /  '+playableHeroes.length+' SAVAŞÇI';
    $('mapSelect').style.setProperty('--map',districtImage(sel.district));
  }
  for(const el of $('mapCards').children)el.hidden=el.hasAttribute('data-district')!==(sel.mode==='mahalle');
  for(const el of document.querySelectorAll('.card'))
    el.classList.toggle('on',el.dataset.mode===sel.mode||el.dataset.map===sel.map||el.dataset.district===sel.district);
  for (const el of document.querySelectorAll('[data-d]')) el.classList.toggle('on',+el.dataset.d===sel.diff);
  $('diffRow').hidden=sel.mode==='mahalle'&&sel.district==='lab'||!['gorev','arena','hikaye','mahalle'].includes(sel.mode);$('nameRow').hidden=sel.mode!=='cok';
  $('lobbyRow').hidden=sel.mode!=='cok';
  $('leave').hidden=!game;
  $('play').querySelector('strong').textContent=game ? applied===volatile()?'DEVAM ET':'YENİ OYUN':'OYNA';
  for(const id of Object.keys(modes)){
    const desc=document.querySelector(`[data-mode="${id}"] small`);
    const score=records[id+':'+sel.map+(id==='gorev'?':'+sel.diff:'')];
    desc.textContent=modes[id][1]+(Number.isFinite(score)?` Rekorun ${score} ${id==='gorev'?'sn':'puan'}.`:'');
  }
}
let viewer,previewAudio,previewRequest=0;
async function preview(){
  if($('details').hidden) return;
  try {
    viewer ??= await import('./showcase.js?v=188');
    if($('details').hidden) return;
    $('model').hidden=false;
    $('overlay').classList.add('showcase');
    await viewer.show($('studio'),sel.hero,listenToMove);
  } catch(e) {
    console.warn('Model önizlemesi kullanılamıyor',e);
    hidePreview();
  }
}
function hidePreview(){
  $('model').hidden=true;
  $('overlay').classList.remove('showcase');
  viewer?.hide();
  stopPreviewSound();
}
function detailPage(on){
  $('setup').hidden=on;$('details').hidden=!on;$('home').classList.toggle('on',!on);$('heroes').classList.toggle('on',on);
  if(on) preview(); else hidePreview();
}
$('who').onclick=$('heroes').onclick=()=>detailPage(true);
$('selectHero').onclick=$('home').onclick=()=>detailPage(false);
for (const b of document.querySelectorAll('[data-d]')) b.onclick=()=>{sel.diff=+b.dataset.d;refreshMenu();};
let lobbyTimer;
async function poll(){
  if(!panel.open||$('lobbyRow').hidden||$('maps').hidden) return;
  const {fetchLobbies,MAX_USERS}=await import('./net.js?v=171');
  const result=await fetchLobbies();
  $('lobbyRow').textContent=result ? Object.keys(maps).map(id=>`${maps[id][0]} ${result[id]||0}/${MAX_USERS}`).join(' · ') : 'Lobi bilgisi alınamadı';
  clearTimeout(lobbyTimer);lobbyTimer=setTimeout(poll,5000);
}
for(const b of document.querySelectorAll('[data-dialog]')) b.onclick=()=>{
  const id=b.dataset.dialog;
  for(const s of panel.querySelectorAll('section'))s.hidden=s.id!==id;
  panel.querySelector('h2').textContent={maps:sel.mode==='hikaye'?'Bölüm seç':'Harita seç',modes:'Oyun modu',pSet:'Ayarlar',pKeys:'Kontroller'}[id];
  panel.showModal();panel.scrollTop=0;poll();
};
panel.querySelector('button').onclick=()=>panel.close();
panel.onclick=e=>{
  if(e.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
};
panel.onclose=()=>clearTimeout(lobbyTimer);
const controls={Graphics:'graphics',Fair:'fairDuel',Guide:'guide',Soft:'softFX',Hud:'hudSize',Hold:'holdReset',Stick:'touchStick',TouchSens:'touchSens',Full:'touchFull',Left:'leftHand',Online:'onlineRules',Practice:'practice',Anchor:'anchor',Style:'vstyle',Light:'light',Weather:'weather',Auto:'autoQuality',Q:'quality',View:'viewDist',Civ:'civilians',Drones:'drones',Shake:'shake',PovSpeed:'povSpeed',Sens:'sensitivity',Music:'music',Amb:'ambience',Vol:'volume',Name:'playerName'};
// Açı değişince maç ayarlarını ve sesleri yeniden başlatma.
export function setPovFov(value){
  const angle=povFov(value);
  $('setFov').value=angle;
  $('fovValue').value=angle+'°';
  $('setFov').setAttribute('aria-valuetext',angle+' derece');
  if(settings.povFov!==angle){settings.povFov=angle;save();}
  return angle;
}
$('setFov').oninput=e=>setPovFov(e.target.valueAsNumber);
$('resetFov').onclick=()=>setPovFov(DEFAULT_FOV);
setPovFov(settings.povFov);
function syncSettings(){
  document.body.style.setProperty('--hudScale',settings.hudSize/100);
  document.body.classList.toggle('fullPad',settings.touchFull);
  document.body.classList.toggle('leftHand',settings.leftHand);
  document.body.classList.toggle('onlineRules',settings.onlineRules);
  if(!settings.volume)stopPreviewSound();
  $('setQ').disabled=settings.autoQuality;
  $('setWeather').disabled=settings.vstyle==='toon';
  $('setLight').disabled=settings.vstyle==='toon';
  $('mute').innerHTML=icon(settings.volume?'volume':'mute');
  $('mute').title=settings.volume?'Sesi kapat':'Sesi aç';$('mute').setAttribute('aria-label',$('mute').title);
  game?.updateSettings();save();refreshMenu();
}
for(const [suffix,key] of Object.entries(controls)){
  const c=$('set'+suffix),toggle=c.type==='checkbox';
  if(toggle)c.checked=settings[key];else c.value=settings[key];
  if(key!=='playerName') c.setAttribute('aria-label',c.closest('.row').querySelector('span').firstChild.textContent);
  c.oninput=()=>{settings[key]=toggle?c.checked:typeof settings[key]==='number'?Number(c.value):c.value.trim();syncSettings();};
}
$('mute').onclick=()=>{if(settings.volume)previousVolume=settings.volume;settings.volume=settings.volume?0:previousVolume;$('setVol').value=settings.volume;syncSettings();};
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=()=> (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});
syncSettings();

export let audioContext;
function openAudio(){
  const Context=window.AudioContext || window.webkitAudioContext;
  if(!audioContext && Context){try{audioContext=new Context();}catch{}}
  audioContext?.resume().catch(()=>{});
  return audioContext;
}
function stopPreviewSound(){
  previewRequest++;
  if(!previewAudio)return;
  const {source,gain}=previewAudio;
  const t=audioContext.currentTime;
  gain.gain.setTargetAtTime(0,t,.009);
  source.stop(t+.05);
  previewAudio=null;
}
async function listenToMove(id,mode){
  stopPreviewSound();
  if(!settings.volume || mode==='idle')return;
  const ctx=openAudio(),request=previewRequest;
  if(!ctx)return;
  try{
    const {effectsFor}=await import('./effect-library.js?v=166');
    const samples=await effectsFor(ctx);
    if(request!==previewRequest || document.hidden || sel.hero!==id || !settings.volume)return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const shot={solar:'sizzle',titan:'crack',vega:'cut',volta:'zap',vortex:'swing',pulse:'rotor',esik:'electric',hukum:'kinetic'};
    source.buffer=samples.get(mode==='laser'?shot[id]:mode==='power'?id:(mode==='strike'?'strike-':'boost-')+id);
    gain.gain.value=.45*settings.volume/100;
    source.connect(gain).connect(ctx.destination);
    source.onended=()=>{
      source.disconnect();gain.disconnect();
      if(previewAudio?.source===source)previewAudio=null;
    };
    previewAudio={source,gain};
    source.start();
  }catch{ /* Ses desteği olmadan da önizleme kullanılabilir. */ }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreviewSound();});
export function loadError(err){
  loading=true;
  document.exitPointerLock?.();
  audioContext?.suspend().catch(()=>{});
  const files=location.protocol==='file:'
    ? 'Tek dosyalık oyunu yeniden indir ve tarayıcında aç.'
    : 'Bağlantını kontrol edip tekrar dene. Sorun sürerse sunucudaki oyun dosyalarını kontrol et.';
  const messages={
    webgl:['WebGL 2 başlatılamadı','VPS’ye uzak masaüstüyle bağlıysan oyunu kendi bilgisayarındaki güncel Chrome veya Edge’de aç. Tarayıcı ayarlarında grafik hızlandırmayı açıp tarayıcıyı yeniden başlat.'],
    renderer:['Görüntü oluşturulamadı','Diğer 3B sekmeleri kapatıp tekrar dene. Sorun sürerse ekran kartı sürücünü güncelle.'],
    worker:['Fizik motoru çalışmadı','Oyunu güncel bir tarayıcıda aç. Tarayıcının Web Worker ve WebAssembly kullanımına izin verdiğini kontrol et.'],
    city:['Harita indirilemedi',files],
    data:['Harita verisi okunamadı',files],
    module:['Oyun modülü yüklenemedi',files],
    scene:['Oyun sahnesi kurulamadı','Menüden başka bir şehir veya daha düşük görüntü kalitesi seçip tekrar dene.']
  };
  const stage=err?.stage || (game?'scene':'module');
  const [title,hint]=messages[stage]||messages.scene;
  // İstisna metinleri tam dosya yolları veya bağlantı bilgileri içerebilir.
  const detail=Number.isInteger(err?.status)?'HTTP '+err.status:
    ['TypeError','SyntaxError','SecurityError','NetworkError','CompileError','RangeError'].includes(err?.name)?err.name:'';
  const screen=$('loading');
  screen.hidden=false;screen.classList.add('error');
  screen.querySelector('h2').textContent=title;
  screen.querySelector('b').textContent=hint;
  $('loadInfo').textContent=[$('mapTitle').textContent,detail].filter(Boolean).join(' · ');
  $('loadInfo').hidden=$('loadActions').hidden=false;
  $('retryLoad').focus();
}
function reloadMatch(){
  if(query.has('isik')&&!localFile) {
    const url=new URL(location.href);
    url.searchParams.set('isik',settings.light);
    history.replaceState(null,'',url);
  }
  try {sessionStorage.setItem('yikim.go','1');} catch {}
  location.reload();
}
$('leave').onclick=$('backToMenu').onclick=$('exitGame').onclick=()=>location.reload();
$('again').onclick=$('retryLoad').onclick=reloadMatch;
export async function play(usingPad=false){
  if(loading||panel.open||$('endscreen').style.display==='flex')return;
  detailPage(false);
  settings.zorluk=sel.diff;settings.hero=sel.hero;save();
  // Dosya adreslerinde bazı tarayıcılar sorgu değişikliğini engeller.
  const match = {mod:sel.mode, harita:selectedMap(), hero:sel.hero};
  if(sel.mode==='arena'&&sel.rival)match.rakip=sel.rival;
  if(query.has('isik')) match.isik=settings.light;
  if(query.has('hava'))match.hava=settings.weather;
  const url = new URL(location.href);
  url.searchParams.delete('rakip');
  if (localFile) url.hash = new URLSearchParams(match).toString();
  else for (const [key,value] of Object.entries(match)) url.searchParams.set(key,value);
  history.replaceState(null,'',url);
  if(game&&applied!==volatile()){reloadMatch();return;}
  if (!usingPad&&!useTouchPad()&&document.body.requestPointerLock) {
    try { document.body.requestPointerLock()?.catch(()=>{}); } catch {}
  }
  openAudio();
  if(game){game.resumeGame(usingPad);return;}
  loading=true;applied=volatile();
  $('loading').hidden=false;$('loading').querySelector('h2').textContent=sel.mode==='antrenman'?'Test sahası':sel.mode==='mahalle'?districts[sel.district][0]:maps[sel.map][0];
  try{
    game=await import('./game-mt.js?v=188');
    await game.ready;
    loading=false;$('loading').hidden=true;game.resumeGame(usingPad);
  }catch(e){loadError(e);}
}
$('play').onclick=()=>play();
let beforePractice;
$('tryHero').onclick=()=>{
  if(sel.mode!=='antrenman'){
    beforePractice={...sel};
    try {sessionStorage.setItem('yikim.beforePractice',JSON.stringify(beforePractice));} catch {}
  }
  sel.mode='antrenman';sel.map='hollywood';refreshMenu();play();
};
export function restorePractice(){
  try {
    beforePractice??=JSON.parse(sessionStorage.getItem('yikim.beforePractice'));
    sessionStorage.removeItem('yikim.beforePractice');
  } catch {}
  if(beforePractice && sel.mode==='antrenman'){
    Object.assign(sel,beforePractice);
    sel.hero=playableHero(sel.hero).id;
    if(!isPlayable(sel.rival))sel.rival='';
    beforePractice=null;
    const url=new URL(location.href),params=localFile?new URLSearchParams(url.hash.slice(1)):url.searchParams;
    params.set('mod',sel.mode);params.set('harita',selectedMap());params.set('hero',sel.hero);
    if(sel.rival)params.set('rakip',sel.rival);else params.delete('rakip');
    if(localFile)url.hash=params.toString();
    history.replaceState(null,'',url);
  }
}
addEventListener('keydown',e=>{
  if(loading||!document.body.classList.contains('menu')||panel.open||['INPUT','SELECT'].includes(e.target.tagName)||e.repeat)return;
  if(e.code==='Escape')detailPage(false);
  if(e.code==='Enter' && (e.target.tagName!=='BUTTON' || e.target.matches('.face,[data-d]'))){e.preventDefault();if(!$('details').hidden)detailPage(false);else play();}
  if(['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault();const i=playableHeroes.indexOf(playableHero(sel.hero));
    chooseHero(playableHeroes[(i+(e.code==='ArrowRight'?1:playableHeroes.length-1))%playableHeroes.length].id);
  }
});
const padTimer=setInterval(()=>{
  if(game){clearInterval(padTimer);return;}
  if(!loading&&!document.hidden&&[...(navigator.getGamepads?.()||[])].some(p=>p?.buttons[9]?.pressed))play(true);
},120);
try { if(sessionStorage.getItem('yikim.go')){sessionStorage.removeItem('yikim.go');play();} } catch {}
