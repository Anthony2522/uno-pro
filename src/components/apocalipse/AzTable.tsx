import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Heart,
  Apple,
  Trophy,
  Biohazard,
  Skull,
  Hospital,
  House,
  Package,
  Flag,
  Pause,
  Undo2,
  Plus,
  Footprints,
  Star,
  Signpost,
  Milestone,
  Map as MapIcon,
  Sun,
  Shield,
  History,
  Backpack,
  Users,
  Target,
  Dices,
  ChevronRight,
  ChevronsRight,
  DoorOpen,
  MapPin,
  Building2,
  Waves,
  CloudLightning,
  Octagon,
  ArrowRight,
  Shuffle,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import {
  type Participant,
  type Action,
  type View,
  type Pawn,
  type Option,
  maxLife,
  roles,
  paths,
  boards,
  tiles,
  items,
  missions,
  events,
} from "../../../server/apocalipse/game.js";
type Props = {
  game: View;
  players: Participant[];
  me: string;
  busy: boolean;
  act: (a: Action) => Promise<boolean>;
  host: boolean;
  onRematch: () => void;
  sandboxSwitch?: (id: string) => void;
};
const icons: Record<string, LucideIcon> = {
  start: House,
  again: ChevronsRight,
  heal: Plus,
  food: Apple,
  back: Undo2,
  pause: Pause,
  pv: Star,
  walk: Footprints,
  reset: RotateCcw,
  mix: Shuffle,
  hit: Skull,
  act: Biohazard,
  house: House,
  box: Package,
  gate: DoorOpen,
  stop: Octagon,
  arrow: ArrowRight,
  pair: Users,
  band: Skull,
  block: Building2,
  restaurant: Apple,
  market: Apple,
  shop: Package,
  hospital: Hospital,
  city: Building2,
  boss: Skull,
  sewer: Waves,
  choice: Signpost,
  path: Signpost,
  fork: Signpost,
  end: Flag,
  airExit: Signpost,
  boatExit: Signpost,
  railExit: Signpost,
  bite: Skull,
};
const state: Record<string, string> = {
  safe: "Resgatado",
  zombie: "Zumbi",
  dead: "Morto",
  butcher: "Carniceiro",
  spent: "Eliminado",
  left: "Saiu",
};
function Portrait({ p }: { p: Pawn }) {
  return (
    <span
      className="az-face"
      style={{ backgroundPosition: ((p.roles[0] ?? 0) * 100) / 7 + "% center" }}
    />
  );
}
function Stats({ p }: { p: Pawn }) {
  return (
    <div className="az-stats">
      <span aria-label="Vida">
        <Heart />
        {p.hp}
        <small>/{maxLife(p)}</small>
      </span>
      <span aria-label="Suprimentos">
        <Apple />
        {p.food}
      </span>
      <span aria-label="Pontos de vitória">
        <Trophy />
        {p.pv} PV
      </span>
    </div>
  );
}
function BoardGuide({ g }: { g: View }) {
  const [open, setOpen] = useState(false),
    [zoom, setZoom] = useState(false);
  const name = g.settings.board === "quick" ? "rápido" : "normal";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        className="az-guide"
        onClick={() => {
          setZoom(false);
          setOpen(true);
        }}
      >
        <MapIcon size={15} /> Ver tabuleiro
      </button>
      <DialogContent className="glass-strong w-[95vw] max-w-6xl sm:max-w-6xl">
        <DialogTitle>Tabuleiro {name}</DialogTitle>
        <DialogDescription>
          Mapa original para consulta. Amplie e arraste para percorrer as rotas.
        </DialogDescription>
        <button
          type="button"
          className="az-guide"
          aria-pressed={zoom}
          onClick={() => setZoom(!zoom)}
        >
          {zoom ? "Mostrar inteiro" : "Ampliar mapa"}
        </button>
        <div className="az-board-scroll" tabIndex={0}>
          <img
            src={"/az-" + g.settings.board + ".webp"}
            alt={"Tabuleiro " + name + " do Apocalipse Z"}
            draggable={false}
            style={{
              width: zoom ? "2400px" : "100%",
              maxWidth: "none",
              height: "auto",
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
function MapBoard({ g, p }: { g: View; p: Pawn }) {
  const [focus, setFocus] = useState<number | null>(null),
    [offset, setOffset] = useState<number | null>(null);
  const track = boards[g.settings.board][p.track]!,
    start = Math.max(
      0,
      Math.min(
        track.length - 15,
        offset ?? Math.floor(Math.max(0, p.i - 3) / 5) * 5,
      ),
    );
  const here = focus ?? p.i,
    desc =
      here < 0
        ? ["Entrada", "Jogue o dado para entrar na rota."]
        : tiles[track[here]!]!;
  const nodes = track.slice(start, start + 15).map((k, j) => {
    const row = Math.floor(j / 5),
      x = 10 + 20 * (row % 2 ? 4 - (j % 5) : j % 5),
      y = 17 + row * 33;
    return { k, x, y, i: start + j };
  });
  return (
    <section className="az-map">
      <div className="az-map-head">
        <strong>
          <MapIcon size={17} />
          {paths[p.track]}
        </strong>
        <div>
          <button
            aria-label="Trecho anterior"
            disabled={!start}
            onClick={() => {
              setOffset(Math.max(0, start - 10));
              setFocus(null);
            }}
          >
            ‹
          </button>
          <button
            onClick={() => {
              setOffset(null);
              setFocus(null);
            }}
          >
            {start + 1}–{start + nodes.length} / {track.length}
          </button>
          <button
            aria-label="Próximo trecho"
            disabled={start + 15 >= track.length}
            onClick={() => {
              setOffset(start + 10);
              setFocus(null);
            }}
          >
            ›
          </button>
        </div>
      </div>
      <div className="az-path">
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <polyline
            fill="none"
            stroke="#082619"
            strokeWidth="8"
            vectorEffect="non-scaling-stroke"
            points={nodes.map((a) => a.x + "," + a.y).join(" ")}
          />
          <polyline
            fill="none"
            stroke="#d8ffab"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            vectorEffect="non-scaling-stroke"
            points={nodes.map((a) => a.x + "," + a.y).join(" ")}
          />
        </svg>
        {nodes.map(({ k, x, y, i }) => {
          const Icon = icons[k] ?? Milestone,
            visitors = g.people.filter(
              (a) =>
                a.track === p.track &&
                a.i === i &&
                !["left", "merged", "spent"].includes(a.state),
            ),
            trap = g.traps.some((t) => t.pos === p.track + ":" + i);
          return (
            <button
              key={i}
              aria-label={"Casa " + (i + 1) + " · " + tiles[k]![0]}
              aria-current={p.i === i ? "step" : undefined}
              data-tile={k}
              className={focus === i ? "inspect" : ""}
              onClick={() => setFocus(focus === i ? null : i)}
              style={{ left: x + "%", top: y + "%" }}
            >
              {i === p.i ? (
                <Portrait p={p} />
              ) : k === "dot" ? (
                <span>{i + 1}</span>
              ) : (
                <Icon />
              )}
              {k !== "dot" && <small>{i + 1}</small>}
              {visitors.length > (i === p.i ? 1 : 0) && (
                <em>{visitors.length}</em>
              )}
              {trap && <b>!</b>}
            </button>
          );
        })}
      </div>
      <div className="az-note">
        <MapPin size={19} />
        <div>
          <b>
            {here >= 0 ? "Casa " + (here + 1) + " · " : ""}
            {desc[0]}
          </b>
          <p>{desc[1]}</p>
          {focus !== null && (
            <p>
              {g.people
                .filter(
                  (a) =>
                    a.track === p.track &&
                    a.i === focus &&
                    a.state !== "merged",
                )
                .map((a) => a.name)
                .join(" · ")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
const tabs = [
  ["Mochila", Backpack],
  ["Grupo", Users],
  ["Missões", Target],
  ["Diário", History],
] as const;
export function AzTable({
  game: g,
  players,
  me,
  busy,
  act,
  host,
  onRematch,
  sandboxSwitch,
}: Props) {
  const owner = g.people[g.turn]!,
    p =
      g.people.find(
        (a) => a.state !== "merged" && a.members.includes(g.actor ?? ""),
      ) ?? owner,
    mine =
      g.people.find((a) => a.members.includes(me) && a.state !== "merged") ?? p;
  const [tab, setTab] = useState(0),
    [skill, setSkill] = useState(false);
  const t = g.tasks[0],
    myTurn = g.actor === me,
    actor = players.find((a) => a.id === g.actor),
    ended = g.phase === "finished";
  const enemy = t?.rival
    ? p === owner
      ? g.people.find((a) => a.id === t.rival)
      : owner
    : null;
  const opts = (group: string) => g.options.filter((o) => o.group === group);
  function button(o: Option) {
    return (
      <button
        type="button"
        disabled={busy}
        key={o.index}
        onClick={() => {
          if (
            o.label.startsWith("Duelo mortal") &&
            !window.confirm(o.label + "? O perdedor morre.")
          )
            return;
          setSkill(false);
          void act({ index: o.index }).then((ok) => {
            if (ok) setTab(0);
          });
        }}
      >
        {o.label === "Jogar dado" && <Dices />}
        <span>
          {o.label}
          {o.info && <small>{o.info}</small>}
        </span>
        <ChevronRight size={17} />
      </button>
    );
  }
  const log = g.log[0];
  const roster = g.people.filter((a) => a.state !== "merged");
  if (ended)
    return (
      <main className="az-end az-panel">
        <img
          src="/logo-apocalipse.webp"
          alt="Apocalipse Z"
          className="mx-auto mb-4 w-44"
        />
        <Trophy size={40} />
        <small>Fim da partida · Dia {g.day}</small>
        <h1>
          {roster.find((a) => a.members.includes(g.winner ?? ""))?.name} venceu!
        </h1>
        {roster
          .sort(
            (a, b) =>
              g.placement.indexOf(a.members[0]!) -
              g.placement.indexOf(b.members[0]!),
          )
          .filter((q) => q.members.length > 0)
          .map((q, i) => (
            <div key={q.id}>
              <Portrait p={q} />
              <strong>
                {i + 1}º · {q.name}
              </strong>
              <span>
                {state[q.state] ?? "Sobrevivente"} · {q.pv} PV
              </span>
            </div>
          ))}
        {host && (
          <button onClick={onRematch} disabled={busy}>
            Jogar novamente
          </button>
        )}
      </main>
    );
  return (
    <main className="az-game">
      <div className="az-bar">
        <strong>
          <Sun size={17} /> DIA {String(g.day).padStart(2, "0")}
        </strong>
        <span>{g.settings.board === "quick" ? "Rápido" : "Normal"}</span>
        <span>
          {p.city ? "Zona vermelha" : p.outside ? "Fora do abrigo" : "Abrigo"}
        </span>
        <BoardGuide g={g} />
        {sandboxSwitch && (
          <select
            aria-label="Controlar jogador"
            value={me}
            onChange={(e) => sandboxSwitch(e.target.value)}
          >
            {players.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {g.weather && (
        <div className="az-weather">
          <CloudLightning size={17} />
          {g.weather.name} · {g.weather.days} dia(s) · {events[g.weather.name]}
        </div>
      )}
      <div className="az-grid">
        <MapBoard key={p.id + p.track + p.i} g={g} p={p} />
        <aside className="az-panel az-controls">
          <div className="az-player">
            <Portrait p={p} />
            <div>
              <small>
                {myTurn ? "Sua vez" : "Vez de " + (actor?.name ?? p.name)}
              </small>
              <h2>{p.name}</h2>
              <span>
                {p.roles.map((i) => roles[i]![0]).join(" + ")}
                {p.state !== "alive" ? " · " + state[p.state] : ""}
              </span>
            </div>
            {g.roll !== null && (
              <b className="az-roll" key={g.seq}>
                <Dices size={20} />
                {g.roll}
              </b>
            )}
          </div>
          <Stats p={p} />
          {(p.infection > 0 ||
            p.fx.length > 0 ||
            p.strong ||
            p.shield ||
            p.biteShield) && (
            <p className="az-warn">
              {[
                p.infection ? "Infecção · " + p.infection + " dia(s)" : "",
                ...p.fx,
                p.strong || p.shield ? "Protegido" : "",
                p.biteShield ? "Proteção contra mordida" : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          <div className="az-summary" aria-live="polite">
            {t?.type === "fight" ? (
              <>
                <b>
                  {t.truce
                    ? (enemy?.name ?? "Oponente") + " propôs uma trégua"
                    : enemy
                      ? "Duelo com " +
                        enemy.name +
                        " · " +
                        enemy.hp +
                        " de vida"
                      : t.name +
                        " · " +
                        t.hp +
                        " de vida · ataque +" +
                        t.attack}
                </b>
                {log && (
                  <p className="mt-1 text-sm">
                    {log.name} · {log.text}
                  </p>
                )}
              </>
            ) : (
              (t?.label ??
              (t?.type === "item"
                ? "Escolha um equipamento"
                : t?.type === "path"
                  ? "Escolha sua rota de fuga"
                  : g.paused
                    ? "Pausa. Você ainda pode usar itens."
                    : log
                      ? log.name + " · " + log.text
                      : "Jogue o dado para sair do abrigo."))
            )}
          </div>
          <div className="az-actions">
            {myTurn ? (
              opts("turn").map(button)
            ) : (
              <p>Aguardando {actor?.name}…</p>
            )}
          </div>
          {opts("skill").length > 0 && (
            <>
              <button
                className="az-toggle"
                aria-expanded={skill}
                onClick={() => setSkill(!skill)}
              >
                <Shield size={17} /> Habilidades da profissão{" "}
                <span>{skill ? "−" : "+"}</span>
              </button>
              {skill && (
                <div className="az-actions az-extra">
                  {opts("skill").map(button)}
                </div>
              )}
            </>
          )}
        </aside>
      </div>
      <section className="az-panel az-details">
        <nav>
          {tabs.map(([label, I], i) => (
            <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
              <I size={17} />
              {label}
              {((i === 0 && opts("bag").length > 0) ||
                (i === 1 && opts("social").length > 0)) && <i />}
            </button>
          ))}
        </nav>
        {tab === 0 && (
          <>
            <div className="az-list">
              <div>
                <b>{mine.name}</b>
                <Stats p={mine} />
              </div>
              {mine.roles.map((n) => (
                <div key={n}>
                  <b>
                    {roles[n]![0]}{" "}
                    {mine.used.includes(n) ? "· especial usada" : ""}
                  </b>
                  <p>{roles[n]![1]}</p>
                </div>
              ))}
              {mine.gear.map((n, i) => (
                <div key={i}>
                  <b>
                    {n} · Nível {items[n]!.level}
                  </b>
                  <p>{items[n]!.info}</p>
                </div>
              ))}
              <div>
                <b>Curas guardadas</b>
                <p>
                  {mine.meds.map((n) => "+" + n).join(" · ") ||
                    "Nenhuma cura guardada."}
                </p>
              </div>
            </div>
            <div className="az-actions az-extra">{opts("bag").map(button)}</div>
          </>
        )}
        {tab === 1 && (
          <>
            <div className="az-list">
              {roster.map((q) => (
                <div key={q.id}>
                  <b>
                    {q.name} · {q.roles.map((n) => roles[n]![0]).join(" + ")}
                  </b>
                  <p>
                    {state[q.state] ?? paths[q.track]} ·{" "}
                    {q.i < 0 ? "Entrada" : "Casa " + (q.i + 1)}
                  </p>
                  <Stats p={q} />
                </div>
              ))}
            </div>
            <div className="az-actions az-extra">
              {opts("social").map(button)}
            </div>
          </>
        )}
        {tab === 2 && (
          <div className="az-list">
            {g.settings.missions
              ? missions.map(([title, info], i) => (
                  <div key={i}>
                    <b>
                      {mine.done.includes(i) ? "✓ " : ""}
                      {title}
                    </b>
                    <p>{info} · 1 PV</p>
                  </div>
                ))
              : "Missões desativadas nesta sala."}
          </div>
        )}
        {tab === 3 && (
          <div className="az-log">
            {g.log.length
              ? g.log.map((l, i) => (
                  <p key={i}>
                    Dia {l.day} · <b>{l.name}</b> · {l.text}
                  </p>
                ))
              : "A partida começou."}
          </div>
        )}
      </section>
    </main>
  );
}
