// Arazi yüksekliği ve deniz: simülasyon (sim.js) ve çizim (game-mt.js) aynı formülü kullanır.
// Harita seçimi adres çubuğundan: ?harita=istanbul
import {garageRise} from './neighborhood.js?v=182';
export const WATER_Y = -1.2;     // deniz yüzeyi (şehir zemini 0'da)
const SEABED = -9;

export const MAPS = ['hollywood', 'istanbul', 'manhattan'];
export function mapFromUrl(url) {
  const page = new URL(url);
  const params = page.protocol === 'file:' && page.hash.startsWith('#mod=')
    ? new URLSearchParams(page.hash.slice(1)) : page.searchParams;
  const m = params.get('harita');
  return MAPS.includes(m) ? m : 'hollywood';
}
// sürüm etiketi: harita verisi değişince tarayıcı önbelleği eski dosyayı vermesin
const MAP_VER = 6;
export const mapFile = (map) => ({ istanbul: 'istanbul.json', manhattan: 'manhattan.json' }[map] || 'city.json') + '?v=' + MAP_VER;

// İstanbul verisindeki çift yönlü 1. Çevre Yolu'nun iki taşıt yolu arasındaki orta hat.
// Her iki dizi de köprünün ucundan başlar. Noktalar [x, asfalt üstü, z] biçiminde.
export function bridgeApproaches(city) {
  const br = city.bridge;
  if (!br) return [];
  const routes = [
    [br.a, [599, 659], [648, 725], [710, 805], [760, 874], [800, 941], [856, 1039], [913, 1177], [951, 1287], [974, 1350]],
    [br.b, [-449, -659], [-490, -710], [-556, -791], [-613, -856], [-675, -916], [-763, -989], [-905, -1098], [-1013, -1176], [-1135, -1266]],
  ];
  return routes.map((route, side) => {
    const tangent = (a, b) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      return [dx / length, dz / length];
    };
    const dir = route.map((p, i) => tangent(i ? route[i - 1] : side ? br.a : br.b, i ? route[i + 1] || p : p));
    const points = [[route[0][0], 0, route[0][1]]];
    let length = 0;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.round(l / 12);
      // Teğetleri ortak kübik eğriler, virajlarda korkuluklar kırılmadan ilerler.
      for (let k = 1; k <= count; k++) {
        const t = k / count, u = 1 - t, w = t * t * (3 - 2 * t);
        const coord = j => a[j] + (b[j] - a[j]) * w + l * u * t * (u * dir[i - 1][j] - t * dir[i][j]);
        const x = coord(0), z = coord(1), prev = points[points.length - 1];
        length += Math.hypot(x - prev[0], z - prev[2]);
        points.push([x, length, z]);
      }
    }
    // Orta kısım sabit eğimli. Tabliye ve cadde birleşimlerinde eğim sıfıra iner.
    for (const p of points) {
      const t = p[1] / length;
      const slope = t < 0.1 ? 5 * t * t : t > 0.9 ? 0.9 - 5 * (1 - t) ** 2 : t - 0.05;
      p[1] = br.deckY + 1.72 - (br.deckY + 1.64) * slope / 0.9;
    }
    return points;
  });
}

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
    if(CITY.neighborhood)return CITY.istiklal||CITY.lab?0:garageRise(x,z);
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
