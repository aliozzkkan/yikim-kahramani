import * as T from './vendor/three.module.min.js';

// Yol birleşimlerine bordür çekme. Adayı yalnızca aynı 32 m hücrede
// kesişen diğer yol parçalarıyla karşılaştır.
const cell=x=>Math.floor(x/32),key=(i,j)=>i*65536+j;
export function streetIndex(roads){
  const cells=new Map();
  for(const road of roads){
    if(!['major','minor','service'].includes(road.c))continue;
    for(let i=1;i<road.pts.length;i++){
      const [x,z]=road.pts[i-1],[u,v]=road.pts[i];
      const len=Math.hypot(u-x,v-z);
      if(len<.2)continue;
      const r=road.w*.5+.65;
      const edge={x,z,len,dx:(u-x)/len,dz:(v-z)/len,road,r};
      for(let a=cell(Math.min(x,u)-r);a<=cell(Math.max(x,u)+r);a++)
        for(let b=cell(Math.min(z,v)-r);b<=cell(Math.max(z,v)+r);b++){
          const k=key(a,b);
          if(!cells.has(k))cells.set(k,[]);
          cells.get(k).push(edge);
        }
    }
  }
  function blocked(x,z,road){
    for(const other of cells.get(key(cell(x),cell(z)))||[]){
      if(other.road===road)continue;
      const a=x-other.x,b=z-other.z;
      const u=Math.max(0,Math.min(a*other.dx+b*other.dz,other.len));
      if((a-u*other.dx)**2+(b-u*other.dz)**2<other.r**2)return true;
    }
    return false;
  }
  return {cells,blocked};
}

// Tek kesitte oluk, pah, aşınmış kenar ve kaldırıma inen geçiş.
// Yerel +Z her zaman kaldırım yönü. Sokak dokusunu tamamen örtme.
function stone(){
  const p=[],rgb=[],idx=[];
  const line=[[-.21,.054,.38],[-.025,.055,.19],[0,.063,.31],[.015,.122,.49],
    [.043,.145,.97],[.19,.145,.87],[.22,.126,.62],[.25,.034,.44]];
  for(let j=0;j<line.length;j++){
    const [z,y,c]=line[j];
    for(const x of [-.5,.5]){p.push(x,y,z);rgb.push(c,c,c);}
    if(j){const a=j*2;idx.push(a-2,a,a+1,a+1,a-1,a-2);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}
const colors={
  manhattan:[0x938f87,0xaaa8a3,0xb7b4ab,0x827f79],
  istanbul:[0xd4c6aa,0xa69a80,0xbdb29b,0x8d856e],
  hollywood:[0xc8bcb1,0xcdbba5,0xb5afa1,0xb9584a],
  mahalle:[0xcfc4b0,0x938981,0xb4a99a,0xaea392]
};
export function streetProfile(scene,roads,region,terrain){
  const {cells,blocked}=streetIndex(roads);
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.87});
  const max=3600;
  const mesh=new T.InstancedMesh(stone(),mat,max);
  mesh.name='Oluk ve bordür';mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;scene.add(mesh);
  const palette=colors[region].map(c=>new T.Color(c));
  const color=new T.Color(),matrix=new T.Matrix4(),edges=new Set();
  let lastX=Infinity,lastZ=Infinity,lastR=-1;
  return (camera,tier)=>{
    const {x:px,y:py,z:pz}=camera.position;
    const r=[132,105,74,48][tier];
    mesh.visible=py<r*.88;
    if(!mesh.visible||r===lastR&&(px-lastX)**2+(pz-lastZ)**2<11**2)return;
    lastX=px;lastZ=pz;lastR=r;
    edges.clear();
    for(let a=cell(px-r);a<=cell(px+r);a++)for(let b=cell(pz-r);b<=cell(pz+r);b++){
      const list=cells.get(key(a,b));
      if(list)for(const e of list)if(e.road.c!=='service')edges.add(e);
    }
    let n=0;
    add:for(const {x,z,dx,dz,len,road} of edges){
      const units=Math.ceil(len/(tier<2?1.38:2.3)),span=len/units;
      const mid=(px-x)*dx+(pz-z)*dz;
      const offset=road.w*.5;
      const first=Math.max(0,Math.floor((mid-r)/span));
      const end=Math.min(units,Math.ceil((mid+r)/span));
      for(let i=first;i<end;i++)for(const side of [-1,1]){
        const u=(i+.5)*span;
        const cx=x+dx*u-side*dz*offset,cz=z+dz*u+side*dx*offset;
        if((cx-px)**2+(cz-pz)**2>r*r||blocked(cx,cz,road))continue;
        if(Math.abs(terrain.terrainH(cx,cz))>.13||terrain.waterAt(cx,cz)>.18)continue;
        const ramp=blocked(cx+dx*span,cz+dz*span,road)||blocked(cx-dx*span,cz-dz*span,road);
        const seed=Math.abs(Math.floor(cx*13+cz*7));
        const tone=region==='hollywood'&&i%17<4?3:seed%3;
        const height=ramp?.47:1;
        matrix.set(side*dx*(span-.011),0,-side*dz,cx,0,height,0,.052*(1-height),
          side*dz*(span-.011),0,side*dx,cz,0,0,0,1);
        mesh.setMatrixAt(n,matrix);
        mesh.setColorAt(n++,color.copy(palette[tone]).multiplyScalar(.87+.04*(seed%6)));
        if(n===max)break add;
      }
    }
    mesh.count=n;
    if(n)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true;
    }
  };
}
