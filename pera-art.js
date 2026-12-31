// Cephe yazıları ve kurşunlu cam aynı dokuya bir kez çizilir. Çiçek
// Pasajı'ndaki büyük alınlık için dört satır yüksekliğinde ayrı bir göz.
export function lettering(c,title,[use,,,accent]){
  if(title==='AY YILDIZ'||title==='SİNEMA MÜZESİ'){
    const flag=title==='AY YILDIZ';
    c.fillStyle=flag?'#d50919':'#ece9d7';c.fillRect(0,0,512,96);
    c.translate(252,47);c.scale(7.1,1);
    if(flag){
      for(const [x,r,ink] of [[-9,19,'#ffffff'],[-4,15,'#d50919']]){
        c.fillStyle=ink;c.beginPath();c.arc(x,0,r,0,2*Math.PI);c.fill();
      }
      c.fillStyle='#fff';c.beginPath();
      for(let k=0;k<10;k++){
        const a=k*Math.PI/5,r=k%2?4:10;c.lineTo(16-r*Math.cos(a),r*Math.sin(a));
      }
      c.fill();
    }else{
      c.fillStyle='#b72228';
      for(let i=-1;i<=1;i++)c.fillRect(i*11-4,-14+i*4,8,28);
      c.textAlign='center';c.fillStyle='#222';c.font='bold 7px sans-serif';c.fillText('SİNEMA MÜZESİ',0,31);
    }
    return;
  }
  const stone=title==='ATLAS SİNEMASI'||title==='İSTANBUL SİNEMA MÜZESİ';
  const floral=title==='ÇİÇEK PASAJI',cinema=title==='HALEP PASAJI';
  const modern=['AKBANK','VODAFONE','TÜRK TELEKOM','MAVİ','LC WAIKIKI','DESA'].includes(title);
  const color='#'+accent.toString(16).padStart(6,'0');
  c.fillStyle=stone?'#ccbfab':color;c.fillRect(0,0,512,96);
  const varnish=c.createLinearGradient(0,0,0,96);
  varnish.addColorStop(0,'#0c00005c');varnish.addColorStop(.31,'#ffecdc13');
  varnish.addColorStop(1,'#12080459');
  c.fillStyle=varnish;c.fillRect(0,0,512,96);
  c.textAlign='center';c.textBaseline='middle';
  if(!modern&&!stone){
    c.strokeStyle=floral?'#41211a':'#d9b57e';c.lineWidth=2;
    c.strokeRect(6,6,500,84);
    for(const x of [16,496])for(const y of [16,80]){
      c.fillStyle='#edd4a0';c.beginPath();c.arc(x,y,3.1,0,Math.PI*2);c.fill();
    }
  }
  const plain=floral||stone||modern||cinema;
  const text=floral?'Çiçek Pasajı':stone||cinema?[...title].join(' '):title;
  c.font=floral?'italic bold 76px serif':modern?'bold 65px sans-serif':stone?'bold 55px sans-serif':'bold 51px serif';
  c.shadowColor='#100704';c.shadowBlur=3;c.shadowOffsetY=3;
  c.fillStyle=stone?'#18151a':modern?'#ffffff':floral?'#dca665':'#ffedbd';
  c.fillText(text,256,plain?52:39,467);
  if(!plain){
    c.font='bold 18px sans-serif';c.fillStyle='#eccea3';
    c.fillText([...use].join(' '),256,74,337);
  }else if(cinema){
    c.fillStyle='#fff8bd';
    for(let x=22;x<500;x+=13)for(const y of [13,83])c.fillRect(x,y,4,4);
  }
}

export function stainedGlass(c){
  c.save();c.translate(256,0);
  c.fillStyle='#ccc3b3';c.fillRect(-256,0,512,384);
  const path=(d,fill,width=3,stroke='#292426')=>{
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);
    return p;
  };
  const arch=path('M-248 384V218C-248 -53 248 -53 248 218V384Z','#375e5d',12);
  c.clip(arch);
  path('M-111 384V172Q-106 25 0 21Q106 25 111 172V384Z','#87aba4',9);
  path('M-103 220Q-100 115 0 111Q100 115 103 220L101 279Q55 327 43 371H-43Q-55 327 -101 279Z','#c6cab3',6);
  for(const s of [-1,1]){
    c.save();c.scale(s,1);
    for(let j=0;j<3;j++){
      c.save();c.translate(146,123+j*99);
      path('M-20 63C37 70 86 5 44 -6C13 -16 11 23 41 22',null,4,'#bdae80');
      path('M-11 51Q-4 6 17 43Q15 66 -11 51Z','#a38949');
      c.restore();
    }
    path('M0 337C9 288 105 340 65 346C45 349 32 305 81 274',null,5);
    path('M2 113C16 67 59 79 84 106Q68 76 48 61Q24 50 2 113Z','#9c4534');
    for(let k=0;k<3;k++){
      c.save();c.translate(0,238);c.rotate(.1+.45*k);
      path('M0 0C76 -74 -39 -40 0 -88',null,4,'#253d29');
      path('M0 -28Q-28 -36 -27 -54Q2 -54 0 -28Z','#55754c');
      for(let i=-2;i<=2;i++){
        c.save();c.translate(0,-83);c.rotate(i*.48);
        path('M0 0Q-11 -19 1 -24Q15 -14 0 0Z',i%2?'#b05337':'#84252a',1.7);
        c.restore();
      }
      c.restore();
    }
    c.restore();
  }
  path('M-53 222H53Q45 252 9 260L22 276H-22L-9 260Q-45 252 -53 222Z','#254f56',5);
  path('M-53 226H53M-41 243H41M-17 270H17',null,5,'#bb8e45');
  for(let x=-248;x<255;x+=15)for(let y=0;y<384;y+=12){
    c.fillStyle=(x*117+y*71)%17<0?'#fffad111':'#00233716';c.fillRect(x,y,14,11);
  }
  c.fillStyle='#202121';
  for(const x of [-113,113])c.fillRect(x-4,0,8,384);
  for(const y of [113,282,373])c.fillRect(-255,y,510,9);
  c.restore();
}
