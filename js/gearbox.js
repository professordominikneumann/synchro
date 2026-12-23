// Klassisches Skript (funktioniert auch per file://). three.js wird von der Seite übergeben.
window.Gearbox = function (THREE, OrbitControls, RoomEnvironment) {
// Interaktives 3D-Modell: Sperrsynchronisierung (Bauart Borg-Warner) in einem 2-Gang-Wechselgetriebe

// ---------- Getriebedaten ----------
const Z = { an: 16, k: 24, g1: 26, c1: 14, g2: 20, c2: 20 };
const MOD = 0.4;
const rp = (z) => (MOD * z) / 2;
const I_K = Z.k / Z.an;
const I1 = (I_K * Z.g1) / Z.c1;
const I2 = (I_K * Z.g2) / Z.c2;
const RATIO = { 1: I1, 2: I2 };

const PARTS = [
  { id: 'antriebswelle', name: 'Antriebswelle', desc: 'Getriebeeingangswelle – wird über die Kupplung vom Motor angetrieben.' },
  { id: 'antriebsrad', name: 'Antriebsrad (Konstante)', desc: 'Festrad auf der Antriebswelle; bildet mit dem Konstantrad die Antriebskonstante.' },
  { id: 'konstantrad', name: 'Konstantrad (Vorgelegewelle)', desc: 'Festrad auf der Vorgelegewelle; wird von der Antriebswelle ständig angetrieben.' },
  { id: 'vorgelegewelle', name: 'Vorgelegewelle', desc: 'Trägt die Festräder; dreht immer mit, sobald die Antriebswelle dreht.' },
  { id: 'festrad1', name: 'Festrad 1. Gang', desc: 'Fest mit der Vorgelegewelle verbunden; kämmt ständig mit dem Losrad des 1. Gangs.' },
  { id: 'festrad2', name: 'Festrad 2. Gang', desc: 'Fest mit der Vorgelegewelle verbunden; kämmt ständig mit dem Losrad des 2. Gangs.' },
  { id: 'losrad1', name: 'Losrad 1. Gang', desc: 'Dreht frei (nadelgelagert) auf der Hauptwelle, bis es über die Schiebemuffe formschlüssig mit ihr verbunden wird.' },
  { id: 'losrad2', name: 'Losrad 2. Gang', desc: 'Dreht frei (nadelgelagert) auf der Hauptwelle, bis es über die Schiebemuffe formschlüssig mit ihr verbunden wird.' },
  { id: 'kupplungsverzahnung', name: 'Kupplungsverzahnung', desc: 'Schaltverzahnung am Losrad – hier greift die Schiebemuffe beim Einspuren formschlüssig ein.' },
  { id: 'reibkonus', name: 'Reibkonus', desc: 'Kegelfläche am Losrad; Reibpartner des Synchronrings (Kegelreibkupplung).' },
  { id: 'synchronring', name: 'Synchronring', desc: 'Gleicht durch Reibung am Konus die Drehzahlen an und sperrt die Schiebemuffe, solange eine Drehzahldifferenz besteht.' },
  { id: 'synchronkoerper', name: 'Synchronkörper', desc: 'Führungsmuffe – über Keilwellenprofil fest mit der Hauptwelle verbunden; trägt und führt die Schiebemuffe.' },
  { id: 'schiebemuffe', name: 'Schiebemuffe', desc: 'Axial verschiebbar auf dem Synchronkörper; stellt die formschlüssige Verbindung zur Kupplungsverzahnung her.' },
  { id: 'druckstueck', name: 'Druckstück', desc: 'Federbelastetes Rastelement; schiebt den Synchronring beim Vorsynchronisieren gegen den Reibkonus.' },
  { id: 'schaltgabel', name: 'Schaltgabel', desc: 'Greift in die Nut der Schiebemuffe und verschiebt sie axial (über die Schaltstange).' },
  { id: 'hauptwelle', name: 'Hauptwelle (Abtriebswelle)', desc: 'Leitet das Drehmoment zum Achsantrieb weiter; Drehzahl ist an die Fahrgeschwindigkeit gekoppelt.' },
];
const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));

const FLOW = {
  1: ['antriebswelle', 'antriebsrad', 'konstantrad', 'vorgelegewelle', 'festrad1', 'losrad1', 'kupplungsverzahnung', 'schiebemuffe', 'synchronkoerper', 'hauptwelle'],
  2: ['antriebswelle', 'antriebsrad', 'konstantrad', 'vorgelegewelle', 'festrad2', 'losrad2', 'kupplungsverzahnung', 'schiebemuffe', 'synchronkoerper', 'hauptwelle'],
};

const PHASES = [
  { key: 'neutral', name: 'Neutral', desc: 'Schiebemuffe in Mittelstellung, beide Losräder drehen frei.' },
  { key: 'leerweg', name: 'Leerweg', desc: 'Kupplung getrennt, Schiebemuffe bewegt sich mit den Druckstücken Richtung Gangrad.' },
  { key: 'vorsync', name: 'Vorsynchronisieren', desc: 'Druckstücke drücken den Synchronring auf den Reibkonus. Das Reibmoment verdreht den Ring in Sperrstellung.' },
  { key: 'sperr', name: 'Sperren & Synchronisieren', desc: 'Muffenzähne liegen an den Dachschrägen des Rings an. Die Schaltkraft erzeugt Reibmoment – die Drehzahl des Losrads wird an die Hauptwelle angeglichen. Solange Δn ≠ 0 bleibt die Muffe gesperrt.' },
  { key: 'entsperr', name: 'Entsperren / Durchschalten', desc: 'Δn = 0 → kein Reibmoment mehr. Der Ring lässt sich zurückdrehen, die Muffe schiebt sich durch die Ringverzahnung.' },
  { key: 'einspuren', name: 'Einspuren', desc: 'Die Muffe spurt in die Kupplungsverzahnung des Losrads ein (Formschluss).' },
  { key: 'gang', name: 'Gang eingelegt', desc: 'Losrad formschlüssig mit der Hauptwelle verbunden. Kupplung wird eingerückt – Kraftfluss geschlossen.' },
  { key: 'auslegen', name: 'Gang herausnehmen', desc: 'Kupplung getrennt, Schiebemuffe fährt zurück in Mittelstellung.' },
  { key: 'ratschen', name: 'Zähne ratschen!', desc: 'Ohne Synchronring treffen Muffe und Kupplungsverzahnung mit Drehzahldifferenz aufeinander – der Gang lässt sich nicht einlegen.' },
];

// Muffenweg-Marken (Betrag der Muffenposition)
const A_PRE = 0.15, A_BLOCK = 0.48, A_THRU = 0.76, A_FULL = 1.3;
const RING_SHIFT = 0.06; // axialer Weg des Synchronrings bis zur Anlage am Konus
const V_SLEEVE = 2.0; // Einheiten/s
const SYNC_K = 12; // 1/min pro s und N Schaltkraft
const F_PRE = 15; // Ersatzkraft der Druckstücke
const DRAG = 60; // Schleppverlust 1/min pro s
const EPS = 4, CLASH = 80;
const P_SYNC = (2 * Math.PI) / 30;

// ---------- Simulation ----------
class Sim {
  constructor() {
    Object.assign(this, {
      nOut: 1500, engine: 2200, nIn: 2200, force: 80, timeScale: 0.25, synchro: true,
      target: 0, engaged: 0, d: 0, state: 'idle', timer: 0, clutch: true, phase: 'neutral',
      blocked: false, msg: '', deltaSign: 1, listeners: [],
    });
  }
  gearSpeed(g) { return this.nIn / RATIO[g]; }
  get activeSide() { return this.target || (this.d < 0 ? 1 : this.d > 0 ? 2 : this.engaged); }
  get busy() { return this.state !== 'idle'; }
  shift(g) {
    if (this.state === 'idle' && ((g === 0 && this.engaged === 0 && this.d === 0) || (g !== 0 && this.engaged === g))) return;
    this.target = g; this.state = 'declutch'; this.timer = 0; this.msg = '';
  }
  step(dt) {
    if (dt <= 0) return;
    const freeDrag = () => { this.nIn = Math.max(0, this.nIn - DRAG * dt); };
    switch (this.state) {
      case 'idle':
        if (this.engaged === 0 && this.clutch) this.nIn += (this.engine - this.nIn) * Math.min(1, dt * 4);
        break;
      case 'declutch':
        this.timer += dt;
        if (this.timer > 0.2) {
          this.clutch = false;
          const wrongSide = this.d !== 0 && (this.target === 0 || Math.sign(this.d) !== (this.target === 1 ? -1 : 1));
          this.state = (this.engaged && this.engaged !== this.target) || wrongSide || this.target === 0 ? 'toNeutral' : 'engaging';
        }
        break;
      case 'toNeutral': {
        this.engaged = 0; this.phase = 'auslegen'; freeDrag();
        const a = Math.max(0, Math.abs(this.d) - V_SLEEVE * dt);
        this.d = Math.sign(this.d) * a;
        if (a === 0) { this.d = 0; this.state = this.target ? 'engaging' : 'clutchIn'; this.timer = 0; if (!this.target) this.phase = 'neutral'; }
        break;
      }
      case 'engaging': this.stepEngage(dt); break;
      case 'clash': {
        this.timer += dt; this.phase = 'ratschen'; freeDrag();
        const side = this.target === 1 ? -1 : 1;
        this.d = side * (A_THRU + 0.02 + 0.03 * Math.sin(this.timer * 90));
        if (this.timer > 1.0) {
          const dn = Math.abs(this.nIn / RATIO[this.target] - this.nOut);
          this.msg = `Gang lässt sich nicht einlegen – Zähne ratschen (Δn ≈ ${dn.toFixed(0)} 1/min). Ohne Synchronring muss die Drehzahl von Hand angeglichen werden (Zwischengas / Doppelkuppeln).`;
          this.target = 0; this.state = 'toNeutral';
        }
        break;
      }
      case 'clutchIn':
        this.timer += dt;
        if (this.timer > 0.2) { this.clutch = true; this.state = 'idle'; this.phase = this.engaged ? 'gang' : 'neutral'; }
        break;
    }
    if (this.engaged) this.nIn = this.nOut * RATIO[this.engaged];
  }
  stepEngage(dt) {
    const side = this.target === 1 ? -1 : 1, iT = RATIO[this.target];
    let a = Math.abs(this.d);
    let delta = this.nIn / iT - this.nOut;
    const fric = (rate) => {
      const dd = Math.min(Math.abs(delta), rate * dt);
      delta -= Math.sign(delta) * dd;
    };
    this.nIn = Math.max(0, this.nIn - DRAG * dt); delta = this.nIn / iT - this.nOut;
    this.blocked = false;
    if (a < A_PRE) {
      a = Math.min(A_PRE, a + V_SLEEVE * dt); this.phase = 'leerweg';
      if (Math.abs(delta) > 0) this.deltaSign = Math.sign(delta);
    } else if (a < A_BLOCK) {
      if (this.synchro) { fric(F_PRE * SYNC_K); this.phase = 'vorsync'; } else this.phase = 'leerweg';
      a = Math.min(A_BLOCK, a + V_SLEEVE * dt * (this.synchro ? 0.5 : 1));
    } else if (a < A_THRU) {
      if (this.synchro && Math.abs(delta) > EPS && a <= A_BLOCK + 1e-6) {
        a = A_BLOCK; fric(this.force * SYNC_K); this.blocked = true; this.phase = 'sperr';
        if (Math.abs(delta) <= EPS) delta = 0;
      } else {
        if (this.synchro) delta = 0;
        a = Math.min(A_THRU, a + V_SLEEVE * dt);
        this.phase = this.synchro ? 'entsperr' : 'leerweg';
      }
    } else if (a < A_FULL) {
      if (!this.synchro && Math.abs(delta) > CLASH) { this.state = 'clash'; this.timer = 0; }
      else { delta = 0; a = Math.min(A_FULL, a + V_SLEEVE * dt); this.phase = 'einspuren'; }
    } else {
      a = A_FULL; this.engaged = this.target; this.phase = 'gang'; this.state = 'clutchIn'; this.timer = 0;
    }
    this.nIn = Math.max(0, (this.nOut + delta) * iT);
    this.d = side * a;
  }
}

// ---------- Geometrie-Helfer ----------
const EDGE = 0.045; // Standard-Kantenradius

// Ecken eines geschlossenen 2D-Polygons verrunden. Punkte mit eigenem .r überschreiben den Radius (0 = scharf).
function roundPoly(pts, r, seg = 4) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], u = pts[(i + n - 1) % n].clone().sub(p), v = pts[(i + 1) % n].clone().sub(p);
    const lu = u.length(), lv = v.length(), rad = p.r ?? r;
    if (lu < 1e-6) continue;
    const turn = Math.PI - Math.acos(THREE.MathUtils.clamp(u.dot(v) / (lu * lv), -1, 1));
    if (!rad || turn < 0.35) { out.push(p.clone()); continue; }
    const t = Math.min(rad * Math.tan(turn / 2), 0.45 * lu, 0.45 * lv);
    const a = u.multiplyScalar(t / lu).add(p), b = v.multiplyScalar(t / lv).add(p);
    const w = Math.cos(turn / 2); // rationale Bézierkurve = exakter Kreisbogen
    for (let k = 0; k <= seg; k++) {
      const q = k / seg, c0 = (1 - q) * (1 - q), c1 = 2 * w * q * (1 - q), c2 = q * q, d = c0 + c1 + c2;
      out.push(new THREE.Vector2((c0 * a.x + c1 * p.x + c2 * b.x) / d, (c0 * a.y + c1 * p.y + c2 * b.y) / d));
    }
  }
  return out;
}
// Flächengewichtete Normalen: Rundungen laufen weich aus, ebene Flächen bleiben eben, Knicke > 40° bleiben Kanten.
// capZ: Stirnflächen (Normale in z) behalten exakt ihre eigene Normale.
function smoothNormals(geo, capZ = false) {
  const src = (geo.index ? geo.toNonIndexed() : geo).attributes.position.array;
  const CAP = 1e3, pos = [], fn = [], fw = [], at = new Map(), keys = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (p) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
  for (let i = 0; i < src.length; i += 9) {
    a.fromArray(src, i); b.fromArray(src, i + 3); c.fromArray(src, i + 6);
    const n = b.clone().sub(a).cross(c.clone().sub(a)), area = n.length();
    if (area < 1e-9) continue;
    n.divideScalar(area);
    const f = fn.length;
    fn.push(n); fw.push(capZ && Math.abs(n.z) > 0.9999 ? CAP : area);
    for (const p of [a, b, c]) {
      pos.push(p.x, p.y, p.z);
      const k = key(p); keys.push(k);
      if (at.has(k)) at.get(k).push(f); else at.set(k, [f]);
    }
  }
  const nor = [], sum = new THREE.Vector3(), lim = Math.cos((40 * Math.PI) / 180);
  for (let i = 0; i < keys.length; i++) {
    const f = (i / 3) | 0, n = fn[f];
    if (fw[f] === CAP) { nor.push(n.x, n.y, n.z); continue; }
    sum.set(0, 0, 0);
    for (const g of at.get(keys[i])) if (fn[g].dot(n) > lim) sum.addScaledVector(fn[g], fw[g]);
    sum.normalize(); nor.push(sum.x, sum.y, sum.z);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
// Extrusion mit verrundeten Stirnkanten; Außenmaße bleiben erhalten, Mitte liegt bei z = 0
// fix(x, y, z) => [x, y, z]: einzelne Kanten nachträglich wieder scharf ziehen (für bündige Anschlüsse)
function extrudeRound(shape, width, r = EDGE, fix = null) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 3,
  });
  g.translate(0, 0, -(width - 2 * r) / 2);
  if (fix) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fix(p.getX(i), p.getY(i), p.getZ(i)));
  }
  return smoothNormals(g, true);
}
function boxGeo(w, h, d, r = EDGE) {
  const q = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new THREE.Vector2(x / 2, y / 2));
  return extrudeRound(new THREE.Shape(roundPoly(q, r)), d, r);
}
function toothPts(rRoot, rTip, z, phase = 0, skip = null) {
  const pts = [], p = (2 * Math.PI) / z;
  const P = (r, a) => new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
  for (let i = 0; i < z; i++) {
    const a = phase + i * p;
    if (skip && skip(i)) { pts.push(P(rRoot, a), P(rRoot, a + 0.5 * p)); continue; }
    pts.push(P(rRoot, a), P(rRoot, a + 0.25 * p), P(rTip, a + 0.4 * p), P(rTip, a + 0.6 * p), P(rRoot, a + 0.75 * p));
  }
  return pts;
}
// Evolventen-Stirnverzahnung (Eingriffswinkel 20°, Kopfhöhe m, Fußhöhe 1,25 m, etwas Flankenspiel)
const inv = (a) => Math.tan(a) - a;
function involutePts(z, m, phase = 0) {
  const rp = (m * z) / 2, alpha = (20 * Math.PI) / 180, rb = rp * Math.cos(alpha);
  const ra = rp + m, rf = rp - 1.25 * m, p = (2 * Math.PI) / z;
  const half = (Math.PI / (2 * z)) * 0.94 + inv(alpha);
  const psi = (r) => half - inv(Math.acos(Math.min(1, rb / Math.max(r, rb))));
  const P = (r, a) => new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
  const radii = [];
  if (rf < rb) radii.push(rf);
  const r0 = Math.max(rf, rb), N = 10;
  for (let k = 0; k <= N; k++) radii.push(r0 + ((ra - r0) * k) / N);
  const pts = [];
  for (let i = 0; i < z; i++) {
    const c = phase + (i + 0.5) * p;
    pts.push(P(rf, c - p / 2));
    for (const r of radii) pts.push(P(r, c - psi(r)));
    for (const r of [...radii].reverse()) pts.push(P(r, c + psi(r)));
  }
  return pts;
}
function spurGeo({ z, bore, width, x = 0, phase = 0 }) {
  const s = new THREE.Shape(roundPoly(involutePts(z, MOD, phase), 0.06, 3)); s.holes.push(circlePath(bore));
  return extrudeAxial(s, width, x);
}
function circlePts(r, n = 96) {
  return Array.from({ length: n }, (_, i) => new THREE.Vector2(r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)));
}
function circlePath(r) { return new THREE.Path(circlePts(r)); }
function extrudeAxial(shape, width, x = 0) {
  return extrudeRound(shape, width).rotateY(Math.PI / 2).translate(x, 0, 0);
}
function gearGeo({ z, rRoot, rTip, bore, width, x = 0, phase = 0, skip }) {
  const s = new THREE.Shape(roundPoly(toothPts(rRoot, rTip, z, phase, skip), 0.05, 3)); s.holes.push(circlePath(bore));
  return extrudeAxial(s, width, x);
}
// Zähne mit Dachschrägen (Sperr-/Kupplungsverzahnung): je Zahn ein radial extrudiertes Fünfeck,
// Spitze zeigt zur Schiebemuffe (xNear). Alle Zähne werden zu einer Geometrie zusammengefasst.
function roofTeethGeo({ z, r0, r1, xNear, xFar, phase = 0, w = 0.15, roof = 0.12 }) {
  const dir = Math.sign(xFar - xNear), p = (2 * Math.PI) / z;
  const sh = new THREE.Shape(roundPoly([
    new THREE.Vector2(xFar, -w), new THREE.Vector2(xNear + dir * roof, -w), new THREE.Vector2(xNear, 0),
    new THREE.Vector2(xNear + dir * roof, w), new THREE.Vector2(xFar, w),
  ], 0.04));
  // 0,05 länger extrudieren und unten plan abschneiden: Zahnfuß sitzt bündig und scharf auf dem Grundkörper
  const h = r1 - r0 + 0.05, foot = -h / 2 + 0.05;
  const proto = extrudeRound(sh, h, 0.04, (x, y, z) => [x, y, Math.max(z, foot)]).rotateX(-Math.PI / 2).translate(0, r1 - h / 2, 0);
  const pos = [], nor = [], m = new THREE.Matrix4();
  for (let i = 0; i < z; i++) {
    const g = proto.clone().applyMatrix4(m.makeRotationX(phase + (i + 0.5) * p - Math.PI / 2));
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
function internalGeo({ z, rRoot, rTip, outer, width, x = 0, phase = 0 }) {
  const s = new THREE.Shape(circlePts(outer));
  s.holes.push(new THREE.Path(roundPoly(toothPts(rRoot, rTip, z, phase), 0.05, 3)));
  const fix = (px, py, pz) => { const r = Math.hypot(px, py), k = r > outer - EDGE - 0.005 ? outer / r : 1; return [px * k, py * k, pz]; };
  return extrudeRound(s, width, EDGE, fix).rotateY(Math.PI / 2).translate(x, 0, 0);
}
// profile: [[r, x, Kantenradius?], ...] geschlossenes Profil, rotiert um die x-Achse
function latheGeo(profile, r = EDGE, segs = 96) {
  let pts = profile.map(([y, x, e]) => Object.assign(new THREE.Vector2(y, x), { r: e }));
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
  if (area < 0) pts.reverse();
  pts = roundPoly(pts, r);
  pts.push(pts[0].clone());
  return smoothNormals(new THREE.LatheGeometry(pts, segs).rotateZ(-Math.PI / 2));
}
function shaftGeo(r, x0, x1, segs = 64) {
  return latheGeo([[0, x0, 0], [r, x0], [r, x1], [0, x1, 0]], 0.08, segs);
}

const COLORS = {
  antriebswelle: 0xa3abb3, hauptwelle: 0xa3abb3, vorgelegewelle: 0x8f979f,
  antriebsrad: 0x7b8fa8, konstantrad: 0x7b8fa8, festrad1: 0x7b8fa8, festrad2: 0x7b8fa8,
  losrad1: 0x4f7cc4, losrad2: 0x4f7cc4, kupplungsverzahnung: 0x2c5596, reibkonus: 0x9db7dc,
  synchronring: 0xd0a443, synchronkoerper: 0x5d6973, schiebemuffe: 0xc5cbd1, druckstueck: 0xd2553a, schaltgabel: 0x3e9b6b,
};

// ---------- Szene ----------
function createGearbox(container, opts = {}) {
  const sim = new Sim();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  camera.position.set(10, 9, 30);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-1.5, -3.2, 0);
  controls.enableDamping = true;
  controls.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.7));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(10, 20, 15); scene.add(dl);

  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1000);
  const clip = [cutPlane];
  const meshes = [];

  function addMesh(parent, geo, partId, side) {
    const color = new THREE.Color(COLORS[partId]);
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.38, clippingPlanes: clip, envMapIntensity: 0.9 });
    const m = new THREE.Mesh(geo, mat);
    m.userData = { part: partId, side };
    // Schnittfläche: Rückseiten flach eingefärbt und schraffiert (wie in einer technischen Zeichnung)
    const capMat = new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.1), side: THREE.BackSide, clippingPlanes: clip });
    capMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\n float hz = mod(gl_FragCoord.x + gl_FragCoord.y, 9.0);\n if (hz < 1.6) gl_FragColor.rgb *= 0.72;');
    };
    const cap = new THREE.Mesh(geo, capMat); cap.raycast = () => {};
    m.add(cap);
    parent.add(m); meshes.push(m);
    return m;
  }
  const carrier = (x = 0, y = 0) => { const c = new THREE.Group(); c.position.set(x, y, 0); const r = new THREE.Group(); c.add(r); scene.add(c); return { c, r, base: new THREE.Vector3(x, y, 0) }; };

  // Antriebswelle + Antriebsrad
  const inp = carrier();
  addMesh(inp.r, shaftGeo(1.0, -13, -6.7), 'antriebswelle');
  addMesh(inp.r, boxGeo(2.5, 0.12, 0.3).translate(-11.5, 1.0, 0), 'antriebswelle');
  const pIn = (2 * Math.PI) / Z.an;
  addMesh(inp.r, spurGeo({ z: Z.an, bore: 1.003, width: 1.2, x: -7.4, phase: -Math.PI / 2 - 0.5 * pIn }), 'antriebsrad');

  // Vorgelegewelle
  const cs = carrier(0, -8);
  addMesh(cs.r, shaftGeo(0.9, -9, 6), 'vorgelegewelle');
  addMesh(cs.r, spurGeo({ z: Z.k, bore: 0.903, width: 1.2, x: -7.4, phase: Math.PI / 2 }), 'konstantrad');
  addMesh(cs.r, spurGeo({ z: Z.c1, bore: 0.903, width: 1.6, x: -3.5, phase: Math.PI / 2 }), 'festrad1');
  addMesh(cs.r, spurGeo({ z: Z.c2, bore: 0.903, width: 1.6, x: 3.5, phase: Math.PI / 2 }), 'festrad2');

  // Hauptwelle
  const sh = carrier();
  addMesh(sh.r, shaftGeo(1.0, -6.6, 10), 'hauptwelle');
  addMesh(sh.r, latheGeo([[1.003, 9.4, 0], [2.4, 9.4], [2.4, 10.0], [1.003, 10.0]]), 'hauptwelle');
  addMesh(sh.r, boxGeo(2.4, 0.12, 0.3).translate(7.6, 1.0, 0), 'hauptwelle');

  // Losräder mit Kupplungsverzahnung und Reibkonus
  function losrad(side) {
    const s = side === 1 ? -1 : 1, z = side === 1 ? Z.g1 : Z.g2, p = (2 * Math.PI) / z;
    const g = carrier();
    addMesh(g.r, spurGeo({ z, bore: 1.05, width: 1.6, x: s * 3.5, phase: -Math.PI / 2 - 0.5 * p }), 'losrad' + side, side);
    addMesh(g.r, latheGeo([[1.05, s * 2.1], [2.86, s * 2.1, 0.02], [2.86, s * 2.695, 0.02], [1.05, s * 2.695]]), 'kupplungsverzahnung', side);
    addMesh(g.r, roofTeethGeo({ z: 30, r0: 2.862, r1: 3.2, xNear: s * 2.1, xFar: s * 2.695 }), 'kupplungsverzahnung', side);
    addMesh(g.r, latheGeo([[1.05, s * 2.095, 0], [2.54, s * 2.095, 0], [2.34, s * 1.3], [1.05, s * 1.3]]), 'reibkonus', side);
    return g;
  }
  const g1 = losrad(1), g2 = losrad(2);

  // Synchronringe
  function ring(side) {
    const s = side === 1 ? -1 : 1;
    const r = carrier();
    addMesh(r.r, latheGeo([[2.54, s * 2.0], [2.86, s * 2.0, 0.02], [2.86, s * 1.72, 0.02], [2.6, s * 1.6], [2.6, s * 1.25], [2.35, s * 1.25]]), 'synchronring', side);
    addMesh(r.r, roofTeethGeo({ z: 30, r0: 2.862, r1: 3.2, xNear: s * 1.72, xFar: s * 2.0 }), 'synchronring', side);
    // Mitnehmernasen: radial am kleinen Ende, greifen in die Aussparungen der Druckstücke
    for (let k = 0; k < 3; k++) {
      const alpha = (k * 10 + 0.5) * P_SYNC, rr = 2.801;
      const lug = addMesh(r.r, boxGeo(0.25, 0.398, 0.32), 'synchronring', side);
      lug.position.set(s * 1.375, rr * Math.sin(alpha), -rr * Math.cos(alpha));
      lug.rotation.x = alpha - Math.PI / 2;
    }
    return r;
  }
  const r1 = ring(1), r2 = ring(2);

  // Synchronkörper mit Druckstücken
  const hub = carrier();
  addMesh(hub.r, gearGeo({ z: 30, rRoot: 2.85, rTip: 3.2, bore: 1.003, width: 2.4, skip: (i) => i % 10 === 0 }), 'synchronkoerper');
  const struts = [];
  for (let k = 0; k < 3; k++) {
    const alpha = (k * 10 + 0.5) * P_SYNC;
    const st = addMesh(hub.r, boxGeo(2.2, 0.26, 0.34), 'druckstueck');
    const rr = 2.98;
    st.userData.base = new THREE.Vector3(0, rr * Math.sin(alpha), -rr * Math.cos(alpha));
    st.position.copy(st.userData.base);
    st.rotation.x = alpha - Math.PI / 2;
    struts.push(st);
  }

  // Schiebemuffe (Innenverzahnung, Schaltnut)
  const slv = carrier();
  const sp = { z: 30, rRoot: 3.25, rTip: 2.9, phase: P_SYNC / 2 };
  addMesh(slv.r, internalGeo({ ...sp, outer: 3.46, width: 2.6 }), 'schiebemuffe');
  addMesh(slv.r, latheGeo([[3.462, -1.3, 0], [3.9, -1.3], [3.9, -0.4], [3.5, -0.4], [3.5, 0.4], [3.9, 0.4], [3.9, 1.3], [3.462, 1.3, 0]], 0.07), 'schiebemuffe');

  // Schaltgabel + Schaltstange (dreht nicht)
  const fork = carrier();
  const arc = (r, a0, a1) => Array.from({ length: 49 }, (_, i) => { const a = Math.PI * (a0 + ((a1 - a0) * i) / 48); return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)); });
  addMesh(fork.c, extrudeAxial(new THREE.Shape(roundPoly([...arc(4.5, 0.08, 0.92), ...arc(3.55, 0.92, 0.08)], 0.12)), 0.72), 'schaltgabel');
  addMesh(fork.c, boxGeo(0.7, 3.4, 0.9).translate(0, 6.0, 0), 'schaltgabel');
  addMesh(fork.c, shaftGeo(0.45, -5, 5, 24).translate(0, 7.9, 0), 'schaltgabel');

  // ---------- Beschriftungen ----------
  const anchors = {
    antriebswelle: [inp, [-11.8, 1.1, 0.6]], antriebsrad: [inp, [-7.4, 2.4, 2.6]],
    konstantrad: [cs, [-7.4, -3.4, 3.6]], vorgelegewelle: [cs, [0, 0.4, 0.8]],
    festrad1: [cs, [-3.5, -1.6, 2.6]], festrad2: [cs, [3.5, -2.6, 3.4]],
    losrad1: [g1, [-3.5, 3.0, 4.6]], losrad2: [g2, [3.5, 2.5, 3.4]],
    kupplungsverzahnung: [g1, [-2.4, -2.3, 2.3]], reibkonus: [g1, [-1.7, -1.1, 2.1]],
    synchronring: [r1, [-1.7, 2.1, 1.9]], synchronkoerper: [hub, [-0.6, -1.3, 2.4]],
    schiebemuffe: [slv, [1.0, -3.3, 2.2]], druckstueck: [hub, [0, 2.6, 1.6]],
    schaltgabel: [fork, [0, 7.0, 0.6]], hauptwelle: [sh, [7.4, 1.0, 0.4]],
  };
  const labelLayer = document.createElement('div'); labelLayer.className = 'labels'; container.appendChild(labelLayer);
  const labels = {};
  for (const p of PARTS) {
    const el = document.createElement('div'); el.className = 'lbl'; el.textContent = p.name; labelLayer.appendChild(el);
    labels[p.id] = el;
  }
  let labelMode = opts.labels || 'off';
  let numbers = {};
  function setLabels(mode, nums) {
    labelMode = mode; if (nums) numbers = nums;
    for (const p of PARTS) {
      labels[p.id].textContent = mode === 'numbers' ? String(numbers[p.id] ?? '?') : p.name;
      labels[p.id].classList.toggle('num', mode === 'numbers');
    }
    labelLayer.style.display = mode === 'off' ? 'none' : '';
  }
  setLabels(labelMode);

  // ---------- Hover / Hervorhebung ----------
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; container.appendChild(tip);
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let hover = null, flowGear = 0, highlight = null;
  const allowHover = opts.hover !== false;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!allowHover) return;
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.visible && cutPlane.distanceToPoint(h.point) >= 0);
    hover = hit ? hit.object : null;
    if (hover) {
      const p = PART[hover.userData.part];
      tip.innerHTML = `<b>${p.name}</b><span>${p.desc}</span>`;
      tip.style.left = e.clientX - rect.left + 14 + 'px'; tip.style.top = e.clientY - rect.top + 14 + 'px';
      tip.hidden = false;
    } else tip.hidden = true;
  });
  renderer.domElement.addEventListener('pointerleave', () => { hover = null; tip.hidden = true; });

  const FLOW_EMI = new THREE.Color(0xff7a1a), HOVER_EMI = new THREE.Color(0x3a4a66), HL_EMI = new THREE.Color(0x1f9d55);
  function inFlow(m) {
    if (!flowGear || sim.engaged !== flowGear) return false;
    const { part, side } = m.userData;
    return FLOW[flowGear].includes(part) && (side === undefined || side === flowGear);
  }
  function refreshEmissive() {
    for (const m of meshes) {
      const e = m.material.emissive.setRGB(0, 0, 0);
      if (inFlow(m)) e.copy(FLOW_EMI).multiplyScalar(0.55);
      if (highlight && m.userData.part === highlight && (m.userData.side === undefined || m.userData.side === 1)) e.copy(HL_EMI).multiplyScalar(0.8);
      if (hover && hover.userData.part === m.userData.part && hover.userData.side === m.userData.side) e.add(HOVER_EMI);
    }
  }

  // ---------- Darstellung ----------
  let explode = 0;
  const ang = { in: 0, shaft: 0 };
  let ringOff = { 1: 0, 2: 0 };
  const ringShift = { 1: 0, 2: 0 };
  const VIS = ((2 * Math.PI) / 60) * 0.06;
  const wrap = (x, p) => x - p * Math.round(x / p);

  function updateVisuals(dt) {
    ang.in += sim.nIn * VIS * dt;
    ang.shaft += sim.nOut * VIS * dt;
    // Einspuren: Muffen-Dachschrägen verdrehen das (freie) Losrad, bis die Zähne fluchten
    const side = sim.activeSide;
    if (side && ['entsperr', 'einspuren', 'gang'].includes(sim.phase)) {
      const iT = RATIO[side];
      const m = wrap(ang.in / iT - ang.shaft, P_SYNC);
      ang.in -= m * iT * (sim.phase === 'gang' ? 1 : Math.min(1, dt * 12));
    }
    inp.r.rotation.x = ang.in;
    cs.r.rotation.x = (-ang.in * Z.an) / Z.k;
    g1.r.rotation.x = ang.in / I1;
    g2.r.rotation.x = ang.in / I2;
    for (const o of [sh, hub, slv]) o.r.rotation.x = ang.shaft;

    const a = Math.abs(sim.d), s = Math.sign(sim.d);
    for (const k of [1, 2]) {
      const active = (k === 1 ? s < 0 : s > 0) && sim.synchro;
      const lock = active && (sim.phase === 'vorsync' || sim.phase === 'sperr');
      const tgt = lock ? sim.deltaSign * P_SYNC * 0.42 : 0;
      ringOff[k] += (tgt - ringOff[k]) * Math.min(1, dt * 14);
      const rr = k === 1 ? r1 : r2;
      rr.r.rotation.x = ang.shaft + ringOff[k];
      const shift = active ? THREE.MathUtils.clamp((a - A_PRE) / RING_SHIFT, 0, 1) * RING_SHIFT : 0;
      ringShift[k] = shift;
      rr.c.position.x = (k === 1 ? -1 : 1) * (shift + 1.3 * explode);
      rr.c.visible = sim.synchro;
    }
    for (const st of struts) st.position.x = s * Math.min(a, A_PRE + RING_SHIFT);
    slv.c.position.x = sim.d;
    fork.c.position.set(sim.d, 3 * explode, 0);
    g1.c.position.x = -2.6 * explode; g2.c.position.x = 2.6 * explode;
    inp.c.position.x = -4.2 * explode;
    cs.c.position.y = -8 - 3.2 * explode;
    refreshEmissive();
  }

  const v = new THREE.Vector3();
  function updateLabels() {
    if (labelMode === 'off') return;
    const w = container.clientWidth, h = container.clientHeight;
    for (const p of PARTS) {
      const [car, off] = anchors[p.id];
      v.set(...off); car.c.localToWorld(v);
      const el = labels[p.id];
      // im Schnitt die Marke auf die Schnittfläche legen
      if (v.z > cutPlane.constant) v.z = cutPlane.constant;
      const hidden = p.id === 'synchronring' && !sim.synchro;
      v.project(camera);
      el.style.display = hidden || v.z > 1 ? 'none' : '';
      el.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container); resize();

  const clock = new THREE.Clock();
  const listeners = [];
  renderer.setAnimationLoop(() => {
    const dtReal = Math.min(clock.getDelta(), 0.05);
    const dt = dtReal * sim.timeScale;
    sim.step(dt);
    updateVisuals(dt);
    controls.update();
    renderer.render(scene, camera);
    updateLabels();
    for (const f of listeners) f(sim, dtReal);
  });

  return {
    sim, camera, controls, ang,
    onUpdate: (f) => listeners.push(f),
    setCut(on, z = 0) { cutPlane.constant = on ? z : 1000; },
    setExplode(e) { explode = e; },
    setView(name) {
      const V = { all: [[10, 9, 30], [-1.5, -3.2, 0]], sync: [[4, 4, 13], [0, 0.5, 0]], front: [[0, 0, 30], [-1.5, -3.5, 0]] };
      const [p, t] = V[name] || V.all; camera.position.set(...p); controls.target.set(...t); controls.update();
    },
    setLabels, setFlow(g) { flowGear = g; },
    setHighlight(id) { highlight = id; },
    relAngle(side) { return wrap(ang.in / RATIO[side] - ang.shaft, P_SYNC); },
    ringOffset: (side) => ringOff[side],
    ringShift: (side) => ringShift[side],
    P_SYNC, A: { A_PRE, A_BLOCK, A_THRU, A_FULL },
  };
}

return { createGearbox, Sim, PARTS, PART, FLOW, PHASES, RATIO, Z, I_K, I1, I2 };
};
