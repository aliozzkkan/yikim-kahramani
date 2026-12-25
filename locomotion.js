// Yükseliş sınırı fizik adımından bağımsızdır. Tuşu basılı tutmak
// yeni bir sıçrayış başlatmaz. Çatıdan yürüyerek çıkınca 90 ms tolerans tanı.
export function legs(a,dt,supported,up,down,tap=false){
  const v=a.vel, spec=a.spec;
  if(supported && v.y<=0){
    a.jumps=spec.jumps;
    a.grace=.09;
    if(!up)a.jet=Math.min(1,a.jet+dt*.52);
  }else{
    a.grace=Math.max(0,a.grace-dt);
    if(!a.grace)a.jumps=Math.min(a.jumps,spec.jumps-1);
  }
  const launch=(tap || (up&&!a.jumpHeld)) && a.jumps>0 && !a.stun;
  if(launch){
    v.y=spec.jump;
    a.jumps--;
    a.grace=0;
    a.lift=true;
  }
  if(a.lift&&!up && v.y>0)v.y*=.52;
  if(!up || v.y<=0)a.lift=false;
  a.jumpHeld=up;
  a.thrust=a.hero==='pulse' && up && !down && a.jet>0 && !a.stun;
  const glide=a.hero==='esik' && up && v.y<0 && !down && !a.stun;
  if(a.thrust){
    a.jet=Math.max(0,a.jet-dt/3);
    v.y=Math.min(28,v.y+dt*64);
  }else if(glide)v.y+=(-5.5-v.y)*(1-Math.exp(-10*dt));
  else v.y=Math.max(-85,v.y-dt*(down?98:36));
  return launch;
}
