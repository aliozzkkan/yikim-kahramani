from playwright.sync_api import sync_playwright
from subprocess import check_output
import argparse
import shutil
from pathlib import Path

parser=argparse.ArgumentParser(description='v167 ve güncel WebGL2 parçacık tamponlarını karşılaştır.')
parser.add_argument('--url',default='http://127.0.0.1:8765/')
options=parser.parse_args()
root=Path(__file__).resolve().parents[1]
src=check_output(['git','show','6837a44b6c7c968a2667f67aa3ddad1941fcfeaf:game-mt.js'],text=True,cwd=root)
src=src[src.index("const PMAX ="):src.index("import {impactFX,sparkTrails}")]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio','--use-gl=angle','--use-angle=swiftshader'])
 p=b.new_page(viewport={'width':256,'height':144})
 p.on('pageerror',lambda e:print('error',e))
 p.on('console',lambda m:print(m.text[:450]) if m.type=='error' else None)
 p.route('**/lab',lambda r:r.fulfill(body='<body></body>',content_type='text/html'))
 p.goto(options.url.rstrip('/')+'/lab')
 results=p.evaluate("""async()=>{
 const THREE=await import('./vendor/three.module.min.js');
 const {ballisticPoints}=await import('./ballistic.js');
 const renderer=new THREE.WebGLRenderer(),gl=renderer.getContext();
 renderer.setSize(128,96);
 const cam=new THREE.PerspectiveCamera(65,1.33,.1,100);
 let bytes=0,uploads=0;
 const sub=gl.bufferSubData.bind(gl);
 gl.bufferSubData=(...a)=>{bytes+=(a[4]||a[2].length)*a[2].BYTES_PER_ELEMENT;uploads++;return sub(...a);};
 function old(scene){
 const software=true,rnd=a=>(Math.random()*2-1)*a;
 """+src+"""
 return {add:spawnParticles,step:updateParticles};
 }
 const at=new THREE.Vector3(0,0,-10),color=new THREE.Color(.32,.27,.24);
 const results=[];
 for(const make of [old,s=>ballisticPoints(s,1700)]){
  const s=new THREE.Scene(),p=make(s);
  p.add(at,1,color,1,.1,0);
  p.step(.01,96);
  renderer.render(s,cam);
  p.step(.2,96);
  bytes=uploads=0;
  p.add(at,1000,color,3,3,0);
  for(let i=0;i<60;i++){p.step(1/60,96);renderer.render(s,cam);}
  results.push([uploads,bytes,renderer.info.render.points,gl.getError()]);
 }
 return results;
 }""")
 b.close()

for label,(calls,size,points,error) in zip(['v167','Güncel'],results):
    print(label, calls, 'çağrı,', size, 'bayt,', points, 'parçacık')
    assert not error and points==1000
assert results[1][0]<results[0][0] and results[1][1]<results[0][1]
