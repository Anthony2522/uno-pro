// Public metadata only: no room lookup or private data.
export const SOCIAL_PREVIEWS = {
  "universe": {
    "title": "UNO Universe — Um universo de possibilidades",
    "description": "Explore várias versões do jogo UNO. Escolha seu jogo, desafie seus amigos e transforme cada partida em uma experiência única.",
    "image": "uno-universe-share.jpg",
    "alt": "UNO Universe com cartas ao redor de um buraco negro",
    "name": "UNO Universe"
  },
  "uno": {
    "title": "UNO Pro — O clássico levado a outro nível",
    "description": "Novas cartas, regras personalizáveis e possibilidades infinitas. Desafie seus amigos ou enfrente bots.",
    "image": "uno-pro-share.jpg",
    "alt": "UNO Pro com cartas e efeitos de luz azul e roxa",
    "name": "UNO Pro"
  },
  "dos": {
    "title": "DOS Pro — Dobre as possibilidades",
    "description": "Jogue essa variante do UNO. Combine cartas, explore novas estratégias e surpreenda seus adversários.",
    "image": "dos-pro-share.jpg",
    "alt": "DOS Pro com cartas e chamas vermelhas e laranjas",
    "name": "DOS Pro"
  }
};
export function previewForPath(pathname) {
  if (/^\/dos(?:\/|$)/.test(pathname)) return SOCIAL_PREVIEWS.dos;
  if (/^\/(?:uno|sala)(?:\/|$)/.test(pathname)) return SOCIAL_PREVIEWS.uno;
  return SOCIAL_PREVIEWS.universe;
}
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderSocialPreview(html, url, origin) {
  const preview = previewForPath(url.pathname);
  const image = origin + "/" + preview.image;
  // Preserve DOS invite query; do not expose unrelated query parameters.
  const page = new URL(origin);
  page.pathname = url.pathname;
  const room = url.searchParams.get("room");
  if (preview === SOCIAL_PREVIEWS.dos && room && /^D[A-F0-9]{6}$/i.test(room)) page.searchParams.set("room", room);
  const values = {
    description: preview.description,
    "theme-color": preview === SOCIAL_PREVIEWS.universe ? "#08080a" : preview === SOCIAL_PREVIEWS.dos ? "#281111" : "#080F2C",
    "og:site_name": preview.name,
    "og:title": preview.title,
    "og:description": preview.description,
    "og:url": page.href,
    "og:image": image,
    "og:image:secure_url": image,
    "og:image:alt": preview.alt,
    "twitter:title": preview.title,
    "twitter:description": preview.description,
    "twitter:image": image
  };
  return html.replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeHtml(preview.title) + "</title>")
    .replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*(")/g,
      (match, before, key, after) => Object.hasOwn(values, key) ? before + escapeHtml(values[key]) + after : match);
}
