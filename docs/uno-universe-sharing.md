# UNO Universe — 06/12/2026
- Hall renomeado; fundo decorativo SVG animado, isolado da interface e com respeito a movimento reduzido.
- Metadados Open Graph e Twitter no HTML inicial por rota. Convites mantêm a identidade do respectivo jogo; DOS preserva o código válido na URL canônica.
- Artes fornecidas pelo proprietário em `public/uno-universe-share.jpg` e `public/dos-pro-share.jpg` (JPEG 1200 × 628). Upload verificado por SHA de blob idêntico ao dos arquivos preparados localmente. A imagem existente de UNO permanece.
- Validar npm run typecheck, npm run build, npm test e prévias reais de WhatsApp após deploy. Sem mudanças nos motores ou nas regras.

## Prévias v2
- As artes aprovadas originais continuam em `public/*-share.jpg`. O build recorta levemente as bordas para 1200 × 630, sem alterar o desenho, gerando `*-share-v2.jpg` com JPEG de alta qualidade e limite conservador de 250 KB.
- Textos de prévia mais curtos; metadados OG/Twitter completos e Content-Length para requisições GET/HEAD.
- A URL nova da imagem evita reutilizar a imagem antiga em cache quando o HTML é consultado novamente. Para testar uma URL ainda não compartilhada, acrescente `?v=2` (ou `&v=2` nos convites DOS). O destino permanece igual. O tamanho visual final da prévia é uma escolha do WhatsApp e não pode ser imposto pelo site.

## Convites de sala
- `/sala/<código>` e `/dos?room=<código DOS>` têm textos próprios de convite, independentes dos lobbies. As imagens continuam as mesmas de cada jogo.
- UNO: Você foi convidado para jogar UNO Pro! — Entre na sala, desafie seus amigos e prepare-se para o caos.
- DOS: Você foi convidado para jogar DOS Pro! — Entre na sala e mostre sua estratégia nas cartas.
- Os testes de unidade e de produção conferem cada convite e cada lobby separadamente. Não incluir nomes de jogadores ou informações da sala nos metadados públicos.
