// Laboratuvara özgü ikinci ses katmanı. Bir olayın bütün darbeleri,
// parçacıkları ve ilk yansımaları tek bir mono kaynakta birleşir.
const rate=24000,tau=2*Math.PI;
// Süre, tepe kazancı, tekrar aralığı, referans mesafesi, kanal sınırı.
const materials={
  tear:    [.92,.15,.13,17,2],
  mach:    [1.31,.195,.4,35,1],
  metal:   [.68,.095,.125,12,2],
  impactDust:[1.04,.104,.158,14,2],
  fuse:    [.49,.084,.18,11,2],
  wood:    [.77,.156,.11,15,2],
  strain:  [.96,.135,.24,18,1],
  shear:   [.71,.16,.15,19,2],
  collapse:[2.08,.26,.32,34,2],
  glass:   [1.23,.115,.16,13,2],
  column:  [1.21,.21,.17,25,2],
  stone:   [.66,.135,.085,12,2]
};

function synthesize(context,type){
  const length=Math.ceil(materials[type][0]*rate);
  const buffer=context.createBuffer(1,length,rate),out=buffer.getChannelData(0);
  let seed=1367+length;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Darbeyle uyarılıp kendi hızında sönen tek bir malzeme rezonansı.
  function ring(at,hz,decay,gain){
    const omega=tau*hz/rate,r=Math.exp(-1/(rate*decay)),c=2*r*Math.cos(omega);
    const end=Math.min(length,Math.ceil((at+6*decay)*rate));
    let a=0,b=gain*Math.sin(omega);
    for(let i=Math.floor(at*rate);i<end;i++){
      out[i]+=a;
      const next=c*b-r*r*a;
      a=b;b=next;
    }
  }
  // İki farklı kesim frekansının farkı ile bant sınırlı kırılma sesi.
  function grit(at,duration,attack,lo,hi,gain){
    const start=Math.floor(at*rate),n=Math.min(length-start,Math.ceil(duration*rate));
    const slow=1-Math.exp(-tau*lo/rate),fast=1-Math.exp(-tau*hi/rate);
    let low=0,high=0;
    for(let i=0;i<n;i++){
      const x=2*rand()-1;
      low+=slow*(x-low);high+=fast*(x-high);
      const remaining=1-i/n;
      out[start+i]+=(high-low)*gain*remaining*remaining*Math.min(1,i/(attack*rate));
    }
  }
  function thud(at,hz,gain){
    grit(at,.046,.0008,470,5900,.56*gain);
    grit(at,.34,.002,45,650,1.23*gain);
    ring(at,hz,.078,.38*gain);
    ring(at,hz*1.78,.061,.24*gain);
    ring(at,hz*4.63,.022,.105*gain);
  }
  // Donatı kayarken sürtünme aralıklı kilitlenir. Gerilim boşaldıkça
  // iki eğilme kipinin frekansı birlikte kayar.
  function scrape(at,duration,hz,slide,gain){
    const start=Math.floor(at*rate),n=Math.min(length-start,Math.ceil(duration*rate));
    let phase=0,slip=0;
    for(let i=0;i<n;i++){
      const u=i/n;
      slip=.983*slip+.017*(2*rand()-1);
      phase+=tau/rate*(hz+slide*u)*(1+.25*slip+.024*Math.sin(33*u));
      const env=4*u*(1-u)*(.64+.24*Math.sin(39*u)+.12*Math.sin(79*u));
      out[start+i]+=gain*env*(.68*Math.sin(phase)+.29*Math.sin(2.36*phase)+slip);
    }
  }
  function shower(at,duration,count,glass){
    for(let i=0;i<count;i++){
      const u=rand()**1.5,t=at+duration*u,g=(.04+.16*rand())*(1-.73*u);
      const hz=glass?1620+rand()*4670:190+rand()*802;
      const decay=glass?.014+.032*rand():.005+.008*rand();
      ring(t,hz,decay,g);
      ring(t,hz*1.42,decay*.54,g*.57);
      grit(t,.013+.029*rand(),.0004,glass?2700:400,glass?9510:4200,g*1.21);
      if(i%3===0)ring(t+.034+.079*rand(),hz*1.03,.011,g*.52);
    }
  }
  function dust(at,duration){
    grit(at,duration,.14,240,2380,.34);
    for(let i=0;i<17;i++){
      const u=rand();
      grit(at+u*duration*.76,.06+.16*rand(),.013,730,3000+2050*rand(),.14*(1-u));
    }
  }
  switch(type){
    case 'tear':
      scrape(0,.18,411,515,.19);
      thud(.167,132,.5);
      for(const h of [622,1200,2331,4117])ring(.169,h,.113,.17);
      grit(.164,.27,.001,782,6100,.72);
      break;
    case 'mach':
      // İki kısa basınç darbesi ve ardından uzaklaşan türbülans.
      for(const t of [0,.056]){thud(t,48,1.7);grit(t,.052,.0008,120,4890,1);}
      grit(.03,1.19,.058,36,342,4.2);
      scrape(.015,.51,285,-212,.16);
      break;
    case 'impactDust':
      thud(0,86,.74);shower(.028,.83,30,false);dust(.072,.86);
      break;
    case 'metal':
      grit(0,.55,.01,1920,8900,.56);
      for(let i=0;i<13;i++){
        const t=rand()*.39;
        ring(t,2810+rand()*2810,.012,.15);grit(t,.011,.0006,1660,8610,.56);
      }
      ring(.019,941,.18,.071);
      break;
    case 'fuse':
      grit(0,.456,.017,1505,8740,.54);
      scrape(.015,.208,1711,-484,.064);
      for(let i=0;i<9;i++)grit(rand()*.33,.022,.0007,1250,7550,.43);
      break;
    case 'wood':
      thud(0,131,.84);thud(.113,233,.46);
      for(let i=0;i<9;i++){
        const t=rand()*.29;
        grit(t,.05,.001,820,4960,.42);
        ring(t,318+rand()*770,.028,.085);
      }
      break;
    case 'strain':
      grit(0,.82,.031,94,600,.75);
      scrape(.018,.68,218,142,.13);
      scrape(.24,.43,627,-151,.079);
      for(const t of [.035,.071,.179,.49,.59,.641])thud(t,190+rand()*90,.21);
      break;
    case 'shear':
      grit(0,.11,.001,1100,8400,.86);
      thud(.008,124,.51);
      scrape(.013,.33,942,-529,.174);
      ring(.041,1846,.082,.143);
      ring(.046,732,.091,.123);
      shower(.088,.35,13,false);
      break;
    case 'collapse':
      grit(0,1.78,.066,19,137,3.65);
      thud(.002,62,.81);
      thud(.075,44,1.1);
      thud(.193,74,.71);
      for(let i=0;i<8;i++)thud(.29+rand()*.77,54+rand()*86,.19+.32*rand());
      scrape(.12,.53,283,-98,.078);
      shower(.105,1.43,49,false);
      dust(.16,1.8);
      break;
    case 'glass':
      grit(0,.176,.001,1240,9660,.79);
      ring(.002,873,.022,.32);
      ring(.003,2197,.04,.235);
      shower(.007,.17,34,true);
      shower(.176,.91,42,true);
      break;
    case 'column':
      thud(0,106,.99);
      thud(.037,68,.76);
      grit(.026,.74,.009,30,177,1.96);
      scrape(.058,.27,497,-148,.126);
      shower(.043,.64,26,false);
      dust(.09,.99);
      break;
    case 'stone':
      thud(0,181,.73);
      thud(.064,266,.35);
      shower(.022,.47,15,false);
      break;
  }
  // Kısa, tizleri sönmüş duvar yansımaları. Başlangıç ve bitiş sessizdir.
  let peak=.001,reflection=0,dc=0;
  for(let i=0;i<length;i++){
    const tap=(i>=653?out[i-653]*.139:0)+(i>=1421?out[i-1421]*.081:0);
    reflection+=.48*(tap-reflection);
    const y=out[i]+reflection;
    dc+=.0049*(y-dc);
    out[i]=(y-dc)*Math.min(1,(length-1-i)/720);
    peak=Math.max(peak,Math.abs(out[i]));
  }
  for(let i=0;i<length;i++)out[i]*=.91/peak;
  return buffer;
}

export function labAcoustics(context,output){
  const bank=new Map(),last=new Map(),voices=[];
  const capacity=6;
  // Geri sayımda her boş çalışma aralığına tek bir tını bırak. Erken
  // gelen bir temas yalnızca gereksinim duyduğu kaynağı hazırlar.
  function prepare(type){
    if(!bank.has(type))bank.set(type,synthesize(context,type));
    return bank.get(type);
  }
  if(typeof window!=='undefined'){
    const queue=Object.keys(materials);
    function warm(){
      if(context.state==='closed'||!queue.length)return;
      const next=()=>{prepare(queue.shift());warm();};
      if(window.requestIdleCallback)window.requestIdleCallback(next,{timeout:410});
      else window.setTimeout(next,74);
    }
    warm();
  }
  function channel(){
    const low=context.createBiquadFilter(),gain=context.createGain(),pan=context.createStereoPanner();
    low.type='lowpass';low.Q.value=.63;
    low.connect(gain);gain.connect(pan);pan.connect(output);
    const echo=context.createGain(),delay=context.createDelay(.06);
    echo.gain.value=0;delay.delayTime.value=.026;
    pan.connect(delay);delay.connect(echo);echo.connect(output);
    const v={low,gain,pan,echo,source:null,release:0};
    voices.push(v);
    return v;
  }
  function hit(type,position,force=1,path=0){
    if(context.state!=='running'||!Object.hasOwn(materials,type)||!(force>0))return;
    const [ ,gain,gap,range,polyphony]=materials[type],now=context.currentTime;
    if(now-(last.get(type)??-10)<gap)return;
    const {x,y,z}=position,d=Math.hypot(x,y,z);
    if(!Number.isFinite(d)||d>range*5)return;
    let active=0,same=0,lane;
    for(const v of voices){
      if(!v.source){lane=v;continue;}
      active++;
      if(v.type===type)same++;
    }
    // Son iki kanalı büyük taşıyıcı hasarı ve kat göçmesine ayır.
    const cap=type==='collapse'||type==='mach'?capacity:type==='column'?capacity-1:capacity-2;
    if(active>=cap||same>=polyphony)return;
    last.set(type,now);
    const buffer=prepare(type);
    lane??=channel();
    const strength=Math.min(3,force);
    const start=Math.max(lane.release,context.currentTime+Math.min(.32,d/343));
    const behind=Math.max(0,z/Math.max(1,d));
    const blocked=path&1,inside=path&2;
    lane.echo.gain.setValueAtTime(inside?.235:0,start);
    const volume=gain*(blocked?.46:1)*Math.sqrt(strength)*(1-.22*behind)/(1+d/range);
    const cutoff=(1150+10700/(1+d*.038))*(1-.52*behind);
    lane.low.frequency.setValueAtTime(Math.min(cutoff,blocked?1460:context.sampleRate*.46),start);
    lane.pan.pan.setValueAtTime(.91*x/Math.max(2,d),start);
    lane.gain.gain.setValueAtTime(volume,start);
    const source=context.createBufferSource();
    source.buffer=buffer;
    source.playbackRate.value=(.94+.12*Math.random())*Math.pow(Math.max(.4,strength),-.095);
    source.connect(lane.low);
    source.onended=()=>{
      source.disconnect();
      if(lane.source===source)lane.source=null;
    };
    lane.source=source;
    lane.type=type;
    source.start(start);
  }
  function clear(){
    const now=context.currentTime;
    last.clear();
    for(const v of voices){
      if(!v.source)continue;
      v.release=now+.012;
      v.echo.gain.cancelScheduledValues(now);
      v.echo.gain.setValueAtTime(0,now);
      v.low.frequency.cancelScheduledValues(now);
      v.pan.pan.cancelScheduledValues(now);
      const param=v.gain.gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value,now);
      param.linearRampToValueAtTime(0,v.release);
      v.source.stop(v.release);
      v.source=null;
    }
  }
  return {hit,clear};
}
