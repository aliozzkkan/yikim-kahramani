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
parser.add_argument('--report',type=Path,help='Cihaz ölçümlerini JSON dosyasına yaz')
parser.add_argument('--repeat',type=int,default=1)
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
    p.wait_for_function('()=>__game.countdown===0&&__game.st.game.elapsed>0')
    p.tap('#skipCoach')
    assert not p.locator('#coach').is_visible()
    p.tap('[data-k=power]')
    p.wait_for_function('()=>__game.st.training.total>0')
    for w,h in [(390,844),(844,390)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(450)
        for key in ['up','down','heat','slam','dash','grab','pound','power','lock','punch']:
            assert p.locator(f'#tBtns [data-k={key}]').is_visible(),key
        assert not p.locator('[data-k=kick]').is_visible()
        p.tap('[data-k=more]')
        assert p.locator('[data-k=kick]').is_visible()
        p.tap('[data-k=more]')
        # Dairelerin temas alanı köşelerdeki saydam boşluğu içermez.
        rects=p.evaluate("""()=>[...document.querySelectorAll('#touch button,#tStick')].filter(b=>b.offsetWidth)
          .map(b=>{
            const {x,y,width:w,height:h}=b.getBoundingClientRect();
            const hit=document.elementFromPoint(x+w/2,y+h/2);
            return [x+w/2,y+h/2,w/2,h/2,b.dataset.k||b.id,b.contains(hit)];
          })""")
        for i,(x,y,r,t,k,ok) in enumerate(rects):
            assert ok and x>=r and y>=t and x+r<=w+1 and y+t<=h+1,(k,rects)
            for u,v,a,b,key,_ in rects[:i]:
                if k in ('reset','home','pause') or key in ('reset','home','pause'):
                    assert abs(x-u)>=r+a or abs(y-v)>=t+b,(k,key)
                else:
                    assert (x-u)**2+(y-v)**2 >= (r+a-1)**2,(k,key)
        screen(p,'mobile'+str(w))
    p.tap('[data-k=reset]')
    p.wait_for_timeout(700)
    assert p.evaluate('__game.st.training.total>0')
    btn=p.locator('[data-k=reset]').bounding_box()
    cdp=p.context.new_cdp_session(p)
    cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(x=btn['x']+5,y=btn['y']+5)]))
    p.wait_for_function('()=>__game.st.training.total===0')
    cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    def touch(kind,*points):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+kind,
            touchPoints=[dict(id=i,x=x,y=y) for i,x,y in points]))
    def center(selector):
        rect=p.locator(selector).bounding_box()
        return rect['x']+rect['width']/2,rect['y']+rect['height']/2
    x,y=center('#tStick')
    u,v=center('[data-k=heat]')
    yaw=p.evaluate('__game.player.yaw')
    touch('Start',(1,x,y))
    move=(1,x+22,y-25)
    touch('Move',move)
    p.wait_for_function('()=>__game.st.player.pos[0]>.1')
    touch('Start',move,(2,u,v))
    drag=(2,u-48,v-16)
    touch('Move',move,drag)
    p.wait_for_function('y=>__game.player.yaw>y+.1',arg=yaw)
    axes='return [S.inp.strafe,S.inp.forward,S.inp.heat]'
    dx,dz,firing=sim(p,axes)
    assert .1<dx<dz<1 and firing,(dx,dz,firing)
    touch('End',drag)
    assert sim(p,axes)==[dx,dz,False]
    touch('Cancel')
    assert sim(p,axes)==[0,0,False]
    p.set_viewport_size({'width':390,'height':844})
    p.tap('[data-k=pause]')
    p.wait_for_function("()=>document.body.classList.contains('menu')")
    assert not p.locator('#panel').is_visible(), 'Duraklatma menüdeki ayarları da açtı'
    print('Dikey ve yatay düzen, basılı tutma, joystick, hareketli atış, bırakma ve duraklatma geçti')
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

def optics():
    # Şehir aracını sabit kamerada, aynı tekerlek merkezi karşısında iki
    # uzaklıkta çiz. Merkezden arka planın ne kadarı görülebiliyor?
    p=new('mahalle','titan',(960,540))
    play(p)
    result=p.evaluate("""()=>{
      const {THREE:T,scene,renderer}=__game,source=scene.getObjectByName('car');
      const s=new T.Scene(),cam=new T.PerspectiveCamera(74,1,.05,20);
      s.background=new T.Color(0xff00ff);
      const car=new T.InstancedMesh(source.geometry,source.material,1);
      car.frustumCulled=false;
      car.setColorAt(0,new T.Color(0x305070));
      s.add(car,new T.HemisphereLight(0xffffff,0x999999,1.2));
      const dest=new T.WebGLRenderTarget(128,128),previous=renderer.getRenderTarget();
      const data=new Uint8Array(16*16*4),mat=new T.Matrix4();
      const cleared=distance=>{
        car.setMatrixAt(0,mat.makeTranslation(-1.37,-.351,-distance-.919));
        car.instanceMatrix.needsUpdate=true;
        renderer.setRenderTarget(dest);renderer.render(s,cam);
        renderer.readRenderTargetPixels(dest,56,56,16,16,data);
        let n=0;
        for(let i=0;i<data.length;i+=4)if(data[i]>238&&data[i+1]<20&&data[i+2]>238)n++;
        return n/256;
      };
      const values=[cleared(.43),cleared(2.7)];
      renderer.setRenderTarget(previous);car.dispose();dest.dispose();
      return [...values,renderer.getContext().getError()];
    }""")
    print('Tekerlek arkasında görünen merkez oranı ve WebGL hatası',result)
    assert result[0]>.8 and result[1]<.24 and result[2]==0,result
    # Aynı alevi sabit gürültüyle merkezde, kenarda ve azaltılmış ışıkta çiz.
    flash=p.evaluate("""()=>{
      const {THREE:T,scene,renderer}=__game,src=scene.getObjectByName('Basınç ve yanma');
      const s=new T.Scene(),cam=new T.PerspectiveCamera(74,1,.05,20);
      s.background=new T.Color(0);
      const fire=new T.Mesh(src.geometry.clone(),src.material.clone());
      const noise=new T.DataTexture(new Uint8Array([168,168,168,255]),1,1);
      noise.needsUpdate=true;
      fire.material.uniforms.cloud.value=noise;
      fire.frustumCulled=false;
      fire.geometry.instanceCount=1;
      fire.geometry.attributes.ageSeed.setXYZW(0,.18,.61,1,1);
      s.add(fire);
      const dest=new T.WebGLRenderTarget(128,128),last=renderer.getRenderTarget();
      const data=new Uint8Array(4*4*4);
      function brightness(x,soft){
        const attr=fire.geometry.attributes.centerScale;
        attr.setXYZW(0,x,0,-3.5,.52);
        attr.needsUpdate=true;
        fire.material.uniforms.softFlash.value=soft;
        renderer.setRenderTarget(dest);renderer.render(s,cam);
        const mid=new T.Vector3(x,0,-3.5).project(cam);
        renderer.readRenderTargetPixels(dest,Math.round(62+64*mid.x),62,4,4,data);
        return data.reduce((sum,v,i)=>sum+(i%4===0?v:0),0)/16;
      }
      const readings=[brightness(0,0),brightness(1.65,0),brightness(0,1)];
      renderer.setRenderTarget(last);
      dest.dispose();fire.geometry.dispose();fire.material.dispose();noise.dispose();
      return [...readings,renderer.getContext().getError()];
    }""")
    print('Patlama kırmızı kanal ortalaması, merkez / kenar / azaltılmış ve WebGL hatası',flash)
    assert 0<flash[2]<flash[0]<flash[1]*.55 and flash[3]==0,flash
    p.close()

def movement():
    for hero,w,h,value in [('pulse',844,390,'JET %100'),('vega',390,844,'ZIPLA ×2')]:
        p=new('antrenman',hero,(w,h),True)
        play(p)
        control=p.locator('#tBtns [data-k=up]')
        p.wait_for_function("v=>document.querySelector('#tBtns [data-k=up]').textContent===v",arg=value)
        assert control.is_visible()
        screen(p,hero+'-mobil')
        if hero=='pulse':
            sim(p,'S.energy.v=38;S.energy.idle=-10;')
            p.wait_for_function("()=>document.querySelector('#tBtns [data-k=up]').textContent==='JET %38'")
        else:
            sim(p,'S.player.jumps=1;S.player.pos.y=70;S.player.vel.setScalar(0)')
            p.wait_for_function("()=>document.querySelector('#tBtns [data-k=up]').textContent==='ZIPLA ×1'")
        print(hero,value,'→',control.inner_text())
        p.close()

def mix():
    p=new('antrenman','titan')
    p.mouse.click(1,1)
    channels=p.evaluate("""async()=>{
      const {soundscape}=await import('./soundscape.js');
      const {effectsFor}=await import('./effect-library.js?v=166');
      const {Vector3}=await import('./vendor/three.module.min.js');
      const ctx=new AudioContext();
      await ctx.resume();
      await effectsFor(ctx);
      const levels=[],gain=ctx.createGain.bind(ctx);
      ctx.createGain=()=>{
        const node=gain(),calls=[];
        const target=node.gain.setTargetAtTime.bind(node.gain);
        node.gain.setTargetAtTime=(v,t,k)=>{calls.push([v,t,k]);return target(v,t,k)};
        levels.push(calls);
        return node;
      };
      const bus=ctx.createGain();
      bus.gain.value=0;
      bus.connect(ctx.destination);
      const audio=soundscape(ctx,bus,{position:new Vector3()},{},'hollywood',()=>0);
      await Promise.resolve();
      if(!audio.play('rumble',new Vector3(32,0,0)) ||
         !audio.play('punch',new Vector3(2,0,0)) ||
         !audio.play('glass',new Vector3(25,0,0)))throw Error('Ses örneği yüklenemedi');
      const active=audio.stats.active;
      await ctx.close();
      return {active,levels:levels.filter(x=>x.length)};
    }""")
    print('Yakın vuruşta uzak sesler',channels)
    assert channels['active']==3 and len(channels['levels'])==2,channels
    start,restore=max(channels['levels'],key=len)
    assert abs(start[0]/restore[0]-.48)<.001 and abs(restore[1]-start[1]-.17)<.001,channels
    assert abs(min(channels['levels'],key=len)[0][0]-.48)<.001,channels
    p.close()

def benchmark():
    records=[]
    for iteration in range(1,options.repeat+1):
        sample_routes(records,iteration)
        if options.report:
            options.report.parent.mkdir(parents=True,exist_ok=True)
            options.report.write_text(json.dumps(records,indent=2,ensure_ascii=False),encoding='utf-8')

def sample_routes(records,iteration):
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
        metrics=p.evaluate('__game.metrics()')
        assert metrics['count']>0,metrics
        records.append(dict(mode=mode,hero=hero,run=iteration,seconds=round(time.monotonic()-start,3),requestedSeconds=options.seconds,
            browser=browser.version,viewport=p.viewport_size,frames=metrics,
            hardwareRequested=options.hardware,hardwareMeasured=options.hardware and not metrics['software']))
        print(mode,json.dumps(metrics))
        p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        args=['--mute-audio','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']
        if not options.hardware:
            args+=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=args)
        for name in options.checks:
            assert name in ['training','mobile','field','online','benchmark','studio','optics','movement','mix']
            globals()[name]()
        browser.close()
    assert not errors,errors
