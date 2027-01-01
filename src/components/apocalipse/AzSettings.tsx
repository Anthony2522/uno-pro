import {
  type Settings,
  roles,
  tiles,
  items,
  events,
  effects,
  missions,
  categories,
} from "../../../server/apocalipse/game.js";
export function AzSettings({
  settings: s,
  onChange,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
}) {
  return (
    <fieldset className="az-settings">
      <legend>Tabuleiro</legend>
      <div>
        {(["normal", "quick"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={s.board === k}
            onClick={() => onChange({ ...s, board: k })}
          >
            {k === "normal" ? "Normal" : "Rápido"}
            <small>
              {k === "normal" ? "Cidade completa" : "Trajeto curto"}
            </small>
          </button>
        ))}
      </div>
      {(["missions", "duels", "pairs"] as const).map((k, i) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={s[k]}
            onChange={() => onChange({ ...s, [k]: !s[k] })}
          />
          {
            [
              "Missões valendo PV",
              "Duelos mortais na cidade",
              "Duplas na zona azul",
            ][i]
          }
        </label>
      ))}
    </fieldset>
  );
}
export function AzManual() {
  return (
    <section className="az-manual">
      <p>
        O vírus da Esfera de Anúbis tomou a cidade. Depois de meses no abrigo,
        vocês captam pelo rádio um aviso de resgate. Formem alianças ou
        arrisquem a fuga sozinhos.
      </p>
      <p>
        O primeiro resgate vale 5 PV e o segundo vale 3. O jogo termina quando
        todos escapam ou deixam de ser sobreviventes. Vence quem tiver mais PV.
        Em empate, prevalece a ordem de resgate e depois a vida restante.
      </p>
      <p>
        Na sua vez, confira a mochila e as habilidades, jogue o dado e resolva a
        casa. Toque em uma casa para ver o que ela faz. Use <b>Encerrar vez</b>{" "}
        quando terminar.
      </p>
      <details>
        <summary>Sobrevivência e fuga</summary>
        <p>
          O sorteio entre oito profissões define os bônus e a ordem da rodada.
          Cada especial pode ser usada uma vez. Você começa com 100 de vida e 30
          suprimentos. Cada rodada vale um dia. Depois do portão, consome um
          suprimento por dia ou perde 10 de vida. Na cidade, recebe mais 10 e
          passa a comprar ações vermelhas.
        </p>
        <p>
          As casas de parada interrompem o movimento. O caminho final leva ao
          barco, trem ou avião. O esgoto permite escolher. Nos trechos
          circulares, caia na seta amarela ou em uma casa de saída para deixar o
          circuito. No rápido, escolha uma via ao sair do abrigo. Na primeira
          tentativa de resgate, 1 ou 6 faz você recuar 12 casas. A segunda
          tentativa garante a fuga.
        </p>
        <p>
          Uma mordida inicia uma contagem até a transformação. Quem morre sem
          infecção volta como zumbi depois de cinco dias, pode perseguir e
          morder uma vez a até uma casa de distância. No tabuleiro normal, a
          perseguição começa depois que um sobrevivente avança pelo menos oito
          casas em uma rota de fuga. O carniceiro pode atacar e ganhar 2 PV por
          eliminação.
        </p>
      </details>
      <details>
        <summary>Combate e itens</summary>
        <p>
          Você ataca primeiro contra um inimigo. O dado soma os bônus da
          profissão e dos itens. Se o inimigo sobreviver, ele revida. As curas
          guardadas só ficam disponíveis após o movimento e a luta.
        </p>
        <p>
          Na cidade, quem desafia começa o duelo. Os dois jogadores alternam os
          ataques e podem encerrar a luta se ambos aceitarem a trégua. Em
          qualquer combate, você pode gastar seu ataque para tentar fugir. Cada
          lado rola um dado. Se vencer, você escapa ileso. Se empatar, recebe um
          golpe e escapa. Se perder, recebe dois golpes e a luta continua.
        </p>
        <p>
          Escolha dois baralhos antes de revelar os itens e fique com um deles
          ou devolva ambos. Você leva um item de cada nível. A mochila dobra
          esse limite. Para usar o curativo, ative a proteção antes de sofrer
          dano.
        </p>
      </details>
      <details>
        <summary>Outros sobreviventes</summary>
        <p>
          Na mesma casa, ofereça doações ou negocie suprimentos, curas, itens e
          PV. Em zonas azuis, convide alguém para uma dupla. A dupla compartilha
          recursos e um peão, alterna o controle a cada dia e consome dois
          suprimentos. A outra pessoa precisa aceitar. Com um suprimento a dupla
          perde 5 de vida. Sem comida, perde 10.
        </p>
        <p>
          Os eventos duram três rodadas e agem no começo da vez. Um novo evento
          substitui o anterior.
        </p>
        <p>
          Armadilhas verdes anulam bônus, vermelhas repetem perigos e brancas
          interrompem a passagem.
        </p>
      </details>
      {Object.entries({
        Profissões: roles,
        "Casas e estruturas": Object.values(tiles),
        "Missões · 1 PV cada": missions,
        "Eventos e efeitos": Object.entries({ ...events, ...effects }),
        Itens: Object.entries(items).map(([name, v]) => [
          name,
          categories[v.category] + " · Nível " + v.level + " · " + v.info,
        ]),
      }).map(([title, rows]) => (
        <details key={title}>
          <summary>{title}</summary>
          {rows.map(([name, info]) => (
            <p key={name}>
              <b>{name}</b> · {info}
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
