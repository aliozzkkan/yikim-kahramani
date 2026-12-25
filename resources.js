// Geliştirme sunucusunda adresler modüle göre çözülür. Taşınabilir
// derlemede bu modülün yerini tools/portable-resources.js alır.
export function resource(path) {
  return new URL(path, import.meta.url);
}

export function createGameWorker(options) {
  const url = resource('sim.js?v=157');
  for (const [name, value] of Object.entries(options)) url.searchParams.set(name, value);
  return new Worker(url, { type: 'module' });
}

export function createSoundWorker() {
  return new Worker(resource('sound-bank.js?v=157'), { type: 'module' });
}
