# Fiscal Paddock Pulse

"preciso de um sistema que sirva como agregador de noticias, leis e informaçoes fiscais e tributarias, que eu consigo escolher os estado, quantidade de informaçoes e horarios para receber em meu email todo dia... eu quero poder escolher todas essa informaçoes no app... e se possivel escolher outros tipos de informaçao e noticias tbm, tudo no aplicativo... uma area destinada ao automobilismo, que mostre todas as transmiçoes brasileiras de automobilismo real e virtual, e que com isso eu consiga marcar oq quero assistir direto na minha agenda google... quero usar o gemini entao"

# Locked
- Visual Direction: "Warm Editorial & Minimal" (direction_id: warm-editorial). Fundo marfim/linho suave (#F9F8F6), cartões brancos com sombras orgânicas e bordas ultrafinas (#EAE7E1), acentos em bronze (#9A5B32) e verde sálvia (#4A7C59). Tipografia elegante com títulos serifados contemporâneos (Newsreader ou Merriweather) e dados/controles em sans-serif limpa (Inter).
- Módulos Principais:
  1. Radar Fiscal & Tributário: feed de notícias e normas fiscais, com filtros rápidos por estado (SP, RJ, MG, etc. e Nacional/Federal), tags de tributos (ICMS, IBS, CBS, ISS), resumo executivo em 2 a 3 tópicos práticos e tempo de leitura.
  2. Grade de Automobilismo BR (Real & Virtual): programação de transmissões no Brasil (F1, Stock Car, Copa Truck, Porsche Cup na TV como Band/BandSports/SporTV, e ligas virtuais no YouTube/Twitch como iRacing IRB Esports e F1BC), com filtro por categoria e botão "Adicionar ao Google Agenda" para cada evento.
  3. Painel de Preferências e Alertas: tela onde o usuário define seus estados de interesse, categorias adicionais (Trabalhista, Societário, Contábil, Economia), limite de notícias diárias, horário de envio (ex: 08:00 BRT), destinatários de e-mail e botão "Disparar E-mail Teste Agora".
- Integração Google Agenda: botão com 1 clique gerando link oficial de evento do Google Calendar (action=TEMPLATE) com título, data/hora no fuso de Brasília, canal de transmissão na descrição e lembrete pré-configurado.
- Motor de IA: suporte ao Google Gemini (Gemini 1.5 Flash / Pro) lendo a chave a partir do segredo `GEMINI_API_KEY`. Se a chave não estiver configurada ou falhar, fallback suave para o gateway Lovable AI ou notícias salvas em cache.
- Telas Aprovadas:
  - Desktop: Opção 4 Warm Editorial Minimal (dash-take-warm) e Painel de Preferências (preferencias-alertas).
  - Mobile: Radar Fiscal Celular (mobile-fiscal) e Grade Automobilismo Celular (mobile-paddock), com navegação inferior por abas flutuantes.

# Open
- Backend & Banco de Dados: Lovable Cloud (Supabase) com tabelas para: `news_items` (título, resumo, fonte, url, estado, categoria, tributo, data), `race_events` (categoria_corrida, evento, modalidade real/virtual, data_hora, canal_transmissao, link_transmissao), `user_preferences` (estados selecionados, categorias, horario_envio, volume_noticias, email_destino, ativo).
- Semente de Dados Reais: inicializar o banco com dados fiscais recentes reais de nov/2026 (Reforma Tributária, TJSP ICMS/IBS, NFS-e CGIBS) e eventos reais de automobilismo para a experiência ser rica imediatamente.
- Função de Disparo de E-mail: Edge function simulando/realizando o envio de newsletter em HTML responsivo formatado no estilo Warm Editorial, tanto no botão "Enviar Teste Agora" quanto em rotina agendada.
- Navegação Responsiva: suporte perfeito a desktop (1280x832) e celular (393x764).

build a real working app, not a clickable prototype; the screen and kit files show layout, content and look (a wireframe's, structure only) and are never code to copy. The screens are the moments the user designed, not the whole product. Before building, walk through each flow as its user would and design what the pictures leave out, as a product designer would for this product: the steps a flow needs to finish and how the app responds to what the user does, including the moments its users will actually run into, like waiting on something or finding nothing yet. Add nothing a user of this product would never meet, and keep an app the user wants simple, simple. Never leave a step the product's core flows need as "coming soon", unless the brief says the user chose to. Where such a step needs an outside service, build every part up to it and say in your reply what's left to connect. Fill product gaps only, never a look the design set: an added step reuses the UI kit's tokens, chrome and parts and the nearest designed screen's layout, with no new visual direction. Look at every screen's picture before writing code; design.md says which picture or sheet holds each screen. Open the UI kit's shells and parts HTML for the header, tab bar, composer and components, not only its tokens. Use each finished screen's copy exactly as design.md lists it; never invent copy for one. A wireframe under design.md's Wireframes gives structure only: build it in the design's look, as design.md says. The screens' photos are placeholders for the mockups only: replace every photo design.md lists with the user's own upload for it, else as design.md says (a photo without people re-composed with imagegen--edit_image from it as a reference, a photo of people generated from its brief and never from the photo), and ship no set photo or its URL. Build and check each screen at the canvas it was drawn at: phone 393×764, tablet landscape 1133×744, tablet portrait 744×1133, desktop 1280×832. After building, screenshot the app at those sizes and states, compare each finished screen with its picture, and fix every visual difference you didn't choose; check a wireframe's screen against its structure, never its grey look. End your reply with "Changed from the mockups": each deliberate change and why, and "Added beyond the mockups": each step, state or interaction you built that no screen shows.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://fiscal-paddock-pulse.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a702139a-ce92-46d1-b8d6-f50b009369cf).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
