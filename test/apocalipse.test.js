import test from "node:test";
import assert from "node:assert/strict";
import {
  newGame,
  viewGame,
  actGame,
  tickGame,
  currentPlayer,
  boards,
  tiles,
  items,
  defaultSettings,
  departGame,
  roles,
} from "../server/apocalipse/game.js";
import { azRooms, azRpc } from "../server/apocalipseRooms.js";
import { serializeState, hydrateState } from "../server/persistence.js";
const players = Array.from({ length: 8 }, (_, i) => ({
  id: "s" + i,
  name: "Jogador " + i,
  bot: true,
  hard: i % 2 === 0,
}));
const play = (g, label) => {
  const id = currentPlayer(g),
    option = viewGame(g, id).options.find((o) => o.label.startsWith(label));
  assert.ok(option, label);
  return actGame(g, id, option);
};
test("AZ: both boards reference catalogued tiles, all roles unique and in order", () => {
  assert.equal(Object.keys(items).length, 63);
  for (const b of Object.values(boards))
    for (const track of Object.values(b))
      for (const tile of track) assert.ok(tiles[tile]);
  const g = newGame(players);
  assert.deepEqual(
    g.people.map((p) => p.roles[0]),
    roles.map((_, i) => i),
  );
  assert.equal(g.people[3].i, 4);
  assert.equal(g.people[4].food, 40);
  assert.ok(g.people[0].meds.length && g.people[0].gear.includes("Curativo"));
  assert.throws(() => newGame(players.slice(0, 1)), /INVALID_PLAYERS/);
  assert.throws(() => newGame(players, { board: "bad" }), /INVALID_SETTINGS/);
});
test("AZ: authoritative turn and hidden piles", () => {
  const g = newGame(players);
  assert.equal(viewGame(g, g.ids[1]).options.length, 0);
  assert.ok(!("piles" in viewGame(g, g.ids[0])));
  assert.throws(() => actGame(g, g.ids[1], { index: 0 }), /NOT_YOUR_TURN/);
  assert.throws(() => actGame(g, g.ids[0], { index: 999 }), /INVALID_ACTION/);
  const h = play(g, "Jogar dado");
  assert.equal(h.seq, 1);
  assert.equal(g.seq, 0);
});
test("AZ: gate and city stop excess movement, first city entry grants ten supplies", () => {
  let g = newGame(players, { board: "quick" });
  g.people[0].i = 9;
  g = play(g, "Jogar dado");
  assert.equal(g.people[0].i, 10);
  assert.ok(g.people[0].outside);
  assert.equal(g.tasks[0].type, "categories");
  g = play(g, "Proteção + Suporte");
  assert.deepEqual(
    g.tasks[0].list.map((k) => items[k].category),
    [1, 2],
  );
  g = play(g, "Deixar os itens");
  assert.ok(available(g, "Encerrar vez"));
  g.moved = false;
  assert.ok(
    viewGame(g, currentPlayer(g)).options.some((o) => o.label === "Via norte"),
  );
  g.moved = false;
  g.people[0].i = 19;
  g = play(g, "Jogar dado");
  assert.equal(g.people[0].i, 20);
  assert.equal(g.people[0].food, 40);
  g.moved = false;
  g.people[0].i = 19;
  g = play(g, "Jogar dado");
  assert.equal(g.people[0].food, 40);
});
test("AZ: zero movement on entering a track does not resolve a missing tile", () => {
  const g = newGame(players);
  Object.assign(g.people[0], { track: "train", i: -1 });
  g.bonus = -6;
  const h = play(g, "Jogar dado");
  assert.equal(h.people[0].i, -1);
  assert.ok(h.moved);
});
test("AZ: a proposal requires consent, partner can decline or join and rotate control", () => {
  let g = newGame(players.slice(0, 2));
  const i = boards.normal.main.indexOf("pair");
  g.people.forEach((p) => (p.i = i));
  g = play(g, "Formar dupla");
  assert.equal(currentPlayer(g), g.ids[1]);
  assert.equal(play(g, "Recusar").people[0].members.length, 1);
  g = play(g, "Aceitar");
  assert.equal(g.people[0].hp, 200);
  assert.equal(g.phase, "playing");
  g.moved = true;
  g = play(g, "Encerrar vez");
  assert.equal(currentPlayer(g), g.ids[1]);
});
test("AZ: score wins over escape order, last attempt always succeeds", () => {
  let g = newGame(players.slice(0, 2));
  for (const p of g.people)
    Object.assign(p, {
      track: "plane",
      i: boards.normal.plane.length - 2,
      failed: true,
    });
  g.people[1].pv = 10;
  g = play(g, "Jogar dado");
  assert.equal(g.people[0].order, 1);
  g = play(g, "Jogar dado");
  assert.equal(g.phase, "finished");
  assert.equal(g.winner, g.ids[1]);
});
test("AZ: departure, rematch permissions, stale requests and persistence", () => {
  const a = { guest_id: "alice", nickname: "Alice" },
    b = { guest_id: "bob", nickname: "Bob" };
  const { code } = azRpc(
    "az_create",
    { name: "Teste", max: 2, public: false, settings: defaultSettings() },
    a,
  );
  try {
    assert.match(code, /^Z[A-F0-9]{6}$/);
    assert.equal(azRpc("az_list", {}, b).rooms.length, 0);
    assert.throws(() => azRpc("az_state", { code }, b), /NOT_MEMBER/);
    azRpc("az_join", { code }, b);
    assert.throws(() => azRpc("az_start", { code }, b), /NOT_HOST/);
    const { game: g } = azRpc("az_start", { code }, a);
    const profile = g.actor === "alice" ? a : b;
    azRpc("az_action", { code, seq: 0, action: { index: 0 } }, profile);
    assert.throws(
      () => azRpc("az_action", { code, seq: 0, action: { index: 0 } }, profile),
      /STALE_STATE/,
    );
    const state = serializeState();
    azRooms.clear();
    hydrateState(state);
    assert.equal(azRpc("az_state", { code }, a).game.seq, 1);
    azRpc("az_leave", { code }, a);
    assert.equal(azRpc("az_state", { code }, b).game.winner, "bob");
  } finally {
    azRooms.delete(code);
  }
});
for (const board of ["normal", "quick"])
  test("AZ: bots finish " + board + " with two to eight players", () => {
    for (let n = 2; n <= 8; n++) {
      const roster = players.slice(0, n);
      let g = newGame(roster, { board });
      while (g.phase !== "finished" && g.seq < 4000) {
        const h = tickGame(g, roster, g.at);
        assert.ok(h.seq > g.seq);
        g = h;
      }
      assert.equal(g.phase, "finished");
      assert.equal(new Set(g.placement).size, n);
      assert.ok(g.winners.includes(g.winner));
    }
  });
const available = (g, s) =>
  viewGame(g, currentPlayer(g)).options.some((o) => o.label.startsWith(s));
function duelSetup() {
  let g = newGame(players);
  for (const p of g.people.slice(0, 2))
    Object.assign(p, { city: true, outside: true, i: 80, hp: 70 });
  g.moved = true;
  return play(g, "Duelo mortal");
}
test("AZ: challenger opens, healing waits, truce needs two votes and saves restore the actor", () => {
  let g = duelSetup();
  assert.equal(currentPlayer(g), g.ids[0]);
  assert.ok(!available(g, "Usar cura +"));
  g = play(g, "Atacar");
  assert.equal(currentPlayer(g), g.ids[1]);
  assert.ok(g.people[1].hp < 70);
  g = JSON.parse(JSON.stringify(play(g, "Propor trégua")));
  assert.equal(currentPlayer(g), g.ids[0]);
  assert.ok(!available(g, "Atacar"));
  const refused = play(g, "Continuar o duelo");
  assert.equal(currentPlayer(refused), g.ids[1]);
  assert.ok(available(refused, "Atacar"));
  g = play(g, "Aceitar trégua");
  assert.ok(available(g, "Usar cura +"));
  assert.ok(!available(g, "Duelo mortal"));
  assert.equal(g.tasks.length, 0);
});
test("AZ: escape wins, ties, losses, enemy counters and one-use defences", () => {
  const g = newGame(players);
  Object.assign(g.people[0], { hp: 80, gear: ["Bolha", "Doguinho"] });
  g.tasks = [
    { type: "fight", name: "Carniceiro", hp: 25, attack: 5, z: true, h: true },
  ];
  const original = Math.random;
  function attempt(...rolls) {
    Math.random = () => ((rolls.shift() ?? 1) - 0.5) / 6;
    return play(g, "Tentar fugir");
  }
  try {
    assert.equal(attempt(6, 2).tasks.length, 0);
    assert.equal(attempt(2, 2, 1).people[0].hp, 80);
    const loss = attempt(2, 4, 1, 1);
    assert.equal(loss.people[0].hp, 79);
    assert.equal(loss.tasks[0].hp, 25);
    assert.equal(play(loss, "Atacar").tasks[0].hp, 24);
    g.people[0].gear = [];
    const tie = attempt(3, 3, 1);
    assert.equal(tie.people[0].hp, 74);
    assert.equal(tie.tasks.length, 0);
    assert.equal(attempt(1, 3, 1, 1).people[0].hp, 68);
  } finally {
    Math.random = original;
  }
});
test("AZ: trading food for PV requires approval and gives no equal-level mission", () => {
  let g = newGame(players);
  g.people[1].pv = 2;
  g = play(g, "Trocar 1 suprimento");
  g = play(g, "Pedir 1 PV");
  assert.equal(currentPlayer(g), g.ids[1]);
  assert.equal(play(g, "Recusar").people[0].pv, 0);
  g = play(g, "Aceitar");
  assert.deepEqual(
    g.people.slice(0, 2).map((q) => [q.food, q.pv]),
    [
      [29, 1],
      [31, 1],
    ],
  );
});
test("AZ: protector can reserve the bandage for a bite", () => {
  let g = newGame(players, { board: "quick" });
  g = play(g, "Proteger próxima mordida");
  g.people[1].state = "zombie";
  g.moved = true;
  g = play(g, "Encerrar vez");
  assert.equal(currentPlayer(g), g.ids[1]);
  g = play(g, "Morder");
  assert.equal(g.people[0].infection, 0);
  assert.equal(g.people[0].hp, 100);
  assert.equal(g.people[1].state, "spent");
});
test("AZ: zombie waits for the eighth exit space on normal only", () => {
  const g = newGame(players);
  g.people[1].state = "zombie";
  Object.assign(g.people[0], { track: "plane", i: 6 });
  g.moved = true;
  assert.equal(currentPlayer(play(g, "Encerrar vez")), g.ids[2]);
  g.people[0].i = 7;
  assert.equal(currentPlayer(play(g, "Encerrar vez")), g.ids[1]);
});
test("AZ: both quick branches end at the same junction, normal arrow leads to mandatory battle", () => {
  for (const track of ["north", "south", "secret"]) {
    let g = newGame(players, { board: "quick" });
    Object.assign(g.people[0], {
      track,
      i: boards.quick[track].length - 1,
      outside: true,
    });
    g.tasks = [{ type: "walk" }];
    g = play(g, "Mover 1 ");
    assert.equal(g.people[0].track, "main");
    assert.equal(g.people[0].i, 11);
  }
  let g = newGame(players);
  g.people[0].i = boards.normal.main.indexOf("arrow") - 1;
  g.tasks = [{ type: "walk" }];
  g = play(g, "Mover 1 ");
  assert.equal(g.tasks[0].boss, true);
  assert.equal(g.tasks[0].hp, 25);
});
test("AZ: leaving during a counterattack releases the turn", () => {
  let g = play(duelSetup(), "Atacar");
  g = departGame(g, g.ids[1]);
  assert.equal(g.tasks.length, 0);
  assert.equal(currentPlayer(g), g.ids[0]);
  assert.ok(available(g, "Encerrar vez"));
});
test("AZ: failed escape against a card can kill without awarding a duel mission", () => {
  const g = newGame(players);
  Object.assign(g.people[0], { hp: 1, gear: [] });
  g.tasks = [
    {
      type: "fight",
      name: "Carniceiros",
      hp: 25,
      attack: 10,
      boss: true,
      z: true,
      h: true,
    },
  ];
  const original = Math.random;
  try {
    Math.random = () => 0;
    const h = play(g, "Tentar fugir");
    assert.equal(h.people[0].state, "dead");
    assert.equal(currentPlayer(h), g.ids[1]);
    assert.equal(h.tasks.length, 0);
    assert.ok(!h.people.some((a) => a.done.includes(7)));
  } finally {
    Math.random = original;
  }
});
test("AZ: the shared supply reserve has 290 cards", () => {
  let g = newGame(players, { board: "quick" });
  g.people[0].food += 38;
  g.people[0].i = 19;
  g = play(g, "Jogar dado");
  assert.equal(
    g.people.reduce((sum, q) => sum + q.food, 0),
    290,
  );
  assert.equal(g.people[0].food, 70);
});
