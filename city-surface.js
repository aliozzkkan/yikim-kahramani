// Desenler yıkılan yüzeyle birlikte dönsün. Türevleri malzeme
// uzayında al, normali ışık hesabının yapıldığı kamera uzayında düzelt.
export const relief=`
vec3 grainNormal(vec3 n, vec3 eye, float height){
  vec3 x=dFdx(eye),y=dFdy(eye);
  vec3 rx=cross(y,n),ry=cross(n,x);
  float det=dot(x,rx);
  vec3 grad=(dFdx(height)*rx+dFdy(height)*ry)*sign(det);
  return normalize(n-clamp(grad/max(.0000001,abs(det)),vec3(-.31),vec3(.31)));
}
float lotHash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float blocks(vec2 p){
  vec2 cell=floor(p),a=fract(p);
  a=a*a*(3.-2.*a);
  return mix(mix(lotHash(cell),lotHash(cell+vec2(1.,0.)),a.x),
    mix(lotHash(cell+vec2(0.,1.)),lotHash(cell+1.),a.x),a.y);
}
`;
const cladding={
  istanbul:['vec2(2.82,6.5)','vec3(1.12,.997,.85)',.37],
  mahalle:['vec2(3.45,7.5)','vec3(1.04,.99,.92)',.54],
  hollywood:['vec2(3.12,6.25)','vec3(1.14,1.03,.91)',.29],
  manhattan:['vec2(4.12,9.)','vec3(.94,.99,1.065)',.61]
};
export function masonryFinish(kind,region){
  const [scale,tint,strength]=cladding[region];
  const brick=kind==='brick',stone=kind==='stucco';
  return `
    float wearRange=1.-smoothstep(13.,44.,length(vViewPosition));
    vec2 coursing=uvw*${brick?scale:stone?'vec2(.79,1.25)':'vec2(1.25,3.75)'};
    coursing.x+=${brick?'.5*mod(floor(coursing.y),2.)':'0.'};
    vec2 border=min(fract(coursing),1.-fract(coursing));
    vec2 aa=fwidth(coursing)*.65;
    vec2 tileMask=smoothstep(vec2(.008)-aa,vec2(.046)+aa,border);
    float joint=(1.-tileMask.x*tileMask.y)*wearRange;
    float albedo=lotHash(floor(coursing));
    float variation=(albedo-.5)*wearRange;
    float streaks=blocks(uvw*vec2(6.7,.34));
    float facing=blocks(uvw*vec2(.25,.061));
    float seep=pow(1.-height,3.)*smoothstep(.36,.77,streaks)*.36;
    float soot=(1.-smoothstep(.05,2.3,masonry.y))*facing;
    float damp=wallWet*(.24+.71*streaks);
    diffuseColor.rgb*=mix(vec3(1.),${tint},facing);
    diffuseColor.rgb*=1.+variation*${brick?'.4':'.093'}-joint*${brick?'.4':stone?'.075':'.19'};
    diffuseColor.rgb*=1.-soot*.31-seep*${strength}-damp*.21;
    float wallDepth=wearRange*(.0026*(grain.r-.5)+.0008*variation)-joint*${brick?'.0062':'.0023'};
  `;
}
export const roadSkin=`
  vec2 pavement=cityPt.xz;
  float nearRoad=1.-smoothstep(13.,48.,length(vViewPosition));
  float puddles=smoothstep(.25,.71,blocks(pavement*.38)+.18*blocks(pavement*2.));
  float dampRoad=wet*mix(.27,1.,puddles);
  vec2 roadTile=pavement*vec2(.32,.21);
  vec2 seam=abs(fract(roadTile)-.5);
  float bitumen=lotHash(floor(roadTile));
  float repair=smoothstep(.82,.86,bitumen)*(1.-smoothstep(.45,.49,max(seam.x,seam.y)));
  float rough=texture2D(map,pavement*.317).r;
  float aggregate=clamp(rough*4.,.0,.74);
  float roadDepth=nearRoad*(.0049*aggregate-.0061*repair)*(1.-.82*dampRoad);
  diffuseColor.rgb*=1.+nearRoad*(.135*aggregate-.17*repair)-.25*dampRoad;
`;

// İç mekânlarda pencereye farklı mesafede ikinci nesne katmanı.
// Kameranın hareketiyle ekran, kitaplık ve sarkıt, arka duvarı örter.
export const parallax=`
  if(depth>.62&&distanceToPane<45.){
    float roomPlan=fract(seed*17.87);
    vec2 loc=uv+dir*.62;
    vec3 ink=vec3(.044,.042,.038);
    if(roomPlan<.36){
      float frame=inset(loc-vec2(.48,.53),vec2(.242,.144));
      float screen=inset(loc-vec2(.48,.53),vec2(.22,.121));
      vec3 video=mix(vec3(.04,.122,.17),vec3(.24,.46,.54),loc.y)*(.61+.39*lit);
      room=mix(room,ink,frame);
      room=mix(room,video*(1.+night*.69),screen);
      room=mix(room,ink,inset(loc-vec2(.48,.345),vec2(.032,.051)));
    }else if(roomPlan<.69){
      vec2 grid=vec2(loc.x*26.,loc.y*6.);
      float rnd=fract(floor(grid.x)*.472+floor(grid.y)*.293);
      float shelf=inset(loc-vec2(.23,.43),vec2(.22,.39));
      float book=inset(fract(grid)-vec2(.5,.36),vec2(.421,.19+.17*rnd));
      vec3 paper=mix(vec3(.32,.12,.054),vec3(.048,.15,.23),rnd);
      room=mix(room,mix(ink,paper,book),shelf);
    }else{
      float bulbX=.32+.36*fract(seed*8.);
      vec2 lamp=loc-vec2(bulbX,.72);
      float wire=inset(lamp-vec2(0.,.16),vec2(.005,.13));
      float shade=inset(lamp,vec2(.11-lamp.y*.6,.061));
      room=mix(room,ink,wire);
      room=mix(room,bulb*(.62+lit*night),shade);
      room+=bulb*(.1+.48*night)*lit*exp(-12.*length(lamp));
    }
  }
`;
