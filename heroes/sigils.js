// İzler gerçek ekipman eklemlerine bağlı. Efektler tek ışık tamponuna
// yazılır, tanıtım sahnesinde ve karşılaşmada aynı saati kullanır.
export function sigils(e,h){
  const m=h.motion,fire=m.shot,cast=m.cast,t=m.time;
  switch(h.id){
    case 'vega':
      if(fire){
        e.on('elbow1');
        for(const s of [-1,1]){
          e.line(.064,-.112,.03*s,.058,-.47,0,.018,fire);
          e.line(.058,-.47,0,.058,-.49-fire*.54,0,.009,fire);
        }
      }
      if(cast){
        // Birbirini izleyen iki yay, avcının çapraz kesişini okutur.
        e.on('torso');
        for(const s of [-1,1]){
          const end=Math.min(1,(m.age-(s<0?.09:.035))*4.5);
          for(let i=0;i<12;i++){
            const u=end-i*.044,v=u-.044;
            if(v<0)break;
            e.line(s*(u-.5)*1.61,1.04-u,-.72+.55*(u-.5)**2,
              s*(v-.5)*1.61,1.04-v,-.72+.55*(v-.5)**2,.09-i*.006,cast);
          }
        }
      }
      break;
    case 'volta':
      if(!fire)return;
      e.on('hand1');
      for(let i=0;i<2;i++){
        let x=0,y=-.025;
        for(let j=1;j<=9;j++){
          const seed=(((t*29)|0)+i*103+j*19);
          const a=.063*Math.sin(seed*4),b=.07*Math.cos(seed*1.32)-.025;
          e.line(x,y,-.414-(j-1)*.092,a,b,-.414-j*.092,.026,fire);
          x=a;y=b;
        }
      }
      break;
    case 'vortex':
      if(!fire)return;
      e.on('hand1');
      for(let i=0;i<20;i++){
        const a=i*.55+t*19,k=.05+.009*i;
        e.line(k*Math.cos(a),-.09-.032*i,k*Math.sin(a),
          (k+.009)*Math.cos(a+.55),-.122-.032*i,(k+.009)*Math.sin(a+.55),
          .03,fire*(1-i*.033));
      }
      break;
    case 'pulse':
      if(fire){
        e.on('rotor');
        for(let i=0;i<3;i++){
          const a=i*2.094,x=.049*Math.cos(a),z=.049*Math.sin(a);
          e.line(x,-.184,z,x*1.3,-.23-.24*m.cycle,z*1.3,.026,fire);
        }
      }
      if(cast)for(const s of [-1,1]){
        e.on('kit'+s);
        for(let i=0;i<3;i++){
          const k=Math.max(0,1-Math.abs(m.age-.097-i*.086)*12);
          e.line(.049*(i-1),.062,-.16,.049*(i-1),.077,-.23-.68*k,.077,cast*k);
        }
      }
      break;
    case 'esik':
      if(fire||cast){
        e.on('hand1');
        const r=.23+.13*cast;
        for(let j=0;j<5;j++){
          const a=t*4+j*1.25664;
          e.line(r*Math.cos(a),-.17,r*Math.sin(a),r*Math.cos(a+2.51327),-.17,
            r*Math.sin(a+2.51327),.029,Math.max(cast,fire));
        }
      }
      if(cast){
        e.on('torso');
        for(let j=0;j<4;j++)e.arc(0,.58,.213,.362+.19*cast,t*5+1.571*j,1.21,.04,cast);
      }
      break;
    case 'hukum':
      if(fire){
        e.on('kit1');
        e.flare(0,-.224,0,.37,fire);
        for(let i=0;i<7;i++){
          const a=i*.898;
          e.line(0,-.204,0,.17*Math.sin(a),-.24-.37*fire,.17*Math.cos(a),.041,fire);
        }
      }
      if(cast){
        e.on('torso');
        for(let i=0;i<4;i++)e.arc(0,.3*i-.16,-.28,.79-.34*cast,i*.45,6.28,.026,cast*.81,'xz');
      }
  }
}
