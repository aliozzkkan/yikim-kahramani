"""Yerel, gerçek WebGL istemci kontrolleri. Python Playwright ve Chromium gerekir."""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('checks', nargs='*', default=['training','mobile','field','online'])
parser.add_argument('--url', default='http://127.0.0.1:8765/')
parser.add_argument('--shots', type=Path)
parser.add_argument('--seconds',type=int,default=10)
parser.add_argument('--hardware', action='store_true')
options = parser.parse_args()
if options.shots:
    options.shots.mkdir(parents=True,exist_ok=True)
errors = []

def screen(p,name):
    if options.shots:
        p.screenshot(path=options.shots/(name+'.jpg'),quality=91)

def new(mode,hero='solar',size=(1280,800),touch=False,client=None):
    p = (client or browser).new_page(viewport=dict(zip(('width','height'),size)),has_touch=touch,is_mobile=touch)
    p.set_default_timeout(120000 if mode=='cok' else 60000)
    if mode=='cok':
        p.add_init_script("""localStorage.setItem('yikim.settings',JSON.stringify({quality:3,autoQuality:false,vstyle:'toon',music:false,volume:0,viewDist:.6}))""")
    p.on('pageerror',lambda e: errors.append(e.stack) or print(e.stack[:400],file=sys.stderr))
    p.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
    p.goto(f'{options.url}?mod={mode}&hero={hero}&harita=hollywood&sunucu=ws://127.0.0.1:18301')
    return p

def play(p,button='#play'):
    p.locator(button).click()
    p.wait_for_function("""()=>window.__game?.st&&['play','free'].includes(__game.st.game.state)
        &&!document.body.classList.contains('menu')""")
    p.wait_for_function("()=>__game.metrics().count>2")
    assert p.evaluate('__game.renderer.getContext().getError()===0')

def sim(p,script):
    return p.evaluate("src=>__game.sim(src)",script)

def studio():
    for w,h in [(1366,768),(390,844),(844,390)]:
        p=new('serbest','solar',(w,h),w<1000)
        p.click('#who')
        p.wait_for_selector('#model')
        for i,hero in enumerate(['solar','titan','vega','volta','vortex','pulse','esik','hukum']):
            p.locator('#portraits button').nth(i).click()
            p.click('[data-move="power"]')
            p.wait_for_timeout(380)
            box=p.locator('#tryHero').bounding_box()
            assert box and box['x']>=0 and box['x']+box['width']<=w+1 and box['y']>=0,(w,hero,box)
            if i==0:
                p.click('[data-move="idle"]')
                p.click('#closeup')
                p.wait_for_timeout(900)
                screen(p,'solar'+str(w))
                p.click('#closeup')
            elif w>1000:
                screen(p,hero)
        p.close()
        print('Kahraman vitrini',w,h)

def training():
    p=new('arena','titan')
    loaded=[]
    p.on('request',lambda req:loaded.append(req.url))
    p.click('#gear')
    p.click('#assignKey')
    p.keyboard.press('w')
    assert 'zaten' in p.inner_text('#keyNotice')
    p.keyboard.press('u')
    assert p.inner_text('#assignKey')=='U'
    p.keyboard.press('Escape')
    p.click('#who')
    screen(p,'hero')
    play(p,'#tryHero')
    p.wait_for_function("()=>document.querySelectorAll('.mannequin').length===5")
    assert not any('midtown-facades' in u or 'midtown-roofs' in u for u in loaded)
    assert p.evaluate('()=>__game.allB.length===0&&__game.st.bots.length===5')
    # İşçi görüntüden hızlıysa da darbeye kadar olan durumları kaydet.
    p.evaluate("""()=>{window.swings=[];__game.worker.addEventListener('message',({data:m})=>{
      if(m.t==='state'&&swings.length<160)swings.push([m.player.punchAnim,m.training.total,m.player.strikeFlash]);
    })}""")
    p.keyboard.press('u')
    p.wait_for_function("()=>__game.st.training.total>0 && !document.querySelector('#rangeBreakdown').hidden")
    seq=p.evaluate('swings')
    hit=next(i for i,s in enumerate(seq) if s[1]>0)
    assert any(a>0 and d==0 for a,d,_ in seq[:hit]) and seq[hit][2]>0,seq[:hit+1]
    screen(p,'contact')
    p.keyboard.press('r')
    p.wait_for_function('()=>__game.st.training.total===0')
    sim(p,'S.energy.v=6;S.energy.idle=-100;')
    p.wait_for_function("()=>document.querySelector('#readout>div:nth-child(4) b').textContent==='Enerji az'")
    p.keyboard.press('b')
    assert p.evaluate('__game.st.player.powerCd===0')
    screen(p,'energy')
    p.keyboard.press('r')
    p.wait_for_function("()=>document.querySelector('#readout>div:nth-child(4) b').textContent==='Hazır'")
    p.keyboard.press('F3')
    p.wait_for_function("()=>document.body.textContent.includes('P50 / 95')")
    p.keyboard.press('Escape')
    p.wait_for_function("()=>document.body.classList.contains('menu')")
    assert p.evaluate("new URL(location.href).searchParams.get('mod')==='arena'")
    p.click('#gear')
    with p.expect_download() as event:
        p.click('#saveMetrics')
    with open(event.value.path(),encoding='utf-8') as report:
        assert json.load(report)['frames']['count']>0
    print('Klavye, temas, enerji, mod dönüşü',seq[:hit+1],p.evaluate('__game.metrics()'))
    p.close()

def mobile():
    p=new('antrenman','volta',(390,844),True)
    play(p)
    p.tap('#skipCoach')
    assert not p.locator('#coach').is_visible()
    p.tap('[data-k=power]')
    p.wait_for_function('()=>__game.st.training.total>0')
    for w,h in [(390,844),(844,390)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(450)
        assert p.locator('#tBtns button:visible').count()<=9
        assert not p.locator('[data-k=kick]').is_visible()
        p.tap('[data-k=more]')
        assert p.locator('[data-k=kick]').is_visible()
        p.tap('[data-k=more]')
        rects=p.evaluate("""()=>[...document.querySelectorAll('#touch button,#tStick')].filter(b=>b.offsetWidth)
          .map(b=>{const {x,y,right,bottom}=b.getBoundingClientRect();return [x,y,right,bottom,b.dataset.k||b.id]})""")
        for i,(x,y,r,b,k) in enumerate(rects):
            assert min(x,y)>=0 and r<=w+1 and b<=h+1,rects
            for l,t,u,v,key in rects[:i]:
                assert r<=l or u<=x or b<=t or v<=y,(k,key,rects)
        screen(p,'mobile'+str(w))
    p.tap('[data-k=reset]')
    p.wait_for_timeout(700)
    assert p.evaluate('__game.st.training.total>0')
    btn=p.locator('[data-k=reset]').bounding_box()
    cdp=p.context.new_cdp_session(p)
    cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(x=btn['x']+5,y=btn['y']+5)]))
    p.wait_for_function('()=>__game.st.training.total===0')
    cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    print('İki mobil yön, geniş panel, basılı tutma geçti')
    p.close()

def field():
    p=new('mahalle','vortex')
    play(p)
    sim(p,"S.player.pos.set(-59.98,3,0);S.player.vel.setScalar(0);")
    p.evaluate("""()=>{window.samples=[];__game.worker.addEventListener('message',({data:m})=>{
      if(m.t==='state')samples.push(m.player.pos)
    })}""")
    sim(p,"S.applyRemote([{k:'b',h:'vortex',c:[-66,3,2],f:[1,0,0],ends:[]}],'peer','vortex',0)")
    p.wait_for_function('()=>samples.length>=16')
    assert p.evaluate("samples.every(([x,y,z])=>Math.abs(x)<=60.00001&&Math.abs(z)<=60.00001)")
    screen(p,'field')
    print('Alan sınırı',p.evaluate('samples.length'),p.evaluate('__game.metrics()'))
    p.close()

def online():
    # Ayrı tarayıcı bağlamlarında ayrı saat, depo, worker ve WebSocket.
    assert options.url=='http://127.0.0.1:8765/'
    clients=[]
    process=subprocess.Popen(['node','server/server.js'],cwd=root,env={**os.environ,'PORT':'18301','HOST':'127.0.0.1'})
    try:
        def join(hero):
            print('Lobiye giriyor',hero)
            client=pw.chromium.launch(executable_path=shutil.which('chromium'),args=args)
            clients.append(client)
            p=new('cok',hero,(600,385),client=client)
            p.on('console',lambda m:print(m.text[:240]) if m.type=='error' else None)
            play(p)
            p.wait_for_function('()=>window.__net?.room&&__net.selfId')
            return p
        a=join('solar')
        b=join('volta')
        a.wait_for_function("()=>__net.isHost()&&__net.peers.size===1")
        b.wait_for_function("()=>!__net.isHost()&&__net.peers.size===1")
        print('İki istemci bağlandı')
        target=b.evaluate('__net.selfId')
        loc=sim(a,'return S.player.pos.toArray()')
        for p,dz in [(a,0),(b,-4)]:
            p.evaluate('()=>{__game.player.yaw=0;__game.player.pitch=0}')
            sim(p,f"""S.player.pos.set({loc[0]},{loc[1]+12},{loc[2]+dz});
                S.player.vel.setScalar(0);S.player.invuln=0;""")
        a.wait_for_function("id=>__game.remoteHealth(id)>0",arg=target)
        before=b.evaluate('__game.st.player.hp')
        a.keyboard.press('j')
        b.wait_for_function("n=>__game.st.player.hp<n",arg=before)
        after=b.evaluate('__game.st.player.hp')
        a.wait_for_function("v=>Math.abs(__game.remoteHealth(v[0])-v[1])<.05",arg=[target,after])
        print('Onaylanan can',before,after)
        ids=sim(a,"""const B=S.buildings.find(b=>b.built&&!b.ruined&&b.elems.some(e=>e.type==='panel'&&e.state==='static'));
          const e=B.elems.find(e=>e.type==='panel'&&e.state==='static');
          S.shatterElem(e,false);return [B.id,e.id];""")
        print('Açılan duvar',ids)
        def check(p):
            p.wait_for_function("""([i,j])=>__game.sim('const e=S.buildings['+i+'].elems?.['+j+'];return !!e&&e.state!=="static"&&!e.colliders.size')""",arg=ids,polling=300)
        check(a)
        # İkinci istemciye kasıtlı olarak yalnızca fizik anlık görüntüsü ulaşır.
        b.wait_for_timeout(3200)
        b.evaluate('()=>__net.requestSnapshot()')
        check(b)
        clients[0].close()
        b.wait_for_function('()=>__net.isHost()&&!__net.peers.size')
        c=join('solar')
        check(c)
        print('Ev sahibi devri ve geç katılımda duvar doğrulandı')
        b.close()
        c.close()
    finally:
        process.terminate()
        process.wait(timeout=10)
        for client in clients:client.close()

def benchmark():
    for mode,hero in [('antrenman','solar'),('mahalle','titan'),('serbest','pulse')]:
        p=new(mode,hero)
        play(p)
        p.evaluate('__game.resetMetrics()')
        start=time.monotonic()
        while time.monotonic()-start<options.seconds:
            p.keyboard.press('b')
            p.keyboard.down('f')
            p.wait_for_timeout(900)
            p.keyboard.up('f')
            p.keyboard.press('e')
            if p.evaluate('!!__game.st.game.end'):
                break
            p.wait_for_timeout(500)
        print(mode,json.dumps(p.evaluate('__game.metrics()')))
        p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        args=['--mute-audio','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']
        if not options.hardware:
            args+=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=args)
        for name in options.checks:
            assert name in ['training','mobile','field','online','benchmark','studio']
            globals()[name]()
        browser.close()
    assert not errors,errors
