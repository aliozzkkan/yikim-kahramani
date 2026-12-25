// Oyun açılırken tek seferlik işçi. Her etkiyi ayrı ayrı düzinelerce Web Audio
// düğümü ile çalmak yerine katmanları burada bir mono örneğe indiriyoruz.
import {styles} from './heroes/index.js?v=157';
const TAU=2*Math.PI, rates={};
let RATE=48000;
const samples = {};
let seed = 1789, wave;
const rnd = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
const between = (lo,hi) => lo + rnd() * (hi-lo);
function clip(name, seconds, render, drive = 1) {
  wave = new Float32Array(Math.round(seconds*RATE));
  render();
  // Kısa tepeleri sıkıştır, tampon uçlarında klik oluşmasın.
  let peak=.001;
  for (let i=0;i<wave.length;i++) {
    wave[i] = Math.tanh(wave[i]*drive)*Math.min(1,i/12,(wave.length-1-i)/96);
    peak = Math.max(peak,Math.abs(wave[i]));
  }
  const k=.91/peak;
  for (let i=0;i<wave.length;i++) wave[i]*=k;
  samples[name]=wave;rates[name]=RATE;
}

// Zamanla azalan rezonans, perde kayması ve frekans modülasyonu.
function ring(start,duration,amp,hz,tailHz=hz,attack=.001,fm=0,depth=0) {
  const offset=Math.round(RATE*start), n=Math.min(wave.length-offset,Math.round(RATE*duration));
  let phase=0, freq=hz;
  const slope=(tailHz/hz)**(1/(RATE*duration));
  const fall=Math.exp(-6.4/(RATE*duration)), rise=1/(RATE*attack);
  for(let i=0;i<n;i++) {
    phase+=TAU*freq/RATE;
    const mod=fm?depth*Math.sin(TAU*fm*i/RATE):0;
    wave[offset+i]+=Math.sin(phase+mod)*amp*Math.min(1,i*rise);
    freq*=slope;
    amp*=fall;
  }
}

// İki tek kutuplu süzgeçten geçen gürültü. Sürtünme, basınç ve kırılma için
// bant genişliği, kesim frekansı ve zarfı birbirinden bağımsız.
function air(start,duration,amp,low,high,endHz=high,attack=.001,fade=6) {
  const offset=Math.round(RATE*start), n=Math.min(wave.length-offset,Math.round(RATE*duration));
  const fall=Math.exp(-fade/(RATE*duration)), rise=1/(RATE*attack);
  const highPass=1-Math.exp(-TAU*low/RATE), lowPass=1-Math.exp(-TAU*high/RATE);
  const slope=((1-Math.exp(-TAU*endHz/RATE))/lowPass)**(1/(RATE*duration));
  let lo=0, hi=0, k=lowPass;
  for(let i=0;i<n;i++) {
    hi+=k*(rnd()*2-1-hi);
    lo+=highPass*(hi-lo);
    wave[offset+i]+=(hi-lo)*amp*Math.min(1,i*rise);
    k*=slope;
    amp*=fall;
  }
}

function rubble(start,duration,count,strength) {
  for(let i=0;i<count;i++) {
    const u=rnd(), at=start+u*duration;
    const size=between(.45,1.6), level=strength*(1-u*.91)*between(.3,1);
    air(at,.17*size,level,140,4400/size,690);
    ring(at,.15*size,level*.58,360/size,200/size);
    ring(at+.014,.08,level*.31,690/size,473/size);
  }
}
function shock(t,k) {
  air(t,.091,1.28*k,260,9700,235);
  ring(t,.114,.6*k,184,41);
  air(t+.007,.33,2.2*k,62,2350,172,.003);
  ring(t+.023,1.42,.87*k,73,27,.007);
  air(t+.051,1.8,3.5*k,25,246,80,.054,4.5);
}
function arc(t,k) {
  for(let i=0;i<9;i++) {
    const p=t+between(.005,.125);
    air(p,between(.016,.135),k*between(.25,1.3),700,10100,1520);
  }
  ring(t,.43,.33*k,110,42,.001,651,3.9);
}
function horn(t,f,k) {
  for(const ratio of [1,1.23,2.01,3.03]) ring(t,1.5,k/ratio,f*ratio,f*ratio*.94,.055,4,.4);
}

clip('boom',3.1,()=>{
  shock(0,1);
  shock(.089,.55);
  air(.12,2.55,1.85,35,1290,114,.092,4);
  ring(.126,1.1,.18,337,86,.07,21,1.8);
  shock(.382,.23);
  rubble(.18,2.43,45,.33);
},1.24);
clip('rumble',2.74,()=>{
  air(0,2.6,2.72,26,382,119,.167,2.7);
  ring(.044,2.11,.34,111,29,.19,27,1.5);
  air(.087,1.73,.97,130,2100,263,.23,3);
  rubble(.04,2.4,79,.41);
  for(let i=0;i<8;i++) ring(rnd()*1.11,.74,.28,between(66,148),32,.006);
},1.4);
clip('punch',.63,()=>{
  air(0,.081,1.32,590,4310,760);
  ring(.002,.13,.84,232,52);
  ring(.007,.48,.87,106,32);
  air(.012,.36,1.32,42,791,259,.014);
  air(.046,.177,.41,365,2349,306,.003);
},1.08);
clip('swing',.36,()=>{
  air(0,.18,.96,155,433,3225,.042,3);
  air(.058,.26,1,106,2203,190,.018);
});
clip('crack',.6,()=>{
  air(0,.08,1,570,7900,290);
  ring(.006,.28,.47,137,58);
  rubble(.03,.35,10,.67);
  air(.057,.54,1.22,50,1489,220,.021);
});
clip('brick',.45,()=>{
  air(0,.15,1.55,245,2582,463);
  ring(.007,.22,.57,195,111);
  rubble(.021,.29,8,.7);
});
clip('glass',1.04,()=>{
  air(0,.154,.97,305,10920,3121);
  air(.021,.59,.59,2092,10250,9301,.019);
  for(let i=0;i<54;i++) {
    const u=rnd()**2, f=between(1790,6200);
    const amp=between(.024,.14)*(1-.68*u);
    ring(u*.816,.18+u*.1,amp,f,f*.98);
    ring(.018+u*.816,.072,amp*.63,f*1.55);
    air(u*.816,.07,.17,2180,8620);
  }
});
clip('sizzle',.38,()=>{
  air(0,.36,.58,1120,6920,4708,.015);
  for(let j=0;j<20;j++) air(rnd()*.25,rnd()*.035+.01,rnd(),1228,9790);
});
clip('cut',.51,()=>{
  air(0,.46,.77,615,3192,1420,.009);
  for(const f of [510,912,1284,2011]) ring(.003,.47,.18,f,f*.54,.009,93,2.3);
});
clip('slam',1.49,()=>{
  shock(0,.85);
  air(.018,1.4,1.09,127,1680,138,.03,5);
  ring(.007,1.1,.41,438,37,.018,53,1.4);
});
clip('sonic',2.22,()=>{
  // Çift basınç darbesi ve ardından hızla alçalan kuyruk.
  for(const t of [0,.074]) {
    air(t,.094,1.42,270,10800,363);
    ring(t,.24,1,126,32);
    air(t+.012,.28,1.58,31,1551,111);
  }
  air(.096,2.04,3.9,28,497,117,.12,5);
  ring(.16,1.5,.58,76,29,.1);
});
clip('zap',.37,()=>{
  ring(0,.24,.56,1310,187,.002,123,4.1);
  air(.002,.19,.82,2206,8526,2304);
  ring(.027,.28,.42,228,114);
});

clip('solar',1.45,()=>{
  for(const f of [242,369,486]) ring(0,.75,.29,f,f*4.03,.137,16,.87);
  air(.023,.62,.54,482,1570,8960,.136,3.8);
  ring(.137,1.18,.87,144,46,.014);
  air(.14,1.22,1.1,105,5890,388,.04);
});
clip('titan',1.87,()=>{
  for(let j=0;j<6;j++){
    const t=j*.066, k=1-j*.093;
    air(t,.26,k,115,3570-j*340,230);
    ring(t,.88,k*.61,118-j*12,38-j*2);
  }
  rubble(.034,1.42,31,.45);
  air(.12,1.68,2.29,37,292,118,.101);
});
clip('vega',.89,()=>{
  air(0,.17,.91,1112,7983,3525);
  ring(0,.36,.47,1792,338,.003,69,3);
  for(let i=0;i<10;i++) ring(.018+i*.025,.034,.21,1590-i*71);
  ring(.269,.54,.44,312,122,.004,283,1.5);
  air(.28,.4,.64,374,4893,630);
});
clip('volta',1.93,()=>{
  arc(0,1);
  arc(.12,.8);
  arc(.24,.6);
  air(.076,1.8,2.7,28,610,142,.11,4.2);
  ring(.173,1.33,.56,88,34,.05,71,2.1);
});
clip('vortex',1.31,()=>{
  air(0,.53,.92,219,982,5761,.14,4);
  ring(.003,.38,.22,193,917,.092,29,1.31);
  air(.092,1.2,1.05,127,4465,192,.042);
  ring(.12,.77,.36,780,82,.02,374,2.9);
});
clip('pulse',1.49,()=>{
  for(const t of [0,.105,.21]) {
    air(t,.39,.94,247,8334,951);
    ring(t,.38,.57,142,54);
    ring(t+.012,1.03,.15,between(469,634),2149,.041,139,.76);
    air(t+.04,1.18,.93,81,1641,316,.077);
  }
});
// Farklı patlamaların ilk geçişleri, gövde basıncı ve kuyrukları.
// Örnek aralarında yeniden kullanılan ses düğümlerinde katman açılmaz.
clip('fuel',3.55,()=>{
  shock(0,.97);shock(.117,.57);
  air(.056,2.91,2.65,45,2690,172,.077,4);
  for(let i=0;i<13;i++){
    const u=rnd(), f=between(640,3800);
    ring(.11+u*1.04,.53,.23*(1-u),f,f*.36,.001,103,1.23);
    air(.074+u*1.46,.16,.46,384,8900,1070);
  }
  rubble(.37,2.84,47,.48);
},1.18);
clip('kinetic',2.13,()=>{
  air(0,.088,1.52,348,13900,536);
  ring(.002,.66,1.31,143,36,.003,39,.35);
  ring(.047,1.58,.65,78,32,.015);
  air(.025,1.84,3.8,23,959,108,.067,4.2);
  for(let i=1;i<=4;i++)air(i*.071,.35,.62/i,120,3885,198);
  rubble(.085,1.65,74,.81);
},1.29);
clip('rocket',1.73,()=>{
  air(0,.17,1.1,453,13500,770);
  ring(.002,.38,.84,296,44);
  shock(.027,.82);
  air(.067,1.41,1.39,83,3280,188,.042);
  for(let i=0;i<7;i++)ring(.12+rnd()*.24,.42,.11,between(871,3630),between(131,829),.004,222,1.8);
});
clip('marine',3.97,()=>{
  shock(.001,.9);shock(.21,.54);
  for(const hz of [81,129,165,251])ring(.023,2.38,.29,hz,hz*.62,.035,17,1.3);
  air(.185,3.59,1.34,83,5175,411,.19,3.7);
  for(let i=0;i<73;i++){
    const t=between(.32,3.1);
    air(t,.19,.22,751,6103,851);
    ring(t,.081,.06,between(390,783),1481,.003);
  }
});
clip('electric',1.44,()=>{
  arc(0,.88);shock(.009,.52);
  ring(.034,1.34,.31,1452,71,.018,114,1.8);
  for(let i=0;i<8;i++)arc(.1+i*.11,.43/(1+i*.56));
});
const tools={air,ring,shock,rubble,arc};
for(const [id,style] of Object.entries(styles)){
  clip('strike-'+id,.81,()=>{
    air(.002,.08,.67,515,9620,819);
    ring(.012,.26,.64,171,51);
    style.sound(tools,false);
  });
  clip('boost-'+id,1.06,()=>style.sound(tools,true));
}
// Uzun ortam döngülerinde belleği koru.
RATE=24000;
clip('horn',1.95,()=>{ horn(.01,388,.67);horn(.32,388,.59); });
clip('ferry',3.72,()=>{
  for(const f of [128,159,256,319]) ring(.04,3.55,.6,f,f*.98,.49,2,.45);
  air(0,3.63,.3,70,1400,379,.36);
});
clip('siren',5.13,()=>{
  for(let i=0;i<4;i++) {
    ring(i*1.04,2.38,.41,624,1266,.206,1.3,13);
    ring(i*1.04+.51,2.41,.39,963,433,.25,1.6,9);
  }
});
// Kıyı uğultusu ve motorlar için sabit ses duvarı. Tane aralıkları döngüye kilitlenir.
clip('city',6,()=>{
  air(0,6,.56,42,390,390,.1,0);
  air(0,6,.14,180,2250,2250,.12,0);
  for(let i=0;i<6;i++) {
    const t=.21+i*.7;
    ring(t,1.9,.029,between(114,192),89,.31,37,1.1);
    air(t,1.92,.118,147,1414,780,.29,3.6);
  }
});
clip('coast',7.1,()=>{
  air(0,7.09,.29,37,487,487,.14,0);
  for(const t of [0,1.81,3.16,5.01]) {
    air(t,2.91,.42,118,3129,2080,.6,3);
    air(t+.31,2.48,.29,732,5914,3537,.55,3.2);
  }
});
clip('rotor',2,()=>{
  for(let i=0;i<wave.length;i++) {
    const a=TAU*i/RATE;
    const rotor=.6+.28*Math.cos(a*53)+.12*Math.cos(a*55);
    wave[i]=rotor*(.35*Math.sin(a*106)+.23*Math.sin(a*216)+.13*Math.sin(a*317)+.12*Math.sin(a*761)+.23*(rnd()-.5));
  }
});
const transfer=Object.values(samples).map(w=>w.buffer);
postMessage({rate:RATE,rates,samples},transfer);
self.close();
