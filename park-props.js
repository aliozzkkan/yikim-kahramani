// Statik konumlar metre cinsinden. Sahne ve fizik aynı ölçeği kullanır.
// half, yere oturan her nesnenin çarpışma kutusunun yarı boyutlarıdır.
export const parkTypes={
  bleachers:{half:[6,1.9,2.55],hp:125},
  stadiumLight:{half:[.39,8,.39],hp:60},
  goal:{half:[.9,1.28,3.75],hp:45},
  tennisNet:{half:[7,.57,.1],hp:30},
  monument:{half:[3.2,6,3.2],hp:175},
  beacon:{half:[.24,.52,.24],hp:20},
  bench:{half:[1.7,.51,.4],hp:32}
};
export const trackScale=(w,d)=>Math.min((w-4)/104,(d-4)/54);
export function parkFurniture(sites){
  const props=[];
  for(const {x,z,w,d,type} of sites){
    const add=(type,u,v,yaw=0,scale=1)=>props.push({type,x:x+u,z:z+v,yaw,scale});
    if(type==='track'){
      const k=trackScale(w,d);
      for(const s of [-1,1]){
        add('goal',s*(36*k+.85),0,s<0?Math.PI:0);
        const narrow=d/2<27*k+6;
        for(let i=-2;i<=2;i++){
          if(narrow)add('bleachers',s*(w/2-5),8*i,s*Math.PI/2,.61);
          else add('bleachers',13*i,s*(27*k+3.4),s<0?Math.PI:0);
        }
        for(const t of [-1,1])add('stadiumLight',s*44*k,t*24*k,Math.atan2(s*44,t*24));
      }
    }else if(type==='lawn'){
      for(const s of [-1,1]){
        for(let i=-1;i<=1;i++)add('bleachers',s*76+13*i,56);
        for(const t of [-1,1]){
          add('stadiumLight',s*76+t*54,10,Math.atan2(t*54,10),1.35);
          add('stadiumLight',s*76+t*29,46,Math.atan2(t*29,46),1.35);
        }
      }
    }else if(type==='courts'){
      for(let i=-2;i<=2;i++)add('tennisNet',i*w/5,0);
      for(const s of [-1,1])for(const t of [-1,1])
        add('stadiumLight',s*w*.3,t*18,t<0?Math.PI:0,.65);
    }else if(type==='plaza'){
      add('monument',0,0);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        add('bench',Math.sin(a)*19.4,Math.cos(a)*19.4,a);
      }
    }else if(type==='heli'){
      for(const s of [-1,1])for(let i=-5;i<=5;i++)add('beacon',i*(w-5)/10,s*(d/2-1));
    }
  }
  return props;
}
