// Taşınabilir HTML'de sadece gereken dosyaların baytlarını çöz.
// Aynı kaynak için üretilen URL belgenin ömrü boyunca tekrar kullanılır.
import { mapFile } from '../terrain.js';

const urls = new Map();
function entry(id) {
  const el = document.getElementById('packed-' + id);
  if (!el) throw new Error('Paket içeriği eksik: ' + id);
  return el;
}

export function resource(path) {
  // Simülasyonun yalnızca seçilen şehre ihtiyacı var.
  if (typeof document === 'undefined') return self.cityURL;
  const id = path.split('?')[0];
  if (!urls.has(id)) {
    const el = entry(id);
    const binary = atob(el.textContent);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], {type:el.dataset.mime}));
    urls.set(id, new URL(url));
  }
  return urls.get(id);
}

function startWorker(name, header = '') {
  // file: kökeninde modül işçileri yüklenemeyebilir. Bağımlılıklar zaten
  // paketli. Asenkron başlangıcı klasik bir işçi içinde tamamla.
  const script = new Blob([
    header, 'const queue=[]; self.onmessage=e=>queue.push(e); (async()=>{"use strict";\n',
    entry(name).textContent,
    '\n})().then(()=>{for(const e of queue.splice(0))self.onmessage(e)})' +
    '.catch(err=>{setTimeout(()=>{throw err},0)});',
  ], { type:'text/javascript' });
  const url = URL.createObjectURL(script);
  const release = () => URL.revokeObjectURL(url);
  try {
    const worker = new Worker(url);
    worker.addEventListener('message', release, { once:true });
    worker.addEventListener('error', release, { once:true });
    return worker;
  } catch (err) {
    release();
    throw err;
  }
}

export function createGameWorker(options) {
  const source = 'file:///sim.js?' + new URLSearchParams(options);
  // file: sayfalarındaki işçi ayrı kökenden gelebilir. Haritayı dosya
  // sisteminden istemek yerine işçinin kendi kaynağına dahil et.
  const city = ['mahalle','antrenman'].includes(options.mod) ? '' : entry(mapFile(options.harita).split('?')[0]).textContent;
  const header = 'self.gameURL=' + JSON.stringify(source) +
    ';self.cityURL="data:application/json;base64,' + city + '";\n';
  return startWorker('sim', header);
}

export function createSoundWorker() {
  return startWorker('sound-bank');
}
