const MESSAGES: Record<string, string> = {
  SIGN_IN_IN_PROGRESS: "Já há um login em andamento.",
  GOOGLE_NOT_CONFIGURED: "Login Google indisponível.",
  GOOGLE_VERIFICATION_UNAVAILABLE: "O Google está indisponível. Tente novamente.",
  INVALID_GOOGLE_TOKEN: "Não foi possível confirmar sua conta Google. Tente novamente.",
  INVALID_GOOGLE_CHALLENGE: "O login Google expirou. Tente novamente.",
  GOOGLE_ALREADY_LINKED: "Esta conta Google já está vinculada a um perfil. Entre com ela pela tela inicial.",
  PHOTOS_NOT_CONFIGURED: "O envio de fotos está indisponível. Você pode escolher uma foto do acervo.",
  INVALID_PHOTO: "Escolha uma imagem JPG, PNG ou WebP válida.",
  PHOTO_TOO_LARGE: "A foto ficou muito grande. Tente outra imagem.",
  PAYLOAD_TOO_LARGE: "O envio excede o limite de tamanho.",
  RATE_LIMITED: "Muitas tentativas. Aguarde um instante.",
  DEV_ACCESS_DENIED: "Apenas o administrador autenticado pode fazer isso.",
  INVALID_SESSION: "Sua sessão expirou. Informe seu apelido novamente.",
  INVALID_NAME: "O apelido precisa ter de 2 a 18 caracteres.",
  INVALID_ROOM_NAME: "O nome da sala precisa ter de 2 a 32 caracteres.",
  INVALID_MAX_PLAYERS: "Escolha entre 2 e 20 jogadores.",
  INVALID_STARTING_CARDS: "Escolha entre 2 e 30 cartas iniciais.",
  INVALID_RULE_SETTINGS: "Confira as regras selecionadas para esta sala.",
  ROOM_NOT_FOUND: "Sala não encontrada. Confira o código ou o link do convite.",
  ROOM_FULL: "Esta sala está cheia.",
  GAME_STARTED: "A partida já começou nesta sala. Aguarde o fim da rodada ou entre em outra sala.",
  NOT_HOST: "Só o anfitrião pode fazer isso.",
  NOT_ENOUGH_PLAYERS: "São necessários pelo menos 2 jogadores para começar.",
  NOT_MEMBER: "Você não está mais nesta sala.",
  NOT_YOUR_TURN: "Calma! Ainda não é a sua vez.",
  CARD_NOT_IN_HAND: "Essa carta não está na sua mão.",
  INVALID_CARD: "Essa carta não combina com a mesa.",
  MUST_PLAY_DRAWN: "Depois de comprar, só dá para jogar a carta comprada ou passar.",
  COLOR_REQUIRED: "Escolha uma cor para o coringa.",
  DETECTIVE_COLOR_PENDING: "Aguarde o Detetive terminar a escolha do adversário e da cor.",
  DETECTIVE_TARGET_PENDING: "Escolha primeiro o adversário.",
  DETECTIVE_NOT_PENDING: "Não há uma escolha do Detetive pendente para você.",
  INVALID_DETECTIVE_TARGET: "Escolha um adversário que ainda esteja na partida.",
  WILD_COLOR_PENDING: "Aguarde a escolha de cor do coringa.",
  WILD_COLOR_NOT_PENDING: "Não há cor de coringa pendente para você.",
  VORTEX_RESOLVING: "O Vórtice ainda está puxando cartas.",
  ALREADY_DRAWN: "Você já comprou nesta vez.",
  MUST_DRAW_FIRST: "Compre uma carta antes de passar.",
  UNO_NOT_ALLOWED: "Você só pode gritar UNO com 1 carta (ou com 2, na sua vez).",
  CATCH_NOT_ALLOWED: "Tarde demais! Não dá mais para pegar esse jogador.",
  GAME_NOT_ACTIVE: "Não há partida em andamento.",
  DEALING_CARDS: "Aguarde a distribuição inicial das cartas.",
  ROUND_ENDING: "A rodada já terminou. Aguarde a exibição da última carta.",
  INVALID_COMBO: "Essa carta não continua a sequência.",
  CUT_NOT_ALLOWED: "Não é possível cortar agora.",
  CUT_TOO_EARLY: "Aguarde dois segundos depois da carta aparecer para cortar.",
  CUT_COOLDOWN: "Aguarde quatro segundos antes de tentar outro corte.",
  NINE_ACTIVE: "Aguarde a rodada do 9 terminar.",
  SKIP_DECISION_PENDING: "Escolha aceitar o bloqueio ou usar Negação antes de jogar.",
  SKIP_NOT_PENDING: "Não há bloqueio pendente para você.",
  NEGATION_NOT_IN_HAND: "Você precisa ter a carta Negação.",
  NEGATION_NOT_ALLOWED: "Não existe um efeito que a Negação possa cancelar agora.",
  POWERLESS_NUMBER_ONLY: "Sem Poderes: durante esta vez, só pode jogar cartas numéricas.",
  LOCK_COLOR_ONLY: "Cadeado: nesta vez só pode jogar cartas da cor exigida, sem coringas. Use Negação para cancelar.",
  INVALID_WINNERS: "Escolha uma quantidade válida de vencedores.",
  ANNOUNCEMENT_WAIT: "A animação não impede ações; tente novamente.",
  NINE_NOT_ALLOWED: "Você não pode apertar 9 agora.",
  MUST_COUNTER_OR_DRAW: "Rebata com +2 ou +4 ou aceite comprar as cartas.",
  ALREADY_PLAYED: "Você já jogou cartas; termine sua vez.",
  NOTHING_TO_ACCEPT: "Não há cartas acumuladas para comprar.",
  NOT_BOT: "Esse jogador não é um bot.",
  NETWORK: "Problema de conexão. Verifique sua internet e tente novamente.",
};

export class GameError extends Error {
  code: string;
  constructor(code: string, raw?: string) {
    super(MESSAGES[code] ?? raw ?? "Algo deu errado. Tente novamente.");
    this.code = code;
  }
}

export function toGameError(err: unknown): GameError {
  if (err instanceof GameError) return err;
  const raw = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return new GameError(code, raw);
  if (/fetch|network|Failed to|Load failed|timeout/i.test(raw)) return new GameError("NETWORK", raw);
  return new GameError("UNKNOWN", raw);
}

export function errorMessage(err: unknown): string {
  return toGameError(err).message;
}