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

## Murim app rules
- Game rules (caps, starting values, realms, dice, Ki spending) live as pure functions in `src/lib/game.ts` with tests in `src/test/game.test.ts`: UI and data code import them, so a rule changes in one place.
- Signed-in data access goes through the browser client in `src/lib/data.ts`; authorization is enforced in the database (RLS plus the `guard_character_*` triggers), never only in the UI.
- A character's list data (techniques, shadows, inventory, bonds, factions) is stored as JSON columns on `characters`: one row per sheet keeps live sync to a single update.
- Player-vs-Dungeon-Master permissions on a character are decided by `guard_character_update`; a new locked field must be added there as well as hidden in the sheet.
- Campaign screens call `useCampaignRealtime(campaignId)` once per page and use query keys starting `["campaign", id]` or `["campaign-characters", id]`, which that hook refreshes.
- The app is dark-only; colors and fonts are tokens in `src/styles.css` (`gold`, `crimson`, `violet`, `hp`, `ki`).
- Dungeon Master AI helpers (`generateWorld`, `generateOpening` in `src/lib/ai.functions.ts`) are server-side, DM-only and return structured JSON the browser saves through RLS. Solo play (`soloTurn`, `src/lib/solo.functions.ts`) alone writes `solo_adventures`, server-side, so its daily turn cap cannot be bypassed. Every solo turn is gated server-side by `soloAllowed()` (`src/lib/solo.ts`): owner role, a `solo_grants` row or a running solo pass; the admin role is deliberately not enough.
- Admin role is granted only by `redeemAdminCode` (`src/lib/admin.functions.ts`), which compares against the `ADMIN_ACCESS_CODE` secret server-side; the code never appears in source.
- Custom games (`game_systems`) are free to create; the insert policy only checks ownership. Publishing one (`is_public`) is the paid right, enforced by `guard_game_system_public`, never only in the UI.
- Custom rule sets change labels and stats through `rulesFor()` in `src/hooks/use-systems.ts`; screens read a character through it instead of Murim constants.
- Map terrain is one string of tile characters defined in `src/lib/world.ts`; NPC details (`npcs`) are Dungeon-Master-only while `map_tokens` are visible to the party.
- Profile and rule-set reads are scoped to owners and campaign relationships in RLS; `characters_guard_system_access` checks new rule-set assignments to prevent gaining private-rule access by attaching a guessed ID.
- Skill checks are rolled on the server by `rollSkillCheck` (`src/lib/checks.functions.ts`); it alone writes `secret_discoveries`, so players cannot reveal `map_secrets` (Dungeon-Master-only) by faking a roll.
- Carry weight and its roll penalties are `encumbrance()`/`checkSpec()` in `src/lib/game.ts`; every d20 check, browser or server, builds its roll through `checkSpec` so load applies everywhere.
- Body weight (`characters.body_weight`) plus carried weight shifts Strength and Dexterity rolls through `weightShift()`, carried inside `encumbrance()`'s result: one load object reaches every roll.
- The live map is the single `campaign_maps` row; `saved_maps` holds Dungeon Master copies (terrain plus a JSON snapshot of hidden things) that are copied back on load, so realtime stays on one row.
- Mount and summon tokens point at their character through `map_tokens.owner_character_id` (`character_id` stays unique for the character's own token); player move rights are RLS policies on that column.
- `campaign_activity` is written only by the `characters_log_additions` trigger; a new JSON list on `characters` must be added there to show in the Dungeon Master's log.
- The site is "DND Plus"; its built-in games are `GAMES` in `src/lib/games.ts`, each a `game_systems` row with `is_builtin` and a `theme` whose colors are the `:root[data-game]` blocks in `src/styles.css`, applied by `useGameTheme`: a new game needs all three.
- `subscriptions` (the $25-a-month public plan, one per game) is written only by the signed payment webhook (`src/routes/api/public/payments/webhook.ts`), which also flips `is_public`; the browser can never grant itself a paid right.
- `RACES` (`src/lib/races.ts`, canon-only for licensed games; `raceIsOpen()` allows typed races) and ready-made maps (`src/lib/base-maps.ts`: terrain shapes plus switchable `places`) are per game: a new built-in game adds to both. `race`, `height`, `body_weight` are locked in `guard_character_update`.
- Named places on a map are the `landmarks` JSON on `campaign_maps` (copied to `saved_maps`), read through `toLandmarks()`: the live map stays one row.
- Phones use the bottom tab bar in `_authenticated/route.tsx`; a new main section is added to its `NAV` (max four fit). Messages sits in the header instead, with the unread badge.
- The site owner is the `owner` value of `app_role` in `user_roles`, separate from `admin`: owner-only actions check it server-side.
- Solo-pass grants, messaging, friends, online-status and one-game-per-campaign rules are in `src/lib/AGENTS.md`: keeps this file short.
