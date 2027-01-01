import {
  roles,
  events,
  effects,
  missions,
  items,
  tiles,
  paths,
  boards,
  decks,
  exits,
  locate,
  home,
  cityIndex,
  shortcuts,
  categories,
  loops,
  shortcutDestinations,
  exitTiles,
  normalizeSettings,
} from "./catalog.js";
export * from "./catalog.js";
const die = (sides = 6) => 1 + Math.floor(Math.random() * sides);
const pick = (a) => a[die(a.length) - 1];
function shuffle(a) {
  let b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    let j = die(i + 1) - 1;
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
const pawn = (g) => g.people[g.turn];
const alive = (p) => p.state === "alive";
const active = (p) => alive(p) || p.state === "zombie" || p.state === "butcher";
const has = (p, n) => p.gear.includes(n);
const skill = (p, r) => p.roles.includes(r);
const special = (p, r) => skill(p, r) && !p.used.includes(r);
const cell = (g, p) => home(g.settings.board, p.track, p.i);
const dist = (p, q) => (p.track === q.track ? Math.abs(p.i - q.i) : Infinity);
const log = (g, p, t) => {
  g.log.unshift({ day: g.day, name: p.name, text: t });
  g.log.length = Math.min(48, g.log.length);
};
const take = (p, n) => {
  const i = p.gear.indexOf(n);
  if (i >= 0) p.gear.splice(i, 1);
  p.hp = Math.min(maxLife(p), p.hp);
};
export const maxLife = (p) =>
  100 * p.members.length +
  p.gear.reduce(
    (n, k) =>
      n +
      ({
        "Super soro": 100,
        Armadura: 20,
        "Colete balístico": 20,
        "Carro blindado": 50,
      }[k] || 0),
    0,
  );
function draw(g, key) {
  if (!g.piles[key]?.length) g.piles[key] = shuffle(decks[key]);
  const a = g.piles[key].pop().split("/");
  return pick(a);
}
function mission(g, p, i) {
  if (!g.settings.missions || !alive(p) || p.done.includes(i)) return;
  p.done.push(i);
  p.pv++;
  log(g, p, missions[i][0] + " · +1 PV");
}
function heal(g, p, n) {
  const old = p.hp;
  p.hp = Math.min(maxLife(p), old + n);
  log(g, p, "Recuperou " + (p.hp - old) + " de vida.");
}
function medicine(g, p) {
  const v = draw(g, "heal"),
    n = v.replace("!", ""),
    amount = n === "max" ? maxLife(p) : Number(n);
  if (v.startsWith("!")) heal(g, p, amount);
  else {
    p.meds.push(amount);
    log(g, p, "Guardou uma cura de " + amount + ".");
  }
}
function immune(g, p) {
  if (!p.strong && !p.shield) return false;
  if (p.strong) p.strong = false;
  else p.shield = false;
  log(g, p, "Bloqueou o perigo.");
  return true;
}
function transform(g, p, kind) {
  Object.assign(p, {
    state: kind,
    meds: [],
    gear: [],
    pv: 0,
    food: 0,
    hp: kind === "butcher" ? 25 : 0,
    infection: 0,
    strong: false,
    shield: false,
    biteShield: false,
    wait: 0,
    fx: [],
  });
  log(
    g,
    p,
    kind === "dead"
      ? "Morreu. Retorna em cinco dias."
      : kind === "butcher"
        ? "Virou carniceiro."
        : "Virou zumbi.",
  );
}
function hurt(g, p, n, hunger = false) {
  if (!alive(p) || n <= 0) return;
  if (!hunger && immune(g, p)) return;
  if (!hunger && has(p, "Equipamento de segurança"))
    n = Math.max(0, n - die(4) - 2);
  p.hp = Math.max(0, p.hp - n);
  log(g, p, "Perdeu " + n + " de vida" + (hunger ? " por fome." : "."));
  if (p.hp <= 0) {
    if (has(p, "Desfibrilador")) {
      take(p, "Desfibrilador");
      p.hp = 50;
      log(g, p, "Desfibrilador ativado.");
      return;
    }
    transform(g, p, p.infection ? p.strain : "dead");
    p.wake = g.day + 5;
  } else if (p.hp < 8) mission(g, p, 0);
}
function bite(g, p) {
  if (!alive(p) || immune(g, p)) return;
  if (p.biteShield) {
    p.biteShield = false;
    log(g, p, "Curativo impediu a mordida.");
    return;
  }
  const bad = die() === 6;
  if (!p.infection || p.infection > (bad ? 3 : 5)) {
    p.strain = bad ? "butcher" : "zombie";
    p.infection = bad ? 3 : 5;
  }
  log(g, p, "Mordida! Transformação em " + p.infection + " dias.");
  hurt(g, p, bad ? 10 : 20);
}
function apply(g, p, key) {
  if (has(p, "Xarope") && ["Doente", "Machucado", "Lento"].includes(key))
    return;
  if (key === "Forte") p.strong = true;
  else if (!p.fx.includes(key)) p.fx.push(key);
  log(g, p, key + " · " + effects[key]);
}
function start(g, p) {
  g.moved = false;
  g.second = false;
  g.bonus = 0;
  g.reverse = false;
  g.slow = false;
  g.tasks = [];
  g.once = [];
  g.roll = null;
  if (!alive(p)) return;
  const fx = p.fx.splice(0);
  const e = g.weather?.name;
  if (e) {
    if (
      has(p, "Bola oito") ||
      has(
        p,
        {
          Chuva: "Guarda-chuva",
          Nevasca: "Casaco",
          Terremoto: "Futebol americano",
          Tornado: "Anjo da guarda",
          Tempestade: "Anjo da guarda",
        }[e],
      ) ||
      (e === "Chuva ácida" && p.gear.some((n) => items[n].category === 1))
    )
      mission(g, p, 5);
    else {
      const r = die();
      if (e === "Nevasca") g.bonus--;
      if (e === "Chuva" && r === 4) apply(g, p, "Doente");
      if (e === "Tempestade" && r === 6) {
        if (die() === 6) p.fast = true;
        else hurt(g, p, 40);
      }
      if (e === "Chuva ácida") hurt(g, p, 5);
      if (e === "Terremoto" && r === 2) hurt(g, p, +draw(g, "hit"));
      if (e === "Tornado" && r % 2) g.reverse = true;
    }
  }
  if (!alive(p)) return;
  if (p.infection && !--p.infection) {
    transform(g, p, p.strain);
    return;
  }
  if (p.outside && cell(g, p) !== "restaurant" && (!p.fast || g.day % 2)) {
    const cost = p.members.length,
      missing = Math.max(0, cost - p.food);
    p.food = Math.max(0, p.food - cost);
    if (missing)
      hurt(g, p, ((missing * 10) / cost) * (has(p, "Água") ? 0.5 : 1), true);
  }
  if (!alive(p)) return;
  if (has(p, "Gatorade")) p.hp = Math.min(maxLife(p), p.hp + 1);
  for (const f of fx) {
    if (!alive(p)) break;
    if (f === "Doente") hurt(g, p, 15);
    if (f === "Machucado") {
      hurt(g, p, 10);
      p.wait = 1;
    }
    if (f === "Bem-estar") {
      heal(g, p, 15);
      g.bonus++;
    }
    if (f === "Lento") g.slow = true;
    if (f === "Andarilho") g.bonus += 2;
  }
  if (p.wait) {
    g.moved = true;
    p.wait--;
    g.paused = true;
    log(g, p, "Pausa. Pode usar itens e encerrar a vez.");
  }
  if (p.repeat) {
    p.repeat = false;
    if (p.i >= 0) land(g, p);
  }
}
function finish(g) {
  if (g.people.some(alive) && g.ids.length - g.out.length > 1) return false;
  const ranked = g.people
    .filter((p) => !["left", "merged"].includes(p.state))
    .sort(
      (a, b) =>
        b.pv - a.pv || (a.order ?? 999) - (b.order ?? 999) || b.hp - a.hp,
    );
  g.phase = "finished";
  g.tasks = [];
  g.placement = ranked
    .flatMap((p) => p.members)
    .filter((id) => !g.out.includes(id));
  g.winners = ranked[0]?.members.filter((id) => !g.out.includes(id)) ?? [];
  g.winner = g.winners[0] ?? null;
  return true;
}
const prey = (g, q) =>
  alive(q) &&
  (g.settings.board === "quick" || (exits.includes(q.track) && q.i >= 7));
const eligible = (g, p) =>
  p.state !== "zombie" || g.people.some((q) => prey(g, q));
function next(g) {
  if (finish(g)) return;
  do {
    g.turn = (g.turn + 1) % g.people.length;
    if (!g.turn) {
      g.day++;

      for (const q of g.people)
        if (q.state === "dead" && q.wake <= g.day) transform(g, q, "zombie");
    }
    g.paused = false;

    if (active(pawn(g)) && eligible(g, pawn(g))) start(g, pawn(g));
    if (g.weather && g.turn === g.weather.until && !--g.weather.days)
      g.weather = null;
    if (finish(g)) return;
  } while (!active(pawn(g)) || !eligible(g, pawn(g)));
}
export function newGame(players, settings, now = Date.now()) {
  if (
    players.length < 2 ||
    players.length > 8 ||
    new Set(players.map((p) => p.id)).size !== players.length
  )
    throw Error("INVALID_PLAYERS");
  const order = shuffle(roles.map((_, i) => i));
  const people = players
    .map(({ id, name }, i) => {
      const r = order[i];
      return {
        id,
        name,
        members: [id],
        roles: [r],
        used: [],
        hp: 100,
        food: r === 4 ? 40 : 30,
        pv: 0,
        gear: r === 0 ? ["Curativo"] : r === 1 ? ["Pistola"] : [],
        strong: r === 2,
        meds: [],
        track: "main",
        i: r === 3 ? 4 : 0,
        state: "alive",
        fx: [],
        done: [],
        stolen: [],
        cuts: [],
        traps: [2, 2, 2],
        infection: 0,
      };
    })
    .sort((a, b) => a.roles[0] - b.roles[0]);
  const g = {
    id: now + "-" + Math.random().toString(36).slice(2),
    ids: people.map((p) => p.id),
    people,
    settings: normalizeSettings(settings),
    day: 1,
    turn: 0,
    seq: 0,
    phase: "playing",
    out: [],
    placement: [],
    log: [],
    traps: [],
    cleared: [],
    piles: {},
    escaped: 0,
    at: now + 1250,
  };
  for (const p of people)
    if (skill(p, 0)) p.meds.push(pick([5, 10, 20, 30, 40, 50]));
  start(g, pawn(g));
  return g;
}
function armor(p) {
  return p.gear.reduce((a, n) => a + items[n].guard, 0);
}
function strike(p, z, h) {
  let n =
    die() +
    (p.members.length === 2 ? die() : 0) +
    (skill(p, 2) ? 4 : 0) +
    (has(p, "Lança-chamas") ? die() : 0);
  for (const name of p.gear)
    n +=
      items[name].attack +
      ({
        Pistola: z ? 10 : 0,
        Espingarda: z ? 5 : 0,
        "3 oitão": h ? 5 : 0,
        Sniper: h ? 10 : 0,
        "Spray de pimenta": h ? 2 : 1,
      }[name] || 0);
  if (p.punch) {
    n += 6;
    p.punch = false;
  }
  if (p.grenade) {
    n += 10;
    p.grenade = false;
  }
  if (p.smoke) {
    p.smoke = false;
    n += strike(p, z, h);
  }
  return n;
}
const cover = (p) => ({
  bubble: has(p, "Bolha"),
  pet: (has(p, "Pitbull") ? 10 : 0) + (has(p, "Doguinho") ? 5 : 0),
});
function hit(g, p, n, c) {
  if (c.bubble) {
    log(g, p, "A bolha bloqueou o primeiro golpe.");
    c.bubble = false;
    return;
  }
  const damage = Math.max(0, n - armor(p)),
    pet = Math.min(damage, c.pet);
  c.pet -= pet;
  if (damage === pet) log(g, p, "Bloqueou o golpe.");
  hurt(g, p, damage - pet);
}
// Combat is persisted one decision at a time. Each participant controls their own
// strike, while an enemy card counters immediately after a non-lethal strike.
const controller = (g, p) => p.members[(g.day - 1) % p.members.length];
const participant = (g, id) =>
  g.people.find((q) => q.state !== "merged" && q.members.includes(id));
function duel(g, p, q) {
  g.once.push("duel" + q.id);
  pending(g, "fight", {
    rival: q.id,
    to: controller(g, p),
    offers: [],
    name: q.name,
    monster: p.state === "butcher",
  });
  log(g, p, "Desafiou " + q.name + " e ataca primeiro.");
}
function combatOptions(g, t, add) {
  const owner = pawn(g),
    a = t.to ? participant(g, t.to) : owner,
    rival = t.rival && participant(g, t.rival),
    b = rival && (a === owner ? rival : owner),
    group = t.boss ? g.people.filter((q) => alive(q) && !dist(a, q)) : [a];
  const stop = (msg) => {
    g.tasks.shift();
    log(g, a, msg);
    if (t.monster) next(g);
  };
  if (t.truce) {
    add(
      "Aceitar trégua",
      () => stop("Aceitou a trégua. O duelo terminou."),
      a.hp < 35 ? 8 : 4,
    );
    add(
      "Continuar o duelo",
      () => {
        t.to = t.truce;
        delete t.truce;
        log(g, a, "Recusou a trégua.");
      },
      3,
    );
    return;
  }
  function blow(from, to) {
    const n = from
      ? from.state === "butcher"
        ? die() + 10
        : strike(from, to.state === "butcher", true)
      : die() + t.attack;
    if (to.state === "butcher") {
      to.hp = Math.max(0, to.hp - n);
      log(g, to, "Recebeu " + n + " de dano.");
      if (to.hp === 0) to.state = "spent";
    } else {
      t.covers ??= {};
      const c = (t.covers[to.id] ??= cover(to));
      hit(g, to, n, c);
    }
    if (alive(to) || (to === owner && t.monster && to.state === "butcher"))
      return false;
    if (from?.state === "butcher") from.pv += 2;
    if (rival && from === rival && !t.monster) mission(g, from, 7);
    stop((from?.name ?? t.name) + " venceu a luta.");
    return true;
  }
  function attack() {
    t.started = true;
    if (b) {
      if (!blow(a, b)) t.to = controller(g, b);
      return;
    }
    const damage = group.reduce((n, q) => n + strike(q, t.z, !t.z || t.h), 0);
    t.hp = Math.max(0, t.hp - damage);
    log(g, a, "Causou " + damage + " de dano em " + t.name + ".");
    if (!t.hp) {
      if (t.boss) {
        g.cleared.push(locate(a));
        if (group.length === 1) mission(g, a, 6);
      }
      stop("Vitória contra " + t.name + ".");
    } else blow(null, a);
  }
  add(
    b ? "Atacar " + b.name : "Atacar " + t.name,
    attack,
    5,
    "turn",
    group.length > 1
      ? "Ataque conjunto com " +
          group
            .filter((q) => q !== a)
            .map((q) => q.name)
            .join(", ")
      : "Role o dado e some seus bônus.",
  );
  add(
    "Tentar fugir",
    () => {
      t.started = true;
      const roll = die(),
        opposing = die();
      log(g, a, "Fuga · " + roll + " contra " + opposing + ".");
      const hits = roll > opposing ? 0 : roll === opposing ? 1 : 2;
      for (let i = 0; i < hits; i++) if (blow(b, a)) return;
      if (hits === 2) log(g, a, "Fuga frustrada. A luta continua.");
      else {
        if (t.boss) {
          a.i = Math.max(0, a.i - 1);
          a.retreat = true;
        }
        stop("Escapou da luta." + (t.boss ? " Recuou uma casa." : ""));
      }
    },
    !t.boss && a.hp < 12 && t.hp > 6 ? 6 : 0,
    "turn",
    "Maior vence. No empate, você leva um golpe e foge. Se perder, leva dois e continua.",
  );
  if (b && alive(a) && alive(b) && !t.offers.includes(a.id))
    add(
      "Propor trégua",
      () => {
        t.offers.push(a.id);
        t.truce = controller(g, a);
        t.to = controller(g, b);
        log(g, a, "Propôs uma trégua.");
      },
      a.hp < 20 ? 7 : 0,
    );
  if (!alive(a)) return;
  if (
    !t.started &&
    t.boss &&
    group.length === 1 &&
    g.people.some(
      (q) => q !== a && alive(q) && q.track === a.track && q.i < a.i,
    )
  )
    add(
      "Esperar reforços",
      () => {
        g.tasks.shift();
        next(g);
      },
      a.hp < 28 ? 6 : 0,
    );
  if (!b && !t.boss && has(a, "Camuflagem"))
    add(
      "Usar camuflagem",
      () => {
        take(a, "Camuflagem");
        stop("Usou camuflagem.");
      },
      t.hp > 7 ? 7 : 0,
    );
  if (special(a, 2) && !a.punch)
    add(
      "Porrada · +6 neste golpe",
      () => {
        a.used.push(2);
        a.punch = true;
        attack();
      },
      7,
    );
  for (const [name, flag] of [
    ["Granada", "grenade"],
    ["Bomba de fumaça", "smoke"],
  ])
    if (has(a, name) && !a[flag])
      add(
        "Atacar com " + name,
        () => {
          take(a, name);
          a[flag] = true;
          attack();
        },
        b || t.hp > 7 ? 7 : 0,
        "turn",
        items[name].info,
      );
  if (has(a, "Curativo") && !a.shield)
    add(
      "Usar curativo",
      () => {
        take(a, "Curativo");
        a.shield = true;
      },
      a.hp < 25 ? 7 : 0,
      "turn",
      "Anule o próximo dano ou mordida.",
    );
}
const offLimits = (g, p) =>
  !p.outside ||
  ["back", "stop", "city", "boss", "gate", "choice", "end"].includes(
    cell(g, p),
  );
const avoid = (p) => skill(p, 7) || has(p, "Lanterna");
const pending = (g, type, extra = {}) => g.tasks.push({ type, ...extra });
function offer(g, p) {
  if (has(p, "Trevo")) revealItems(g, [0, 1, 2]);
  else
    pending(g, "categories", {
      label: "Escolha dois baralhos. Depois, fique com um dos itens revelados.",
    });
}
function revealItems(g, categories) {
  const used = new Set(g.people.flatMap((q) => q.gear));
  const list = categories
    .map((c) =>
      pick(
        Object.keys(items).filter(
          (k) => items[k].category === c && !used.has(k),
        ),
      ),
    )
    .filter(Boolean);
  if (list.length) g.tasks.unshift({ type: "item", list });
}
function fits(p, name, old) {
  const kept = p.gear.filter((k) => k !== old).concat(name);
  return (
    new Set(kept).size === kept.length &&
    [1, 2, 3].every(
      (level) =>
        kept.filter((k) => items[k].level === level).length <=
        (kept.includes("Mochila") ? 2 : 1) * p.members.length,
    )
  );
}
function equip(g, p, name, old) {
  if (old) take(p, old);
  p.gear.push(name);
  log(g, p, "Equipou " + name + ".");
  if (name === "Super soro") hurt(g, p, 50);
  if (["Armadura", "Colete balístico"].includes(name)) heal(g, p, 10);
  if (new Set(p.gear.map((n) => items[n].category)).size === 3)
    mission(g, p, 3);
  if (
    [0, 1, 2].some(
      (c) => p.gear.filter((n) => items[n].category === c).length >= 3,
    )
  )
    mission(g, p, 4);
}
function lose(g, p, key) {
  if (key === "loss")
    key = die(p.food + p.meds.length) <= p.food ? "lostFood" : "lostHeal";
  if (key === "lostFood" && p.food) p.food--;
  if (key === "lostHeal" && p.meds.length)
    p.meds.splice(die(p.meds.length) - 1, 1);
  if (key === "lostItem" && p.gear.length) take(p, pick(p.gear));
  log(g, p, "Saque dos bandidos.");
}
// Spent supply cards re-enter the common reserve. A merged pawn already
// includes both players' supplies, so never count the retired pawn twice.
function supply(g, p, count = 1) {
  const held = g.people.reduce(
    (total, q) => total + (["left", "merged"].includes(q.state) ? 0 : q.food),
    0,
  );
  const received = Math.max(0, Math.min(count, 290 - held));
  p.food += received;
  log(
    g,
    p,
    received
      ? "+" + received + " suprimento" + (received === 1 ? "" : "s") + "."
      : "Reserva de suprimentos esgotada.",
  );
}
function explore(g, p) {
  const r = die();
  log(g, p, "Exploração · dado " + r);
  if (r === 1) offer(g, p);
  if (r === 3) supply(g, p);
  if (r === 5) medicine(g, p);
  if (r === 6 && !has(p, "Drone")) hurt(g, p, +draw(g, "hit"));
}
function resolve(g, p, key, depth = 0) {
  if (!alive(p) || depth > 12) return;
  const r = die();
  if (events[key]) {
    g.weather = { name: key, days: 3, until: g.turn };
    log(g, p, key + " por três dias.");
    return;
  }
  if (effects[key]) return apply(g, p, key);
  if (/^([zh])[3-8]$/.test(key))
    return pending(g, "fight", {
      name: key[0] === "z" ? "Zumbi" : "Saqueador",
      hp: +key[1],
      attack: 0,
      z: key[0] === "z",
    });
  if (["mutant", "butcher", "horde", "mob", "boss"].includes(key)) {
    if (key === "boss" && g.cleared.includes(locate(p))) return;
    return pending(g, "fight", {
      name: {
        mutant: "Mutante",
        butcher: "Carniceiro",
        horde: "Horda",
        mob: "Horda mutante",
        boss: "Carniceiros",
      }[key],
      hp: { boss: 25, mob: 15, horde: 10 }[key] || 8,
      attack: key === "boss" ? 10 : key === "horde" ? 0 : 5,
      z: true,
      h: ["butcher", "boss"].includes(key),
      boss: key === "boss",
    });
  }
  switch (key) {
    case "act":
      resolve(g, p, draw(g, p.city ? "red" : "blue"), depth + 1);
      break;
    case "both":
    case "mix":
      medicine(g, p);
      hurt(g, p, +draw(g, "hit"));
      if (key === "mix" && alive(p)) {
        supply(g, p);
        resolve(g, p, "act", depth + 1);
      }
      break;
    case "again":
      g.moved = false;
      log(g, p, "Jogue novamente.");
      break;
    case "heal":
      medicine(g, p);
      break;
    case "food":
      supply(g, p);
      break;
    case "hit":
      if (!has(p, "Bola oito")) hurt(g, p, +draw(g, "hit"));
      break;
    case "pv":
      p.pv++;
      log(g, p, "+1 PV");
      break;
    case "pause":
      p.wait = 1;
      log(g, p, "Pausa na próxima vez.");
      break;
    case "slow":
      apply(g, p, "Lento");
      break;
    case "sick":
      apply(g, p, "Doente");
      break;
    case "bite":
      bite(g, p);
      break;
    case "severe":
      hurt(g, p, 50);
      break;
    case "lostHeal":
    case "lostFood":
    case "lostItem":
    case "loss":
      lose(g, p, key);
      break;
    case "band": {
      const n = skill(p, 6) && ![2, 6].includes(r) ? die() : r;
      if (n === 6) p.thief = true;
      else if (n !== 2) lose(g, p, "loss");
      break;
    }
    case "luckHeal":
    case "luckFood":
    case "luckPV":
      resolve(
        g,
        p,
        pick(
          {
            luckHeal: ["heal", "hit"],
            luckFood: ["heal", "food"],
            luckPV: ["pause", "pv"],
          }[key],
        ),
      );
      break;
    case "pickHit":
    case "pickFood":
    case "pickPV":
      pending(g, "choose", {
        list: {
          pickHit: ["pause", "hit"],
          pickFood: ["heal", "food"],
          pickPV: ["heal", "pv"],
        }[key],
      });
      break;
    case "master":
      if (r > die()) offer(g, p);
      else log(g, p, "O mestre venceu.");
      break;
    case "box":
      offer(g, p);
      break;
    case "house":
      explore(g, p);
      break;
    case "block":
      explore(g, p);
      pending(g, "floor", { floor: 2 });
      break;
    case "market":
      if (r === 6) p.food = Math.max(0, p.food - 1);
      else supply(g, p, 3);
      break;
    case "hospital":
      if (r === 1) apply(g, p, "Doente");
      else {
        medicine(g, p);
        medicine(g, p);
      }
      break;
    case "shop":
      resolve(g, p, ["box", "food", "heal"][Math.floor((r - 1) / 2)]);
      break;
    case "bridge":
      if (!skill(p, 3) && !has(p, "Roupa de mergulho") && [2, 5].includes(r)) {
        p.food = 0;
        p.meds = [];
        p.gear = [];
        p.hp = Math.min(maxLife(p), p.hp);
        log(g, p, "Caiu da ponte e perdeu a mochila.");
      }
      break;
    case "gate":
      p.outside = true;
      if (g.settings.board === "quick") offer(g, p);
      break;
    case "city":
      if (!p.city) {
        p.city = true;
        log(g, p, "Entrou na cidade.");
        supply(g, p, 10);
      }
      p.outside = true;
      break;
    case "reset":
      if (!p.reset && !skill(p, 5)) {
        p.reset = true;
        p.i = 0;
        p.outside = false;
      }
      break;
    case "back":
      move(g, p, -r, depth + 1);
      break;
    case "arrow":
      [p.track, p.i] = shortcutDestinations[g.settings.board][p.track];
      land(g, p, depth + 1);
      break;
    case "walk":
      if (skill(p, 3)) pending(g, "walk");
      else move(g, p, 3, depth + 1);
      break;
    case "sewer":
      p.track = "sewer";
      p.i = -1;
      log(g, p, "Entrou no esgoto.");
      break;
    case "airExit":
    case "railExit":
    case "boatExit":
      if (skill(p, 5)) pending(g, "path");
      else setPath(g, p, exitTiles[key], false);
      break;
    case "choice":
    case "path":
    case "fork":
      if (key !== "path" || skill(p, 5))
        pending(g, "path", { cross: exits.includes(p.track) });
      else
        setPath(
          g,
          p,
          exits[Math.floor((r - 1) / 2)],
          exits.includes(p.track),
          r,
        );
      break;
    case "end":
      if (!p.failed && [1, 6].includes(r)) {
        p.i -= 12;
        p.failed = true;
        log(g, p, "Resgate perdido. Recuou 12 casas.");
      } else {
        if (p.infection) mission(g, p, 8);
        if (p.hp === maxLife(p)) mission(g, p, 9);
        if (p.reset) mission(g, p, 10);
        p.order = ++g.escaped;
        p.pv += p.order === 1 ? 5 : p.order === 2 ? 3 : 0;
        p.state = "safe";
        log(g, p, "Resgate concluído · " + p.pv + " PV");
      }
      break;
  }
}
function setPath(g, p, k, cross, roll) {
  p.track = k;
  p.i = cross ? boards[g.settings.board][k].indexOf("path") : -1;
  log(
    g,
    p,
    (roll ? "Dado " + roll + " · " : "Seguiu pela rota de ") + paths[k] + ".",
  );
}
function land(g, p, depth = 0) {
  if (depth > 12 || !alive(p)) return;
  const key = cell(g, p);
  log(g, p, paths[p.track] + " · " + tiles[key][0]);
  const traps = avoid(p) ? [] : g.traps.filter((t) => t.pos === locate(p));
  if (
    traps.some((t) => t.kind === 0) &&
    [
      "again",
      "heal",
      "food",
      "pv",
      "market",
      "box",
      "hospital",
      "walk",
      "shop",
    ].includes(key)
  )
    return;
  resolve(g, p, key, depth);
  if (traps.some((t) => t.kind === 1) && alive(p)) {
    if (["hit", "bite", "severe", "back"].includes(key))
      resolve(g, p, key, depth + 1);
    if (key === "pause") p.wait = 2;
    if (key === "sick" || key === "slow")
      p.fx.push(key === "sick" ? "Doente" : "Lento");
  }
  g.traps = g.traps.filter((t) => !t.once || !traps.includes(t));
}
function move(g, p, n, depth = 0) {
  if (depth > 12) return;
  if (!n) {
    log(g, p, "O movimento ficou em zero.");
    return;
  }
  const board = boards[g.settings.board];
  for (let step = 0; step < Math.abs(n); step++) {
    p.i += Math.sign(n);
    if (p.i < 0) {
      p.i = 0;
      break;
    }
    if (p.retreat) delete p.retreat;
    else if (p.track === "main" && n > 0) {
      for (const [boundary, enter] of loops[g.settings.board])
        if (p.i === boundary) {
          p.i = enter;
          break;
        }
    }
    if (p.i >= board[p.track].length) {
      if (["north", "south", "secret"].includes(p.track)) {
        p.track = "main";
        p.i =
          g.settings.board === "quick"
            ? shortcuts.quick + 1
            : cityIndex("normal") - 2;
      } else {
        p.i--;
        break;
      }
    }
    const key = cell(g, p);
    if (
      ["gate", "stop", "city", "end", "choice"].includes(key) ||
      (key === "boss" && !g.cleared.includes(locate(p))) ||
      (!avoid(p) && g.traps.some((t) => t.pos === locate(p) && t.kind === 2))
    )
      break;
  }
  land(g, p, depth);
}
export function currentPlayer(g) {
  if (g.phase === "finished") return null;
  if (g.tasks[0]?.to) return g.tasks[0].to;
  return controller(g, pawn(g));
}
function transfer(g, a, b, k) {
  if (k === "food") {
    a.food--;
    b.food++;
  } else if (k === "pv") {
    a.pv--;
    b.pv++;
  } else if (k.startsWith("heal"))
    b.meds.push(a.meds.splice(+k.slice(4), 1)[0]);
  else {
    take(a, k);
    equip(g, b, k);
  }
}
const goods = (a, b) => [
  ...(a.food ? ["food"] : []),
  ...(a.pv ? ["pv"] : []),
  ...a.meds.map((_, i) => "heal" + i),
  ...a.gear.filter((n) => !b || fits(b, n)),
];
const title = (p, k) =>
  k === "food"
    ? "1 suprimento"
    : k === "pv"
      ? "1 PV"
      : k.startsWith("heal")
        ? "cura +" + p.meds[+k.slice(4)]
        : k;
function requests(p, q, give) {
  return goods(q).filter(
    (receive) =>
      give !== receive &&
      (!items[give] || fits(q, give, receive)) &&
      (!items[receive] || fits(p, receive, give)),
  );
}
function exchange(g, p, q, give, receive) {
  // Remove both outgoing cards first so matching item levels can swap.
  if (items[give]) take(p, give);
  if (items[receive]) take(q, receive);
  if (!items[give]) transfer(g, p, q, give);
  if (!items[receive]) transfer(g, q, p, receive);
  if (items[give]) equip(g, q, give);
  if (items[receive]) equip(g, p, receive);
  if (items[give] && items[give].level === items[receive]?.level) {
    mission(g, p, 2);
    mission(g, q, 2);
  }
  log(g, p, "Concluiu a troca com " + q.name + ".");
}
function join(g, p, q) {
  p.members.push(q.id);
  p.name += " + " + q.name;
  p.roles.push(...q.roles);
  p.used.push(...q.used);
  p.done = [...new Set([...p.done, ...q.done])];
  p.hp += q.hp;
  p.pv += q.pv;
  p.food += q.food;
  p.gear.push(...q.gear);
  p.meds.push(...q.meds);
  p.infection = Math.min(p.infection || 99, q.infection || 99) % 99;
  if (q.infection && p.infection === q.infection) p.strain = q.strain;
  p.strong ||= q.strong;
  p.fx.push(...q.fx);
  q.state = "merged";
  q.gear = [];
  q.meds = [];
  q.pv = 0;
  log(g, p, "Dupla formada. Controle alternado por dia.");
}
function travel(g, p, r) {
  g.roll = r;
  const n = g.slow ? 1 : Math.max(0, r + g.bonus);
  g.slow = false;
  g.bonus = 0;
  g.moved = true;
  log(g, p, "Dado " + r + " · " + (g.reverse ? "recuou " : "avançou ") + n);
  const signed = g.reverse ? -n : n;
  g.reverse = false;
  if (has(p, "Motoca")) pending(g, "ride", { n: signed });
  else move(g, p, signed);
}
// The client submits an index, never a free-form mutation. Rebuild choices on the server.
function choices(g) {
  if (g.phase === "finished") return [];
  const p = pawn(g),
    result = [],
    t = g.tasks[0],
    others = g.people.filter((q) => q !== p && alive(q));
  function add(label, run, score = 0, group = "turn", info = "") {
    result.push({ label, run, score, group, info });
  }
  const once = (k) => !g.once.includes(k);
  const use = (n, label, run, score = 0) => {
    if (special(p, n))
      add(
        label,
        () => {
          p.used.push(n);
          run();
        },
        score,
        "skill",
      );
  };
  if (t?.type === "fight") {
    combatOptions(g, t, add);
    return result;
  }
  if (t) {
    const option = (name, fn, score = 0, info = "") =>
      add(
        name,
        () => {
          g.tasks.shift();
          fn();
        },
        score,
        "turn",
        info,
      );
    if (t.type === "categories") {
      for (const pair of [
        [0, 1],
        [0, 2],
        [1, 2],
      ])
        option(
          pair.map((i) => categories[i]).join(" + "),
          () => revealItems(g, pair),
          1,
        );
    }
    if (t.type === "item") {
      for (const n of t.list) {
        const old = fits(p, n) ? [null] : p.gear.filter((k) => fits(p, n, k));
        for (const k of old)
          option(
            n + (k ? " no lugar de " + k : ""),
            () => equip(g, p, n, k),
            items[n].level +
              items[n].attack -
              (k ? items[k].level + items[k].attack : 0),
            "Nível " + items[n].level + " · " + items[n].info,
          );
      }
      option("Deixar os itens", () => {}, 0);
    }
    if (t.type === "floor") {
      option(
        "Explorar andar " + t.floor,
        () => {
          explore(g, p);
          if (t.floor < 3) pending(g, "floor", { floor: 3 });
        },
        p.hp > 25 ? 2 : -1,
      );
      option("Sair do prédio", () => {});
    }
    if (t.type === "choose")
      for (const k of t.list)
        option(
          tiles[k][0],
          () => resolve(g, p, k),
          k === "pv" ? 4 : k === "heal" ? 2 : 0,
        );
    if (t.type === "path")
      for (const k of exits)
        option(
          paths[k],
          () => {
            setPath(g, p, k, t.cross);
          },
          k === "plane" ? 1 : 0,
        );
    if (t.type === "walk" || t.type === "ride") {
      const vals =
        t.type === "walk"
          ? [1, 2, 3, 4, 5, 6]
          : [t.n, t.n + Math.sign(t.n || 1)];
      for (const n of vals)
        option("Mover " + n + " casa(s)", () => move(g, p, n), n);
    }
    if (t.type === "exchange") {
      const q = participant(g, t.partner);
      for (const k of requests(p, q, t.give)) {
        const label =
          p.name +
          " oferece " +
          title(p, t.give) +
          " por " +
          title(q, k) +
          " de " +
          q.name +
          ".";
        option("Pedir " + title(q, k), () => {
          g.once.push("deal" + q.id);
          pending(g, "deal", {
            to: controller(g, q),
            label,
            give: t.give,
            receive: k,
          });
        });
      }
      option("Cancelar troca", () => {});
    }
    if (t.type === "deal") {
      const q = participant(g, t.to);
      option(
        "Aceitar",
        () => {
          if (t.pair) join(g, p, q);
          else {
            if (t.receive) {
              exchange(g, p, q, t.give, t.receive);
            } else {
              transfer(g, p, q, t.give);
              mission(g, p, 1);
            }
          }
        },
        t.pair ? -1 : 1,
      );
      option("Recusar", () => log(g, q, "Recusou a proposta."));
    }
    return result;
  }
  if (!alive(p)) {
    const zombie = p.state === "zombie";
    const candidates = others.filter((q) => !zombie || prey(g, q));
    const targets = candidates.filter((q) => dist(p, q) <= 1);
    for (const q of targets)
      add(
        (zombie ? "Morder " : "Atacar ") + q.name,
        () => {
          if (zombie) {
            bite(g, q);
            p.state = "spent";
            next(g);
          } else duel(g, p, q);
        },
        10,
      );
    if (!g.moved && (!zombie || !targets.length)) {
      for (const q of candidates)
        add(
          "Perseguir " + q.name,
          () => {
            if (p.track !== q.track) {
              p.track = q.track;
              p.i = 0;
            }
            const step = die();
            p.i += Math.sign(q.i - p.i) * Math.min(Math.abs(q.i - p.i), step);
            g.moved = true;
            log(g, p, "Perseguiu " + q.name + ".");
            if (!candidates.some((a) => dist(p, a) <= 1)) next(g);
          },
          3,
        );
      if (!zombie && p.i > 0)
        add(
          "Andar para trás",
          () => {
            p.i = Math.max(0, p.i - die());
            g.moved = true;
          },
          0,
        );
    }
    if (!zombie || !result.length)
      add(g.moved ? "Encerrar vez" : "Ficar parado", () => next(g), 1);
    return result;
  }
  if (!g.moved) {
    if (cell(g, p) === "boss" && !g.cleared.includes(locate(p)))
      add(
        "Enfrentar carniceiros",
        () => {
          g.moved = true;
          resolve(g, p, "boss");
        },
        5,
      );
    else {
      const crossing =
        p.track === "main" &&
        p.i === shortcuts.quick &&
        g.settings.board === "quick";
      if (!crossing)
        add(
          "Jogar dado",
          () => travel(g, p, has(p, "Bicicleta") ? die(4) + 2 : die()),
          5,
        );
      if (p.track === "main" && p.i === shortcuts[g.settings.board]) {
        for (const k of [
          ...(skill(p, 5) ? ["secret"] : []),
          ...(crossing ? ["north", "south"] : []),
        ])
          add(
            paths[k],
            () => {
              p.track = k;
              p.i = -1;
              travel(g, p, has(p, "Bicicleta") ? die(4) + 2 : die());
            },
            6,
          );
      }
      if (!crossing)
        use(
          3,
          "Speed · somar dois dados",
          () => travel(g, p, die() + die(3) + 3),
          6,
        );
      if (!crossing)
        use(3, "Speed · parar entre dados", () => {
          travel(g, p, die());
          g.second = true;
        });
    }
  } else if (
    g.second &&
    !(g.settings.board === "quick" && cell(g, p) === "gate") &&
    !(cell(g, p) === "boss" && !g.cleared.includes(locate(p)))
  )
    add(
      "Jogar segundo dado",
      () => {
        g.second = false;
        travel(g, p, die(3) + 3);
      },
      5,
    );
  else add("Encerrar vez", () => next(g), 4);
  if (g.moved && !g.second)
    for (const [i, n] of p.meds.entries()) {
      const consume = (mult) => {
        p.meds.splice(i, 1);
        g.once.push("healed");
        if (p.blockHeal) {
          p.blockHeal = false;
          log(g, p, "Intervenção médica anulou a cura.");
        } else heal(g, p, n * mult);
      };
      if (p.hp < maxLife(p))
        add(
          "Usar cura +" + n,
          () => consume(1),
          p.hp < 65 && n > 0 ? 8 : 0,
          "bag",
        );
      if (n > 0 && p.hp < maxLife(p))
        use(
          0,
          "Intervenção · curar " + n * 2,
          () => consume(2),
          p.hp < 45 ? 9 : 0,
        );
    }
  use(2, "Porrada · +6 no próximo golpe", () => (p.punch = true), t ? 7 : 0);
  if (g.paused || p.wait)
    use(
      1,
      "Algema · cancelar pausa",
      () => {
        if (g.paused) g.moved = false;
        g.paused = false;
        p.wait = 0;
      },
      7,
    );
  if (p.food >= 2)
    use(
      4,
      "Trocar 2 suprimentos por cura",
      () => medicineOffer(g, p),
      p.hp < 50 ? 7 : 0,
    );
  if (!t && p.food >= 4)
    use(
      4,
      "Trocar 4 suprimentos por item",
      () => {
        p.food -= 4;
        offer(g, p);
      },
      p.food > 20 ? 6 : 0,
    );
  if (!t && p.i > 0 && cell(g, p) !== "boss")
    for (let n = 1; n <= Math.min(6, p.i); n++)
      use(5, "Recuar " + n + " casa(s)", () => move(g, p, -n));
  const item = (name, fn, score = 0, label = name) => {
    if (has(p, name))
      add(
        label,
        () => {
          take(p, name);
          fn();
        },
        score,
        "bag",
        items[name].info,
      );
  };
  if (!p.shield && !p.biteShield) {
    item("Curativo", () => (p.shield = true), 0, "Proteger próximo dano");
    item(
      "Curativo",
      () => (p.biteShield = true),
      0,
      "Proteger próxima mordida",
    );
  }
  item("Granada", () => (p.grenade = true), t ? 7 : 0);
  item("Bomba de fumaça", () => (p.smoke = true), t ? 7 : 0);

  if (p.food <= 10) item("Kit de caça", () => supply(g, p, die()), 7);
  item("Cartola", () => {
    const r = die();
    if (r === 2 || r === 3) medicine(g, p);
    if (r === 4 || r === 5) offer(g, p);
  });
  item(
    "Molotov",
    () => others.forEach((q) => hurt(g, q, 8)),
    others.length ? 6 : 0,
  );
  if (cell(g, p) !== "boss" || g.cleared.includes(locate(p)))
    for (let n = 1; n <= 4; n++)
      item(
        "Overboard",
        () => move(g, p, n),
        n === 4 ? 6 : 0,
        "Overboard · +" + n,
      );
  if (skill(p, 7) && !offLimits(g, p))
    for (const i of [p.i, p.i - 1]) {
      const pos = p.track + ":" + i;
      if (
        i < 0 ||
        offLimits(g, { ...p, i }) ||
        g.traps.filter((t) => t.pos === pos).length >= 2
      )
        continue;
      for (const [kind, count] of p.traps.entries())
        if (
          count &&
          (kind !== 2 || home(g.settings.board, p.track, i) !== "back")
        )
          add(
            "Armadilha " +
              ["verde", "vermelha", "branca"][kind] +
              " · " +
              (i + 1),
            () => {
              p.traps[kind]--;
              g.traps.push({ pos, kind });
            },
            0,
            "skill",
          );
    }
  if (special(p, 7))
    for (let i = 0; i < p.i; i++) {
      const pos = p.track + ":" + i,
        key = home(g.settings.board, p.track, i);
      if (
        ["hit", "back", "bite", "severe", "pause", "sick", "slow"].includes(
          key,
        ) &&
        g.traps.filter((t) => t.pos === pos).length < 2
      )
        use(
          7,
          "Armadilha oculta · casa " + (i + 1) + " · " + tiles[key][0],
          () => g.traps.push({ pos, kind: 1, once: true }),
        );
    }
  for (const q of others) {
    const near = dist(p, q) <= 1,
      same = dist(p, q) === 0;
    if (!q.blockHeal && q.meds.length)
      use(0, "Anular próxima cura de " + q.name, () => {
        q.blockHeal = true;
        log(g, p, "Intervenção preparada contra " + q.name + ".");
      });
    if (p.track === q.track && q.i < p.i)
      use(7, "Pausar " + q.name, () => (q.wait = 1));
    if (near && q.i >= 0 && !offLimits(g, p) && !offLimits(g, q))
      use(1, "Algemar " + q.name, () => {
        q.repeat = true;
        q.wait = 1;
      });
    if (
      near &&
      p.i <= q.i &&
      !offLimits(g, p) &&
      !offLimits(g, q) &&
      !skill(q, 1)
    ) {
      const options = goods(q, p),
        cards = options.filter((k) => k === "food" || k.startsWith("heal"));
      if ((skill(p, 6) || p.thief) && !p.stolen.includes(q.id) && cards.length)
        add(
          "Roubar " + q.name,
          () => {
            p.stolen.push(q.id);
            transfer(g, q, p, pick(cards));
          },
          6,
          "skill",
        );
      for (const k of options)
        use(6, "Furtar " + title(q, k) + " de " + q.name, () =>
          transfer(g, q, p, k),
        );
    }
    if (
      same &&
      p.city &&
      q.city &&
      g.settings.duels &&
      once("duel" + q.id) &&
      once("healed")
    )
      add("Duelo mortal com " + q.name, () => duel(g, p, q), 0, "social");
    if (same && !offLimits(g, p) && has(p, "Katana") && !p.cuts.includes(q.id))
      add(
        "Katana · " + q.name,
        () => {
          p.cuts.push(q.id);
          hurt(g, q, 6 + die());
        },
        0,
        "social",
      );
    if (
      dist(p, q) >= 3 &&
      p.track === q.track &&
      has(p, "Estilingue") &&
      !p.shot
    )
      add(
        "Estilingue · " + q.name,
        () => {
          p.shot = true;
          hurt(g, q, 2 + die());
        },
        0,
        "social",
      );
    item(
      "Sinalizador",
      () =>
        pending(g, "fight", {
          name: "Horda",
          hp: 10,
          attack: 3,
          z: true,
          to: controller(g, q),
        }),
      0,
      "Sinalizador · " + q.name,
    );
    if (!offLimits(g, p) && p.i >= 0)
      item(
        "Walkie-talkie",
        () => {
          q.track = p.track;
          q.i = p.i;
          q.city = p.city;
          q.outside = p.outside;
          supply(g, q, 3);
          supply(g, p, 3);
        },
        0,
        "Chamar " + q.name,
      );
    const deal = (label, params) => {
      if (once("deal" + q.id))
        add(
          label,
          () => {
            g.once.push("deal" + q.id);
            pending(g, "deal", {
              to: controller(g, q),
              label: p.name + " · " + label,
              ...params,
            });
          },
          0,
          "social",
        );
    };
    if (
      g.settings.pairs &&
      p.members.length === 1 &&
      q.members.length === 1 &&
      cell(g, p) === "pair" &&
      cell(g, q) === "pair"
    )
      deal("Formar dupla com " + q.name, { pair: true });
    if (same) {
      for (const k of goods(p, q))
        deal("Doar " + title(p, k) + " a " + q.name, { give: k });
      if (once("deal" + q.id))
        for (const give of goods(p))
          if (requests(p, q, give).length)
            add(
              "Trocar " + title(p, give) + " com " + q.name,
              () =>
                pending(g, "exchange", {
                  partner: q.id,
                  give,
                  label:
                    "Oferecer " +
                    title(p, give) +
                    ". O que você quer em troca?",
                }),
              0,
              "social",
            );
    }
  }
  return result;
}
function medicineOffer(g, p) {
  p.food -= 2;
  medicine(g, p);
}
export function actGame(prev, id, action, now = Date.now()) {
  if (id !== currentPlayer(prev)) throw Error("NOT_YOUR_TURN");
  const g = structuredClone(prev),
    p = pawn(g),
    n = action?.index;
  const a = Number.isInteger(n) && n >= 0 ? choices(g)[n] : null;
  if (!a) throw Error("INVALID_ACTION");
  a.run();
  if (
    g.phase !== "finished" &&
    pawn(g) === p &&
    !finish(g) &&
    !alive(p) &&
    alive(pawn(prev))
  )
    next(g);
  if (g.phase !== "finished" && !eligible(g, pawn(g))) next(g);
  g.seq++;
  g.at = now + 1050;
  return g;
}
export function viewGame(g, id) {
  const { piles, at, ...view } = g,
    actor = currentPlayer(g);
  return {
    ...view,
    traps: g.traps.filter((t) => !t.once),
    actor,
    options:
      actor === id
        ? choices(g).map(({ label, group, info }, index) => ({
            label,
            group,
            info,
            index,
          }))
        : [],
  };
}
export function restoreTiming(g, players, now = Date.now()) {
  return { ...g, at: now + 1100 };
}
export function tickGame(g, players, now = Date.now()) {
  if (g.phase === "finished" || now < g.at) return g;
  const id = currentPlayer(g),
    bot = players.find((p) => p.id === id && p.bot);
  if (!bot) return g;
  const options = choices(g),
    best = Math.max(...options.map((a) => a.score));
  const list = options.flatMap((a, i) => (a.score === best ? [i] : []));
  const index = bot.hard === false && Math.random() < 0.4 ? 0 : pick(list);
  return actGame(g, id, { index }, now);
}
export function departGame(prev, id) {
  const g = structuredClone(prev),
    p = g.people.find((p) => p.state !== "merged" && p.members.includes(id));
  if (!p) return prev;
  g.out.push(id);
  p.members = p.members.filter((m) => m !== id);
  if (!p.members.length) p.state = "left";
  else {
    p.id = p.members[0];
    p.hp = Math.min(maxLife(p), p.hp);
  }
  g.tasks = g.tasks.filter((t) => {
    for (const k of ["to", "rival", "truce", "partner"])
      if (t[k] === id) {
        if (!p.members.length) return false;
        t[k] = p.id;
      }
    return true;
  });
  g.seq++;
  if (!finish(g) && p === pawn(g) && !active(p)) next(g);
  return g;
}
