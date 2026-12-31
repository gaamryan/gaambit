# GAAMbit: where things stand

Everything a new chat needs to carry on. Written Dec 30, 2026 when the work moved from the Agent Manager project to its own project. Keep it current: update it at the end of each working session.

## What it is
A chess game for Ryan's Game Dev Studio: a modern take on and homage to The Chessmaster 2000 (1986). Four modes on one set of rules. "GAAMbit" is the working name; Ryan has not confirmed it and no trademark check has been done. We do not use the Chessmaster name, wizard, art, sound or text.

- **Classic:** blue 1986 screen, one beep, no motion, typed moves (`e2e4`, `Nf3`), take back, hint, four levels.
- **Tutorial:** nine short lessons (how each piece moves, check, two mates in one).
- **Modern:** 3D board (three.js, pieces shaped in code), slides and hops, capture sparks, camera turns to the mover in friend mode and laps the king at mate, three music tracks that follow the stage of the game, Duke (a riverfront regular) who speaks 68 recorded lines, friend on the same screen.
- **Battle** (added Dec 31): the pieces are living characters. They walk, run or ride to their square; each of the 30 capture matchups has its own short fight; the loser leaves the board. Also a checkmate finale, promotion and castling scenes, bored and worried pieces, names for pieces that win twice, grudge matches, a fight album with replays, and fight speed (full, quick, off). A tap skips any show. The plan is `docs/battle.md`.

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
3. Generated 3D pieces (Magnific or Meshy, paid) or keep improving the in-code ones? The knight is the weakest; queen and king look alike at phone size.

## Done and checked
- Rules match the standard move-count tables; 13 tests pass, 5 of them for Battle (`npm test`).
- Playtest robot passes on desktop and phone sizes (`npm run playtest`); the plan covers all three modes, promotion, take back, a head-click capture in 3D, music and voice state.
- Two full playtests by a separate agent (Dec 30). All "broken" findings fixed.

- Battle (Dec 31): all 30 fights stepped through and looked at; robot passes on desktop and phone sizes; a separate playtester tried it, and rechecked the fixes. The last three fixes (close checkmates, launches at the board edge, where the "armies did not arrive" note sits) were checked by the maker only.

## Not yet checked
- Battle: frame rate on a real graphics card or phone, how any of its sounds sound, long games.
- The playtester has not re-run since: the 3D fixes (head clicks, worker fallback, camera side), music, or voice.
- Nothing tried on a real phone, in Safari or Firefox, or inside the artifact frame by us.
- Nobody has listened to any sound.

## Open issues
- Battle on the play link: its models are served as downloads. That works for Ryan and invited people, but visitors on a public link would only get the flat board. Host Battle elsewhere before any public release.
- Battle on the play link has not been opened by us; the same build was tested on the build machine.
- 3D on a phone: far squares are about 35 by 23 px. Tapping the piece works; tapping an empty far square needs care.
- Friend mode, Modern and Battle: a click during the 0.9 s camera turn can be dropped.
- Flat board: no drag to move; no way to step back through a finished game; board does not flip for Black; games are wiped without asking (New game, Menu, changing Opponent, reload).
- Typed moves: `Ng1-f3`, bare `a8` for a promotion, and ambiguous `Nd2` are refused without a helpful reason.
- Modern loads the flat board first, then swaps to 3D when the 580 KB file arrives.
- You are always White against the computer.

## How Battle is built
- The move is made in `chess.ts` first and acted out second. `battle3d.ts` runs scripts on its own clock; `finish()` always puts the board back to match the position, so skipping or breaking a show cannot change the game.
- Fights are data in `battle-fights.ts`: change a title, blow or ending there. `LANDS` holds when each blow lands.
- `battle-cast.ts` says which model plays which piece. Models are copied by `tools/battle-assets.mjs` (about 5 MB, loaded only when Battle opens).
- To look at one fight: `__GAME__.debug.fight(attacker, victim, attackerIsBlack)` (1 pawn to 6 king), then `__GAME__.debug.step(seconds)` moves the clock by hand.

## Next, in order
1. Fix what Ryan reports after listening.
2. Recorded piece sounds (wood, felt, clock) from ElevenLabs sound effects. Small cost; estimate first.
3. Playtester re-check of the whole Modern build.
4. Online play by room code (turn-based over Supabase; `security-desk` checks it). Not started.
5. Better 3D pieces. A win sting. Play as Black.
6. Later: opening names as you play them, famous games to replay, puzzle of the day, a coach that explains a blunder, controller, Spanish.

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
