// İç mekânlar da cephelerle aynı 4 metrelik aksları kullanır. +Z dükkânın
// vitrini, +X vitrine bakarken sağ taraf. Kareler yerel eksende döndürülür.
import {Color,Vector3,Quaternion} from './vendor/three.module.min.js';
import {addresses,groundOpening,artOffset} from './neighborhood.js?v=182';

const V=(x,y,z)=>new Vector3(x,y,z),up=V(0,1,0),across=V(1,0,0);
const ankle=0x242426,brass=0xcf9b5e,oak=0x995f39,birch=0xe1bd89,porcelain=0xf4e3c9;
const glow=new Color().setRGB(3.7,2.37,1.21);
const color=c=>c.isColor?c:new Color(c);
export function entryBay(b,axis,x,z){
  if(axis!==(Math.abs(Math.sin(b.front))>.5))return false;
  const offset=axis?z-b.z0:x-b.x0;
  return Math.floor(offset/4)===Math.floor((axis?b.nz:b.nx)/2);
}

// Parçaları kirişe bağla. Tabela ile yan ışıklar aynı anda kopar.
export function doorway(B,beam,pos,q,out,attach){
  const box=(x,y,z,w,h,d,c,m='deco')=>attach(beam,m,V(x,y,z*out).applyQuaternion(q).add(pos),q,V(w,h,d),color(c));
  for(const s of [-1,1]){
    box(s*1.56,-.04,.1,.32,2.68,.54,ankle);
    box(s*1.43,-.07,.39,.058,2.57,.055,brass);
    box(s*1.57,.05,.39,.058,1.78,.045,glow);
  }
  box(0,1.25,.36,3.52,.31,1.04,ankle);
  box(0,1.12,.83,3.48,.04,.05,glow);
  box(0,1.62,.73,3.49,.64,.24,new Color().setRGB(B.id,0,0),'marquee');
  box(0,1.98,.73,3.59,.08,.39,brass);
  box(0,-1.33,.42,2.86,.065,1.1,0x493936);
}

export function stairSlot(id,i,k){return i===(id===7?0:1)&&k===1;}
export function staircase(e,x,z,level,attach){
  const y=level*3.2,run=3.59,rise=3.2;
  const q=new Quaternion().setFromAxisAngle(across,-Math.atan2(rise,run));
  // Tek eğik döşeme fizik için kesintisiz bir yüzey sağlar. Basamaklar,
  // küpeşteler ve burun profilleri aynı elemanla beraber düşer.
  e.pos.set(x,y+1.535,z);e.quat=q;e.stairs=true;
  e.half=V(1.76,.048,Math.hypot(run,rise)/2);
  const box=(a,b,c,w,h,d,t,r=new Quaternion())=>attach(e,'roomI',V(x+a,y+b,z+c),r,V(w,h,d),color(t));
  for(let i=0;i<16;i++){
    const u=(i+.5)/16;
    box(0,rise*u-.042,run*(u-.5),3.49,.205,.234,0x776657);
    box(0,rise*u+.055,run*(u-.5)-.085,3.48,.023,.056,0xd6ba8e);
  }
  for(const s of [-1,1]){
    for(const u of [-.4,0,.4])box(s*1.57,2.07+rise*u,run*u,.052,.94,.052,ankle);
    box(s*1.57,2.54,0,.086,.082,4.74,brass,q);
  }
}

const fabric=[0x426c67,0x9c4d40,0xe0b477,0x59627b];
const pigments=[0xb64429,0xd4a654,0x436b6b,0x8c9a72,0x70416a,0x344359,0xe8d6ab];
const warm=new Color().setRGB(2.52,1.48,.58);
// Her işyerinde vitrin, tezgâh ve arka bölüm. Üst kat planı aksların
// geri çekilmesini ve açık avluyu izler. Koridor ve sahanlıklar açık kalır.
export function furnish(B,b,floors,attach,fixture,count){
  const artBase=artOffset(count);
  const {id,spec}=B;
  const [business,style,,accent]=b.address??addresses[id];
  const bakery=['KAHVE','FIRIN','PASTANE','KAFE','BÜFE','LOKANTA','ÇAY EVİ'].includes(business);
  const stage=style==='cinema';
  const axis=Math.abs(Math.sin(b.front))>.5;
  const forward=new Quaternion().setFromAxisAngle(up,b.front);
  const right=V(1,0,0).applyQuaternion(forward),front=V(0,0,1).applyQuaternion(forward);
  const nx=axis?b.nz:b.nx,nz=axis?b.nx:b.nz;
  const stairI=id===7?0:1;
  for(let j=0;j<b.ny;j++){
    const [i0,i1,k0,k1]=spec.foot[j];
    for(let i=i0;i<i1;i++)for(let k=k0;k<k1;k++){
      const gallery=b.plot===672&&j===0&&k===Math.floor(b.nz/2);
      const ceiling=floors.get((gallery?100:j*100)+i*10+k),floor=floors.get((j-1)*100+i*10+k);
      if(!ceiling||ceiling.stairs||floor?.stairs||j&&!floor)continue;
      const base=floor||ceiling,x=b.x0+4*i+2,z=b.z0+4*k+2,y=j*3.2;
      const a=i*4+2-b.nx*2,c=k*4+2-b.nz*2;
      const u=Math.round((a*right.x+c*right.z)/4+(nx-1)*.5);
      const v=Math.round((nz-1)*.5-(a*front.x+c*front.z)/4);
      const seed=(id*17+i*5+13*k+7*j)%23;
      const room=(dx,dy,dz)=>V(x+right.x*dx+front.x*dz,y+dy,z+right.z*dx+front.z*dz);
      let parent=base;
      const box=(dx,dy,dz,w,h,d,t,q=forward)=>attach(parent,'roomI',room(dx,dy,dz),q,V(w,h,d),color(t));
      const block=(dx,dz,w,h,d,t)=>{
        parent=fixture(base,j,room(dx,h*.5,dz),forward,V(w,h,d),color(t));
      };
      const lane=!b.plot&&!j&&groundOpening(id,x,z);
      // Zemin kodu, dükkân afişi ve ışıklar tek malzemenin örnek renklerinde.
      const finish=j||b.plot&&business==='KİTAPEVİ'?1:b.plot===672?2:0;
      if(!lane)box(0,.013,0,3.998,.024,3.998,new Color().setRGB(-1,finish,id));
      parent=ceiling;
      if(gallery){
        // Zeminden ikinci kat kirişlerine kadar uzanan galeri. Cam paneller
        // arasındaki kaburgalar ile avizeleri üst döşeme taşır.
        for(const s of [-1,1]){
          box(s*1.79,1.427,0,.205,2.854,.258,porcelain);
          for(const dy of [.188,2.602,2.804]){
            box(s*1.79,dy,0,.379,.169,.41,brass);
            box(s*1.79,dy+.12,0,.39,.081,.422,porcelain);
          }
          box(s*1.45,.037,0,.073,.02,4,brass);
          box(s*1.31,.037,0,.06,.02,4,ankle);
          box(s*1.76,3.02,0,.39,.432,4,0x6c3923);
          box(s*1.54,2.975,0,.044,.093,4,brass);
          box(s*1.799,4.254,0,.181,2.196,.18,porcelain);
          box(s*1.8,5.04,0,.294,.169,.297,brass);
          for(let m=0;m<7;m++){
            const a=(m+.5)*Math.PI/14;
            const q=forward.clone().multiply(new Quaternion().setFromAxisAngle(V(0,0,1),-s*Math.atan2(.796*Math.sin(a),1.81*Math.cos(a))));
            const dx=s*1.81*Math.sin(a),dy=5.01+.796*Math.cos(a);
            const width=2*Math.sin(Math.PI/28)*Math.hypot(1.81*Math.cos(a),.796*Math.sin(a));
            box(dx,dy,0,width+.043,.134,.184,brass,q);
            box(dx,dy+.103,0,width+.023,.068,3.997,new Color().setRGB(-3,0,0),q);
          }
        }
        box(0,4.808,0,.044,1.99,.044,brass);
        box(0,4.628,0,.161,.74,.167,oak);
        for(let m=0;m<8;m++){
          const a=m*Math.PI/4,cs=Math.cos(a),sn=Math.sin(a);
          const q=forward.clone().multiply(new Quaternion().setFromAxisAngle(up,-a));
          box(.394*cs,3.857,.394*sn,.814,.058,.071,brass,q);
          box(.756*cs,4.053,.756*sn,.079,.392,.071,brass);
          box(.756*cs,4.279,.756*sn,.192,.09,.19,oak);
          box(.756*cs,4.434,.756*sn,.141,.252,.132,glow);
        }
        box(0,3.735,0,.29,.266,.29,warm);
        continue;
      }
      if(b.plot===672&&j===1&&(k===2||k===4)){
        // Açık galeri kenarına siper görevi de gören kırılabilir korkuluk.
        const dx=k===2?-1.814:1.814;
        parent=fixture(floor,j,room(dx,.44,0),forward,V(.117,.88,3.58),color(0x493229));
        box(dx,.923,0,.194,.089,3.71,brass);
        for(let n=-4;n<=4;n++)box(dx,.54,n*.38,.154,.502,.154,oak);
        continue;
      }
      box(0,2.946,0,3.56,.052,3.56,0xcdc1ad);
      if((i+k+j)%2===0&&(j||b.plot!==672)){
        box(0,2.88,0,1.62,.08,.42,ankle);
        box(0,2.833,0,1.53,.024,.35,glow);
      }
      if(!j&&(b.plot===150||b.plot===668)&&entryBay(b,true,x,z)){
        // Pasajdaki çapraz tonozun kemerleri, avizeleri ve zemin bordürü.
        for(const s of [-1,1]){
          box(s*1.76,1.25,0,.17,2.48,.18,brass);
          box(s*1.76,2.44,0,.34,.21,.32,porcelain);
          box(s*1.45,.036,0,.085,.022,4,brass);
          box(s*1.31,.036,0,.048,.022,4,ankle);
          box(s*.68,2.736,0,.076,.055,4,brass);
          for(let m=0;m<6;m++){
            const a=(m+.5)*Math.PI/12;
            const q=forward.clone().multiply(new Quaternion().setFromAxisAngle(V(0,0,1),-s*Math.atan2(.49*Math.sin(a),1.77*Math.cos(a))));
            box(s*1.77*Math.sin(a),2.4+.49*Math.cos(a),0,.47,.117,.206,oak,q);
          }
          box(s*1.77,1.41,0,.25,2.435,.211,porcelain);
          for(let m=0;m<4;m++)box(s*1.33,2.732,m-1.5,.066,.081,.059,glow);
        }
        box(0,2.61,0,.064,.34,.061,brass);
        box(0,2.43,0,.83,.078,.83,brass);
        for(const s of [-1,1])for(const d of [-1,1])
          box(.33*s,2.32,.33*d,.117,.19,.117,glow);
        continue;
      }
      if(lane||i===stairI&&k<=2)continue;
      if(!j&&((axis?k:i)===Math.floor((axis?b.nz:b.nx)*.5)))continue;
      if(!b.plot&&!j&&((id===1&&i===2)||(id===17&&i===2)||(id===7&&(k===2||i===2))))continue;
      parent=base;
      const sign=(dy,dz,width,height)=>box(0,dy,dz,width,height,.048,new Color().setRGB(-2,id,0));
      const shadow=(w,d,dz=0)=>box(0,.029,dz,w,.006,d,0x49382e);
      function shelf(stock){
        shadow(3.16,1.1,-.85);
        block(0,-1.12,2.97,2.34,.49,style==='mill'?ankle:oak);
        box(0,1.2,-.71,2.89,2.16,.36,new Color().setRGB(-2,artBase+4+stock,0));
        for(let n=0;n<5;n++){
          const h=.134+n*.435;
          box(0,h,-.736,2.99,.057,.49,birch);
          if(n%2===0)box(0,h-.036,-.505,2.86,.014,.026,warm);
        }
        for(const s of [-1,1])box(s*1.482,1.18,-.716,.077,2.32,.417,oak);
        box(0,2.34,-.87,3.06,.095,.73,brass);
      }
      function sofa(){
        const textile=fabric[seed%4];
        shadow(3.1,1.46,-.76);
        block(0,-.97,2.72,.41,.83,textile);
        box(0,.66,-1.32,2.64,.62,.26,textile);
        for(let m=-1;m<2;m++)box(.82*m,.46,-.91,.796,.149,.63,textile);
        for(const s of [-1,1])box(1.296*s,.53,-.91,.18,.4,.8,textile);
        const lean=forward.clone().multiply(new Quaternion().setFromAxisAngle(across,-.31));
        for(const s of [-1,1])box(s*.969,.743,-1.051,.44,.441,.182,s===1?fabric[(seed+1)%4]:porcelain,lean);
        box(.07,.32,.52,1.65,.085,.8,oak);
        box(.07,.17,.52,1.1,.29,.43,ankle);
        box(.32,.39,.51,.39,.055,.28,porcelain);
      }
      function counter(){
        shadow(3.15,1.32);
        block(0,0,2.97,1.04,.93,accent);
        box(0,1.05,0,3.14,.085,1.09,birch);
        for(let n=-7;n<=7;n++)box(n*.19,.55,.48,.072,.9,.034,oak);
        box(0,.976,.51,2.89,.022,.018,warm);
        box(-.91,1.185,0,.23,.22,.18,ankle);
        box(-.91,1.37,.04,.48,.3,.09,ankle);
        box(-.91,1.372,.09,.418,.25,.012,0x679e9f);
        if(bakery){
          box(.57,1.365,-.04,1.31,.51,.29,oak);
          box(.57,1.365,.12,1.26,.48,.05,new Color().setRGB(-2,artBase+5,0));
          box(.57,1.653,0,1.37,.056,.5,brass);
        }else for(let m=0;m<3;m++)box(.25+m*.26,1.19,.06,.16,.2,.17,porcelain);
      }
      function table(){
        shadow(2.5,2.79);
        block(0,0,1.82,.76,.85,0x654637);
        box(0,.78,0,1.93,.065,.98,birch);
        for(const s of [-1,1]){
          box(0,.36,s*1.03,.84,.15,.65,accent);
          box(0,.59,s*1.3,.84,.66,.098,accent);
          for(const t of [-1,1])box(.34*t,.16,s*1.08,.06,.32,.52,ankle);
        }
        box(0,.95,0,.19,.26,.19,porcelain);
        for(let m=-1;m<=1;m++)box(.11*m,1.13,0,.14,.24+.04*m,.17,0x456346);
      }
      // Localar geçitten bir aks içeride. Kırılabilir ana mobilya
      // parçalarına bağlı sofra, aydınlatma ve döşemeler.
      function bistro(){
        shadow(2.93,2.81);
        block(0,-1.15,3.04,.52,.67,0x65242a);
        box(0,.84,-1.46,3.04,.81,.19,0x6d2830);
        box(0,1.25,-1.46,3.08,.059,.207,brass);
        for(let n=-4;n<=4;n++)box(n*.31,.91,-1.35,.055,.061,.05,brass);
        parent=base;
        block(0,-.14,.35,.762,.52,oak);
        box(0,.78,-.14,2.06,.083,1.12,porcelain);
        box(0,.62,.386,2.05,.27,.04,porcelain);
        box(0,.833,-.14,.357,.017,1.128,0x8c2632);
        for(const s of [-1,1]){
          box(.57*s,.836,.125,.304,.035,.301,porcelain);
          box(.78*s,.838,.124,.027,.039,.228,brass);
          box(.57*s,.922,-.211,.089,.188,.09,0x8fac9e);
          box(.57*s,.457,.862,.525,.111,.536,oak);
          box(.57*s,.797,1.103,.52,.645,.087,oak);
          box(.57*s,.812,1.049,.392,.431,.065,0x682931);
          for(const k of [-1,1])box(.57*s+k*.192,.22,.862,.052,.44,.434,ankle);
        }
        box(0,1.013,-.162,.167,.37,.157,0x204134);
        box(0,1.246,-.162,.071,.164,.069,0x25413c);
        box(0,1.03,.071,.083,.363,.086,warm);
        parent=ceiling;
        box(0,2.639,-.121,.025,.63,.024,brass);
        box(0,2.36,-.121,.381,.176,.39,0x86372a);
        box(0,2.255,-.121,.301,.075,.31,glow);
      }
      function rail(){
        shadow(3,1.17,-.71);
        block(0,-.74,2.74,.13,.89,ankle);
        for(const s of [-1,1])box(s*1.293,.922,-.74,.071,1.86,.079,brass);
        box(0,1.84,-.74,2.69,.066,.063,brass);
        for(let n=0;n<8;n++){
          const cloth=pigments[(seed+n)%7],a=n*.321-1.12;
          box(a,1.73,-.74,.03,.205,.043,brass);
          box(a,1.55,-.74,.216,.129,.622,cloth);
          box(a,1.064,-.74,.233,.947,.524,cloth);
          box(a,1.289,-.45,.135,.172,.047,porcelain);
        }
      }
      function auditorium(){
        block(0,-1.71,3.35,2.57,.134,ankle);
        box(0,1.71,-1.628,2.89,1.427,.064,new Color().setRGB(-2,artBase+1,0));
        for(const s of [-1,1])for(let n=0;n<3;n++)
          box((1.47+n*.101)*s,1.4,-1.51,.135,2.71,.194, n%2?0x82192c:0x581218);
        parent=base;
        block(0,.62,2.95,.385,.63,0x481e1d);
        for(let n=-2;n<=2;n++){
          box(.589*n,.5,.62,.48,.198,.61,0x84272a);
          box(.589*n,.817,.921,.48,.778,.158,0x84272a);
          box(.589*n+.262,.622,.63,.067,.164,.548,ankle);
        }
      }
      if(b.plot&&j===0){
        if(b.plot===672||business==='LOKANTA'){bistro();continue;}
        if(b.plot===150||b.plot===668||b.plot===151){
          if(v===0)counter();else auditorium();
          continue;
        }
        if(business==='KİTAPEVİ'){
          if(u===0&&v===0)counter();else shelf(2);
          continue;
        }
        if(business==='GİYİM'&&v<nz-1){rail();continue;}
      }
      if(j){
        // Kesintili bölmeler merdivene giden koridoru açık bırakır.
        if((i+k)%2&&v>0){
          block(0,-1.71,2.82,2.69,.15,seed%2?0x637b73:0xd5c7aa);
          box(0,1.66,-1.61,1.61,1.005,.08,ankle);
          box(0,1.66,-1.56,1.48,.91,.03,0xe4ba74);
          box(0,1.66,-1.535,1.37,.755,.03,new Color().setRGB(-2,artBase+seed%4,0));
          parent=base;
          sofa();
        }else if(seed%4===0)table();
        else if(seed%4===1&&u===0){
          block(0,0,2.35,.45,2.83,oak);
          box(0,.51,0,2.3,.2,2.74,porcelain);
          box(0,.64,.41,2.31,.09,1.95,fabric[seed%4]);
          for(const s of [-1,1])box(.56*s,.67,-.9,.91,.18,.65,0xefe5d3);
        }
      }else if(v===nz-1||v===2&&u===0){
        if(stage||u===nx-1){
          block(0,-1.45,3.45,2.67,.24,accent);
          sign(1.62,-1.3,3.08,1.49);
          box(0,2.51,-1.1,3,.042,.23,glow);
          box(0,.47,-1.05,3,.74,.57,oak);
        }else shelf(bakery?1:[4,5,6,10].includes(id)?0:[7,13].includes(id)?3:2);
      }else if(v===1&&u===nx-1||v===1&&u===0)counter();
      else if(v===0&&(stage||u===0))sofa();
      else if(bakery||stage||['OTEL','ANTİKA','PANSİYON','KONAK'].includes(business))table();
      else if(v>0&&u===1)shelf([4,5].includes(id)?0:2);
      else if(v===0){
        block(0,-.85,2.68,.71,.83,oak);
        for(let m=-2;m<=2;m++){
          box(m*.51,.904,-.85,.42,.4,.41,pigments[(seed+m+7)%7]);
          box(m*.51,1.1,-.85,.46,.058,.43,brass);
        }
      }
    }
  }
}
