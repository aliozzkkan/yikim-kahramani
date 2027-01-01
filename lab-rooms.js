// Koru 24. Bütün ölçüler metre. Apartman boşluğunun iki yanında birer daire.
// Mobilyaların statik ve hareketli halleri aynı merkez ve ölçüleri kullanır.
import {Color,Vector3,Quaternion} from './vendor/three.module.min.js';
import {artOffset} from './neighborhood.js?v=182';
const v=(...a)=>new Vector3(...a),yaw=a=>new Quaternion().setFromAxisAngle(v(0,1,0),a);
const sizes={
  labSofa:[2.27,.945,.92],labBed:[1.814,1.024,2.171],labTable:[1.49,.88,.86],
  labShelf:[1.57,2.15,.43],labKitchen:[3.06,2.366,.72],labHvac:[2.28,1.5,1.32]
};
const white=new Color(0xffffff),lamp=new Color().setRGB(3.8,2.51,1.4);
const ID=yaw(0),side=yaw(Math.PI/2);
export function furnishApartment(floors,levels,attach,fixture){
  const slab=(j,i,k)=>floors.get(j*100+i*10+k);
  const base=(j,x,z)=>slab(Math.max(0,j-1),Math.floor((x+10)/4),Math.floor((z+8)/4));
  const trim=(host,p,d,c)=>attach(host,'roomI',p,ID,d,c.isColor?c:new Color(c));
  for(let j=0;j<=levels;j++){
    const y=3.2*j;
    function object(name,x,z,angle=0,tint=white){
      const size=v(...sizes[name]);
      return fixture(base(j,x,z),Math.min(j,levels-1),v(x,y+.026+size.y/2,z),yaw(angle),size,tint,name);
    }
    if(j===levels){
      for(const x of [-7.4,7.4]){
        object('labHvac',x,-4);
        object('labHvac',x,-1.9);
        const support=base(j,x,-4);
        for(const dx of [-.22,.22])trim(support,v(x+dx,y+.125,-2.95),v(.154,.162,1.42),0x878782);
      }
      continue;
    }
    for(let i=0;i<5;i++)for(let k=0;k<4;k++){
      const x=i*4-8,z=k*4-6,ceiling=slab(j,i,k);
      const foot=base(j,x,z);
      if(!foot.stairs||!j)trim(foot,v(x,y+.016,z),v(3.998,.018,3.998),new Color().setRGB(-1,j&&i!==2?1:0,0));
      if(ceiling.stairs||i!==2&&k===1)continue;
      trim(ceiling,v(x,y+2.928,z),v(1.12,.103,.326),0x424342);
      trim(ceiling,v(x,y+2.868,z),v(1.06,.021,.29),lamp);
    }
    for(const s of [-1,1]){
      // Sol ve sağ konut girişleri koridorun iki ucundan da erişilebilir.
      const facing=-s*Math.PI/2,col=new Color([0xe2dfd6,0xddd5c7,0xbac8be][(j+(s+1)/2)%3]);
      function partition(x,z,w,q){
        const host=base(j,x,z);
        const e=fixture(host,j,v(x,y+1.38,z),q,v(w,2.71,.14),col,'stucco');
        attach(e,'roomI',v(x,y+.092,z),q,v(w,.134,.177),new Color(0x705442));
        attach(e,'roomI',v(x,y+2.834,z),q,v(w,.194,.145),col);
        e.partition=true;
        return e;
      }
      // Net kapı açıklığı 1,42 m. Köşe kolonları boşluğu ikiye bölmez.
      const art=partition(s*2,2,3.47,side);
      partition(s*2,-2,3.47,side);
      for(const z of [-5.27,5.27]){
        const partitionWall=partition(s*2,z,2.03,side);
        trim(partitionWall,v(s*2,y+1.379,Math.sign(z)*6.284),v(.218,2.74,.087),0x694533);
        if(z>0){
          // Giriş duvarındaki zil paneli ve mektup kutuları bu duvarla kopar.
          const count=j?1:5;
          for(let i=0;i<count;i++){
            const h=y+1.56-i*.189;
            trim(partitionWall,v(s*1.885,h,z),v(.098,.18,j?.29:.68),0x2b3a42);
            trim(partitionWall,v(s*1.829,h+.024,z),v(.025,.039,j?.153:.458),0xb78a53);
          }
        }
      }
      if(j){
        const back=partition(s*7.87,-.04,3.5,ID);
        partition(s*3.43,-.04,2.47,ID);
        // Beş farklı salon. Plan seçimi her deneyde aynı kalır.
        const plan=(j+(s<0?2:0))%5;
        const paint=new Color([0xfff7ef,0xc8e4ff,0xffdcbe,0xffb387,0xbfe5d4][plan]);
        object('labBed',s*7.9,-5.83,s>0?0:Math.PI,paint);
        // Yan balkon kapıları ve iç geçitler daima açık kalsın.
        object('labShelf',s*8.68,-.39,Math.PI);
        object('labKitchen',s*2.52,-2,-facing);
        const windowSeat=plan===2||plan===4;
        if(windowSeat){
          object('labSofa',s*8,4.79,0,paint);
          object('labTable',s*8,6.48);
        }else{
          object('labSofa',s*9.16,5.52,facing,paint);
          object('labTable',s*7.28,5.52,facing);
        }
        if(plan===1||plan===4){
          object('labShelf',s*(plan===1?7.19:8.69),.39,0,paint);
        }else{
          object('labShelf',s*7.095,-.39,Math.PI,paint);
          // Girişteki tek adresin ardından gelen manzaralar aynı atlasta.
          const artId=artOffset(1)+(j+(s<0?1:0))%4;
          trim(back,v(s*7.88,y+1.61,.067),v(2.27,1.2,.072),0x422e24);
          trim(back,v(s*7.88,y+1.61,.111),v(2.14,1.07,.016),new Color().setRGB(-2,artId,0));
        }
        const rx=s*(windowSeat?8:7.67),rz=windowSeat?5.98:5.66,rug=base(j,rx,rz);
        const [w,d]=windowSeat?[3.14,2.3]:[2.3,3.14];
        trim(rug,v(rx,y+.036,rz),v(w,.022,d),[0x725441,0xb26b53,0x547778,0x283742,0x977342][plan]);
        trim(rug,v(rx,y+.052,rz),v(w-.21,.012,d-.23),[0xc6aa83,0xd3bda0,0xa7bdac,0x94a6aa,0xf2dfc6][plan]);
        trim(art,v(s*2.108,y+1.57,1.84),v(.067,1.35,1.97),0x483228);
        trim(art,v(s*2.15,y+1.57,1.84),v(.023,1.22,1.84),0xd1a369);
        for(let i=0;i<9;i++){
          const h=.16+((i*7+j)%9)*.081;
          trim(art,v(s*2.17,y+.96+h*.5,1.84+(i-4)*.197),v(.022,h,.192),i%2?0x965441:0x43656a);
        }
      }else{
        for(const x of [4,6.24,8.48])object('labShelf',s*x,-6.83);
        if(s<0){
          object('labKitchen',-4,-2);
          for(const z of [1.1,5.75]){
            object('labSofa',-9.1,z,facing);
            object('labTable',-7.41,z,facing);
            object('labTable',-4,z);
            for(const offset of [-.92,.92]){
              const seat=fixture(base(0,-4,z+offset),0,v(-4,.294,z+offset),ID,v(.526,.538,.536),new Color(0x49665a));
              seat.items[0].mass=.008;
              trim(seat,v(-4,.728,z+offset+Math.sign(offset)*.244),v(.492,.349,.061),0x537268);
            }
          }
        }else{
          for(const z of [-4,-1,2,5.6])object('labShelf',9.4,z,facing);
          for(const x of [4.07,5.65,7.23])object('labTable',x,3.18);
          object('labShelf',4,1.14);
          object('labShelf',6.62,1.14);
        }
      }
    }
  }
}
