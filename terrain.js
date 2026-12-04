// Arazi yüksekliği ve deniz: simülasyon (sim.js) ve çizim (game-mt.js) aynı formülü kullanır.
// Harita seçimi adres çubuğundan: ?harita=istanbul
export const WATER_Y = -1.2;     // deniz yüzeyi (şehir zemini 0'da)
const SEABED = -9;

export const MAPS = ['hollywood', 'istanbul', 'manhattan'];
export function mapFromUrl(url) {
  const m = new URL(url).searchParams.get('harita');
  return MAPS.includes(m) ? m : 'hollywood';
}
// sürüm etiketi: harita verisi değişince tarayıcı önbelleği eski dosyayı vermesin
const MAP_VER = 5;
export const mapFile = (map) => ({ istanbul: 'istanbul.json', manhattan: 'manhattan.json' }[map] || 'city.json') + '?v=' + MAP_VER;

const sm = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeTerrain(CITY) {
  const CB = CITY.bounds;
  const W = CITY.water;
  let grid = null;
  if (W) {
    grid = new Uint8Array(W.w * W.h);
    W.rows.forEach((runs, j) => { for (let k = 0; k < runs.length; k += 2) grid.fill(1, j * W.w + runs[k], j * W.w + runs[k] + runs[k + 1]); });
  }
  // 0 = kara, 1 = deniz (ızgara dışında en yakın kenar hücresi geçerli: Boğaz haritanın dışına da uzanır)
  const cellW = (i, j) => grid[Math.min(W.h - 1, Math.max(0, j)) * W.w + Math.min(W.w - 1, Math.max(0, i))];
  function waterAt(x, z) {
    if (!grid) return 0;
    const fx = (x - W.x0) / W.cell - 0.5, fz = (z - W.z0) / W.cell - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = cellW(i, j) * (1 - u) + cellW(i + 1, j) * u, b = cellW(i, j + 1) * (1 - u) + cellW(i + 1, j + 1) * u;
    return a * (1 - v) + b * v;
  }
  function terrainH(x, z) {
    if (CITY.terrain === 'flat') {   // Manhattan: düz ada; haritanın dışında çok hafif dalgalanma
      const out = Math.max(CB.minX - x, x - CB.maxX, CB.minZ - z, z - CB.maxZ, 0);
      return sm(out, 100, 900) * (4 + 3 * Math.sin(x * 0.004) * Math.cos(z * 0.005));
    }
    if (grid) {
      // İstanbul: şehir içi düz (binalar düz zemine kurulu), dışarıda yamaçlar yükselir, deniz tabanı -9 m
      const out = Math.max(CB.minX - x, x - CB.maxX, CB.minZ - z, z - CB.maxZ, 0);
      const hill = sm(out, 60, 600) * (45 + 25 * Math.sin(x * 0.005 + 1.1) + 14 * Math.sin(z * 0.009 + 0.3) + 6 * Math.sin(x * 0.03 + z * 0.02));
      const w = sm(waterAt(x, z), 0.25, 0.75);
      return hill * (1 - w) + SEABED * w;
    }
    // Hollywood: kuzeyde Hollywood tepeleri
    const north = CB.minZ - z;
    let h = sm(north, 40, 280) * (75 + 30 * Math.sin(x * 0.004 + 0.4) + 18 * Math.sin(x * 0.011 + 1.3) + 8 * Math.sin(x * 0.03 + z * 0.02));
    const ox = Math.max(CB.minX - x, x - CB.maxX, 0), oz = Math.max(z - CB.maxZ, 0);
    h += sm(Math.max(ox, oz), 40, 400) * (6 + 5 * Math.sin(x * 0.01) * Math.cos(z * 0.012));
    return h;
  }
  return { terrainH, waterAt, hasWater: !!grid };
}
