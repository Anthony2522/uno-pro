/* Cursed-card VFX engine.
 *
 * The aura is an implicit (metaball) field sampled on a small grid and colour
 * graded through a lookup table, then upscaled by the browser. Using one field
 * for the halo around the card AND for the bubbles is what makes the bubbles
 * swell out of the aura, stretch, pinch off and dissolve organically.
 *
 * Field units: the card is 1 wide and 1.5 tall, centred on the origin.
 * Field value 1 is the visible surface: below it is crimson haze, around it
 * the dark-red rim, above it the near-black core.
 *
 * Cards inside the scrolling hand are drawn into one fixed overlay (so the
 * aura and the rising bubbles are not clipped by the hand's scroll box);
 * every other card draws into its own canvas placed behind the printed face.
 */

const TAU = Math.PI * 2;
const CARD_W = 1, CARD_H = 1.5, HALF_W = .5, HALF_H = .75, CORNER = .095;
const BINS = 180;

export type Pad = { l: number; r: number; t: number; b: number };

type Bubble = {
  x: number; y: number; vx: number; vy: number;
  nx: number; ny: number;
  radius: number; strength: number; peak: number;
  age: number; swell: number; life: number;
  wobble: number; phase: number; drag: number; lift: number;
  split: boolean;
};
type Ember = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; streak: number };

/* ---------- colour grading ---------- */
const LUT_SIZE = 256, LUT_SCALE = 100; // index = field * 100
const lut = (() => {
  const stops: Array<[number, number, number, number, number]> = [
    // field, r, g, b, alpha
    [0.00, 40, 0, 12, 0],
    [0.16, 52, 2, 14, 0],
    [0.42, 88, 6, 26, .24],
    [0.70, 128, 12, 36, .5],
    [0.88, 172, 22, 46, .82],
    [0.97, 204, 38, 58, 1],
    [1.05, 150, 18, 40, 1],
    [1.18, 72, 6, 22, 1],
    [1.38, 22, 2, 10, 1],
    [2.56, 7, 0, 4, 1],
  ];
  const out = new Uint32Array(LUT_SIZE);
  const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  for (let i = 0; i < LUT_SIZE; i++) {
    const v = i / LUT_SCALE;
    let k = 0;
    while (k < stops.length - 2 && stops[k + 1]![0] < v) k++;
    const a = stops[k]!, b = stops[k + 1]!;
    const t = Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0])));
    const s = t * t * (3 - 2 * t);
    const r = a[1] + (b[1] - a[1]) * s, g = a[2] + (b[2] - a[2]) * s, bl = a[3] + (b[3] - a[3]) * s;
    const al = Math.round((a[4] + (b[4] - a[4]) * s) * 255);
    out[i] = little
      ? (al << 24) | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)
      : (Math.round(r) << 24) | (Math.round(g) << 16) | (Math.round(bl) << 8) | al;
  }
  return out;
})();

let emberSprite: HTMLCanvasElement | null = null;
function sprite() {
  if (emberSprite) return emberSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, "rgba(255,190,170,1)");
  grd.addColorStop(.18, "rgba(255,70,80,.95)");
  grd.addColorStop(.5, "rgba(160,14,40,.45)");
  grd.addColorStop(1, "rgba(90,0,20,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  return (emberSprite = c);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* Signed distance to the card's rounded rectangle (negative inside). */
function cardDistance(px: number, py: number) {
  const qx = Math.abs(px) - (HALF_W - CORNER), qy = Math.abs(py) - (HALF_H - CORNER);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - CORNER;
}

export type FieldOptions = { cells: number; pad: Pad; emitRate?: number; maxBubbles?: number };

/* Halo shaping, all in card units. Burst/ignite programs animate these. */
export type HaloState = {
  thickness: number;  // solid band outside the card edge
  haze: number;       // crimson falloff beyond the band
  noise: number;      // amplitude of the slow, breathing wobble
  tongues: number;    // extra height of the flame-like tongues on top
  spikes: number;     // high-frequency tendrils (used by the release burst)
};

export class CurseField {
  readonly canvas: HTMLCanvasElement;
  readonly gw: number; readonly gh: number;
  readonly pad: Pad;
  readonly cells: number;
  private ctx: CanvasRenderingContext2D;
  private img: ImageData; private pixels: Uint32Array;
  private field: Float32Array;
  private sd: Float32Array; private bin: Uint8Array; private frac: Float32Array; private up: Float32Array;
  private table = new Float32Array(BINS);
  private tongue = new Float32Array(BINS);
  private phases = Array.from({ length: 8 }, () => Math.random() * TAU);
  bubbles: Bubble[] = [];
  embers: Ember[] = [];
  time = 0;
  halo: HaloState = { thickness: .045, haze: .17, noise: .016, tongues: .06, spikes: 0 };
  emitRate: number; emberRate = 2.6; maxBubbles: number;
  buoyancy = -.32;
  private emitDebt = 0; private emberDebt = 0;

  constructor({ cells, pad, emitRate = 5.5, maxBubbles = 26 }: FieldOptions, canvas?: HTMLCanvasElement) {
    this.cells = cells; this.pad = pad; this.emitRate = emitRate; this.maxBubbles = maxBubbles;
    this.gw = Math.max(8, Math.round((CARD_W + pad.l + pad.r) * cells));
    this.gh = Math.max(8, Math.round((CARD_H + pad.t + pad.b) * cells));
    this.canvas = canvas ?? document.createElement("canvas");
    this.canvas.width = this.gw; this.canvas.height = this.gh;
    this.ctx = this.canvas.getContext("2d")!;
    this.img = this.ctx.createImageData(this.gw, this.gh);
    this.pixels = new Uint32Array(this.img.data.buffer);
    const n = this.gw * this.gh;
    this.field = new Float32Array(n); this.sd = new Float32Array(n); this.bin = new Uint8Array(n); this.frac = new Float32Array(n); this.up = new Float32Array(n);
    for (let j = 0; j < this.gh; j++) for (let i = 0; i < this.gw; i++) {
      const [x, y] = this.toUnits(i + .5, j + .5), k = j * this.gw + i;
      this.sd[k] = cardDistance(x, y);
      const pos = ((Math.atan2(y, x * 1.5) + Math.PI) / TAU) * BINS;
      this.bin[k] = Math.floor(pos) % BINS; this.frac[k] = pos - Math.floor(pos);
      this.up[k] = smooth(.42, .78, -y);
    }
  }
  toUnits(gx: number, gy: number): [number, number] {
    return [gx / this.cells - this.pad.l - HALF_W, gy / this.cells - this.pad.t - HALF_H];
  }

  /* A point on the card outline, biased towards the top: dark energy rises. */
  private edgePoint(spread = 1): { x: number; y: number; nx: number; ny: number } {
    for (let tries = 0; tries < 12; tries++) {
      const u = Math.random() * 5;
      let x: number, y: number, nx: number, ny: number, w: number;
      if (u < 1) { x = -HALF_W + u; y = -HALF_H; nx = 0; ny = -1; w = 1; }
      else if (u < 2.5) { x = HALF_W; y = -HALF_H + (u - 1); nx = 1; ny = 0; w = .28 + .72 * (1 - (y + HALF_H) / CARD_H); }
      else if (u < 3.5) { x = HALF_W - (u - 2.5); y = HALF_H; nx = 0; ny = 1; w = .12; }
      else { x = -HALF_W; y = HALF_H - (u - 3.5); nx = -1; ny = 0; w = .28 + .72 * (1 - (y + HALF_H) / CARD_H); }
      if (Math.abs(x) > HALF_W - CORNER && Math.abs(y) > HALF_H - CORNER) {
        // round the corner: push to the arc and use its normal
        const cx = Math.sign(x) * (HALF_W - CORNER), cy = Math.sign(y) * (HALF_H - CORNER);
        const a = Math.atan2(y - cy, x - cx);
        x = cx + Math.cos(a) * CORNER; y = cy + Math.sin(a) * CORNER; nx = Math.cos(a); ny = Math.sin(a);
      }
      if (spread >= 1 || Math.random() < w) {
        // tilt side normals upwards so the energy climbs
        const tilt = ny === 0 ? -.35 - Math.random() * .4 : 0;
        const len = Math.hypot(nx, ny + tilt);
        return { x, y, nx: nx / len, ny: (ny + tilt) / len };
      }
    }
    return { x: rand(-.3, .3), y: -HALF_H, nx: 0, ny: -1 };
  }

  /* A bubble that swells on the aura surface, pinches off and dissolves. */
  spawnBubble(opts: Partial<{ speed: number; swell: number; radius: number; strength: number; life: number; drag: number; uniform: boolean }> = {}) {
    if (this.bubbles.length >= this.maxBubbles) return;
    const e = this.edgePoint(opts.uniform ? 1 : 0);
    const radius = opts.radius ?? rand(.1, .2);
    const off = this.halo.thickness * .5;
    const speed = opts.speed ?? 0;
    this.bubbles.push({
      x: e.x + e.nx * off, y: e.y + e.ny * off,
      vx: e.nx * speed + rand(-.03, .03), vy: e.ny * speed,
      nx: e.nx, ny: e.ny, radius, strength: 0, peak: opts.strength ?? rand(2.1, 2.9),
      age: 0, swell: opts.swell ?? rand(.45, .85), life: opts.life ?? rand(1.1, 2.1),
      wobble: rand(1.5, 3.2), phase: rand(0, TAU), drag: opts.drag ?? 1.4, lift: rand(.7, 1.25),
      split: radius < .12,
    });
  }
  spawnEmber(speed = 0, life = rand(.8, 1.5), streak = 0) {
    const e = this.edgePoint(speed ? 1 : 0);
    this.embers.push({
      x: e.x + e.nx * this.halo.thickness, y: e.y + e.ny * this.halo.thickness,
      vx: e.nx * (speed || .08) + rand(-.05, .05), vy: e.ny * (speed || .08) - (speed ? 0 : rand(.25, .45)),
      age: 0, life, size: rand(.035, .07), streak,
    });
  }

  step(dt: number) {
    this.time += dt;
    this.emitDebt += dt * this.emitRate;
    while (this.emitDebt >= 1) { this.emitDebt--; this.spawnBubble(); }
    this.emberDebt += dt * this.emberRate;
    while (this.emberDebt >= 1) { this.emberDebt--; this.spawnEmber(); }

    const next: Bubble[] = [];
    for (const b of this.bubbles) {
      b.age += dt;
      if (b.age < b.swell) {
        // still attached: grows out of the rim, drifting slowly outwards
        const k = b.age / b.swell, ease = 1 - (1 - k) * (1 - k);
        b.strength = b.peak * ease;
        b.x += (b.nx * .05 + b.vx) * dt; b.y += (b.ny * .05 + b.vy) * dt;
        b.vx *= Math.exp(-b.drag * dt); b.vy *= Math.exp(-b.drag * dt);
        if (b.age + dt >= b.swell) { b.vx += b.nx * rand(.12, .22); b.vy += b.ny * rand(.1, .2) - .06; }
      } else {
        const free = b.age - b.swell, k = free / b.life;
        if (k >= 1) continue;
        b.vy += this.buoyancy * b.lift * dt;
        b.vx *= Math.exp(-b.drag * dt); b.vy *= Math.exp(-b.drag * .55 * dt);
        b.x += (b.vx + Math.sin(this.time * b.wobble + b.phase) * .045) * dt;
        b.y += b.vy * dt;
        // fades below the surface threshold while its haze spreads: it dissolves
        b.strength = b.peak * Math.pow(1 - k, 1.35);
        b.radius *= 1 + .16 * dt;
        if (!b.split && k > .18 && Math.random() < dt * 2.2) {
          b.split = true;
          const px = -b.vy, py = b.vx, l = Math.hypot(px, py) || 1, s = rand(.07, .12);
          for (const side of [-1, 1]) next.push({
            ...b, radius: b.radius * .76, peak: b.peak * .92, strength: b.strength * .92,
            vx: b.vx + side * px / l * s, vy: b.vy + side * py / l * s, phase: b.phase + side, split: true,
          });
          continue;
        }
      }
      next.push(b);
    }
    this.bubbles = next;
    this.embers = this.embers.filter(e => {
      e.age += dt;
      if (e.age >= e.life) return false;
      e.vy += (e.streak ? .2 : -.18) * dt;
      const drag = e.streak ? 3.2 : .6;
      e.vx *= Math.exp(-drag * dt); e.vy *= Math.exp(-drag * dt);
      e.x += (e.vx + (e.streak ? 0 : Math.sin(this.time * 3 + e.life * 9) * .03)) * dt; e.y += e.vy * dt;
      return true;
    });
  }

  render(intensity = 1) {
    const { gw, gh, cells, field, sd, bin, frac, up, table, tongue: tongues, halo, phases } = this;
    const t = this.time;
    // per-angle halo thickness: slow breathing + flame tongues on top + optional spikes
    for (let i = 0; i < BINS; i++) {
      const a = i / BINS * TAU;
      const slow = Math.sin(a * 3 + t * .9 + phases[0]!) * .55 + Math.sin(a * 5 - t * 1.3 + phases[1]!) * .3 + Math.sin(a * 2 + t * .5 + phases[2]!) * .15;
      const tongue = .5 + .5 * Math.sin(a * 9 + t * 2.6 + phases[3]!) * Math.sin(a * 4 - t * 1.7 + phases[4]!);
      const spike = Math.pow(Math.max(0, Math.sin(a * 11 + phases[5]! + t * 1.1) * Math.sin(a * 7 - phases[6]! - t * .8)), .7);
      table[i] = halo.thickness + halo.noise * slow + halo.spikes * spike;
      tongues[i] = tongue;
    }
    const flicker = .82 + .18 * Math.sin(t * 7.3 + phases[7]!) * Math.sin(t * 3.1);
    const haze = Math.max(.02, halo.haze);
    const n = gw * gh;
    for (let k = 0; k < n; k++) {
      const s = sd[k]!;
      const b = bin[k]!, c = b + 1 === BINS ? 0 : b + 1, f = frac[k]!;
      const th = table[b]! + (table[c]! - table[b]!) * f + up[k]! * halo.tongues * (tongues[b]! + (tongues[c]! - tongues[b]!) * f) * flicker;
      const v = (th + haze - s) / haze;
      field[k] = v > 0 ? (v > 2.55 ? 2.55 : v) : 0;
    }
    // splat each bubble with a compact-support falloff: s * (1 - d²/R²)²
    for (const bb of this.bubbles) {
      if (bb.strength <= .02) continue;
      const R = bb.radius * cells, R2 = R * R;
      const cx = (bb.x + HALF_W + this.pad.l) * cells, cy = (bb.y + HALF_H + this.pad.t) * cells;
      const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(gw - 1, Math.ceil(cx + R));
      const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(gh - 1, Math.ceil(cy + R));
      for (let y = y0; y <= y1; y++) {
        const dy = y + .5 - cy, row = y * gw;
        for (let x = x0; x <= x1; x++) {
          const dx = x + .5 - cx, d2 = dx * dx + dy * dy;
          if (d2 >= R2) continue;
          const f = 1 - d2 / R2;
          field[row + x]! += bb.strength * f * f;
        }
      }
    }
    const px = this.pixels, scale = LUT_SCALE * Math.max(0, intensity);
    for (let k = 0; k < n; k++) {
      const i = (field[k]! * scale) | 0;
      px[k] = lut[i > 255 ? 255 : i]!;
    }
    this.ctx.putImageData(this.img, 0, 0);
    if (!this.embers.length || intensity <= 0) return;
    const spr = sprite(), g = this.ctx;
    g.save(); g.globalCompositeOperation = "lighter";
    for (const e of this.embers) {
      const k = e.age / e.life, a = Math.sin(Math.PI * Math.min(1, k * 1.4)) * (.75 + .25 * Math.sin(t * 23 + e.life * 40)) * intensity;
      const x = (e.x + HALF_W + this.pad.l) * cells, y = (e.y + HALF_H + this.pad.t) * cells, s = e.size * cells * (e.streak ? 1.2 : 2.4);
      g.globalAlpha = Math.max(0, Math.min(1, a));
      if (e.streak) {
        g.strokeStyle = "rgba(255,90,100,1)"; g.lineWidth = Math.max(.6, s * .45); g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - e.vx * cells * .06, y - e.vy * cells * .06); g.stroke();
      }
      g.drawImage(spr, x - s / 2, y - s / 2, s, s);
    }
    g.restore();
  }
}

/* ---------- scheduling ---------- */

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Client = { tick(dt: number, now: number): boolean | void; overlay?(ctx: CanvasRenderingContext2D): void; punch?(ctx: CanvasRenderingContext2D): void };
const clients = new Set<Client>();
let raf = 0, last = 0;
let overlay: HTMLCanvasElement | null = null, overlayCtx: CanvasRenderingContext2D | null = null;

function ensureOverlay() {
  if (overlay) return;
  overlay = document.createElement("canvas");
  overlay.className = "mercy-curse-overlay";
  overlay.setAttribute("aria-hidden", "true");
  document.body.appendChild(overlay);
  overlayCtx = overlay.getContext("2d");
}
function frame(now: number) {
  raf = 0;
  const dt = Math.min(.05, last ? (now - last) / 1000 : 1 / 60);
  last = now;
  for (const c of [...clients]) if (c.tick(dt, now) === false) clients.delete(c);
  const needsOverlay = [...clients].some(c => c.overlay);
  if (needsOverlay) {
    ensureOverlay();
    // Size the backing store from the overlay's real box, not innerWidth/100vh:
    // on mobile 100vh is taller than the visible viewport (address bar), which
    // stretched the overlay and drew the aura below the card.
    const box = overlay!.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.width * dpr)), h = Math.max(1, Math.round(box.height * dpr));
    if (overlay!.width !== w || overlay!.height !== h) { overlay!.width = w; overlay!.height = h; }
    const g = overlayCtx!;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    // clients draw in viewport CSS pixels (the same space as getBoundingClientRect)
    g.setTransform(w / box.width, 0, 0, h / box.height, -box.left * w / box.width, -box.top * h / box.height);
    for (const c of clients) c.overlay?.(g);
    g.save(); g.globalCompositeOperation = "destination-out";
    for (const c of clients) c.punch?.(g);
    g.restore();
  } else if (overlay) { overlay.remove(); overlay = null; overlayCtx = null; }
  if (clients.size) raf = requestAnimationFrame(frame);
  else last = 0;
}
export function addClient(c: Client) {
  clients.add(c);
  if (!raf) raf = requestAnimationFrame(frame);
  return () => { clients.delete(c); if (!raf && clients.size) raf = requestAnimationFrame(frame); if (!clients.size && overlay && !raf) { overlay.remove(); overlay = null; overlayCtx = null; } };
}

/* ---------- the persistent aura of a cursed card ---------- */

/* When each cursed card was first seen this session: remounts (hand reorder,
   discard pile refresh, flights) continue the ignition instead of replaying it. */
const firstSeen = new Map<string, number>();
const IGNITE = 1.25;

const HAND_PAD: Pad = { l: .5, r: .5, t: .95, b: .32 };
const LOCAL_PAD: Pad = { l: .42, r: .42, t: .78, b: .3 };

function angleOf(el: Element, stop: Element | null) {
  let a = 0, s = 1;
  for (let node: Element | null = el; node && node !== stop; node = node.parentElement) {
    const tr = getComputedStyle(node).transform;
    if (!tr || tr === "none") continue;
    const m = tr.match(/matrix\(([^)]+)\)/);
    if (!m) continue;
    const [ma, mb] = m[1]!.split(",").map(Number) as [number, number];
    a += Math.atan2(mb, ma); s *= Math.hypot(ma, mb) || 1;
  }
  return { a, s };
}
function roundRect(g: CanvasRenderingContext2D, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(-w / 2 + r, -h / 2); g.arcTo(w / 2, -h / 2, w / 2, h / 2, r); g.arcTo(w / 2, h / 2, -w / 2, h / 2, r);
  g.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r); g.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r); g.closePath();
}

/* Starts the aura for a cursed card element. Returns a cleanup function. */
export function mountCurseAura(card: HTMLElement, localCanvas: HTMLCanvasElement, key: string) {
  const hand = card.closest<HTMLElement>(".uno-hand-scroll");
  const button = card.closest<HTMLElement>("button") ?? card;
  const reduced = reducedMotion();
  const portal = !!hand && !reduced;
  const width = card.offsetWidth || 80;
  const cells = Math.round(Math.min(64, Math.max(24, width * .8)));
  const field = new CurseField({ cells, pad: portal ? HAND_PAD : LOCAL_PAD, emitRate: width < 40 ? 3 : 5.5, maxBubbles: width < 40 ? 12 : 26 }, portal ? undefined : localCanvas);
  if (portal) localCanvas.style.display = "none";
  else Object.assign(localCanvas.style, {
    left: -LOCAL_PAD.l * 100 + "%", right: -LOCAL_PAD.r * 100 + "%",
    top: -LOCAL_PAD.t / CARD_H * 100 + "%", bottom: -LOCAL_PAD.b / CARD_H * 100 + "%",
  });

  const now = performance.now();
  if (!firstSeen.has(key)) firstSeen.set(key, now);
  const born = firstSeen.get(key)!;
  let igniteAge = (now - born) / 1000;
  let ignitedBurst = igniteAge > .15;
  if (igniteAge < .2 && !reduced) {
    card.animate([
      { transform: "scale(1)", filter: "brightness(1)" },
      { transform: "scale(1.12) rotate(-3deg)", filter: "brightness(1.9) saturate(1.4)", offset: .18 },
      { transform: "scale(.96) rotate(2deg)", filter: "brightness(.7)", offset: .38 },
      { transform: "scale(1.03) rotate(-1deg)", offset: .6 },
      { transform: "scale(1)", filter: "brightness(1)" },
    ], { duration: 850, easing: "cubic-bezier(.2,.7,.3,1)" });
  }
  // fast-forward so a remounted card looks settled immediately
  if (!reduced) for (let i = 0; i < 40; i++) field.step(1 / 30);
  if (igniteAge < IGNITE) { field.bubbles = []; field.embers = []; }

  if (reduced) { field.halo.tongues = .04; field.render(1); return () => {}; }

  let visible = 1;
  const client: Client = {
    tick(dt) {
      if (!card.isConnected) return false;
      igniteAge += dt;
      const h = field.halo;
      let intensity = 1;
      if (igniteAge < IGNITE) {
        const k = igniteAge;
        intensity = smooth(0, .14, k);
        const bump = Math.exp(-Math.pow((k - .3) / .17, 2));
        h.thickness = .045 + .15 * bump - .04 * (1 - smooth(0, .2, k));
        h.noise = .018 + .05 * bump; h.spikes = .1 * bump; h.haze = .17 + .12 * bump;
        if (!ignitedBurst && k > .16) {
          ignitedBurst = true;
          for (let i = 0; i < 16; i++) field.spawnBubble({ uniform: true, speed: rand(.5, 1), swell: rand(.05, .18), life: rand(.7, 1.4), drag: 2.2, radius: rand(.09, .16) });
          for (let i = 0; i < 14; i++) field.spawnEmber(rand(.8, 1.6), rand(.4, .8), 1);
        }
      } else { h.thickness = .045; h.noise = .018; h.spikes = 0; h.haze = .17; }
      if (portal) {
        const scroller = hand!.getBoundingClientRect();
        const rect = card.getBoundingClientRect();
        const op = Number(getComputedStyle(hand!).opacity) * Number(getComputedStyle(button).opacity);
        const onScreen = rect.width > 0 && rect.right > scroller.left && rect.left < scroller.right && rect.bottom > 0 && rect.top < innerHeight;
        visible = onScreen ? op : 0;
        if (visible <= .01) { field.step(dt); return true; }
      } else {
        const rect = localCanvas.getBoundingClientRect();
        if (!rect.width || rect.bottom < 0 || rect.top > innerHeight) return true;
      }
      field.step(dt);
      field.render(intensity);
      return true;
    },
  };
  if (portal) {
    let geo = { cx: 0, cy: 0, w: 0, h: 0, a: 0 };
    client.overlay = g => {
      if (visible <= .01) return;
      const rect = card.getBoundingClientRect(), { a, s } = angleOf(card, hand);
      const w = card.offsetWidth * s, h = card.offsetHeight * s;
      geo = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, w, h, a };
      const scroller = hand!.getBoundingClientRect();
      const unit = geo.w; // px per card unit
      g.save();
      g.beginPath(); g.rect(scroller.left, -1e4, scroller.width, scroller.bottom + 1e4); g.clip();
      g.globalAlpha = visible;
      g.translate(geo.cx, geo.cy); g.rotate(a);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      g.drawImage(field.canvas, -(HALF_W + HAND_PAD.l) * unit, -(HALF_H + HAND_PAD.t) * unit, (CARD_W + HAND_PAD.l + HAND_PAD.r) * unit, (CARD_H + HAND_PAD.t + HAND_PAD.b) * unit);
      g.restore();
    };
    client.punch = g => {
      if (visible <= .01) return;
      g.save(); g.translate(geo.cx, geo.cy); g.rotate(geo.a);
      roundRect(g, geo.w - .5, geo.h - .5, geo.w * .09); g.fill();
      g.restore();
    };
  }
  return addClient(client);
}

/* ---------- the release when a cursed card is played ---------- */

export function mountCurseRelease(canvas: HTMLCanvasElement, cardWidth: number, onDone?: () => void) {
  if (reducedMotion()) { onDone?.(); return () => {}; }
  const pad: Pad = { l: 2.1, r: 2.1, t: 1.9, b: 1.7 };
  const cells = Math.round(Math.min(72, Math.max(30, cardWidth * .62)));
  const field = new CurseField({ cells, pad, emitRate: 0, maxBubbles: 90 }, canvas);
  field.emberRate = 0; field.buoyancy = -.22;
  field.halo = { thickness: .02, haze: .14, noise: .01, tongues: .03, spikes: 0 };
  const fx = document.createElement("canvas");
  fx.width = field.gw * 2; fx.height = field.gh * 2;
  const g = canvas.getContext("2d")!;
  const unit = cells; // grid px per card unit
  const ox = (pad.l + HALF_W) * unit, oy = (pad.t + HALF_H) * unit;
  let t = 0, erupted = false;
  const rings = [
    { at: .07, dur: .6, from: .55, to: 2.25, width: .1, color: "rgba(214,40,64,", glow: "#ff2448" },
    { at: .13, dur: .85, from: .45, to: 1.9, width: .26, color: "rgba(8,0,4,", glow: "#000" },
    { at: .2, dur: .55, from: .4, to: 1.5, width: .04, color: "rgba(255,150,150,", glow: "#ff5a6a" },
  ];
  const client: Client = {
    tick(dt) {
      if (!canvas.isConnected) return false;
      t += dt;
      const h = field.halo;
      // implode → erupt → recede
      const surge = smooth(.06, .2, t) * (1 - smooth(.3, 1.35, t));
      h.thickness = .02 + .36 * surge - .04 * (1 - smooth(0, .07, t));
      h.noise = .02 + .1 * surge;
      h.spikes = .16 * surge;
      h.haze = .14 + .5 * surge;
      h.tongues = .03 + .14 * surge;
      if (!erupted && t > .07) {
        erupted = true;
        for (let i = 0; i < 40; i++) {
          field.spawnBubble({ uniform: true, speed: rand(1.1, 2.8), swell: rand(.02, .1), radius: rand(.1, .26), strength: rand(2, 2.8), life: rand(.8, 1.6), drag: rand(2.8, 4.4) });
        }
        for (let i = 0; i < 46; i++) field.spawnEmber(rand(2.5, 5.5), rand(.45, .95), 1);
        for (let i = 0; i < 18; i++) field.spawnEmber(rand(.3, 1.2), rand(1, 1.8), 0);
      }
      if (t > .5 && t < 1.2 && Math.random() < dt * 14) field.spawnBubble({ speed: rand(.2, .5), swell: rand(.2, .4), radius: rand(.08, .15), life: rand(.9, 1.6) });
      field.step(dt);
      const fade = 1 - smooth(1.45, 2, t);
      field.render(fade);
      // shockwaves and the dark flash, drawn over the field
      g.save();
      g.globalCompositeOperation = "source-over";
      const flash = Math.exp(-Math.pow((t - .16) / .12, 2));
      if (flash > .01) {
        const grd = g.createRadialGradient(ox, oy, unit * .3, ox, oy, unit * 2.2);
        grd.addColorStop(0, `rgba(10,0,5,${.75 * flash})`); grd.addColorStop(.55, `rgba(70,4,20,${.45 * flash})`); grd.addColorStop(1, "rgba(40,0,12,0)");
        g.fillStyle = grd; g.fillRect(0, 0, field.gw, field.gh);
      }
      for (const r of rings) {
        const k = (t - r.at) / r.dur;
        if (k <= 0 || k >= 1) continue;
        const e = 1 - Math.pow(1 - k, 3);
        const rad = (r.from + (r.to - r.from) * e) * unit;
        g.beginPath(); g.ellipse(ox, oy, rad, rad * 1.08, 0, 0, TAU);
        g.lineWidth = Math.max(.6, r.width * unit * (1 - k));
        g.strokeStyle = r.color + (1 - k) + ")";
        g.shadowColor = r.glow; g.shadowBlur = unit * .25;
        g.stroke();
      }
      g.restore();
      if (t > 2.05) { onDone?.(); return false; }
      return true;
    },
  };
  return addClient(client);
}
