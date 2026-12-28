"""WebGPU / WebGL2 görüntü ve aygıt kaybı deneyi. Yerel sunucu, Chromium, Playwright, Pillow gerekir."""
from io import BytesIO
import argparse
import shutil
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:8765/')
parser.add_argument('--hardware', action='store_true')
options=parser.parse_args()
args=['--mute-audio','--disable-dev-shm-usage']
if not options.hardware:
    args+=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--enable-features=Vulkan',
           '--use-vulkan=swiftshader','--use-gl=angle','--use-angle=swiftshader']

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=args)
    page=browser.new_page(viewport={'width':512,'height':320})
    page.set_default_timeout(100000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.route('**/gpu-lab.html',lambda r:r.fulfill(content_type='text/html',
        body='<style>body{margin:0}#graphicsHint,[hidden]{display:none}</style><small id="graphicsHint"></small>'))
    page.goto(options.url.rstrip('/')+'/gpu-lab.html')
    page.evaluate("""async()=>{
      const T=await import('./vendor/three.module.min.js'),H=await import('./hybrid.js');
      const gl=new T.WebGLRenderer({alpha:true,premultipliedAlpha:false});
      gl.setSize(512,320);
      document.body.appendChild(gl.domElement);
      const orig=GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice=async function(...args){
        return window.testDevice=await orig.call(this,...args);
      };
      const opts={graphics:'hybrid'};
      const cinema=window.cinema=(await import('./cinema.js')).cinemaPass(gl,true);
      const g=window.hybrid=H.hybridRenderer(gl,cinema,opts,true,false);
      const s=new T.Scene(),c=new T.PerspectiveCamera(58,1.6,.1,1200);
      s.background=new T.Color(0x224477);
      const box=new T.Mesh(new T.BoxGeometry(2,1.5,.15),new T.MeshBasicMaterial({color:0xdd8844}));
      s.add(box);box.position.z=-4;
      const bone=()=>({matrixWorld:new T.Matrix4()});
      const avatar={id:'vega',beamColor:0x4287ff,group:{visible:true},lastSpeed:1,
        motion:{hand:1,attack:1,kick:0,cast:0,shot:0},hands:[bone(),bone()],body:{limbs:[{toe:bone()}]}};
      window.stroke=async()=>{
        g.reset();
        for(let i=0;i<7;i++){
          avatar.hands[1].matrixWorld.makeTranslation((i-3)*.23,.3*Math.sin(i*.53),-2.3);
          g.render(s,c,1,.016,16,{},null,avatar);
        }
        await testDevice.queue.onSubmittedWorkDone();
        return g.stats;
      };
      window.reflection=async wet=>{
        g.reset();
        const plane=new T.Mesh(new T.PlaneGeometry(20,20),new T.MeshBasicMaterial({color:0x242424}));
        plane.rotation.x=-Math.PI/2;
        s.add(plane);c.position.y=1.2;c.lookAt(0,.5,-3);
        box.position.y=.76;
        for(let i=0;i<4;i++)g.render(s,c,0,.016,16,{wet},new T.Vector3(.22,.31,-.92).normalize());
        await testDevice.queue.onSubmittedWorkDone();
        s.remove(plane);plane.material.dispose();plane.geometry.dispose();
        c.position.y=0;c.rotation.set(0,0,0);box.position.y=0;
        return g.stats;
      };
      const {vaporMat}=await import('./vapor.js');
      const mist=new T.Mesh(new T.ConeGeometry(1.35,2.5,32,1,true),vaporMat());
      const hoop=new T.Mesh(new T.TorusGeometry(1,.09,6,40),vaporMat(true));
      mist.position.z=hoop.position.z=-2.6;
      window.condense=on=>{
        if(on)s.add(mist,hoop);
        else s.remove(mist,hoop);
        return draw();
      };
      window.cut=()=>{
        c.rotation.y+=Math.PI/2;
        g.render(s,c,0,.016,16,{wet:1,dusk:1},new T.Vector3(-1,0,0));
        return g.stats;
      };
      window.chips=()=>{
        g.reset();
        g.emit(1,0,0,-2,128,1,.45,-.8,1.,.3,.1);
        g.emit(2,0,0,-2,128,1,.45,-.8,.45,.73,1.);
      };
      window.draw=async(z,resize=false,tier=1)=>{
        if(resize)gl.setSize(385,241);
        if(z)g.emit(4,0,0,z,384,1.5,1,-1,.1,1.,.2,0,0,0);
        for(let i=0;i<3;i++)g.render(s,c,tier,.016,16);
        if(g.active)await testDevice.queue.onSubmittedWorkDone();
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        return g.stats;
      };
    }""")
    page.wait_for_function("()=>!hybrid.stats.pending")
    def snapshot(z=None):
        stats=page.evaluate('z=>draw(z)',z)
        assert stats['backend']=='WebGL2 + WebGPU',stats
        if options.hardware:
            assert not stats['fallback'],stats
        return Image.open(BytesIO(page.screenshot())).convert('RGB')
    body=snapshot()
    assert body.getpixel((256,160))[0]>185 and body.getpixel((8,8))[2]>86
    behind=snapshot(-6)
    front=snapshot(-2)
    def changed(im):
        diff=ImageChops.difference(body,im).convert('L')
        return sum(diff.histogram()[8:])
    print('Duvar arkasında / önünde değişen piksel',changed(behind),changed(front))
    assert changed(behind)<8 and changed(front)>30
    resized=page.evaluate('draw(null,true)')
    print('Yeniden boyutlandırma',resized)
    assert resized['output'][0]!=512 and resized['light']==[129,81]
    assert resized['history'] and resized['indirect']==[97,61]
    page.evaluate('hybrid.reset()')
    body=snapshot()
    page.evaluate('chips()')
    chips=changed(snapshot())
    assert chips>28,chips
    stroke=page.evaluate('stroke()')
    assert stroke['joints']==7
    arc=changed(Image.open(BytesIO(page.screenshot())).convert('RGB'))
    assert arc>35,arc
    page.evaluate('reflection(0)')
    body=Image.open(BytesIO(page.screenshot())).convert('RGB')
    rain=page.evaluate('reflection(1)')
    reflected=changed(Image.open(BytesIO(page.screenshot())).convert('RGB'))
    print('Beton ve cam, eklem izi, ıslak zemin',chips,arc,reflected)
    assert rain['history'] and rain['indirect']==[129,81] and reflected>50, rain
    assert not page.evaluate('cut()')['history']
    assert not page.evaluate('cut()')['history']
    page.evaluate('cut()')
    page.evaluate('cut()')
    assert not page.evaluate('draw(null,false,3)')['indirect']
    def vapor_check():
        page.evaluate('condense(false)')
        plain=Image.open(BytesIO(page.screenshot())).convert('RGB')
        page.evaluate('condense(true)')
        fog=Image.open(BytesIO(page.screenshot())).convert('RGB')
        delta=ImageChops.difference(plain,fog).convert('L')
        x=page.evaluate('document.querySelector("#hybridView")?.width || 385')
        y=page.evaluate('document.querySelector("#hybridView")?.height || 241')
        # The WebGPU canvas uses the viewport, the WebGL2 canvas its CSS size.
        if page.evaluate('hybrid.active'):
            x,y=512,320
        mid=delta.crop((x//2-4,y//2-4,x//2+4,y//2+4))
        peak=mid.getextrema()[1]
        area=sum(delta.histogram()[7:])
        print('Buhar merkez farkı ve görünür alan',peak,area)
        assert peak<18 and area>120
        page.evaluate('condense(false)')
    vapor_check()
    page.evaluate('testDevice.destroy()')
    page.wait_for_function("()=>!hybrid.active")
    stats=page.evaluate('draw(null,false,0)')
    assert page.evaluate('cinema.active')
    assert stats['backend']=='WebGL2' and not page.locator('#hybridView').count()
    assert Image.open(BytesIO(page.screenshot())).getpixel((192,120))[0]>185
    print('Aygıt kaybından sonra',stats)
    page.evaluate('draw()')
    assert not page.evaluate('cinema.active')
    vapor_check()
    assert not errors,errors
    browser.close()
