/* Full-screen yellow lightning for a No Mercy counter-attack.
 *
 * Bolts are built by recursive midpoint displacement (jagged but coherent
 * channels) with forked branches, then drawn additively in glow layers:
 * wide amber haze → yellow body → pale core → white filament. Like real
 * lightning, each bolt has a fast stepped leader, a blinding return stroke and
 * one or two re-strikes along a slightly shifted channel. The screen flashes
 * with every stroke, the pile takes the hit (burst, shockwave, sparks and
 * crackling arcs) and the table shakes. The whole thing lasts about a second.
 */

type P = [number, number];
type Channel = { pts: P[]; width: number; depth: number; at: number }; // at: 0..1 position along the parent where it forks

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function displace(a: P, b: P, rough: number, levels: number): P[] {
  let pts: P[] = [a, b];
  let amp = Math.hypot(b[0] - a[0], b[1] - a[1]) * rough;
  for (let l = 0; l < levels; l++) {
    const next: P[] = [pts[0]!];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]!, q = pts[i + 1]!;
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
      const off = (Math.random() - .5) * amp;
      next.push([(p[0] + q[0]) / 2 - dy / len * off, (p[1] + q[1]) / 2 + dx / len * off], q);
    }
    pts = next; amp *= .52;
  }
  return pts;
}

/* One strike: a main channel plus forks (and forks of forks). */
function buildBolt(from: P, to: P, scale: number): Channel[] {
  const main = displace(from, to, .2, 7);
  const out: Channel[] = [{ pts: main, width: 1, depth: 0, at: 0 }];
  const fork = (parent: P[], depth: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const at = rand(.12, .78), i = Math.floor(at * (parent.length - 1));
      const p = parent[i]!, q = parent[Math.min(parent.length - 1, i + 4)]!;
      const dir = Math.atan2(q[1] - p[1], q[0] - p[0]) + (Math.random() < .5 ? -1 : 1) * rand(.35, .8);
      const remaining = Math.hypot(to[0] - p[0], to[1] - p[1]);
      const len = Math.max(30 * scale, remaining * rand(.22, .48) / (depth + 1));
      const end: P = [p[0] + Math.cos(dir) * len, p[1] + Math.sin(dir) * len];
      const pts = displace(p, end, .26, 5);
      out.push({ pts, width: depth ? .3 : .52, depth: depth + 1, at });
      if (depth === 0 && Math.random() < .6) fork(pts, 1, 1);
    }
  };
  fork(main, 0, 3 + Math.floor(Math.random() * 3));
  return out;
}

/* Small arcs that crawl around the struck card. */
function crackle(cx: number, cy: number, r: number): P[][] {
  return Array.from({ length: 5 }, () => {
    const a = rand(0, Math.PI * 2), sweep = rand(.5, 1.3), r0 = r * rand(.75, 1.25), r1 = r * rand(.75, 1.5);
    return displace([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a + sweep) * r1, cy + Math.sin(a + sweep) * r1], .35, 4);
  });
}

type Strike = {
  from: P; delay: number; channels: Channel[];
  restrikes: number[]; // times (s, relative to the return stroke) of re-strikes
  moved?: number;      // last re-strike already applied to the channel
};

export type ThunderOptions = { target: { x: number; y: number; r: number }; power: number; shake?: HTMLElement | null; onDone?: () => void };

export function mountThunder(canvas: HTMLCanvasElement, { target, power, shake, onDone }: ThunderOptions) {
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const g = canvas.getContext("2d")!;
  const dpr = Math.min(1.6, window.devicePixelRatio || 1);
  let W = 0, H = 0;
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    W = box.width; H = box.height;
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
  };
  resize();
  const scale = Math.max(.6, Math.min(1.4, Math.min(W, H) / 700));
  const T: P = [target.x, target.y];

  // origins: spread along the top edge, plus side strikes for bigger counters
  // origins: spread along the top edge plus one strike from each side, so the
  // storm crosses the whole screen; bigger counters add more bolts
  const count = Math.min(7, 5 + Math.max(0, power - 4) / 3) | 0;
  const strikes: Strike[] = [];
  const tops = count - 2;
  for (let i = 0; i < count; i++) {
    let from: P;
    if (i < tops) from = [W * ((i + rand(.2, .8)) / tops), -20];
    else from = [i === tops ? -20 : W + 20, rand(.08, .4) * H];
    const delay = i === 0 ? 0 : rand(.015, .16);
    strikes.push({ from, delay, channels: buildBolt(from, [T[0] + rand(-8, 8), T[1] + rand(-8, 8)], scale), restrikes: Math.random() < .7 ? [rand(.1, .14), rand(.2, .26)] : [rand(.12, .18)] });
  }
  strikes.sort((a, b) => a.delay - b.delay);

  const LEADER = .055; // stepped leader racing down before the return stroke
  const sparks = Array.from({ length: Math.round(54 * scale) }, () => {
    const a = rand(0, Math.PI * 2), s = rand(260, 920) * scale;
    return { x: T[0], y: T[1], vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120 * scale, life: rand(.3, .7), w: rand(1, 2.6) };
  });
  let arcs = crackle(T[0], T[1], target.r * 1.1), arcClock = 0;

  if (shake && !reduced) shake.animate([
    { transform: "translate(0,0)" },
    { transform: `translate(${-9 * scale}px,${6 * scale}px) rotate(-.35deg)` },
    { transform: `translate(${8 * scale}px,${-7 * scale}px) rotate(.3deg)` },
    { transform: `translate(${-6 * scale}px,${-3 * scale}px)` },
    { transform: `translate(${4 * scale}px,${4 * scale}px)` },
    { transform: `translate(${-2 * scale}px,${1 * scale}px)` },
    { transform: "translate(0,0)" },
  ], { duration: 460, delay: LEADER * 1000, easing: "cubic-bezier(.3,.6,.4,1)" });

  // brightness of one strike at time t (seconds since the effect started)
  const strokeLight = (s: Strike, t: number) => {
    const k = t - s.delay - LEADER;
    if (k < 0) return 0;
    let v = Math.exp(-k / .045);
    for (const r of s.restrikes) if (k >= r) v = Math.max(v, .85 * Math.exp(-(k - r) / .04));
    // residual glow of the ionised channel
    return Math.max(v, .22 * Math.exp(-k / .22));
  };

  const drawChannel = (pts: P[], upto: number, layers: Array<[number, string, number]>, w: number, alpha: number) => {
    const n = Math.max(2, Math.floor(pts.length * upto));
    g.beginPath(); g.moveTo(pts[0]![0], pts[0]![1]);
    for (let i = 1; i < n; i++) g.lineTo(pts[i]![0], pts[i]![1]);
    for (const [width, color, a] of layers) {
      g.lineWidth = Math.max(.6, width * w * scale); g.strokeStyle = color; g.globalAlpha = clamp01(a * alpha); g.stroke();
    }
  };
  const BODY: Array<[number, string, number]> = [[30, "#ffb400", .07], [14, "#ffc81f", .16], [6.5, "#ffe04a", .5], [3, "#fff3a6", .9], [1.3, "#ffffff", 1]];
  const LEAD: Array<[number, string, number]> = [[8, "#ffcc33", .18], [2.2, "#fff0a0", .8]];

  let t = 0, last = 0, raf = 0, done = false;
  const frame = (now: number) => {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
    last = now; t += dt;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);

    // storm dim, so the yellow reads as light on every screen
    const dim = .42 * clamp01(t / .04) * (1 - clamp01((t - .45) / .5));
    if (dim > 0) {
      const v = g.createRadialGradient(T[0], T[1], 0, T[0], T[1], Math.hypot(W, H) * .75);
      v.addColorStop(0, `rgba(10,8,30,${dim * .35})`); v.addColorStop(1, `rgba(4,3,14,${dim})`);
      g.fillStyle = v; g.fillRect(0, 0, W, H);
    }

    // global flash: the brightest stroke at this instant
    let light = 0;
    for (const s of strikes) light = Math.max(light, strokeLight(s, t));
    if (!reduced && light > .02) {
      g.globalCompositeOperation = "lighter";
      g.fillStyle = `rgba(255,226,120,${.42 * light})`; g.fillRect(0, 0, W, H);
    }
    if (reduced) { // a soft single flash, no bolts
      g.globalCompositeOperation = "lighter";
      g.fillStyle = `rgba(255,226,120,${.25 * Math.exp(-t / .12)})`; g.fillRect(0, 0, W, H);
    } else {
      g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
      for (const s of strikes) {
        const k = t - s.delay;
        if (k < 0) continue;
        if (k < LEADER) {
          // the leader: a dim, thin channel racing to the target
          for (const c of s.channels) if (c.depth === 0 || c.at < k / LEADER) drawChannel(c.pts, clamp01(k / LEADER * (c.depth ? 1.4 : 1)), LEAD, c.width, .8);
          continue;
        }
        const L = strokeLight(s, t);
        if (L < .015) continue;
        // re-strikes take a slightly different path, as the channel wanders
        for (const r of s.restrikes) if (k - LEADER >= r && (s.moved ?? -1) < r) {
          s.moved = r;
          for (const c of s.channels) for (let i = 1; i < c.pts.length - 1; i++) { c.pts[i]![0] += rand(-3, 3) * scale; c.pts[i]![1] += rand(-3, 3) * scale; }
        }
        for (const c of s.channels) drawChannel(c.pts, 1, BODY, c.depth ? c.width : 1, L * (c.depth === 2 ? .7 : 1));
      }

      // the hit on the pile
      const hit = t - LEADER;
      if (hit > 0) {
        const burst = Math.exp(-hit / .16);
        const R = target.r * (1.4 + hit * 5);
        const glow = g.createRadialGradient(T[0], T[1], 0, T[0], T[1], R * 1.6);
        glow.addColorStop(0, `rgba(255,255,235,${.95 * burst})`); glow.addColorStop(.25, `rgba(255,220,80,${.6 * burst})`); glow.addColorStop(1, "rgba(255,160,0,0)");
        g.globalAlpha = 1; g.fillStyle = glow; g.fillRect(T[0] - R * 1.6, T[1] - R * 1.6, R * 3.2, R * 3.2);
        for (const [delay, speed, width, color] of [[0, 1, 5, "255,214,64"], [.06, .75, 2.5, "255,250,210"]] as const) {
          const k = (hit - delay) / .42;
          if (k <= 0 || k >= 1) continue;
          const e = 1 - Math.pow(1 - k, 3);
          g.beginPath(); g.ellipse(T[0], T[1], target.r * (1 + 5.5 * e * speed), target.r * (.8 + 4.4 * e * speed), 0, 0, Math.PI * 2);
          g.lineWidth = width * (1 - k) * scale + .5; g.strokeStyle = `rgba(${color},${(1 - k) * .9})`; g.stroke();
        }
        // crackling arcs on the card for a moment after impact
        arcClock += dt;
        if (arcClock > .045) { arcClock = 0; arcs = crackle(T[0], T[1], target.r * 1.1); }
        const crack = clamp01(1 - hit / .55);
        if (crack > 0) for (const a of arcs) drawChannel(a, 1, [[7, "#ffc61f", .2], [2.4, "#fff2a0", .85], [1, "#ffffff", 1]], .55, crack * (Math.random() < .25 ? .3 : 1));
        // sparks
        for (const p of sparks) {
          if (hit > p.life) continue;
          p.vx *= Math.exp(-2.6 * dt); p.vy = p.vy * Math.exp(-2.6 * dt) + 900 * scale * dt;
          const px = p.x, py = p.y;
          p.x += p.vx * dt; p.y += p.vy * dt;
          const a = 1 - hit / p.life;
          g.beginPath(); g.moveTo(px - p.vx * .018, py - p.vy * .018); g.lineTo(p.x, p.y);
          g.lineWidth = p.w * scale; g.strokeStyle = `rgba(255,${200 + Math.round(55 * a)},${Math.round(140 * a)},${a})`; g.globalAlpha = 1; g.stroke();
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    if (t < 1.05 && canvas.isConnected) raf = requestAnimationFrame(frame);
    else if (!done) { done = true; g.clearRect(0, 0, W, H); onDone?.(); }
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); };
}
