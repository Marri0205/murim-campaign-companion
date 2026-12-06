# src/lib: solo access and social rules
- `solo_grants` and `solo_codes` are written only by `src/lib/solo-access.functions.ts` (owner creates one-time codes stored as hashes; admins redeem; owner approves): free solo play can never be self-granted from the browser.
- Who may message whom is `can_message()` in the database, used by the `messages` insert policy; a new kind of contact is added there and in `my_contacts()`, never only in the screen.
- Online status is computed inside `my_contacts()` (accepted friend, `show_online`, not `ghost_mode`, seen in the last 5 minutes); `social_settings.last_seen_at` is never readable by other users, so privacy cannot be bypassed from the browser.
- Messages and contacts refresh by polling (`refetchInterval`), not realtime: keeps the realtime setup limited to campaign tables.
- A campaign belongs to one game through `campaigns.system_id` (null is Murim, like characters); `guard_character_campaign_game` refuses characters of another game for everyone, and screens use `fitsCampaign()`/`gameOf()` in `src/lib/games.ts`: games never mix.
- Character name generators are per game in `src/lib/names.ts` (`randomName(theme)`; unknown or custom themes get plain names): a new built-in game adds its style there.
- How a character grows stronger is `standing(theme, character)` in `src/lib/power.ts` (rank text and proficiency; `characters.power` is the per-game number, locked in `guard_character_update`): only Murim has realms and stages, so sheets and server rolls read rank and proficiency from it, never from `realm` directly.
