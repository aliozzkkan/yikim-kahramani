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
    page.evaluate('testDevice.destroy()')
    page.wait_for_function("()=>!hybrid.active")
    stats=page.evaluate('draw(null,false,0)')
    assert page.evaluate('cinema.active')
    assert stats['backend']=='WebGL2' and not page.locator('#hybridView').count()
    assert Image.open(BytesIO(page.screenshot())).getpixel((192,120))[0]>185
    print('Aygıt kaybından sonra',stats)
    page.evaluate('draw()')
    assert not page.evaluate('cinema.active')
    assert not errors,errors
    browser.close()
