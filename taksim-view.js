// Taksim Meydanı. Yerel X, Gezi’den Sıraselviler’e, -Z AKM’ye gider.
// Bütün ölçüler metredir. Aynı dönüşüm taksim-layout.js’deki çarpışmalara uygulanır.
import * as T from './vendor/three.module.min.js';
import {origin,plazaYaw,akmZ,mosqueX,mosqueZ,perimeter,benches} from './taksim-layout.js?v=182';
import {buildAKM} from './taksim-akm.js?v=182';
import {monument} from './taksim-monument.js?v=182';
import {buildMosque} from './taksim-mosque.js?v=182';

const pi=Math.PI,tau=pi*2,iron=0x293033,warm=0xdbac5f,ivory=0xeee4d5;
function place(parent,x,z,yaw=0){
  const g=new T.Group();g.position.set(x,0,z);g.rotation.y=yaw;parent.add(g);return g;
}
function geometry(positions,uv,index){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();return g;
}

// Tabanın kavisli bordürü, boşluklu çiçeklikler ve demir parmaklık tek
// seferde örülür. Her çiçek için bir sahne nesnesi oluşturmaya gerek yok.
function parterre(group,mobile,paint,random){
  const p=[],uv=[],idx=[],rgb=[],segments=mobile?64:112;
  function arc(r0,y0,r1,y1,col,a=0,b=tau){
    const n=p.length/3,count=Math.ceil((b-a)/tau*segments),tint=new T.Color(col);
    for(let i=0;i<=count;i++){
      const t=a+(b-a)*i/count,c=Math.cos(t),s=Math.sin(t);
      for(const [r,y] of [[r0,y0],[r1,y1]]){
        p.push(c*r,y,s*r);uv.push(c*r*.22,s*r*.22);rgb.push(tint.r,tint.g,tint.b);
      }
      if(i<count){const j=n+2*i;idx.push(j,j+2,j+1,j+1,j+2,j+3);}
    }
  }
  arc(0,.032,23.4,.032,0xd29a80);
  // Kaidenin tabanına ve bordürlere güneşten bağımsız temas gölgesi.
  arc(0,.129,3.81,.129,0x997b64);
  arc(3.81,.129,5.52,.129,0xd4c6b8);
  arc(5.52,.129,5.7,.047,ivory);
  for(const r of [5.96,10.82,22.5])arc(r,.039,r+.165,.039,0xf7dac1);
  const fp=[],fu=[],fi=[];
  for(let q=0;q<4;q++){
    const a=q*pi/2+.149,b=(q+1)*pi/2-.149;
    for(const [r,w,y,c] of [[11.2,10.62,.153,0x778d42],[11.02,.28,.19,ivory],[21.73,.25,.19,ivory],
      [12,.76,.167,0x435022],[19.98,1.35,.169,0x485927]])
      arc(r,y,r+w,y,c,a,b);
    for(const r of [11.05,21.96]){
      arc(r,.04,r,.19,0xbaa797,a,b);
      const n=fp.length/3;
      for(let j=0;j<=20;j++){
        const t=a+(b-a)*j/20;
        for(const y of [.171,.62]){
          fp.push(r*Math.cos(t),y,r*Math.sin(t));fu.push(r*(t-a)*.59,y>.3?1:0);
        }
        if(j<20){const i=n+j*2;fi.push(i,i+1,i+2,i+2,i+1,i+3);}
      }
    }
  }
  const g=geometry(p,uv,idx);g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const grain=paint(512,512,c=>{
    c.fillStyle='#f4f1ed';c.fillRect(0,0,512,512);
    for(let i=0;i<13000;i++){
      c.fillStyle=i%3?'#3e30140f':'#ffffff6b';c.fillRect(random()*512,random()*512,3,2);
    }
    for(let i=0;i<3800;i++){
      c.fillStyle=i%3?'#64523726':'#fffffff0';
      c.fillRect(512*random(),512*random(),2,5);
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  const bed=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,map:grain,side:T.DoubleSide}));
  bed.receiveShadow=true;group.add(bed);
  const rail=paint(512,128,c=>{
    c.strokeStyle='#ddd9c9';c.lineWidth=6;
    for(let x=0;x<512;x+=64){
      c.beginPath();c.moveTo(x,128);c.lineTo(x,53);c.arc(x+32,53,32,pi,2*pi);c.lineTo(x+64,128);c.stroke();
    }
    for(const y of [36,100])c.fillStyle='#dbdacc',c.fillRect(0,y,512,5);
    c.fillRect(0,0,11,128);c.fillRect(501,0,11,128);
  });
  rail.wrapS=T.RepeatWrapping;
  group.add(new T.Mesh(geometry(fp,fu,fi),new T.MeshLambertMaterial({map:rail,side:T.DoubleSide,alphaTest:.38})));
  // İki yaprak düzlemi ile üstten görülen taç yapraklar aynı çizimde.
  // Dört farklı çiçek öbeği ortak dokudan okunur.
  const petals=paint(512,512,c=>{
    const oval=(x,y,w,h,a,color)=>{
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,a,0,tau);c.fill();
    };
    for(let n=0;n<4;n++){
      c.save();c.translate(256*(n%2),256*(n>>1));
      const hue=[354,45,17,338][n];
      for(let i=0;i<220;i++){
        const x=15+226*random(),y=61+random()*176;
        oval(x,y,3+random()*9,11+random()*23,random()*pi,'hsl('+(67+random()*41)+',52%,'+(21+random()*19)+'%)');
      }
      for(let i=0;i<58;i++){
        const x=19+218*random(),y=21+random()*151+.37*Math.abs(x-128),r=5+random()*10;
        for(let j=0;j<6;j++){
          const a=j*pi/3;
          oval(x+r*.48*Math.cos(a),y+r*.49*Math.sin(a),r*.71,r*.5,a,'hsl('+hue+',88%,'+(39+random()*24)+'%)');
        }
        oval(x,y,r*.3,r*.3,0,'#ffd15b');
      }
      c.restore();
    }
  });
  const pos=[],tex=[],tri=[];
  for(const side of [0,1,2]){
    const j=pos.length/3;
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      const x=a-.5;
      if(side===2)pos.push(x,.32,b-.5);
      else pos.push(side?0:x,b*.53,side?x:0);
      tex.push(a,b);
    }
    tri.push(j,j+1,j+2,j,j+2,j+3);
  }
  const colors=[],flower=geometry(pos,tex,tri);
  const leaves=new T.MeshLambertMaterial({map:petals,side:T.DoubleSide,alphaTest:.48});
  leaves.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 blossom;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vMapUv=(blossom+uv*.97+.015)*.5;');
  };
  const count=mobile?104:137;
  const blooms=new T.InstancedMesh(flower,leaves,count*4);
  const matrix=new T.Matrix4();
  for(let q=0;q<4;q++)for(let i=0;i<count;i++){
    const n=q*count+i,inner=i<count*.28;
    const t=q*pi/2+.175+random()*(pi/2-.35);
    const r=inner?12.45:20.22+random()*.86;
    const size=.65+random()*.37;
    matrix.makeRotationY(t+random()*pi).scale(new T.Vector3(size,.74+random()*.44,size));
    matrix.setPosition(Math.cos(t)*r,.145,Math.sin(t)*r);
    const kind=(inner?1:Math.floor(t*12))%4;
    colors.push(kind%2,kind>>1);
    blooms.setMatrixAt(n,matrix);
  }
  flower.setAttribute('blossom',new T.InstancedBufferAttribute(new Float32Array(colors),2));
  blooms.receiveShadow=true;
  group.add(blooms);
  return blooms;
}

// Yakındaki camların bakışa göre parlaması ve akşam aydınlatması için
// bütün çevre adaları ortak bir pencere dokusu kullanır.
function skyline(group,b,paint,random){
  const {box,label}=b,p=[],uv=[],idx=[],kind=[],rand=[];
  const tile=paint(512,768,c=>{
    for(let n=0;n<5;n++){
      c.save();c.translate(0,n*128);
      const tower=n===4;
      c.fillStyle=['#eedfc7','#b19881','#e0d9cc','#bac8ca','#879697'][n];
      c.fillRect(0,0,512,128);
      for(let j=0;j<4;j++){
        c.save();c.translate(128*j,0);
        const x=tower?8:n===3?4:22,w=128-x*2,y=tower?4:12,h=tower?110:88;
        c.fillStyle='#291f1857';c.fillRect(x-5,y-4,w+10,h+9);
        const grad=c.createLinearGradient(0,y,0,y+h);
        grad.addColorStop(0,tower?'#497385':'#85969d');grad.addColorStop(.52,'#2a414d');
        grad.addColorStop(.53,'#273239');grad.addColorStop(1,'#463d37');
        c.fillStyle=grad;c.fillRect(x,y,w,h);
        c.fillStyle='#c7c0ab';c.fillRect(62,y,3,h);c.fillRect(x,y+22,w,2);
        if(!tower&&n<3){
          c.fillStyle='#f3dfbd';c.fillRect(x-9,y+h,w+18,5);
          c.fillStyle='#2e2b2a';c.fillRect(x-7,y+h+6,w+14,2);
          for(let k=-1;k<=1;k++)c.fillRect(x+k*9+41,y+h+9,3,9);
          if(j%2)for(let k=0;k<12;k++)c.fillRect(x+7*k,y+61,2,25);
          c.fillRect(x,y+61,w,3);
        }
        c.fillStyle='#00000029';c.fillRect(0,0,128,5);c.fillRect(0,122,128,6);
        c.restore();
      }
      c.restore();
    }
    // Giriş katında camın arkasına ışıklı raf ve kapı sıraları çiz.
    c.translate(0,640);
    const glass=c.createLinearGradient(0,0,0,128);
    glass.addColorStop(0,'#292a30');glass.addColorStop(.63,'#574537');glass.addColorStop(1,'#2c3136');
    c.fillStyle=glass;c.fillRect(0,0,512,128);
    for(let k=0;k<4;k++){
      c.save();c.translate(128*k,0);
      c.fillStyle='#ffdea3';c.fillRect(24,17,80,2);
      if(k!==2){
        for(let r=0;r<3;r++){
          for(let j=0;j<15;j++){
            const h=5+random()*12;
            c.fillStyle=['#a77448','#c6a57d','#865248','#64473a','#716458'][j*r%5];
            c.fillRect(11+j*7.4,61+r*21-h,4+random()*3,h);
          }
          c.fillStyle='#d1a879';c.fillRect(9,61+r*21,110,2);
        }
      }else{
        c.strokeStyle='#a09183';c.lineWidth=2;
        c.strokeRect(26,35,76,92);c.fillStyle='#cab294';c.fillRect(64,35,2,92);c.fillRect(58,68,3,22);
      }
      c.fillStyle='#93bfd73a';c.beginPath();c.moveTo(2,0);c.lineTo(104,0);c.lineTo(52,128);c.lineTo(0,128);c.fill();
      c.fillStyle='#202227';for(const x of [0,62,125])c.fillRect(x,0,3,128);
      for(const y of [0,29,123])c.fillRect(0,y,128,5);
      c.restore();
    }
  });
  const colors=[0xe8d9bd,0xc2b09c,0xd6cebf,0xb8bfc0,0x68767a];
  // Arka sıralar meydan çıkışlarının uzaktaki silueti. Tek yüz tamponunu
  // paylaşır, oyun alanının dışında fizik nesnesi oluşturmaz.
  const blocks=perimeter.slice();
  for(const side of [-1,1])for(let i=0;i<11;i++){
    blocks.push([side*(115+random()*16),-266+34*i,-side*pi/2,34.5,16+random()*21,54,i%4]);
  }
  for(let i=0;i<5;i++)blocks.push([-105+33*i,113,pi,33.5,15+random()*12,32,i%3]);
  for(let i=0;i<7;i++)blocks.push([-108+34*i,-309,0,35,24+random()*14,34,i%4]);
  const signs=['SIRASELVİLER','TAKSİM','GÜMÜŞSUYU','BEYOĞLU','THE MARMARA','',
    'CUMHURİYET','TAKSİM','POINT HOTEL','TALİMHANE','G E Z İ','DİVAN',
    'G E Z İ','KÜTÜPHANE','İSTİKLAL','BEYOĞLU','SIRASELVİLER','TAKSİM'];
  for(const [i,[x,z,a,w,h,d,id]] of blocks.entries()){
    const near=i<perimeter.length;
    const s=Math.sin(a),c=Math.cos(a),X=(u,v)=>x+c*u+s*v,Z=(u,v)=>z-s*u+c*v;
    const panel=(u,v,y,l,t,depth,col)=>box(col,X(u,v),y,Z(u,v),l,t,depth,a);
    panel(0,-d/2,h-.18,w+.49,.46,d+.53,colors[id]);
    if(near)panel(0,-d/2,h+.38,w-.67,.72,d-.93,colors[id]);
    if(id===4){
      panel(0,-d/2,h+1.7,w-2.6,2.55,d-4,0xaaa798);
      for(let i=-2;i<=2;i++)panel(i*5,-9,h+3.68,.081,7+Math.abs(i),.084,iron);
      label('THE MARMARA',X(0,.34),h-1.87,Z(0,.34),w*.71,2.76,a,'#233746','#fff6db',true);
    }
    if(id<4&&near){
      const ink=[0x26373e,0x764134,0x46494a,0x28313c][id];
      panel(0,.2,3.93,w,.47,.8,colors[id]);
      panel(0,.37,3.3,w,.85,.9,ink);
      panel(0,1.26,2.98,w*.85,.124,1.05,ink);
      if(signs[i])label(signs[i],X(0,.84),3.32,Z(0,.84),Math.min(w*.7,signs[i].length*.55),.66,a,'#333535','#fff2cc',true);
      for(let k=0;k<=Math.floor(w/4);k++)panel(k*4-w/2+.15,.135,1.46,.28,2.92,.37,colors[id]);
      for(const side of [-1,1])panel(side*(w/2-.23),.084,h/2,.48,h,.4,colors[id]);
      if(id<3)for(const y of [h-3.14,7.23])panel(0,.142,y,w+.42,.33,.64,colors[id]);
      if(id===3)for(let j=1;j<=8;j++)panel((j-4.5)*w/8,.215,h/2+2,.41,h-4,.64,0xb7b4a9);
    }
    const corners=[[-w/2,0],[w/2,0],[w/2,-d],[-w/2,-d]];
    for(let j=0;j<4;j++){
      const n=p.length/3,rows=Math.max(1,Math.round((h-4)/3.23)),cols=Math.max(2,Math.round((j%2?d:w)/(id===4?2.61:3.32)));
      const seed=random();
      for(const [i,k] of [[0,0],[1,0],[1,1],[0,1]]){
        const [u,v]=corners[(i+j)%4];
        p.push(X(u,v),k?h:id===4||!near?0:3.96,Z(u,v));uv.push(i*cols,k*rows);kind.push(id);rand.push(seed);
      }
      idx.push(n,n+1,n+2,n,n+2,n+3);
      if(near&&id!==4){
        const m=p.length/3;
        for(const [l,k] of [[0,0],[1,0],[1,1],[0,1]]){
          const [u,v]=corners[(l+j)%4];
          p.push(X(u,v),k*4,Z(u,v));uv.push(l*cols,k);kind.push(5);rand.push(seed);
        }
        idx.push(m,m+1,m+2,m,m+2,m+3);
      }
    }
  }
  const g=geometry(p,uv,idx);g.setAttribute('kind',new T.Float32BufferAttribute(kind,1));
  g.setAttribute('seed',new T.Float32BufferAttribute(rand,1));
  const material=new T.MeshLambertMaterial({map:tile});
  const night={value:0};
  material.onBeforeCompile=sh=>{
    sh.uniforms.afterDark=night;
    sh.vertexShader='attribute float kind,seed;varying vec2 panel;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n panel=vec2(kind,seed);');
    sh.fragmentShader='uniform float afterDark; varying vec2 panel;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      vec2 f=fract(vMapUv);
      vec2 tuv=vec2(.004+fract(vMapUv.x*.25)*.992,1.-(panel.x+1.-(.013+f.y*.974))/6.);
      vec2 duv=vMapUv*vec2(.25,1./6.);
      vec3 tex=textureGrad(map,tuv,dFdx(duv),dFdy(duv)).rgb;
      float lit=step(.68,fract(sin(dot(floor(vMapUv),vec2(12.9898,78.233))+panel.y*37.)*437.55));
      float pane=smoothstep(.0,.06,tex.b-tex.r)*step(tex.r,.26);
      if(panel.x>4.5) totalEmissiveRadiance+=tex*afterDark*vec3(1.28,1.02,.65);
      else totalEmissiveRadiance+=pane*lit*afterDark*vec3(.72,.411,.163);
      diffuseColor.rgb*=tex*(.91+panel.y*.14);`);
  };
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;group.add(mesh);
  return night;
}

function flags(group,b,paint,mobile){
  const p=[],uv=[],idx=[],swing=[];
  const flag=paint(384,256,c=>{
    c.fillStyle='#da0c1d';c.fillRect(0,0,384,256);
    for(const [x,r,t] of [[139,65,'#fff'],[155,52,'#da0c1d']]){
      c.fillStyle=t;c.beginPath();c.arc(x,128,r,0,tau);c.fill();
    }
    c.fillStyle='#fff';c.beginPath();
    for(let i=0;i<10;i++){const r=i%2?12:32,a=i*pi/5;c.lineTo(221-r*Math.cos(a),128+r*Math.sin(a));}
    c.fill();
  });
  function cloth(x,y,z,w,h,a,n){
    const base=p.length/3;
    for(let i=0;i<=n;i++)for(let k=0;k<2;k++){
      const t=i/n;
      p.push(x+w*t*Math.cos(a),y+k*h-h,z+w*t*Math.sin(a));
      uv.push(t,k);swing.push(t*Math.min(1,h/3),z+x);
      if(i<n&&!k){const j=base+i*2;idx.push(j,j+2,j+1,j+1,j+2,j+3);}
    }
  }
  for(const x of [-17,17]){
    b.pole(iron,x,8.1,-15,.086,16.2);
    b.pole(0xb8b5a5,x,1,-15,.188,2);
    b.pole(warm,x,16.28,-15,.129,.19);
    cloth(x,15.94,-15,5.4,3.6,.28,mobile?12:22);
  }
  for(const z of [35,-51]){
    for(const x of [-42,42])b.pole(0x717174,x,6,z,.101,12);
    for(let i=0;i<42;i++){
      const x=i*2-42;
      cloth(x,11.84-3.2*Math.sin(pi*i/42),z,1.49,1.08,0,mobile?1:4);
    }
  }
  const g=geometry(p,uv,idx);
  g.setAttribute('swing',new T.Float32BufferAttribute(swing,2));
  const timer={value:0},mat=new T.MeshBasicMaterial({map:flag,side:T.DoubleSide});
  mat.onBeforeCompile=sh=>{
    sh.uniforms.breeze=timer;
    sh.vertexShader='attribute vec2 swing; uniform float breeze;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float phase=uv.x*8.-breeze*3.5+swing.y;
      transformed.z+=swing.x*(.59*sin(phase)+.13*sin(phase*1.9+uv.y));
      transformed.y+=swing.x*(.17*sin(phase*.75)-.23);`);
  };
  group.add(new T.Mesh(g,mat));return timer;
}

// Gezi'nin güney terası, basamaklar, metro girişleri ve meydan aydınlatması.
function furniture(group,b,paint,mobile,random){
  const {box,pole,glow,label}=b;
  const pavement=0xb9ada0,stone=0xcabdad;
  box(0x747d43,-74,1.89,-168,28,3.78,69);
  for(let j=0;j<22;j++){
    box(stone,-52.7-.333*j,.084*(j+1),-168,.36,.168*(j+1),34);
  }
  for(const sign of [-1,1]){
    box(pavement,-60,1.476,-168+sign*25,8,2.95,15);
    box(0x59682e,-60,3.07,-168+sign*25,7.8,.195,14.8);
    box(stone,-60,3.24,-168+sign*17.7,8,.59,.46);
  }
  const foliage=paint(256,256,c=>{
    for(let i=0;i<1800;i++){
      const a=i*2.4,d=111*Math.sqrt(random()),x=128+d*Math.cos(a),y=126+d*.92*Math.sin(a);
      c.fillStyle='hsl('+(71+random()*36)+',39%,'+(14+(240-y)*.112+random()*16)+'%)';
      c.beginPath();c.arc(x,y,3+random()*10,0,tau);c.fill();
    }
  });
  const count=mobile?30:48;
  const canopy=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshLambertMaterial({
    map:foliage,side:T.DoubleSide,alphaTest:.46}),count*3);
  let n=0;
  for(let j=0;j<count;j++){
    const x=-64-random()*25,z=-136-random()*64,h=7+3*random(),s=8+5*random();
    pole(0x483629,x,4+h*.43,z,.23,h);
    for(let k=0;k<3;k++){
      const m=new T.Matrix4().makeRotationY(j+k*pi/3);
      m.scale(new T.Vector3(s,s,1)).setPosition(x,4+h,z);
      canopy.setMatrixAt(n++,m);
    }
  }
  canopy.castShadow=canopy.receiveShadow=true;group.add(canopy);
  for(const [x,z,side] of [[37.5,-81,-1],[-32.5,-114,1]]){
    box(0x646362,x,1.16,z,5,2.32,9);
    box(0x233540,x,1.41,z,5.09,1.62,9.08);
    for(let i=-2;i<=2;i++)box(iron,x,1.4,z+i*2.24,5.15,2.3,.085);
    box(0xb4b7b9,x,2.33,z,5.43,.161,9.39);
    box(0x374747,x,2.95,z+4.52,1.65,1.65,.15);
    label('M²',x,2.95,z+4.6,1.59,1.59,0,'#113c5f','#ffffff');
    label('TAKSİM  •  METRO',x+side*2.61,1.737,z,5.87,.55,side*pi/2,'#103869','#ffffff');
  }
  for(const x of [-29,30]){
    for(let z=-208;z<=12;z+=27.5){
      if(Math.abs(z+114)<6||Math.abs(z+81)<6)continue;
      pole(iron,x,4.68,z,.086,9.36);
      pole(0x8e8b85,x,.66,z,.163,1.32);
      for(const s of [-1,1]){
        box(iron,x,9.12,z+s*.72,.168,.192,1.54);
        glow(x,9,z+s*1.13,.149,.064,.705);
        box(iron,x,6.59,z+s*.5,.071,.064,.94);
        box(0x81303a,x,5.39,z+s*.5,.041,2.37,.825);
      }
    }
  }
  for(const [x,z] of benches){
    box(stone,x,.23,z,1.7,.46,4.08);
    box(0x5d6332,x,.502,z,1.51,.094,3.86);
    box(0x526027,x,.724,z,1.29,.434,3.58);
    for(let k=-2;k<=2;k++)box(0xa16a42,x+Math.sign(-x)*(1.22+k*.132),.477,z,.112,.09,3.88);
  }
}

export function squareView(scene,mobile,{batch,paint,random}){
  const plaza=place(scene,...origin,plazaYaw);
  plaza.name='Taksim Meydanı';
  const architecture=place(plaza,0,0),b=batch(architecture,mobile);
  const rand=random(1928);
  const flowers=parterre(plaza,mobile,paint,rand);
  const dusk=skyline(architecture,b,paint,rand);
  const wind=flags(plaza,b,paint,mobile);
  furniture(architecture,b,paint,mobile,rand);
  b.seal();
  const main=place(plaza,0,0);main.position.y=.133;
  monument(main,mobile);
  const akm=place(plaza,0,akmZ);
  const update=buildAKM(akm,mobile);
  const mosque=place(plaza,mosqueX,mosqueZ,pi);
  buildMosque(mosque,mobile);
  const viewer=new T.Vector3();
  return (camera,time,climate)=>{
    // İstiklal’in güneyinden kapalı sokakların arkasındaki meydanı çizme.
    plaza.visible=camera.position.z<-362;
    if(!plaza.visible)return;
    update(camera,climate);
    plaza.worldToLocal(viewer.copy(camera.position));
    flowers.visible=viewer.lengthSq()<(mobile?69:106)**2;
    wind.value=time;
    dusk.value=Math.min(1,(climate.night??0)+.57*(climate.dusk??0));
  };
}
