import * as T from './vendor/three.module.min.js';

// Deri, dış plaka, kenar şeridi ve enerji hattı. Renkler giysinin
// dirsekten bileğe uzanan bölümüne ve eldeki donanıma göre seçilir.
const palettes={
  solar:[0x15233c,0x30528a,0xe9b153,0xffcc68],
  titan:[0x342f33,0x574846,0x975136,0xff5822],
  vega:[0x101f29,0x225269,0x81aabe,0x50e5ff],
  volta:[0x211833,0x533d81,0xc5cbe6,0xce95ff],
  pulse:[0x1b2730,0xc6d4da,0x596d78,0x5fffe4],
  esik:[0x181933,0x33345f,0xd2994e,0x5df7c6],
  hukum:[0x201d21,0x534345,0xc1764c,0xff7b39],
  vortex:[0x270f1d,0x962838,0xadb5c1,0xff625f]
};
function surface(hex,rough,metal,glow=0){
  const c=new T.Color(hex);
  return [c.r,c.g,c.b,rough,metal,glow];
}
const rubber=surface(0x10151e,.78,.04);
const signed=(n,p)=>Math.sign(n)*Math.pow(Math.abs(n),p);

// Tek bir yakın plan iskeleti. Eski el yüzeylerini çıkar, özgün silahları,
// tekme modelini ve hareketli donanımı tut. Geometri sadece ilk POV girişinde üretilir.
export function buildViewMesh(h){
  const {geometry:src,skeleton}=h.mesh;
  const joints=skeleton.bones,include=new Set();
  for(const root of [...h.elbows,h.knees[0]])root.traverse(b=>{
    if(!/^(elbow|digit|thumb|hand)/.test(b.name))include.add(joints.indexOf(b));
  });
  const {skinIndex,position}=src.attributes;
  const local=new T.Vector3();
  const use=i=>include.has(skinIndex.getX(i));
  const map=new Map(),tri=[],index=src.index.array;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(!use(a)||!use(b)||!use(c))continue;
    for(const j of [a,b,c]){
      if(!map.has(j))map.set(j,map.size);
      tri.push(map.get(j));
    }
  }
  const xyz=[],rgb=[],finish=[],ids=[],weights=[];
  for(const [j] of map){
    for(const [name,out] of [['position',xyz],['color',rgb],['finish',finish]]){
      const a=src.attributes[name];
      out.push(a.getX(j),a.getY(j),a.getZ(j));
    }
    // Dirsek sınırında kesilen kolun omuz ağırlığını tekrar dirseğe bağla.
    const primary=skinIndex.getX(j);
    for(let k=0;k<4;k++){
      const id=skinIndex.getComponent(j,k);
      ids.push(include.has(id)?id:primary);
      weights.push(src.attributes.skinWeight.getComponent(j,k));
    }
  }
  const [leather,paint,edge,emission]=palettes[h.id];
  const rock=h.id==='titan',plate=h.id==='pulse'||h.id==='hukum';
  const hide=surface(leather,rock?.92:.64,.08,rock?-2:0);
  const shell=surface(paint,rock?.84:.36,rock?.1:.4,rock?-2:0);
  const trim=surface(edge,.29,.61);
  const light=surface(emission,.28,.21,1.25);
  const base=new T.Matrix4();
  let bone,side,k;
  function at(joint){
    bone=joints.indexOf(joint);
    base.copy(skeleton.boneInverses[bone]).invert();
  }
  // Eklem uzayında mm. Kesitler, bilekten parmak ucuna doğru sıralı.
  // Her kesit [y, yarı kalınlık, yarı genişlik, x, z] biçiminde.
  function loft(mat,rows,n=10,p=.78){
    const first=xyz.length/3;
    function face(a,b,c){if(side>0)tri.push(a,b,c);else tri.push(a,c,b);}
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0]=rows[j];
      for(let i=0;i<n;i++){
        const angle=i*2*Math.PI/n;
        local.set(side*(x+w*signed(Math.cos(angle),p)),y,z+d*signed(Math.sin(angle),p))
          .multiplyScalar(.001*k).applyMatrix4(base);
        xyz.push(local.x,local.y,local.z);
        rgb.push(mat[0],mat[1],mat[2]);finish.push(mat[3],mat[4],mat[5]);
        ids.push(bone,0,0,0);weights.push(1,0,0,0);
        const a=first+j*n+i,b=first+j*n+(i+1)%n;
        if(j){face(a-n,b-n,a);face(b-n,b,a);}
      }
    }
    const last=first+(rows.length-1)*n;
    for(let i=1;i<n-1;i++){face(first,first+i+1,first+i);face(last,last+i,last+i+1);}
  }
  function pad(mat,x,y,z,w,l,d,n=8){
    loft(mat,[[y+l,.45*w,.63*d,x,z],[y+l*.66,w,d,x,z],
      [y-l*.63,w,d,x,z],[y-l,.48*w,.71*d,x,z]],n,.59);
  }
  function line(mat,x,points,width=1.6){
    loft(mat,points.map(([y,z])=>[y,1.5,width,x,z]),6,.85);
  }
  for(let i=0;i<2;i++){
    side=i?1:-1;
    // Dirsek çevresi geniş, bilek dar. Plakalar kasın üstünde devam
    // eder, avuçla beraber esnememeleri için ön kol kemiğine bağlıdır.
    at(h.elbows[i]);
    const radius=h.body.profile.arm;
    const w=radius*(plate?1.05:1);
    base.multiply(new T.Matrix4().makeRotationY(side*1.12));
    k=1;
    function sleeve(mat,rows,power=.84){
      loft(mat,rows.map(([y,r,d=r,x=0,z=0])=>[y,w*r,w*d,w*x,w*z]),16,power);
    }
    function band(mat,y,r,l){
      sleeve(mat,[[y+l,r-3],[y+l*.6,r],[y-l*.6,r-1],[y-l,r-4]]);
    }
    sleeve(hide,[[155,62,62],[71,58,55],[36,53,50],[18,49,51],[-18,58,57],[-70,61,63],[-120,54,56],
      [-164,48,51],[-206,39,44],[-239,34,39],[-267,27,33]]);
    if(rock){
      // Kırıklı bazalt yüzeyi ve eklemin çevresindeki bakır kuşaklar.
      sleeve(shell,[[-32,59,56,3],[-78,68,65,4],[-112,60,63,6],
        [-135,54,59,3],[-143,47,52]],.67);
      sleeve(shell,[[-141,45,51],[-150,54,56,2],[-191,47,52,3],[-215,36,41]],.63);
      band(trim,-196,53,7);band(rubber,-208,49,7);band(trim,-216,48,5);
      for(const s of [-1,1]){
        loft(light,[[-73,2,3,w*70,w*11*s],[-111,2,3,w*64,w*23*s],
          [-136,2,3,w*56,w*9*s],[-152,2,3,w*55,w*17*s],[-189,2,3,w*50,w*4*s]],6);
      }
    }else{
      sleeve(shell,[[-62,60],[-68,68],[-95,67],[-141,59],[-188,51],[-205,47],[-211,44]],.66);
      band(rubber,-183,54,5);band(trim,-191,54,5);
      band(rubber,-212,48,8);band(shell,-222,46,6);
      band(trim,-228,44,3);band(light,-218,47,1.6);
      // Ön kol boyunca yükselen kalkanın iç ve dış kenarları.
      const padShape=[[-84,6,31,65],[-101,8,38,65],[-146,8,32,57],[-172,6,22,54],[-188,4,8,51]];
      sleeve(rubber,padShape,.54);
      sleeve(plate?trim:shell,padShape.map(([y,r,d,x])=>[y,r-1,d-3,x+3]),.49);
      for(const s of [-1,1]){
        loft(trim,[[-86,2,2,73*w,24*w*s],[-108,2,2,74*w,32*w*s],
          [-144,2,2,66*w,27*w*s],[-176,2,2,61*w,13*w*s]],6);
      }
      if(h.id==='esik'||h.id==='volta'){
        for(let j=0;j<3;j++)band(j===1?light:trim,-122-j*12,70-j*2,2.3);
      }else{
        loft(light,[[-102,2,4,76*w],[-141,2,3,69*w],[-173,2,1,62*w]],8);
      }
    }
    k=rock?1.91:h.body.profile.arm;
    const limb=h.body.limbs[i];
    at(h.hands[i]);
    // Esnek bileklik ve avuç tabanı.
    loft(hide,[[33,31,36],[14,27,34],[3,26,35],[-12,28,39],[-36,29,46],
      [-53,26,46],[-61,21,43],[-68,13,36]],16,.75);
    loft(rubber,[[26,33,39],[10,32,38],[7,29,37],[4,32,37],[-3,31,37],[-6,28,35]],14);
    loft(trim,[[6,33,38],[4,34,39],[1,34,39],[-1,32,38]],14);
    // Başparmak kökündeki etli yastık ve serçe tarafındaki avuç kıvrımı.
    pad(hide,-21,-28,-21,16,27,23,10);
    pad(hide,-20,-31,25,12,23,16);
    // El sırtı, bilek kenarı ve dört ayrı tarak kemiği.
    loft(rubber,[[-5,4,24,25],[-16,7,36,25],[-44,7,41,25],[-56,5,33,24]],12,.53);
    loft(shell,[[-7,3,21,29],[-14,6,31,29],[-37,6,37,29],[-47,4,32,28],[-52,3,19,27]],12,.54);
    for(const s of [-1,1]){
      line(trim,33,[[-13,s*21],[-24,s*29],[-40,s*31]],1.6);
      line(hide,34,[[-21,s*13],[-43,s*18]],1.25);
    }
    switch(h.id){
      case 'solar':
        for(const s of [-1,1]){
          line(trim,35,[[-9,0],[-24,s*12],[-30,s*24],[-33,s*11],[-46,0]],2.5);
          line(light,36,[[-17,0],[-28,s*6],[-38,0]],2.4);
        }
        break;
      case 'titan':
        for(const s of [-1,1]){
          pad(shell,29,-29,19*s,10,18,13);
          line(light,37,[[-11,3*s],[-20,12*s],[-29,4*s],[-37,12*s],[-47,8*s]],1.4);
        }
        break;
      case 'vega':
        for(const d of [0,10])for(const s of [-1,1])
          line(light,36,[[-16-d,17*s],[-28-d,0]],1.8);
        break;
      case 'volta':
        line(trim,36,[[-9,-9],[-27,8],[-29,-6],[-48,8]],4.5);
        line(light,38,[[-10,-9],[-27,8],[-29,-6],[-47,8]],1.7);
        break;
      case 'pulse':
        pad(rubber,34,-27,0,3,13,16);
        for(let v=-1;v<=1;v++)pad(light,37,-27,v*8,1.5,8,2);
        break;
      case 'esik':
        for(const s of [-1,1]){
          line(trim,36,[[-10,0],[-15,12*s],[-26,17*s],[-39,11*s],[-44,0]]);
          line(light,36,[[-15,0],[-27,10*s],[-39,0]],1.4);
        }
        pad(light,37,-27,0,2,4,3);
        break;
      default:
        for(const s of [-1,1])line(trim,36,[[-12,s*7],[-28,s*15],[-43,s*6]],3.2);
        pad(light,36,-26,0,3,11,3);
    }
    for(let j=0;j<4;j++){
      const chain=limb.fingers[j],w=[10.9,11.3,10.55,9.15][j];
      for(let n=0;n<3;n++){
        at(chain[n]);
        const length=n<2?-chain[n+1].position.y*1000/k:[18,20,19,17][j];
        const r=w*(1-.065*n);
        loft(hide,[[r*.95,r*.55,r*.69],[r*.38,r*1.08,r],
          [-length*.36,r*1.09,r*.97],[-length*.75,r*.95,r*.92],
          [-length-2,r*.91,r*.85],[-length-6,r*.55,r*.55]],8,.84);
        if(n===0){
          pad(rock?shell:plate?trim:shell,7,-4,0,7,14,r*.92);
          pad(rock?light:trim,13,-5,0,1.8,3,r*.68,6);
          pad(shell,9,-length*.7,0,4,length*.175,r*.83);
        }else if(n===1)pad(plate?shell:hide,7,-6,0,5,11,r*.81);
        else if(!rock)pad(hide,7,-6,0,3,9,r*.77,6);
      }
    }
    at(limb.thumb);
    loft(hide,[[12,9,11],[3,16,16],[-14,17,15],[-28,14,14],[-40,11,12]],10);
    pad(shell,2,-18,-11,14,17,6);
    pad(trim,2,-25,-16,11,2,2);
    at(limb.tip);
    loft(hide,[[8,8,11],[0,14,13],[-18,14,13],[-29,12,10],[-34,5,6]],10);
    pad(rock?shell:trim,2,-10,-10,9,11,3);
    if(h.id==='volta'&&i){
      // Boğumların altında, avucun içinde tutulan asa ve döner başlığı.
      at(h.hands[i]);
      k=1;
      base.multiply(new T.Matrix4().makeTranslation(-.042,-.054,0))
        .multiply(new T.Matrix4().makeRotationX(Math.PI/2));
      for(const gem of h.kit)gem.position.set(-.042,-.054,-.414);
      loft(hide,[[436,15,15],[-376,15,15]],12);
      for(const y of [380,78,-78,-198,-300])pad(trim,0,y,0,19,12,19,12);
      loft(shell,[[-202,19,19],[-232,23,23],[-295,20,20],[-324,35,35],[-342,27,27]],10);
      loft(light,[[-331,17,17],[-366,34,34],[-409,29,29],[-477,2,2]],7);
    }
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['finish',finish,3],['color',rgb,3],['skinWeight',weights,4]])
    geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  for(const [old,j] of map)geo.attributes.normal.copyAt(j,src.attributes.normal,old);
  geo.name='Birinci şahıs · '+h.id;
  return geo;
}
