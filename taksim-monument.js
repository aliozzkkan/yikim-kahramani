// Taksim Cumhuriyet Anıtı • Fotoğrafa göre yeniden çizilmiş model.
// +Z Cumhuriyet grubu, −Z Millî Mücadele grubu. Ölçek metre.
// Taş kuşaklar ve heykeller sadece ilk kurulumda örülür.
import * as T from './vendor/three.module.min.js';

const pi=Math.PI, tau=2*pi;
const pink=0xcb947d,rose=0xdbac98,shade=0x9c6655,cream=0xf5e6d6;
const patina=0x536658,bronze=0x3b4d40,deep=0x232a25,light=0x76846b;
const palette=new Map();
function tint(c){
  if(!palette.has(c))palette.set(c,new T.Color(c));
  return palette.get(c);
}
function stoneMap(){
  // Ayrı bir tarama dosyası olmadan, tekrarı dikişsiz damarlı taş.
  const n=128,data=new Uint8Array(n*n*4);
  let s=1928;
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++){
    const a=x*tau/n,b=y*tau/n;
    s=(Math.imul(1664525,s)+1013904223)>>>0;
    const grit=s/4294967296-.5;
    const vein=Math.sin(3*a+5*b+2*Math.cos(2*b-a)+.6*Math.sin(11*a+8*b)+grit);
    const spots=Math.sin(7*b-13*a+Math.cos(5*a))+Math.sin(19*b+8*a+grit*4);
    const v=.92+grit*.28+.054*spots-.39*Math.max(0,1-3*Math.abs(vein));
    data[i++]=Math.min(255,255*v);
    data[i++]=Math.min(255,255*(v+grit*.042));
    data[i++]=Math.min(255,255*(v+grit*.067));
    data[i++]=255;
  }
  const map=new T.DataTexture(data,n,n);
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

// Bir malzemeye ait yüzleri aynı tamponda birleştir. Kare kaidelerde
// yüzler keskin, dökümün kesitleri arasında normaller süreklidir.
function batch(stone=false){
  const xyz=[],rgb=[],uv=[],idx=[];
  let cs=1,sn=0;
  function yaw(a){cs=Math.cos(a);sn=Math.sin(a);}
  function vertex([x,y,z],col,t=1,axis=0){
    const c=tint(col),i=xyz.length/3;
    xyz.push(x*cs+z*sn,y,z*cs-x*sn);rgb.push(c.r*t,c.g*t,c.b*t);
    if(stone)uv.push((axis===1?z:x)*.68,(axis===2?z:y)*.68);
    return i;
  }
  function quad(color,a,b,c,d,t=1){
    const side=stone?(Math.abs(a[1]-c[1])<.002?2:Math.abs(a[2]-c[2])>Math.abs(a[0]-c[0])?1:0):0;
    const i=vertex(a,color,t,side);
    vertex(b,color,t,side);vertex(c,color,1,side);vertex(d,color,1,side);
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Kenar sırası yukarıdan bakınca saatin aksi yönde.
  function course(color,lower,upper,y,h,cap=true){
    for(let i=0;i<lower.length;i++){
      const j=(i+1)%lower.length;
      quad(color,[lower[i][0],y,lower[i][1]],[lower[j][0],y,lower[j][1]],
        [upper[j][0],y+h,upper[j][1]],[upper[i][0],y+h,upper[i][1]],.78);
    }
    const n=upper.length;
    for(const [pts,l,sign] of [[lower,y,-1],[upper,y+h,1]]){
      if(sign===1&&!cap)continue;
      const k=xyz.length/3;
      for(const [x,z] of pts)vertex([x,l,z],color,1,2);
      for(let i=1;i<n-1;i++)idx.push(k,k+i+(sign<0?1:0),k+i+(sign>0?1:0));
    }
  }
  function box(c,x,y,z,w,h,d){
    const a=x-w/2,b=x+w/2,u=z-d/2,v=z+d/2;
    const ring=[[a,v],[b,v],[b,u],[a,u]];
    course(c,ring,ring,y-h/2,h);
  }
  // Kesit [x,y,z,yarı genişlik,yarı derinlik,aydınlık].
  function loft(c,rows,n=6){
    const start=xyz.length/3;
    for(const [k,[x,y,z,w,d,t]] of rows.entries()){
      for(let i=0;i<n;i++){
        const a=tau*i/n;
        // Dökümün çıkıntılarında aşınmış patina ve açık kenarlar.
        const sheen=1+.175*Math.sin(a+.5*k)+.08*Math.cos(i*7+k*13.5);
        const j=vertex([x+w*Math.sin(a),y,z+d*Math.cos(a)],c,(t??1)*sheen);
        if(k){
          const l=i===n-1?j+1-n:j+1;
          idx.push(j-n,l-n,l,j-n,l,j);
        }
      }
    }
    const end=start+(rows.length-1)*n;
    for(let i=1;i<n-1;i++)idx.push(start,start+i+1,start+i,end,end+i,end+i+1);
  }
  function rod(c,a,b,r,s=r,n=6){
    const u=new T.Vector3(...a),v=new T.Vector3(...b),axis=v.clone().sub(u).normalize();
    const right=new T.Vector3(1,0,0);
    if(Math.abs(axis.x)>.95)right.set(0,0,1);
    const back=right.clone().cross(axis).normalize();right.crossVectors(axis,back);
    const point=(p,w,i)=>p.clone().addScaledVector(right,Math.sin(tau*i/n)*w)
      .addScaledVector(back,Math.cos(tau*i/n)*w).toArray();
    const start=xyz.length/3;
    for(let i=0;i<n;i++){
      const j=vertex(point(u,r,i),c,.81),l=i===n-1?start:j+2;
      vertex(point(v,s,i),c);idx.push(j,l,l+1,j,l+1,j+1);
    }
    for(let i=1;i<n-1;i++)idx.push(start,start+2*i+2,start+2*i,start+1,start+2*i+1,start+2*i+3);
  }
  function mesh(material,name){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    if(stone)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
    const m=new T.Mesh(g,material);m.castShadow=true;m.receiveShadow=true;m.name=name;
    return m;
  }
  return {yaw,quad,box,loft,rod,course,mesh};
}

// Yeşil taş kakmanın ortasındaki sivri kemer iki cepheden de açıktır.
// Niş ve rozetler için kalan örgünün arkasına dolu kutu koyma.
function arch(m,mobile){
  const {box,quad,rod}=m;
  const green=0x889184,gold=0xd5b77c;
  const count=mobile?14:24,r=1.095,lip=1.355,y=8.358;
  for(const d of [-1,1]){
    box(rose,d*1.46,5.937,1.266,.706,4.51,.066);
    box(green,d*1.474,5.981,1.312,.467,3.96,.041);
    box(shade,d*1.11,5.987,1.306,.067,4.266,.132);
    box(rose,d*1.177,6.006,1.35,.045,4.322,.055);
    box(pink,d*1.47,8.185,1.248,.727,.342,.168);
    box(green,d*1.53,9.507,1.27,.425,2.294,.044);
    box(pink,d*1.781,9.444,1.264,.097,2.355,.095);
    box(green,d*1.573,3.572,1.355,.558,.129,.074);
    const x=d*1.142;
    rod(shade,[x,9.97,1.293],[x,9.97,1.342],.278,.272,16);
    rod(gold,[x,9.97,1.338],[x,9.97,1.371],.264,.241,16);
    rod(shade,[x,9.97,1.37],[x,9.97,1.39],.069,.049,8);
    for(let k=0;k<14;k++){
      const a=k*tau/14;
      const petal=(w,r,z)=>[x+r*Math.sin(a+w),9.97+r*Math.cos(a+w),z];
      quad(cream,petal(-.125,.074,1.376),petal(.126,.074,1.376),
        petal(.09,.218,1.376),petal(-.09,.218,1.376));
    }
  }
  // Taş lentonun ön kenarı oyuk. Güneş ışınları, nişin arka duvarında.
  box(rose,0,8.787,.057,2.22,2.507,.119);
  rod(gold,[0,8.158,.12],[0,8.158,.177],.41,.41,18);
  rod(shade,[0,8.158,.16],[0,8.158,.224],.104,.061,10);
  for(let i=0;i<10;i++){
    const a=i*pi/9;
    quad(shade,[0,8.158,.181],[Math.cos(a-.032)*.407,8.158+Math.sin(a-.032)*.407,.181],
      [Math.cos(a+.032)*.407,8.158+Math.sin(a+.032)*.407,.181],[.001,8.158,.181]);
  }
  box(pink,0,7.856,.326,2.194,.62,.396);
  box(shade,0,8.018,.531,2.194,.048,.125);
  for(let i=-5;i<=5;i++){
    box(i%2?shade:rose,i*.199,7.553,.365,.15,.135,.303);
  }
  const shape=(i,t,z)=>{
    const a=pi*(i/count-.5),u=Math.sin(a),w=Math.cos(a);
    return [(r+t)*u,y+(1.26+t)*(w-.275*Math.abs(u)*(1-Math.abs(u))),z];
  };
  for(let i=0;i<count;i++){
    const a=shape(i,0,lip),b=shape(i+1,0,lip);
    const c=shape(i+1,.224,lip),d=shape(i,.224,lip);
    quad(rose,a,b,c,d,.81);
    quad(green,[d[0],d[1],1.292],[c[0],c[1],1.292],[c[0],10.58,1.292],[d[0],10.58,1.292]);
    quad(pink,shape(i,.224,1.292),d,c,shape(i+1,.224,1.292));
    quad(i%2?shade:rose,shape(i,0,lip-.124),shape(i+1,0,lip-.124),b,a);
    const back=shape(i,-.199,.119),next=shape(i+1,-.199,.119);
    quad(rose,back,next,shape(i+1,0,lip-.124),shape(i,0,lip-.124),.61);
    quad(pink,[back[0],back[1],0],[next[0],next[1],0],next,back);
  }
  for(let i=0;i<18;i++)box(cream,(i-8.5)*.207,10.802,1.435,.106,.118,.077);
}

function masonry(stone,metal,mobile){
  const {course,box,quad,rod}=stone;
  const oct=(x,z,k)=>[[-x+k,z],[x-k,z],[x,z-k],[x,-z+k],[x-k,-z],[-x+k,-z],[-x,-z+k],[-x,z-k]];
  // Pahlı mermer etek, basamaklı silmeler ve içbükey oturtmalık.
  const rings=[
    [0,2.94,3.04,.96],[.12,3.03,3.13,.97,shade],
    [.97,3.03,3.13,.97,pink],[1.06,3.14,3.22,.99,rose],[1.27,3.14,3.22,.99,pink],
    [1.39,3.01,3.1,.96,rose],[1.5,3.01,3.1,.96,pink],
    [1.66,2.81,2.99,.91,rose],[1.87,2.66,2.89,.86,pink],
    [2.18,2.55,2.83,.83,pink],[2.72,2.53,2.8,.81,rose],
    [3,2.53,2.8,.81,pink],[3.08,2.64,2.94,.9,shade],
    [3.23,2.68,3.02,.95,cream],[3.35,2.6,2.99,.92,rose],[3.46,2.58,2.96,.9,pink]
  ];
  for(let i=1;i<rings.length;i++){
    const [y,w,d,k]=rings[i-1],[l,x,z,j,c]=rings[i];
    course(c,oct(w,d,k),oct(x,z,j),y,l-y,i===rings.length-1);
  }
  // Orta prizma ve kademeli saçak.
  for(const d of [-1,1])box(pink,d*1.46,7.08,0,.72,7.24,2.48);
  box(pink,0,10.143,0,2.204,1.016,2.48);
  box(rose,0,9.34,0,2.205,.613,.119);
  for(const [y,w,d,h,c] of [[3.525,3.95,2.8,.15,cream],[3.66,3.77,2.62,.12,pink],

    [10.51,3.75,2.58,.087,shade],[10.61,3.9,2.76,.12,pink],[10.77,4.056,2.83,.2,rose],
    [10.9,4.1,2.88,.064,pink],[10.96,4.07,2.83,.052,cream]]){
    box(c,0,y,0,w,h,d);
  }
  for(let i=0;i<4;i++){
    const a=i*pi/2,side=i%2===1;
    stone.yaw(a);metal.yaw(a);
    if(!side){
      arch(stone,mobile);
      // Yuvarlatılmış ön çıkmalar ve kaide boyunca ince mermer bantlar.
      const n=mobile?8:14;
      const bow=(r,d)=>{
        const points=[];
        for(let j=0;j<=n;j++){
          const a=j*Math.PI/n-Math.PI/2;
          points.push([r*Math.sin(a),d+.39*Math.cos(a)]);
        }
        return points;
      };
      for(const [y,h,r,d,c] of [[1.38,.306,1.61,2.971,rose],[1.686,1.282,1.425,2.806,pink],
        [2.968,.099,1.43,2.995,shade],[3.067,.368,1.427,2.985,rose],[3.435,.042,1.401,2.971,bronze]]){
        course(c,bow(r,d),bow(r-(y===1.38?.185:0),d-(y===1.38?.165:0)),y,h);
      }
      continue;
    }
    const w=1.24,z=1.82,r=.652;
    const spring=6.675,rise=.72;
    box(shade,0,8.129,z+.058,2.49,.097,.144);
    box(rose,0,8.26,z+.078,2.49,.157,.15);
    const count=mobile?12:20;
    // Sivri kemer. Derzleri ve iç söveyi aynı taş grubuna işle.
    box(0x493d33,0,(spring+3.62)/2,z+.017,2*r,spring-3.62,.03);
    for(const s of [-1,1]){
      box(rose,s*(r+w)/2,(spring+3.62)/2,z+.072,w-r,spring-3.62,.152);
      box(shade,s*(r+.031),(spring+3.62)/2,z+.14,.067,spring-3.62,.08);
      box(rose,s*(w-.105),5.92,z+.114,.075,4.25,.12);
    }
    function contour(k,t){
      const a=pi*(k/count-.5),u=Math.sin(a);
      return [(r+t)*u,spring+(rise+t)*(Math.cos(a)-.22*Math.abs(u)*(1-Math.abs(u)))];
    }
    for(let n=0;n<count;n++){
      const p=(l,t,d)=>[...contour(l,t),z+d];
      const lo=p(n,0,.157),hi=p(n+1,0,.157);
      quad(n%2?pink:rose,lo,hi,p(n+1,.175,.157),p(n,.175,.157));
      quad(shade,p(n,0,.032),p(n+1,0,.032),hi,lo);
      quad(0x493d33,[lo[0],spring,z+.032],[hi[0],spring,z+.032],p(n+1,0,.032),p(n,0,.032));
    }
    {
      // Çeşmelerdeki rölyef alınlık, ayna taşı, lüle ve dışa taşan kurna.
      const diamond=(h,z0,r,c)=>quad(c,[0,h-r,z0],[r,h,z0],[0,h+r,z0],[-r,h,z0]);
      diamond(9.364,z+.039,.849,shade);diamond(9.39,z+.062,.79,cream);
      diamond(9.39,z+.075,.648,0xcbb9a3);diamond(9.39,z+.08,.59,cream);
      rod(0xcebdad,[0,9.39,z+.083],[0,9.39,z+.14],.416,.39,16);
      metal.rod(deep,[0,9.39,z+.137],[0,9.39,z+.167],.314,.301,16);
      metal.loft(patina,[[0,9.19,z+.17,.17,.032],[-.024,9.28,z+.185,.103,.045],
        [0,9.352,z+.2,.116,.059],[i===1?.048:-.048,9.51,z+.185,.134,.06],[0,9.59,z+.166,.054,.019]]);
      box(rose,0,2.369,2.75,1.56,1.41,.24);
      for(const d of [-1,1])box(pink,.77*d,2.39,2.88,.11,1.32,.173);
      rod(cream,[0,2.45,2.88],[0,2.45,3.037],.296,.243,16);
      for(let j=0;j<10;j++){
        const a=j*tau/10,x=.152*Math.sin(a),y=2.45+.152*Math.cos(a);
        quad(shade,[x-.019,y,3.041],[x,y-.027,3.041],[x+.019,y,3.041],[x,y+.027,3.041]);
      }
      metal.rod(patina,[0,2.45,3.032],[0,2.45,3.269],.052,.046);
      box(0xc7b3a0,0,.339,3.175,1.72,.357,.483);
      box(cream,0,.671,3.2,1.966,.513,.639);
      box(0xd7bb9d,0,.989,3.26,2.061,.123,.65);
      box(cream,0,1.125,3.314,2.188,.15,.72);
      box(0xbdb3a2,0,1.203,3.423,1.888,.012,.318);
    }
  }
}

// Diz ve dirsekler farklı doğrultularda bükülür. Ceket etekleri öndeki
// bacağa, omuz ve boyun gövdenin eğimine göre yerleşir.
function figure(m,x,z,h,pose,detail,index){
  const guard=pose==='guard',army=pose==='army'||guard,scarf=pose==='scarf';
  const step=guard?.049:army?.118:scarf?.045:.082;
  const lean=pose==='army'?.097:index%2?.023:0;
  const c=[bronze,patina,0x516457,0x44584b][index%4],side=index%2?1:-1;
  const base=guard?3.704:3.48;
  const p=(a,b,d)=>[x+h*a,base+h*b,z+h*d];
  const ring=(a,b,d,w,l,t)=>[...p(a,b,d),w*h,l*h,t];
  const tube=(color,l,n=detail===2?8:5)=>m.loft(color,l,n);
  const limb=(color,a,b,r,s=r,n=5)=>m.rod(color,p(...a),p(...b),r*h,s*h,n);
  const face=(color,...points)=>m.quad(color,...points.map(r=>p(...r)));
  const yHead=army?.91:.923;
  if(!detail){
    tube(c,[ring(0,0,0,.083,.077,.56),ring(0,.495,0,.123,.082),ring(0,.745,lean,.151,.092),
      ring(0,.813,lean,.079,.056)],5);
    tube(patina,[ring(0,.799,lean,.037,.041),ring(0,.931,lean,.069,.069),ring(0,.997,lean,.048,.051)],5);
    if(h>2.4){
      tube(deep,[ring(0,.945,lean,.065,.067),ring(0,1.011,lean,.048,.061)],5);
      limb(deep,[-.031,.924,lean+.043],[.031,.924,lean+.043],.008,.008,4);
    }
    return;
  }
  for(const s of [-1,1]){
    const a=s*side;
    const stepZ=a*step,legX=s*(guard?.079:army?.096:.066);
    tube(c,[ring(legX,.014,stepZ,.036,.041,.48),ring(legX,.117,stepZ,.034,.04,.78),
      ring(s*.072,.265,.037+stepZ*.57,.049,.061),
      ring(s*.052,.387,.002,.054,.063,.85),ring(s*.044,.461,0,.048,.051)],detail===2?6:5);
    tube(deep,[ring(legX,.002,stepZ+.028,.041,.076,.81),ring(legX,.038,stepZ+.027,.039,.071),
      ring(legX,.071,stepZ,.035,.039)],5);
    if(army)tube(bronze,[ring(legX,.06,stepZ,.039,.042),ring(s*.076,.199,.033+stepZ*.68,.054,.055)],5);
  }
  tube(c,[ring(0,scarf?.13:army?.336:.313,-.003,scarf?.139:.126,scarf?.135:.111,.71),
    ring(0,.494,0,.116,.094,.91),ring(0,.585,lean*.41,.091,.078,.82),
    ring(0,.735,lean*.73,.129,.102),ring(0,.789,lean*.87,.132,.074,1.14),
    ring(0,.828,lean,.049,.061,.85)]);
  if(army)tube(0x2e332a,[ring(0,.562,.37*lean,.102,.089),ring(0,.589,.43*lean,.097,.083)],8);
  else if(!scarf){
    face(deep,[-.049,.811,lean+.056],[0,.628,lean*.59+.092],[.049,.811,lean+.056],[0,.819,lean+.06]);
    if(detail===2){
      face(light,[-.043,.812,lean+.058],[0,.716,lean*.76+.114],[.043,.812,lean+.058],[0,.817,lean+.066]);
      face(deep,[-.013,.795,lean+.077],[0,.721,lean*.73+.119],[.013,.795,lean+.077],[0,.809,lean+.081]);
      for(const s of [-1,1]){
        const ends=[[s*.081,.79,lean*.95+.078],[s*.056,.752,lean*.85+.099],[0,.645,lean*.58+.104],[s*.046,.801,lean+.077]];
        face(0x4c594c,...(s>0?ends.reverse():ends));
      }
    }
  }
  for(const s of [-1,1]){
    const arm=s*side;
    const shoulder=[s*.115,.769,lean*.87];
    const elbow=[s*.162,.61,arm*.028+lean*.69];
    const hand=[s*.134,.435,.046+arm*.061];
    if(guard&&s<0){
      elbow.splice(0,3,-.161,.704,.079);hand.splice(0,3,-.17,.832,.104);
    }else if(guard){
      elbow.splice(0,3,.143,.604,.027);hand.splice(0,3,.146,.439,.044);
    }else if((index%3===0||army)&&arm===1){
      elbow.splice(0,3,s*.179,.592,.034+lean*.71);hand.splice(0,3,s*.023,.653,lean+.129);
    }else if(index%3===2&&arm<0){
      elbow.splice(0,3,s*.181,.634,.115);hand.splice(0,3,s*.056,.548,.141);
    }
    limb(c,shoulder,elbow,.054,.047);
    limb(c,elbow,hand,.046,.035);
    limb(light,hand,[hand[0]-s*.019,hand[1]-.047,hand[2]+.011],.031,.022);
  }
  const headX=side*.007,headZ=lean+.02;
  tube(c,[ring(0,.78,lean,.043,.047),ring(0,.89,headZ,.039,.045)],5);
  tube(0x677365,[ring(headX,yHead-.059,headZ+.014,.032,.039,.66),
    ring(headX,yHead-.025,headZ+.007,.053,.062,.99),
    ring(headX,yHead+.006,headZ,.062,.071,1.15),
    ring(headX,yHead+.044,headZ-.006,.058,.064),
    ring(headX,yHead+.071,headZ-.01,.031,.039)]);
  if(army){
    tube(deep,[ring(headX,.937,headZ,.067,.074),ring(headX,.993,headZ-.012,.065,.071),
      ring(headX,1.013,headZ-.011,.041,.043)]);
  }else if(scarf){
    tube(c,[ring(0,.768,lean-.037,.101,.077),ring(headX,.952,headZ-.034,.077,.058),
      ring(headX,1.01,headZ-.025,.05,.051)]);
  }else{
    tube(bronze,[ring(headX,.94,headZ-.022,.062,.07),ring(headX,.982,headZ-.019,.056,.061),
      ring(headX,1,headZ-.016,.031,.027)],6);
  }
  if(detail===1&&!guard){
    for(const s of [-1,1])limb(deep,[headX+s*.011,yHead+.011,headZ+.068],[headX+s*.041,yHead+.019,headZ+.056],.005,.007,3);
    limb(light,[headX,yHead+.014,headZ+.065],[headX,yHead-.019,headZ+.081],.008,.011,3);
  }
  if(detail===2||guard){
    tube(light,[ring(headX,yHead-.021,headZ+.067,.012,.022),ring(headX,yHead+.008,headZ+.061,.008,.014)],4);
    for(const s of [-1,1]){
      limb(deep,[headX+s*.009,yHead+.012,headZ+.064],[headX+s*.043,yHead+.019,headZ+.051],.005,.007,4);
      limb(light,[headX+s*.012,yHead+.016,headZ+.065],[headX+s*.043,yHead+.02,headZ+.051],.004,.004,3);
      limb(c,[headX+s*.055,yHead+.014,headZ],[headX+s*.055,yHead-.016,headZ],.012,.009,4);
      if(!scarf&&index%4!==1)limb(bronze,[headX,yHead-.026,headZ+.067],[headX+s*.031,yHead-.034,headZ+.051],.006,.004,4);
    }
    if(army){
      face(bronze,[-.099,.62,lean+.082],[-.047,.588,lean+.11],[.092,.789,lean+.072],[.064,.806,lean+.057]);
      limb(light,[-.063,.571,.418*lean+.09],[.057,.571,.418*lean+.09],.013,.013,4);
      for(const d of [-1,1])limb(c,[d*.034,.716,lean+.091],[d*.091,.716,lean+.071],.015,.012,4);
    }
    if(army&&!guard&&index%3===1){
      limb(0x303527,[.169,.035,-.153],[-.19,1.229,.022],.021,.011);
      limb(bronze,[.169,.035,-.153],[.069,.359,-.124],.039,.028);
    }
    if(!army&&!scarf)for(let i=0;i<3;i++){
      const l=.488+i*.059;
      limb(light,[0,l,.088+lean*(l-.19)],[0,l+.013,.089+lean*(l-.19)],.007,.007,4);
    }
  }
}

// Sivil yüzün açık kemeri içindeki sancaklar ve Milli Mücadele yüzündeki
// ilerleyen grubun arkasında yükselen kumaşlar dökümle aynı malzemede.
function standards(m,detail){
  for(let k=-1;k<=1;k++){
    const x=k*.545,h=7.259+(k===0?.19:0),z=1.231+k*.062;
    m.rod(patina,[x*.679,4.8,z],[x,h,z],.028,.024,5);
    m.rod(light,[x,h,z],[x,h+.137,z],.059,.008,5);
    const at=(u,v)=>[x-.021+(u-.25)*(.104+.431*v)+.041*Math.sin(4*v+2*u),
      h-.051-v*(1.57+.162*u)+.133*Math.sin(7*u)*v,
      z+.113*Math.sin(17*u-2.5*v)*v+.245*v];
    const n=detail?8:3;
    for(let i=0;i<n;i++)for(let j=0;j<3;j++){
      const a=i/n,b=(i+1)/n,s=j/3,t=(j+1)/3;
      m.quad(i%3?patina:light,at(a,t),at(b,t),at(b,s),at(a,s),.69);
    }
  }
}

function sculptures(m,detail){
  for(const i of [0,2]){
    m.yaw(i*pi/2);
    standards(m,detail);
    // İki yüzde farklı diziliş ve duruş. Arka sıradaki figürler kemerin
    // içinde kalır, öndeki sivil giysi ve üniformalar nişin dışına taşar.
    for(let j=-1;j<=1;j++){
      const h=j===0?2.35:2.23;
      const pose=i===2||j===1?'army':'suit';
      figure(m,j*.736,j===0?2.74:2.49,h,pose,detail,j+4+i);
    }
    if(detail){
      for(let j=0;j<4;j++){
        figure(m,(j-1.5)*.685,1.944,2.425+(j%2)*.117,i===2?'army':j===0?'scarf':'suit',detail===2?1:0,j+7);
      }
      for(let j=-1;j<=1;j++)figure(m,j*.671,1.239,j===0?2.844:2.723,i===2?'army':'suit',0,j+9);
      if(i===2){
        // Ön basamaktaki oturan figür. Üstteki komutanın kolu yana uzanır.
        m.loft(bronze,[[-1.118,3.476,2.581,.286,.234],[-1.16,3.713,2.596,.237,.2],
          [-1.11,3.975,2.563,.204,.146],[-1.076,4.192,2.59,.137,.137]],7);
        m.loft(light,[[-1.095,3.947,2.711,.066,.064],[-1.094,4.076,2.719,.122,.098],
          [-1.097,4.166,2.695,.106,.084]],7);
        m.loft(patina,[[-1.108,4.108,2.657,.181,.124],[-1.107,4.198,2.665,.123,.087],
          [-1.137,4.231,2.667,.058,.059]],7);
        for(const d of [-1,1]){
          m.rod(deep,[-1.101+d*.021,4.075,2.822],[-1.101+d*.079,4.081,2.803],.011,.009,4);
          m.rod(patina,[-1.122+d*.152,3.993,2.568],[-1.12+d*.225,3.779,2.651],.085,.071);
          m.rod(patina,[-1.12+d*.225,3.779,2.651],[-1.108+d*.065,3.73,2.885],.075,.042);
        }
        m.rod(light,[-1.098,4.087,2.817],[-1.098,4.019,2.844],.014,.022,4);
        m.rod(patina,[-.95,3.708,2.722],[-.798,3.55,3.061],.124,.103);
        m.rod(patina,[-.211,5.227,2.671],[-.844,5.471,2.513],.107,.068);
        m.rod(light,[-.83,5.472,2.533],[-1.13,5.481,2.518],.063,.014);
      }
    }
  }
  for(const i of [1,3]){
    m.yaw(i*pi/2);
    figure(m,0,2.273,2.27,'guard',detail,1);
    m.rod(patina,[-.386,3.612,2.511],[-.386,7.021,2.511],.033,.027);
    m.rod(light,[-.386,7.014,2.511],[-.386,7.211,2.511],.069,.003);
    // Sancak bir yüzeydir. Kıvrımlar ve aşağı sarkan serbest köşe.
    const steps=detail?12:4;
    const flag=(u,v)=>[-.385-u*(.677+.33*v),6.958-u*.782-v*(.862+.167*u)+.104*Math.sin(u*5+v),
      2.503+Math.sin(u*14-v*1.7)*.113*u-.304*u-.105*v];
    for(let k=0;k<steps;k++)for(let l=0;l<3;l++){
      const a=k/steps,b=(k+1)/steps,s=l/3,t=(l+1)/3;
      const pts=[flag(a,t),flag(b,t),flag(b,s),flag(a,s)];
      m.quad(k%4===1?light:patina,...pts);
      m.quad(bronze,...pts.reverse());
    }
  }
}

// 90 metreden sonra aynı açıklık, iki renkli kemer ve basamaklı kaideyi
// küçük çıkıntıları ayrı ayrı çizmeden koru.
function distantStone(m){
  const {box,quad}=m;
  const oct=(x,z,k)=>[[-x+k,z],[x-k,z],[x,z-k],[x,-z+k],[x-k,-z],[-x+k,-z],[-x,-z+k],[-x,z-k]];
  const toe=oct(3.11,3.18,1),neck=oct(2.55,2.949,.887);
  m.course(pink,toe,toe,0,1.342,false);
  m.course(rose,toe,neck,1.342,.621,false);
  m.course(pink,neck,neck,1.963,1.513);
  box(rose,0,10.747,0,4.055,.414,2.82);
  box(pink,0,9.036,0,2.243,3.013,2.461);
  for(const d of [-1,1]){
    box(rose,d*1.451,7.025,0,.743,7.053,2.48);
    box(cream,d*3.29,.763,0,.682,.821,2.072);
  }
  for(const i of [0,1,2,3]){
    m.yaw(pi*i/2);
    if(i%2){
      quad(cream,[0,8.621,1.916],[.78,9.394,1.916],[0,10.151,1.916],[-.78,9.394,1.916]);
      m.rod(deep,[0,9.394,1.912],[0,9.394,1.972],.37,.37);
      box(shade,0,5.452,1.886,1.347,3.621,.088);
      continue;
    }
    const inset=0x909580;
    for(const d of [-1,1]){
      box(inset,1.47*d,5.89,1.27,.468,4.331,.081);
      box(inset,1.49*d,9.434,1.27,.614,2.238,.081);
      m.rod(cream,[d*1.132,9.985,1.29],[d*1.132,9.985,1.372],.25,.211);
    }
    for(let k=-4;k<4;k++){
      const edge=j=>[1.201*Math.sin(j*pi/8),8.301+1.411*Math.cos(j*pi/8),1.315];
      const p=edge(k),q=edge(k+1);
      quad(inset,p,q,[q[0],10.56,1.315],[p[0],10.56,1.315]);
    }
  }
}

export function monument(parent,mobile=false){
  const stone=batch(true),cast=batch();
  masonry(stone,cast,mobile);
  const make=(config)=>mobile?new T.MeshLambertMaterial(config):
    new T.MeshStandardMaterial({...config,roughness:.78,metalness:config.map ? .03 : .24});
  const stoneMaterial=make({vertexColors:true,map:stoneMap()});
  const walls=new T.LOD(),far=batch(true);
  distantStone(far);
  walls.addLevel(stone.mesh(stoneMaterial,'Cumhuriyet Anıtı · taş kaide'),0);
  const silhouette=far.mesh(stoneMaterial,'Cumhuriyet Anıtı · siluet');
  silhouette.castShadow=false;
  walls.addLevel(silhouette,mobile?88:135,.14);
  parent.add(walls);
  const statues=new T.LOD();
  const bronzeMaterial=make({vertexColors:true,emissive:0x18150f});
  for(const [d,distance] of [[mobile?1:2,0],[0,mobile?38:66]]){
    const group=d?cast:batch();
    sculptures(group,d);
    const model=group.mesh(bronzeMaterial,'Cumhuriyet Anıtı · bronz gruplar');
    if(!d)model.castShadow=false;
    statues.addLevel(model,distance,.13);
  }
  parent.add(statues);
}
