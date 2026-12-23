<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Admin access: /preferencias, /saude and /canais live under `src/routes/_authenticated/` (email/password login at /auth); admin server functions use `requireOwner` (`src/lib/owner-middleware.ts`, owner e-mail in `src/lib/owner.ts`); public `getPrefs` returns no e-mails. Why: user asked to lock admin pages to the owner.
- Single-user app: preferences live in one `user_preferences` row (id=1), read/written only via server functions with the admin client. Why: personal tool, user asked for no accounts.
- Pure rules (digest selection, send-time due check, Google Calendar link) live in `src/lib/radar.ts` with tests in `src/test/radar-rules.test.ts`. Why: they decide what is sent and when.
- AI: NVIDIA is primary for news summaries/relevance and the email intro; Gemini is reserve and handles daily web search, then plain fallback; gateway only for test emails. Why: user priority and quota resilience.
- Daily e-mail: hourly managed cron hits `/api/public/jobs/daily-digest`; send times are whole hours in America/Sao_Paulo. Why: one cheap hourly check covers any chosen hour.
- Delivery: `runDigest` sends via the linked Gmail connector (gateway, `GOOGLE_MAIL_API_KEY`) from the owner's Gmail; status enviado/erro/sem_destinatarios in `email_sends`. Why: user asked to send from Gmail.
- Look: Warm Editorial kit tokens (bg, line, ink, bronze, sage, panel, Newsreader/Inter) in `src/styles.css`.
- Race grid collection uses public YouTube RSS and only channels.list for unresolved handles plus videos.list in batches of 50; per-source results are upserted immediately. YouTube and Tomada de Tempo have independent daily schedules and durable daily reservations. Why: avoid search quotas and prevent repeated race collection.
- States list covers all 26 states + DF in `src/lib/radar.ts`. Why: user asked for every state.

- News: national RSS and federal/accounting pages run every 2 h; state sources run in daily midnight Brasília groups; Gemini search runs at 06:30. `news-ai.server.ts` tries NVIDIA then Gemini, preserving keyword-only progress on failure. Sources live in `news_sources`, managed at `/fontes`; provider errors stay redacted. Why: bounded, relevant collection.
- System health lives at `/saude` through `loadSystemHealth`: latest runs, sends, active pauses, latest saved news and fixed sources, without recipient addresses. Why: one operational view for collection and delivery failures.
- Race eligibility requires a positive racing-session title for every source and is shared by collection and reading in `isWantedRace`; motorcycle exceptions use the verified source channel ID, never a title match; general sports channels also require a racing title during collection. Why: avoid admitting another channel's motorcycle broadcasts or unrelated sports.
- Fiscal coverage is state-wide: the Tributário filter row is `FISCAL_FILTERS` (Todos, Reforma, Federal + all 27 UFs, dimmed when empty) and the news collector searches a rotating batch of 9 states per run (`stateRotation` in `src/lib/radar.ts`), so every UF is searched within three 2 h runs. Why: user asked the fiscal area to reach every state.
- Scheduled jobs reply 202 and finish via the runtime-owned `waitUntil` in `runInBackground`, with request context as fallback. Why: the scheduler hangs up after ~5 s and cancelled jobs mid-run.
- Daily e-mail retries: up to 3 failed attempts per Brasília day (`digestState`, `MAX_DIGEST_ATTEMPTS`); the 3rd becomes `falha_definitiva`, which shows `DigestAlert` (resend button, kind `reenvio`) on Hoje and Preferências. With no news published today the digest uses recent matching highlights (14-day window) without relaxing saved states/themes (`selectDigestWithFallback`). Every cron run is logged in `job_runs`; database leases protect collection/delivery and email attempts are reserved before preparation. Unknown Gmail outcomes require manual inspection instead of automatic replay. Why: user wants the 07:00 briefing always sent and failures visible.
- YouTube sources are managed on `/canais` (edit, add, on/off); events reference sources by ID; inactive sources are skipped in collection and hidden from the grid; changing the link resets `channel_id` (resolved by `@handle` first). Why: user wants to manage channels without code.
- Collection stages fit the Worker's post-response limit with 15-second whole-source signals and separate schedules; rows and run progress persist after each source. Collection leases expire after ten minutes; stale runs retain prior progress when marked interrupted. Digest lease duration and sending behavior stay unchanged. Why: killed stages must not lose results or block the next round.
- Server build is one file (Nitro `inlineDynamicImports`, also in `rollupConfig.output` to beat the cloudflare preset) in `vite.config.ts`. Why: split `_libs` chunks were circular and crashed the worker.
- State sources may be Google News feeds limited to one official domain (`googleNewsDomain`): the `states` stage keeps keyword-fiscal titles, resolves the original link (`google-news.server.ts`), drops other domains/service screens and dedupes by title. Why: most SEFAZ sites block the server.
