"""Kül Meydanı'nda aynı geri sayım sahnesini, aynı çözünürlükte çizerek karşılaştır."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from threading import Thread
import json
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

# Simülasyon dururken, aynı kamerada 3 ısınma ve 13 ölçüm. readPixels yalnız bu
# deneyde GPU işini bitirir. Sonuç maç FPS'i ya da fizik ölçümü değildir.
draw = """() => {
  const g=__game,r=g.renderer,gl=r.getContext(),ms=[],px=new Uint8Array(4);
  for(let i=0;i<16;i++){
    const start=performance.now();
    g.render();
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    if(i>2)ms.push(performance.now()-start);
  }
  return {ms,width:r.domElement.width,height:r.domElement.height,buildings:g.builtCount,
    calls:r.info.render.calls,triangles:r.info.render.triangles,error:gl.getError()};
}"""

def measure(browser, directory):
    handler=partial(Handler,directory=str(directory))
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        page=browser.new_page(viewport={'width':812,'height':375},has_touch=True,is_mobile=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        try:
            settings=dict(graphics='webgl',light='day',weather='clear',quality=2,autoQuality=False,
                          vstyle='real',shake=False,music=False,volume=0,guide=False)
            page.add_init_script(f"localStorage.setItem('yikim.settings',JSON.stringify({json.dumps(settings)}))")
            page.goto(f'http://127.0.0.1:{server.server_port}/?mod=mahalle&hero=solar')
            page.click('#play')
            page.wait_for_function('()=>window.__game?.countdown===3',timeout=120000)
            m=page.evaluate(draw)
            assert not errors and not m['error'] and m['triangles']>0,(errors,m)
            m['median_ms']=round(median(m.pop('ms')),1)
            return m
        finally:
            page.close()
            server.shutdown()

if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('reference',type=Path)
    parser.add_argument('--chromium',default='/usr/bin/chromium')
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,args=[
            '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
        result={'old':[],'new':[]}
        for key in ['old','new','new','old']:
            m=measure(browser,root if key=='new' else args.reference)
            print(key,m,flush=True)
            result[key].append(m)
        browser.close()
        assert len({(r['width'],r['height'],r['buildings']) for runs in result.values() for r in runs})==1
        for metric in ('triangles','median_ms'):
            old,new=[median(m[metric] for m in runs) for runs in result.values()]
            print(metric,old,new,round((new/old-1)*100,1),'%')
