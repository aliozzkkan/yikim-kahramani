// node tools/koru-surface.mjs | convert -depth 8 -size 4096x4096 rgb:- /tmp/koru.png
// basisu -ktx2 -linear -mipmap -q 175 -comp_level 1 -file /tmp/koru.png -output_file assets/koru.ktx2
// Dikişsiz yükseklik, mineral pigment ve damarlı taş kanalları. Sabit tohum.
const n=4096, len=n*n;
let seed=188;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const fine=new Float32Array(len),coarse=new Float32Array(len),warp=new Float32Array(len);
function octave(layer,w,h,amount){
  const lattice=Float32Array.from({length:w*h},()=>rand()-.5);
  const fade=a=>a*a*(3-2*a);
  for(let y=0;y<n;y++){
    const ty=y*h/n,j=ty|0,v=fade(ty-j),a=j*w,b=((j+1)%h)*w;
    for(let x=0;x<n;x++){
      const tx=x*w/n,i=tx|0,u=fade(tx-i),r=(i+1)%w;
      layer[y*n+x]+=amount*((1-v)*((1-u)*lattice[a+i]+u*lattice[a+r])+v*((1-u)*lattice[b+i]+u*lattice[b+r]));
    }
  }
}
for(let i=0;i<10;i++){
  const k=4<<i;
  octave(i<5?coarse:fine,k,k,i<5?.49:.34);
  octave(warp,k,k*.5,1.13*Math.pow(.61,i));
}
const address=(x,y)=>(x&4095)+((y&4095)<<12);
for(let i=0;i<48000;i++){
  const x=n*rand()|0,y=n*rand()|0,r=1+rand()**6*6;
  for(let a=-7;a<=7;a++)for(let b=-7;b<=7;b++){
    const t=(a*a+.82*b*b)/(r*r);
    if(t<1.3)fine[address(x+a,y+b)]+=t>1?.088:-.72*(1-t);
  }
}
function fissure(x,y,angle,steps,width){
  for(let j=0;j<steps;j++){
    angle+=(rand()-.5)*.41;
    const a=angle+(rand()-.5)*1.1;
    x+=Math.cos(a);y+=Math.sin(a);
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++)
      fine[address(Math.floor(x)+i,Math.floor(y)+k)]-=width*(1-.84*j/steps)/(1+3*(i*i+k*k));
    if(steps>84&&rand()<.012)fissure(x,y,a+.95,64,.32);
  }
}
for(let j=0;j<19;j++)fissure(n*rand(),n*rand(),6*rand(),132+rand()*490,.36);
const buffer=Buffer.alloc(len*3),clamp=x=>Math.min(255,Math.max(0,x));
for(let i=0;i<len;i++){
  const vein=Math.abs(Math.sin(6*Math.PI*((i%n)/n+2*(i/n|0)/n)+warp[i]*6.6));
  buffer[i*3]=clamp(144+fine[i]*124+coarse[i]*37);
  buffer[i*3+1]=clamp(169+coarse[i]*125+fine[i]*38);
  buffer[i*3+2]=clamp(209+coarse[i]*67-95*Math.exp(-vein*9)-34*Math.exp(-vein*2)+fine[i]*14);
}
process.stdout.write(buffer);
