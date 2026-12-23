// Public metadata only: no room lookup or private data.
export const SOCIAL_PREVIEWS = {
  "universe": {
    "title": "UNO Universe",
    "description": "Jogue diferentes versões do UNO",
    "image": "uno-universe-share-v2.jpg",
    "alt": "UNO Universe com cartas ao redor de um buraco negro",
    "name": "UNO Universe"
  },
  "uno": {
    "title": "Jogue UNO pro: o UNO melhorado",
    "description": "Joguem online ou contra bots",
    "image": "uno-pro-share-v2.jpg",
    "alt": "UNO Pro com cartas e efeitos de luz azul e roxa",
    "name": "UNO Pro"
  },
  "dos": {
    "title": "Jogue Dos pro",
    "description": "Uma variante divertida do UNO",
    "image": "dos-pro-share-v2.jpg",
    "alt": "DOS Pro com cartas e chamas vermelhas e laranjas",
    "name": "DOS Pro"
  },
  "detetives": {
    "title": "Detetives — UNO Universe",
    "description": "Reúna pistas, investigue locais e desvende o caso com seus amigos.",
    "image": "detetives-share-v2.jpg",
    "alt": "Logo dourada do Detetives com lupa, chapéu e ornamentos",
    "name": "Detetives"
  },
  "mercy": {
    "title": "UNO No Mercy — o UNO do caos",
    "description": "Ataques implacáveis, combos e eliminações. Desafie seus amigos ou bots e sobreviva ao caos.",
    "image": "no-mercy-share-v2.jpg",
    "alt": "UNO No Mercy com espada, cartas de ataque e fundo vermelho",
    "name": "UNO No Mercy"
  }
};
// Invitation copy is deliberately separate from public game/lobby copy.
export const INVITE_PREVIEWS = {
  unoInvite: {
    ...SOCIAL_PREVIEWS.uno,
    title: "Você foi convidado para jogar UNO Pro!",
    description: "Entre na sala, desafie seus amigos e prepare-se para o caos."
  },
  dosInvite: {
    ...SOCIAL_PREVIEWS.dos,
    title: "Você foi convidado para jogar DOS Pro!",
    description: "Entre na sala e mostre sua estratégia nas cartas."
  },
  detectiveInvite: {
    ...SOCIAL_PREVIEWS.detetives,
    title: "Você foi convidado para jogar Detetives!",
    description: "Entre na sala para investigar um novo caso com seus amigos."
  },
  mercyInvite: {
    ...SOCIAL_PREVIEWS.mercy,
    title: "Você foi desafiado no UNO No Mercy!",
    description: "Entre na sala e prepare-se para a discórdia. Aqui, amizade não garante misericórdia."
  }
};
const validDetectiveRoom = room => typeof room === "string" && /^I[A-F0-9]{6}$/i.test(room);
const validDosRoom = room => typeof room === "string" && /^D[A-F0-9]{6}$/i.test(room);
const validMercyRoom = room => typeof room === "string" && /^M[A-F0-9]{6}$/i.test(room);
export function previewForPath(pathname, searchParams = new URLSearchParams()) {
  if (/^\/detetives(?:\/|$)/.test(pathname)) return validDetectiveRoom(searchParams.get("room")) ? INVITE_PREVIEWS.detectiveInvite : SOCIAL_PREVIEWS.detetives;
  if (/^\/no-mercy(?:\/|$)/.test(pathname)) {
    return validMercyRoom(searchParams.get("room")) ? INVITE_PREVIEWS.mercyInvite : SOCIAL_PREVIEWS.mercy;
  }
  if (/^\/dos(?:\/|$)/.test(pathname)) {
    return validDosRoom(searchParams.get("room")) ? INVITE_PREVIEWS.dosInvite : SOCIAL_PREVIEWS.dos;
  }
  if (/^\/sala\/[A-Z0-9]{6}\/?$/i.test(pathname)) return INVITE_PREVIEWS.unoInvite;
  if (/^\/(?:uno|sala)(?:\/|$)/.test(pathname)) return SOCIAL_PREVIEWS.uno;
  return SOCIAL_PREVIEWS.universe;
}
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderSocialPreview(html, url, origin) {
  const preview = previewForPath(url.pathname, url.searchParams);
  const image = origin + "/" + preview.image;
  // Preserve valid invite queries; do not expose unrelated query parameters.
  const page = new URL(origin);
  page.pathname = url.pathname;
  const room = url.searchParams.get("room");
  if (preview.name === "Detetives" && validDetectiveRoom(room)) page.searchParams.set("room", room);
  if (preview.name === "DOS Pro" && validDosRoom(room)) page.searchParams.set("room", room);
  if (preview.name === "UNO No Mercy" && validMercyRoom(room)) page.searchParams.set("room", room);
  const values = {
    description: preview.description,
    "theme-color": preview === SOCIAL_PREVIEWS.universe ? "#08080a" : preview.name === "DOS Pro" ? "#281111" : preview.name === "UNO No Mercy" ? "#24090d" : preview.name === "Detetives" ? "#191209" : "#080F2C",
    "og:site_name": preview.name,
    "og:title": preview.title,
    "og:description": preview.description,
    "og:url": page.href,
    "og:image": image,
    "og:image:secure_url": image,
    "og:image:alt": preview.alt,
    "og:image:type": "image/jpeg",
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:type": "website",
    "twitter:card": "summary_large_image",
    "twitter:title": preview.title,
    "twitter:description": preview.description,
    "twitter:image": image
  };
  return html.replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeHtml(preview.title) + "</title>")
    .replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*(")/g,
      (match, before, key, after) => Object.hasOwn(values, key) ? before + escapeHtml(values[key]) + after : match);
}
