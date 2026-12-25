"""İki yerel oyun sürümünün aynı sahnedeki çizim yükünü ölç."""
from argparse import ArgumentParser
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from math import ceil
from pathlib import Path
from statistics import median
from threading import Thread

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def site(path):
    if not (path / 'game-mt.js').is_file():
        raise ValueError(f'Oyun dizini bulunamadı, {path}')
    handler = partial(Handler, directory=str(path))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/'
        finally:
            server.shutdown()
            thread.join()


# Araçlar aynı konumda patlar. Fizik ve çizim arasındaki iletişim de süreye dahildir.
MEASURE = """
async blast => {
  const g=window.__game,r=g.renderer,samples=[];
  const explode=`
    const car=S.props.find(p=>p.type==="car" && p.state==="static" && !p.exploded);
    if(!car)return false;
    car.pos.set(32,17,7);
    S.hitProp(car,200,"blast",null,0);
    return car.exploded;`;
  for(let i=0;i<44;i++){
    if(blast && i%11===1 && await g.sim(explode)!==true)throw Error("Araç patlamadı");
    await new Promise(requestAnimationFrame);
    if(i>=7)samples.push([performance.now(),r.info.render.triangles,r.info.render.calls,
                          r.getPixelRatio(),g.builtCount]);
  }
  return samples.slice(1).map(([t,...values],i)=>[t-samples[i][0],...values]);
}
"""


def run(browser, url, data):
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    settings = dict(music=False, volume=0, drones=False, light='day', weather='clear',
                    autoQuality=False, quality=3, viewDist=1)
    page.add_init_script(f"localStorage.setItem('yikim.settings',JSON.stringify({json.dumps(settings)}))")
    try:
        page.goto(url + '?mod=serbest&harita=hollywood&hero=solar')
        page.click('#play')
        page.wait_for_function("""()=>window.__game?.st?.game.state==='free' &&
            __game.renderer.info.render.triangles>0""", timeout=75000)
        for stage in ['street', 'blast']:
            frames = page.evaluate(MEASURE, stage == 'blast')
            if errors or page.evaluate('()=>__game.renderer.getContext().getError()'):
                raise RuntimeError(errors or 'WebGL hatası')
            data[stage].extend(frames)
    finally:
        page.close()


def summarize(frames):
    ms, triangles, calls, ratio, buildings = zip(*frames)
    return dict(n=len(ms), median_ms=round(median(ms), 2),
                p90_ms=round(sorted(ms)[ceil(.9*len(ms))-1], 2),
                triangles=median(triangles), calls=median(calls),
                pixel_ratio=median(ratio), buildings=median(buildings))


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('reference', type=Path, help='Önceki sürümün dizini')
    parser.add_argument('--chromium', help='Chromium çalıştırılabilir dosyası')
    args = parser.parse_args()
    source = Path(__file__).resolve().parents[1]
    results = {name: dict(street=[], blast=[]) for name in ('before', 'after')}
    with site(args.reference) as old, site(source) as new, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, args=[
            '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
        print('Chromium', browser.version)
        for key in ('before', 'after', 'after', 'before'):
            run(browser, old if key == 'before' else new, results[key])
            print(key, {s: summarize(v[-36:]) for s, v in results[key].items()}, flush=True)
        browser.close()
    print(json.dumps({k: {s: summarize(v) for s, v in stages.items()}
                      for k, stages in results.items()}, indent=2))


if __name__ == '__main__':
    main()
