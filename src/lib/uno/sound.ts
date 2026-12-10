// Tiny WebAudio synth — no audio files, no external services.
let ctx: AudioContext | null = null;
const KEY = "unopro.muted";

export function isMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setMuted(m: boolean) {
  try {
    localStorage.setItem(KEY, m ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.08) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ctx.currentTime + start);
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}

export type Sfx = "play" | "draw" | "turn" | "uno" | "win" | "error" | "join" | "reverse" | "skip" | "draw2" | "draw4" | "draw5" | "wild" | "cut" | "penalty" | "catch" | "bomb" | "negation" | "machinegun" | "powerless" | "shield_armed" | "shield_defense" | "sword_strike" | "roach_scuttle" | "roach_scare" | "thunder";

// Unlock on a real gesture without playing a sound, including for remote turns.
export function primeSound(){
  if(typeof window==="undefined"||isMuted())return;
  try{
    if(!ctx)ctx=new (window.AudioContext||(window as unknown as {webkitAudioContext:typeof AudioContext}).webkitAudioContext)();
    if(ctx.state==="suspended")void ctx.resume().catch(()=>{});
  }catch{/* Audio is optional. */}
}
/* Thunder, after Farnell's model (Designing Sound): a bright noise crack with
   a few crackles, a mid "crash", a low rolling rumble with uneven swells, a
   sub-bass boom with a falling pitch and a short band-passed echo tail. */
let noiseBuffer: AudioBuffer | null = null;
function thunder(delay = 0) {
  if (!ctx || ctx.state !== "running" || isMuted()) return;
  const c = ctx, t0 = c.currentTime + delay;
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, Math.floor(c.sampleRate * 3), c.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const out = c.createDynamicsCompressor();
  out.threshold.value = -14; out.knee.value = 8; out.ratio.value = 6; out.attack.value = .002; out.release.value = .25;
  const master = c.createGain(); master.gain.value = .9;
  out.connect(master).connect(c.destination);
  // free every short-lived node, even during a chain of counter-attacks
  window.setTimeout(() => { out.disconnect(); master.disconnect(); }, (delay + 3.2) * 1000);
  const noise = (start: number, dur: number, offset = Math.random()) => {
    const src = c.createBufferSource(); src.buffer = noiseBuffer;
    src.start(t0 + start, offset * 1.5, dur + .05); return src;
  };
  const env = (node: AudioNode, points: Array<[number, number]>, start = 0) => {
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.setValueAtTime(0.0001, t0 + start);
    for (const [at, v] of points) g.gain.exponentialRampToValueAtTime(Math.max(.0001, v), t0 + at);
    node.connect(g); return g;
  };
  const filter = (type: BiquadFilterType, freq: number, q = .7) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  // 1. crack: the N-wave of the return stroke, plus crackles of the channel
  for (const [at, level, len] of [[0, .9, .22], [.035, .45, .06], [.075, .55, .07], [.12, .3, .05]] as const) {
    const hp = filter("highpass", 900), bp = filter("bandpass", 2600 + Math.random() * 1400, .6);
    noise(at, len).connect(hp).connect(bp);
    env(bp, [[at + .003, level], [at + len, .0001]], at).connect(out);
  }
  // 2. crash: mid-band body
  const crashLp = filter("lowpass", 1400); noise(0, 1).connect(crashLp);
  env(crashLp, [[.01, .55], [.18, .3], [.9, .0001]]).connect(out);
  // 3. rumble: low noise with irregular swells rolling away
  const r1 = filter("lowpass", 190, .9), r2 = filter("lowpass", 140, .9), rh = filter("highpass", 28);
  noise(.02, 2.6).connect(r1).connect(r2).connect(rh);
  const swell: Array<[number, number]> = [[.06, 1.6]];
  for (let at = .25; at < 2.3; at += .16 + Math.random() * .22) swell.push([at, (1.5 - at * .6) * (.45 + Math.random() * .55)]);
  swell.push([2.6, .0001]);
  env(rh, swell).connect(out);
  // 4. boom: sub-bass thump with a falling pitch
  const boom = c.createOscillator(); boom.type = "sine";
  boom.frequency.setValueAtTime(72, t0); boom.frequency.exponentialRampToValueAtTime(30, t0 + .7);
  env(boom, [[.012, .95], [.25, .45], [1.1, .0001]]).connect(out);
  boom.start(t0); boom.stop(t0 + 1.2);
  // 5. afterimage: band-passed echo of the crack
  const delayNode = c.createDelay(1); delayNode.delayTime.value = .19;
  const fb = c.createGain(); fb.gain.value = .32;
  const echoBp = filter("bandpass", 420, 2.5);
  delayNode.connect(echoBp).connect(fb).connect(delayNode);
  const echoIn = filter("lowpass", 2200); noise(0, .3).connect(echoIn);
  env(echoIn, [[.004, .5], [.3, .0001]]).connect(delayNode);
  env(echoBp, [[.2, .9], [1.6, .0001]], .18).connect(out);
}

export function sfx(kind: Sfx) {
  if (typeof window === "undefined" || isMuted()) return;
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    return;
  }
  if(kind==="thunder"){
    if(ctx.state==="running")thunder();
    else {const started=performance.now();void ctx.resume().then(()=>{if(performance.now()-started<500)thunder();}).catch(()=>{});}
    return;
  }
  switch (kind) {
    case "roach_scuttle":
      // Short scratchy crawl: audible on every screen without overpowering play.
      tone(230,0,.10,"sawtooth",.025);
      tone(340,.12,.07,"triangle",.026);
      tone(190,.23,.10,"sawtooth",.027);
      tone(470,.34,.08,"square",.016);
      break;
    case "roach_scare":
      // Original, non-musical impact stinger; only the receiving player hears it.
      tone(120,0,.34,"sawtooth",.095);
      tone(790,0,.13,"square",.068);
      tone(1330,.045,.18,"sawtooth",.058);
      tone(90,.21,.38,"triangle",.085);
      tone(680,.3,.16,"square",.045);
      break;

    case "reverse":
      tone(310,0,.16,"sawtooth",.042);
      tone(430,.11,.16,"triangle",.065);
      tone(610,.23,.18,"triangle",.058);
      tone(840,.32,.21,"sine",.055);
      break;
    case "skip":
      tone(820,0,.09,"square",.05);
      tone(220,.1,.25,"sawtooth",.08);
      break;
    case "draw2":
      tone(480,0,.16,"triangle",.09);
      tone(360,.13,.22,"triangle",.07);
      tone(250,.27,.18,"sine",.07);
      break;
    case "draw4":
      [570,460,350,220].forEach((f,i)=>tone(f,i*.1,.21,"sawtooth",.045));
      break;
    case "draw5":
      [730,570,420,300,180].forEach((f,i)=>tone(f,i*.085,.19,i%2?"triangle":"sawtooth",.06));
      break;
    case "wild":
      [520,660,800,960].forEach((f,i)=>tone(f,i*.08,.22,"sine",.07));
      break;
    case "cut":
      tone(940,0,.08,"square",.055);
      tone(640,.08,.11,"triangle",.09);
      tone(1180,.18,.19,"sine",.075);
      break;
    case "catch":
      tone(730,0,.08,"square",.06);
      tone(480,.09,.15,"triangle",.06);
      tone(980,.22,.16,"sine",.06);
      break;
    case "sword_strike":
      tone(700,0,.13,"sawtooth",.09);tone(1120,.13,.2,"triangle",.07);tone(180,.28,.33,"sawtooth",.07);break;
    case "shield_armed":
      [480,640,840].forEach((f,i)=>tone(f,i*.09,.24,"sine",.055));break;
    case "shield_defense":
      tone(170,0,.20,"triangle",.075);
      [880,1060,1300].forEach((f,i)=>tone(f,.12+i*.08,.24,"sine",.075));break;
    case "negation":
      [780,510,960].forEach((f,i)=>tone(f,i*.08,.23,"triangle",.065));break;
    case "machinegun":
      [450,530,480,610].forEach((f,i)=>tone(f,i*.07,.14,"square",.04));break;
    case "powerless":
      [640,390,230].forEach((f,i)=>tone(f,i*.14,.24,"triangle",.06));break;
    case "bomb":
      tone(190,0,.23,"sawtooth",.095);
      tone(85,.09,.45,"sawtooth",.075);
      [700,560,430].forEach((f,i)=>tone(f,.23+i*.085,.22,"triangle",.04));
      break;
    case "penalty":
      [460,340,270,190].forEach((f,i)=>tone(f,i*.09,.19,"triangle",.065));
      break;
    case "play":
      tone(520, 0, 0.09, "triangle", 0.09);
      tone(780, 0.05, 0.1, "triangle", 0.06);
      break;
    case "draw":
      tone(300, 0, 0.12, "sine", 0.07);
      tone(240, 0.06, 0.12, "sine", 0.05);
      break;
    case "turn":
      tone(660, 0, 0.12, "sine", 0.08);
      tone(990, 0.1, 0.18, "sine", 0.07);
      break;
    case "uno":
      tone(660,0,.1,"square",.06);
      tone(880,.08,.12,"square",.065);
      tone(1175,.2,.18,"triangle",.09);
      tone(1568,.32,.24,"sine",.06);
      break;
    case "win":
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.3, "triangle", 0.08));
      break;
    case "join":
      tone(740, 0, 0.1, "sine", 0.05);
      break;
    case "error":
      tone(180, 0, 0.18, "sawtooth", 0.04);
      break;
  }
}
/** The user's recorded UNO voice clip is stored locally in the game assets.
 * Only a confirmed server-side UNO shout triggers it on every connected screen. */
export function playUnoVoice(){
  if(typeof window==="undefined"||isMuted())return;
  try{
    const audio=new Audio("/sounds/uno-call.ogg");
    audio.volume=.9;
    void audio.play().catch(()=>sfx("uno")); // Mobile autoplay restrictions fallback.
  }catch{sfx("uno");}
}
