# GAAMbit: where things stand

Everything a new chat needs to carry on. Written Dec 30, 2026 when the work moved from the Agent Manager project to its own project. Keep it current: update it at the end of each working session.

## What it is
A chess game for Ryan's Game Dev Studio: a modern take on and homage to The Chessmaster 2000 (1986). Four modes on one set of rules. "GAAMbit" is the working name; Ryan has not confirmed it and no trademark check has been done. We do not use the Chessmaster name, wizard, art, sound or text.

- **Classic:** blue 1986 screen, one beep, no motion, typed moves (`e2e4`, `Nf3`, `Ng1-f3`; a refusal says why), take back, hint, four levels.
- **Tutorial:** nine short lessons (how each piece moves, check, two mates in one).
- **Modern:** 3D board (three.js, pieces shaped in code), slides and hops, capture sparks, camera turns to the mover in friend mode and laps the king at mate, three music tracks that follow the stage of the game, Duke (a riverfront regular) who speaks 68 recorded lines, friend on the same screen, dragging as well as tapping, captured pieces.
- **Battle** (added Dec 31): the pieces are living characters. They walk, run or ride to their square; each of the 30 capture matchups has its own short fight; the loser leaves the board. Also a checkmate finale, promotion and castling scenes, bored and worried pieces, names for pieces that win twice, grudge matches, a fight album with replays, and fight speed (full, quick, off). A tap skips any show. The plan is `docs/battle.md`.
- **In every mode but Tutorial** (added Dec 31): play White or Black, step back through the game, named openings, a small opening book for the computer, and an unfinished game kept in the browser (one per mode; it asks before wiping one of six or more half-moves).

## Where it lives
- Game repo: https://github.com/gaamryan/gaambit (private). Rules for working in it: `CLAUDE.md`.
- Play (private to Ryan): https://claude.ai/artifact/XpwmGvnDBr7NQCZtw4i5NA, artifact slug `f9a3ddb9-27d6-4ee7-9667-b9dca3b4a473`. To update: `npm run build`, then publish every file in `dist/` to that slug in replace mode.
- Game page and plan: `games/gaambit.md` in https://github.com/gaamryan/game-studio (also `docs/how-we-work.md`, `docs/lessons.md`, `docs/playtesting.md`).
- Studio agents: `gaam-portfolio-manager` skill; the lead is `game-studio`, with nine specialists. Game work is always checked by `game-playtester`, never by whoever made it.
- claude.ai Project for this game: https://claude.ai/code/project/chan_014qB9Q4QEjTukKa6LzMfnFs (created Dec 30, 2026).
- Status board and org chart: `portfolio/STATUS.md` in https://github.com/gaamryan/gaam-hq.

## Ryan's decisions so far
- Dec 30: asked for the game with Classic, Tutorial and Modern modes.
- Dec 30: played the first build, liked it, said to move forward with the Modern plans. Made the repo.
- Dec 30: yes to Suno music (take 1 of each of three tracks; 3 download credits). Approved ElevenLabs.
- Dec 30: asked for the game to have its own project.
- Standing: merging tested PRs is pre-approved. Paid tools need a cost and his yes. Publishing or sharing outside his account needs his yes.

- Dec 31: asked for Battle as an added mode, inspired by Battle Chess (idea only: no characters, art, sound or text copied). Then said to build as much of the idea list as the session allows. That was not a yes to paid tools, so Battle uses free CC0 characters (KayKit), sounds made in code, and Duke's existing lines.

## Waiting on Ryan
0. Battle: are the fights fun, too long, too short? Which ones fall flat? New ringside calls by Duke would cost ElevenLabs credits: estimate and a yes first.
1. Listen in Modern: is "Dusty" the right voice for Duke? Do the three tracks fit? Is music too loud or quiet against the voice? Nobody has heard them in the game yet.
2. Is "GAAMbit" the name?
3. The in-code 3D pieces were reworked for free on Dec 31 (new knight, gold crown and cross on queen and king). Good enough, or price generated ones (Magnific or Meshy)?
4. Two minutes on a real phone: music starting and stopping around Duke on an iPhone, and how Modern and Battle run.

## Done and checked
- Rules match the standard move-count tables; 20 tests pass (`npm test`).
- Playtest robot passes on desktop and phone sizes, all modes (`npm run playtest`).
- Modern (Dec 31): a separate playtester checked it four times across two rounds and the findings were fixed (first round 16, second 11).
- Real clicks in the Firefox engine (1280x800) and the WebKit engine Safari is built on (phone upright, phone sideways, desktop), run on Linux: 3D, music, promotion, mate and Classic all pass. That is not the same as Safari on an iPhone.
- Battle (Dec 31): all 30 fights stepped through and looked at; robot passes on desktop and phone sizes; a separate playtester tried it, and rechecked the fixes. The last three fixes (close checkmates, launches at the board edge, where the "armies did not arrive" note sits) were checked by the maker only.

## Not yet checked
- Nothing tried on a real phone or in real Safari, or inside the artifact frame by us. iPhones ignore volume changes, so music there stops for Duke instead of dipping; that path is written from the rules, not heard.
- Battle: frame rate on a real graphics card or phone.
- Nobody has listened to any sound.

## Open issues
- Battle on the play link: its models are served as downloads. That works for Ryan and invited people, but visitors on a public link would only get the flat board. Host Battle elsewhere before any public release.
- Battle on the play link has not been opened by us; the same build was tested on the build machine.
- 3D on a phone: far squares are about 35 by 23 px. Tapping the piece works, and so does dragging; tapping an empty far square needs care.
- Friend mode: clicks are ignored on purpose while the camera swings round (under a second).
- With no graphics card Battle takes up to half a second per picture until it lowers its own detail, so the robot can time out on its first click there. Run Battle alone, and run it again before calling it a bug.

## How Battle is built
- The move is made in `chess.ts` first and acted out second. `battle3d.ts` runs scripts on its own clock; `finish()` always puts the board back to match the position, so skipping or breaking a show cannot change the game.
- Fights are data in `battle-fights.ts`: change a title, blow or ending there. `LANDS` holds when each blow lands.
- `battle-cast.ts` says which model plays which piece. Models are copied by `tools/battle-assets.mjs` (about 5 MB, loaded only when Battle opens).
- To look at one fight: `__GAME__.debug.fight(attacker, victim, attackerIsBlack)` (1 pawn to 6 king), then `__GAME__.debug.step(seconds)` moves the clock by hand.

## Next, in order
1. Fix what Ryan reports after listening.
2. Recorded piece sounds (wood, felt, clock) from ElevenLabs sound effects. Small cost; estimate first.
3. Online play by room code (turn-based over Supabase; `security-desk` checks it). Not started.
4. A win sting for Modern.
5. Later: famous games to replay, puzzle of the day, a coach that explains a blunder, controller, Spanish.

## Paid assets and accounts (records in `assets.json`)
- Music: Suno v6.1, Ryan's Premier plan. Clips used: opening `4b94ef29-9abd-48c6-83ab-126de8b91848`, middlegame `204a3f23-3bef-455f-8136-c3a80f18b0b3`, endgame `147e3a53-ffe6-4b4d-a2fb-52e8ef9f1c21`. Second takes, unused: `b1b340d2-6392-4c67-bd9f-1d9d7d68a1c1`, `036feb43-590d-4648-a39b-1e79d0a87f79`, `25743ab0-5557-4b9f-959e-0f68e1dd090f`.
- Voice: ElevenLabs `eleven_v4`, library voice "Dusty - Rugged & Gritty" (`7GQ1TcfMyNQDvJ7b012K`), flow `6hd2wYJw7ds1mP6loRtD`, about 1,700 credits. To re-voice: generate a dozen lines per take with `[long pause]` between them, save the flow status answer, run `node tools/duke-voice.mjs <status.json>`.
- Rights: fine for Ryan and friends. Check Suno's and the library voice's terms before any public or paid release.

## How to work on it
```
npm install
npm run typecheck && npm test && npm run build && npm run playtest
```
Then open the screenshots, then a separate playtester. One browser at a time on the cloud machine. Lessons learned go in `docs/lessons.md` in game-studio the same day.
