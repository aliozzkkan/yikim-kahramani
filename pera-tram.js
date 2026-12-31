// İki uçta sürücü mahalli bulunan 34 numaralı bataryalı vagon.
// Kuşaklar, tamponlar ve bombe tek bir kesit çevresinde dolaşır.
// Araç merkezi ile +Z yönü tramAt ve 2,22 × 8,56 m çarpışma kutusuyla aynı.
import * as T from './vendor/three.module.min.js';
const pi=Math.PI,v=(...xyz)=>new T.Vector3(...xyz);
const lacquer=0xae101c,red=0xcc1721,black=0x16161a,trim=0xe7dfce,
  wood=0x774328,silver=0xb4afa6,leather=0x613c2d,cream=0xffead2;
const nose=[[-1.065,3.82],[-1,3.99],[-.51,4.117],[.51,4.117],[1,3.99],[1.065,3.82]];
const edge=nose.concat(nose.map(([x,z])=>[-x,-z]));
function shell(car){
  const vertices=[],colors=[],indices=[];
  // Ayrı halkalar, gövdenin keskin çıtalarının normallerini korur.
  function strip(color,y0,y1,a=1,b=a,cap=false){
    const n=vertices.length/3,N=edge.length,c=new T.Color(color);
    for(const [x,z] of edge){
      vertices.push(x*a,y0,z*a,x*b,y1,z*b);
      colors.push(c.r,c.g,c.b,c.r,c.g,c.b);
    }
    for(let i=0;i<N;i++){
      const j=n+i*2,k=n+((i+1)%N)*2;
      indices.push(j,k,k+1,j,k+1,j+1);
      if(cap&&i>0&&i<N-1)indices.push(n+1,j+1,k+1);
    }
  }
  strip(black,.38,.46,.978,1.033);strip(0x302d30,.46,.625,1.033);
  strip(black,.625,.68,1.033,1.008);
  strip(lacquer,.68,.795);strip(0x760c13,.795,.83,1.004);
  strip(red,.83,1.578);strip(black,1.578,1.678,1.005);
  strip(0x292225,2.815,2.971,1.003);
  strip(silver,2.971,3.013,1.014);
  strip(trim,3.013,3.185,1.017,1.012);
  strip(0xf4f3ec,3.185,3.274,1.012,.988);
  strip(0xccc5b8,3.274,3.356,.988,.918,true);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const body=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:.22,roughness:.34}));
  body.castShadow=body.receiveShadow=true;car.add(body);
}
function glazing(car){
  const p=[],uv=[],idx=[];
  for(let i=0;i<edge.length;i++){
    const [x,z]=edge[i],[u,w]=edge[(i+1)%edge.length],n=p.length/3;
    p.push(x,1.64,z,u,1.64,w,u,2.85,w,x,2.85,z);
    uv.push(0,0,1,0,1,1,0,1);idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  // Sadece dışa dönük camlar. Her cam için ayrı sahne kopyası oluşturma.
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec3 n,eye;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;eye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`varying vec3 n,eye;
      void main(){
        vec3 e=normalize(eye),N=normalize(n);
        float f=pow(1.-abs(dot(e,N)),3.);
        vec3 r=reflect(-e,N)*mat3(viewMatrix);
        float sky=smoothstep(.17,.63,r.y);
        float sill=smoothstep(.002,.028,abs(fract((r.x+r.z)*9.)-.5));
        float line=smoothstep(.04,.08,abs(fract(r.y*8.)-.5));
        vec3 col=mix(vec3(.014,.021,.025)+vec3(.115,.087,.056)*(1.-line*sill),
          vec3(.31,.49,.68),sky);
        gl_FragColor=vec4(col,.43+.45*f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  car.add(new T.Mesh(g,m));
}
function cabin({box,rod,glow},mobile){
  box(wood,0,.69,0,2.082,.12,8.06);
  for(let k=-6;k<=6;k++)box(k%2?0xc99158:0xd3a56f,k*.153,.759,0,.149,.018,7.93);
  box(cream,0,2.944,0,2.045,.116,7.94);
  for(let i=-3;i<=3;i++){
    box(wood,0,2.863,i*.896,2.017,.045,.055);
    if(i%2===0){
      box(black,0,2.808,i*.896,.263,.063,.282);
      glow(0,2.733,i*.896,.186,.093,.204,0xffdaa0);
    }
  }
  for(const s of [-1,1]){
    rod(silver,v(.39*s,2.635,-3.04),v(.39*s,2.635,3.04),.024);
    for(let k=-2;k<=2;k++){
      const z=k*.907;
      box(leather,s*.711,1.105,z,.59,.134,.573);
      box(leather,s*.711,1.418,z+.251,.59,.643,.128,0,.088);
      box(black,s*.711,.91,z,.151,.36,.214);
      box(silver,s*.401,1.361,z,.036,.034,.501);
      box(silver,s*.401,1.263,z-.23,.034,.213,.037);
      box(silver,s*.39,2.765,z,.023,.274,.023);
      if(!mobile){
        for(const d of [-1,1])box(0x443126,s*.39,2.472,z+.13+d*.058,.031,.275,.021,0,d*.38);
        box(wood,s*.39,2.35,z+.13,.043,.028,.221);
      }
    }
    box(wood,s*.997,1.173,0,.068,.814,5.359);
    box(0x45271c,s*.96,1.62,0,.144,.095,5.36);
    box(wood,0,1.136,s*3.702,1.912,.772,.524);
    box(0x392421,0,1.557,s*3.702,1.943,.091,.589);
    box(black,s*.36,1.652,s*3.61,.317,.151,.096,0,s*-.24);
  }

}
export function tramModel(scene,mobile,batch,paint){
  const car=new T.Group();car.name='T2 · Galatasaray';scene.add(car);
  const parts=batch(car,mobile);
  const {box,rod,label,seal}=parts;
  shell(car);glazing(car);
  box(black,0,.386,0,1.87,.319,5.944);
  box(0x393639,0,3.391,0,1.18,.145,4.181);
  for(const s of [-1,1]){
    const yaw=s>0?0:pi;
    const face=(color,x,y,z,w,h,d,a=0)=>box(color,x*s,y,z*s,w,h,d,yaw+a);
    const disk=(col,x,y,z,r,d)=>rod(col,v(x*s,y,s*(z-d)),v(x*s,y,s*z),r);
    // Panoramik ön cam, üç parçalı pirinç hat ve iki köşe lambası.
    for(const [x,z] of nose)face(0x292124,x,2.238,z,.068,1.233,.067);
    for(let i=1;i<=3;i++){
      const [x,z]=nose[i],[u,w]=nose[i+1],angle=Math.atan2(z-w,u-x);
      const width=Math.hypot(x-u,z-w);
      for(const y of [.893,1.525])face(trim,(x+u)/2,y,(z+w)/2+.011,width-.04,.016,.014,angle);
      for(const d of [-1,1])face(trim,(x+u)/2+d*(u-x)*.461,1.211,(z+w)/2+d*(w-z)*.461+.014,.015,.632,.017,angle);
    }
    for(const d of [-1,1]){
      face(black,d*.916,3.354,3.84,.046,.42,.085);
      face(black,d*.916,3.544,3.868,.302,.314,.111);
      disk(0x961b23,d*.916,3.544,3.97,.111,.064);
      disk(black,d*.316,1.413,4.197,.081,.092);
      disk(0xec3226,d*.316,1.413,4.211,.056,.018);
      label('34',s*d*.742,1.361,s*4.091,.222,.157,yaw+d*.255,'#99101c','#ffefd7',true);
      label('HAREKET HALİNDE',s*d*.742,1.041,s*4.091,.429,.066,yaw+d*.255,'#99101c','#fff2df');
      label('İNMEK YASAKTIR',s*d*.742,.966,s*4.091,.417,.06,yaw+d*.255,'#99101c','#fff2df');
      face(black,d*.733,2.262,4.09,.03,1.114,.027,.24*d);
      face(silver,d*.739,2.262,4.11,.012,.943,.013,.24*d);
    }
    face(black,0,2.856,4.113,1.03,.095,.098);
    face(0x7a101d,0,3.372,3.961,1.342,.22,.09);
    label('TAKSİM – TÜNEL',0,3.37,s*4.011,1.319,.199,yaw,'#831422','#fff7ed',true);
    disk(lacquer,0,3.57,4.006,.184,.068);
    label('34',0,3.581,4.014*s,.218,.172,yaw,'#96111f','#ffead4',true);
    disk(black,0,1.199,4.209,.194,.111);
    disk(silver,0,1.199,4.226,.152,.024);
    disk(0xfff5cc,0,1.199,4.24,.128,.019);
    face(black,0,.412,4.131,2.205,.122,.25);
    for(let k=-1;k<=1;k++)face(0x3d3332,k*.34,2.956,4.171,.083,.089,.073);
    for(const d of [-1,1]){
      rod(black,v(.389*s,.339,d*1.74),v(.632*s,.339,d*1.74),.311);
      rod(0x646167,v(.605*s,.339,d*1.74),v(.661*s,.339,d*1.74),.186);
      box(black,1.061*s,1.824,d*3.18,.075,2.24,1.013);
      for(let i=-1;i<=1;i++)box(0x423633,1.106*s,1.821,d*3.18+i*.315,.019,2.192,.038);
      rod(silver,v(1.133*s,.804,d*3.496),v(1.133*s,2.608,d*3.496),.02);
      box(0x474244,1.075*s,.563,d*3.17,.356,.097,1.216);
    }
    for(let i=-3;i<=3;i++)box(0x332424,1.071*s,2.244,i*.891,.074,1.213,.063);
    for(const y of [.783,1.302,1.594,2.371,2.827])box(black,1.071*s,y,0,.085,.049,5.373);
    for(const y of [.872,1.245,1.351,1.527])box(trim,1.07*s,y,0,.016,.014,5.194);
    for(let i=-2;i<=2;i++)box(trim,1.07*s,1.196,i*1.296,.016,.652,.018);
    label('İETT',s*1.089,1.061,0,1.139,.31,s*pi/2,'#ad1721','#fff1e6',true);
  }
  const interior=parts.nearDetail();
  cabin(parts,mobile);
  seal();
  const lens=paint(64,64,c=>{
    const light=c.createRadialGradient(32,32,0,32,32,32);
    for(const [p,col] of [[0,'#ffffed'],[.22,'#ffdf93bf'],[.33,'#ffc87040'],[1,'#ffaf5000']])light.addColorStop(p,col);
    c.fillStyle=light;c.fillRect(0,0,64,64);
  });
  const halo=new T.SpriteMaterial({map:lens,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  for(const s of [-1,1]){
    const beam=new T.Sprite(halo);
    beam.position.set(0,1.19,4.26*s);beam.scale.setScalar(1.08);car.add(beam);
  }
  const shadow=paint(64,128,(c,w,h)=>{
    c.filter='blur(5px)';c.fillStyle='#120c09cc';c.fillRect(6,7,w-12,h-14);
  });
  const dark=new T.Mesh(new T.PlaneGeometry(3.4,10).rotateX(-pi/2),
    new T.MeshBasicMaterial({transparent:true,map:shadow,depthWrite:false}));
  dark.position.y=.032;car.add(dark);
  return {car,interior};
}
