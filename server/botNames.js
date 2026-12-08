// Nomes fornecidos no PDF do jogador. Sempre sorteados sem repetição na sala.
export const BOT_NAMES=[
  "Ratão",
  "Tubarão de Chinelo",
  "Seu Pai",
  "Manoel Gomes",
  "Agiota de Taubaté",
  "Tonhão da Kombi",
  "Calabreso",
  "Jubileu",
  "Zé da Manga",
  "Xandão",
  "Mãe do ADM",
  "Carlinhos",
  "Jorginho do Gás",
  "Pipokinha",
  "CLT",
  "Cleberson",
  "Arrogante",
  "Palio 2008",
  "Tigrinho",
  "Pablo Marçal",
  "Seu Madruga",
  "Geladeira Duas Portas",
  "CR7",
  "Perigo da Silva",
  "Luciano Huck",
  "Fiscal do ENEM",
  "Zé Pequeno",
  "Amostradinho",
  "Boca de Sacola",
  "Vorcaro",
  "Zé Gotinha",
  "Cebolinha",
  "Jão",
  "Obama",
  "Quico",
  "Dom Pedro II"
];
// Apelidos próprios são mantidos idênticos em ambos os idiomas.
export const BOT_NAMES_EN=BOT_NAMES;

export function pickBotName(used=[],rng=Math.random){
  const taken=new Set(Array.from(used,n=>String(n).toLocaleLowerCase("pt-BR")));
  const choices=BOT_NAMES.filter(n=>!taken.has(n.toLocaleLowerCase("pt-BR")));
  return choices[Math.floor(rng()*choices.length)]??"Bot";
}
