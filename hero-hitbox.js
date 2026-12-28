// Simülasyon ve görüntü tahmini aynı metre cinsinden gövdeyi kullanır.
// makeCapsule() bir kez çağrılır. Sorgular yeni nesne veya vektör oluşturmaz.
import {titanScale} from './titan-kit.js?v=171';
import { Vector3 } from './vendor/three.module.min.js';

function size(radius, heel, crown) {
  return Object.freeze({
    radius,
    halfLength: (heel + crown) * .5 - radius, // uç kürelerinin merkezlerine uzaklık
    offset: (crown - heel) * .5,              // modelin yerel Y ekseninde
  });
}

// fighters.js duruşunda omuz, çizme tabanı ve baş ölçüleri. Pelerin, asa,
// silahlar ve uzatılan yumruk can alan gövdeye dahil değil. Titan'ın 1,17
// ve Vega'nın 0,96 iskelet ölçeği burada zaten hesaba katıldı.
const sizes = {
  __proto__: null,
  solar:  size(.320, .95, .90),
  titan:  size(.500, .97, 1.10),
  vega:   size(.265, .91, .86),
  volta:  size(.330, .95, .92),
  vortex: size(.300, .95, .90),
  pulse:  size(.355, .95, .90),
  esik:   size(.295,.93,.91),
  hukum:  size(.430,.97,.98),
};

export function heroDimensions(id) {
  return sizes[id] || sizes.solar;
}

export function makeCapsule() {
  return { a: new Vector3(), b: new Vector3(), center: new Vector3(), radius: 0 };
}

// pos gecikme telafisi için geçmiş bir konum da olabilir. Çizimdeki YXZ
// sırası kullanılır. Kameraya bağlı yatış ve kumaş hareketi fiziğe yansımaz.
export function setHeroCapsule(out, actor, pos = actor.pos) {
  const dims=heroDimensions(actor.hero);
  const scale=actor.hero==='titan'?titanScale(actor.rageT):1;
  const radius=dims.radius*scale,halfLength=dims.halfLength*scale;
  const offset=dims.offset*scale+(scale-1)*.97;
  const yaw = actor.yaw || 0, tilt = actor.tilt || 0;
  const s = Math.sin(tilt);
  const x = s * Math.sin(yaw), y = Math.cos(tilt), z = s * Math.cos(yaw);
  const c = out.center.set(pos.x + x * offset, pos.y + y * offset, pos.z + z * offset);
  out.a.set(c.x - x * halfLength, c.y - y * halfLength, c.z - z * halfLength);
  out.b.set(c.x + x * halfLength, c.y + y * halfLength, c.z + z * halfLength);
  out.radius = radius;
  return out;
}

const clamp01 = x => Math.min(1, Math.max(0, x));
const EPS = 1e-12;

// İki sonlu doğru parçasının en yakın noktaları arasındaki uzaklığın karesi.
// İstenirse noktaları da verilen vektörlere yazar. Nokta parçaları geçerlidir.
export function segmentDistanceSq(a0, a1, b0, b1, closestA, closestB) {
  const ux = a1.x - a0.x, uy = a1.y - a0.y, uz = a1.z - a0.z;
  const vx = b1.x - b0.x, vy = b1.y - b0.y, vz = b1.z - b0.z;
  const wx = a0.x - b0.x, wy = a0.y - b0.y, wz = a0.z - b0.z;
  const uu = ux * ux + uy * uy + uz * uz;
  const vv = vx * vx + vy * vy + vz * vz;
  const uv = ux * vx + uy * vy + uz * vz;
  const uw = ux * wx + uy * wy + uz * wz;
  const vw = vx * wx + vy * wy + vz * wz;
  let s, t;
  if (uu === 0) {
    s = 0;
    t = vv === 0 ? 0 : clamp01(vw / vv);
  } else if (vv === 0) {
    s = clamp01(-uw / uu);
    t = 0;
  } else {
    // Vektörel çarpım, neredeyse paralel doğrularda uu*vv - uv*uv
    // çıkarımındaki hassasiyet kaybını önler.
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const det = cx * cx + cy * cy + cz * cz;
    if (det > EPS * EPS * uu * vv) {
      s = clamp01(((vy * wz - vz * wy) * cx + (vz * wx - vx * wz) * cy +
        (vx * wy - vy * wx) * cz) / det);
    } else {
      // Paralel eksenlerin örtüşen kısmının ortasını seç.
      s = .5 * (clamp01(-uw / uu) + clamp01((uv - uw) / uu));
    }
    t = (uv * s + vw) / vv;
    if (t < 0) { t = 0; s = clamp01(-uw / uu); }
    else if (t > 1) { t = 1; s = clamp01((uv - uw) / uu); }
  }
  if (closestA) closestA.set(a0.x + s * ux, a0.y + s * uy, a0.z + s * uz);
  if (closestB) closestB.set(b0.x + t * vx, b0.y + t * vy, b0.z + t * vz);
  const x = wx + s * ux - t * vx, y = wy + s * uy - t * vy, z = wz + s * uz - t * vz;
  return x * x + y * y + z * z;
}

// Işın başlangıcı kürenin dışında. Merkezin ışına izdüşümünden girişe dön.
function sphereEntry(x, y, z, dx, dy, dz, r2) {
  const t = -(x * dx + y * dy + z * dz);
  if (t < 0) return Infinity;
  x += dx * t; y += dy * t; z += dz * t;
  const h2 = r2 - (x * x + y * y + z * z);
  return h2 < -EPS ? Infinity : Math.max(0, t - Math.sqrt(Math.max(0, h2)));
}

function cast(o, dx, dy, dz, length, cap, pad, limit) {
  if (limit < 0) return Infinity;
  const { a, b } = cap;
  const r = Math.max(0, cap.radius + pad), r2 = r * r;
  const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z;
  const px = o.x - a.x, py = o.y - a.y, pz = o.z - a.z;
  const aa = ax * ax + ay * ay + az * az;
  const h = aa ? (px * ax + py * ay + pz * az) / aa : 0;
  const at = clamp01(h);
  const x = px - at * ax, y = py - at * ay, z = pz - at * az;
  if (x * x + y * y + z * z <= r2 + EPS) return 0;
  if (!length || !limit) return Infinity;
  dx /= length; dy /= length; dz /= length;

  // Işını eksene dik düzleme indir. Silindire ilk girişin yüksekliği
  // iki uç arasında kalıyorsa bu aynı zamanda kapsüle de ilk giriştir.
  if (aa) {
    const dh = (dx * ax + dy * ay + dz * az) / aa;
    const vx = dx - dh * ax, vy = dy - dh * ay, vz = dz - dh * az;
    const vv = vx * vx + vy * vy + vz * vz;
    if (vv > EPS * EPS) {
      const qx = px - h * ax, qy = py - h * ay, qz = pz - h * az;
      const t = -(qx * vx + qy * vy + qz * vz) / vv;
      if (t >= 0) {
        const u = qx + t * vx, v = qy + t * vy, w = qz + t * vz;
        const chord = r2 - (u * u + v * v + w * w);
        if (chord < -EPS) return Infinity;
        const entry = t - Math.sqrt(Math.max(0, chord) / vv);
        const height = h + dh * entry;
        if (entry >= 0 && height >= 0 && height <= 1) {
          return entry <= limit + EPS ? Math.min(entry, limit) : Infinity;
        }
      }
    }
  }
  // Eksene paralel ışınlar ve sıfır uzunluklu kapsüller de burada çözülür.
  const hit = Math.min(sphereEntry(px, py, pz, dx, dy, dz, r2),
    sphereEntry(px - ax, py - ay, pz - az, dx, dy, dz, r2));
  return hit <= limit + EPS ? Math.min(hit, limit) : Infinity;
}

// İlk temas başlangıçtan metre cinsindendir. İçeriden başlayan sorgu 0,
// ıskalayan sorgu Infinity döndürür. pad süpürülen cismin yarıçapıdır.
export function rayCapsule(origin, dir, cap, pad = 0, maxDistance = Infinity) {
  const { x, y, z } = dir;
  return cast(origin, x, y, z, Math.sqrt(x * x + y * y + z * z), cap, pad, maxDistance);
}

export function segmentCapsule(start, end, cap, pad = 0) {
  const x = end.x - start.x, y = end.y - start.y, z = end.z - start.z;
  const length = Math.sqrt(x * x + y * y + z * z);
  return cast(start, x, y, z, length, cap, pad, length);
}

const ca = new Vector3(), cb = new Vector3(), axis = new Vector3();

// Örtüşme derinliği (m). Ayrık veya teğet cisimlerde sıfır. Çakışmada
// isteğe bağlı normal A'dan B'ye bakar, point ortak hacimde bir noktadır.
export function capsuleContact(a, b, normal, point) {
  const sum = a.radius + b.radius;
  const d2 = segmentDistanceSq(a.a, a.b, b.a, b.b, ca, cb);
  if (d2 >= sum * sum) return 0;
  const distance = Math.sqrt(d2);
  if (point) point.copy(ca).lerp(cb, a.radius / sum);
  if (normal) {
    normal.subVectors(cb, ca);
    if (d2 <= EPS * EPS) {
      // Kesişen eksenlerde ortak dik, çakışık eksenlerde sabit bir dik seç.
      axis.subVectors(a.b, a.a);
      cb.subVectors(b.b, b.a);
      normal.crossVectors(axis, cb);
      if (normal.lengthSq() <= EPS * EPS) {
        if (!axis.lengthSq()) axis.copy(cb);
        if (!axis.lengthSq()) normal.set(1, 0, 0);
        else if (Math.abs(axis.y) > Math.abs(axis.x)) normal.set(axis.y, -axis.x, 0);
        else normal.set(-axis.z, 0, axis.x);
      }
    }
    normal.normalize();
  }
  return sum - distance;
}
