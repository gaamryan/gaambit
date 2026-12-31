# GAAMbit

A chess game for Ryan's Game Dev Studio: a tribute to the chess programs of 1986, with Classic, Tutorial, Modern and Battle modes. Studio rules are in `gaamryan/game-studio` (`docs/how-we-work.md`); the game's page is `games/gaambit.md` there. The lead's brief is `.claude/agents/game-studio.md` in `gaamryan/gaam-hq`.

- `src/chess.ts` is the rules and the computer player. No browser code in it. Any change needs a test in `tests/`.
- `src/main.ts` is the screen for all four modes. `src/board3d.ts` is Modern's 3D board (three.js, loaded only when Modern opens). `src/battle*.ts` is Battle: `battle3d` the stage, `battle-fights` the 30 fights as data, `battle-cast` the characters (see `docs/battle.md`). `src/duke.ts` is Duke's line sheet. `src/lessons.ts` is the Tutorial as data. `src/openings.ts` is the named openings and the computer's book. `src/ai-worker.ts` runs the computer off the main thread.
- The 64 squares are always real buttons (`[data-sq=e4]`), even in 3D, where they float invisibly over the picture. Keep it that way: it is what makes touch, keyboard, screen readers and the playtest robot work.
- Gameplay randomness goes through `src/kit/rng.ts`, never `Math.random`. `src/kit/` is copied from the studio kit: change it there first.
- Every game exposes `window.__GAME__ = { ready, seed(n), state(), debug }`.
- Nothing is done until it is built, played and looked at: `npm run typecheck && npm test && npm run build && npm run playtest`, then open the screenshots in `playtest-out/`. Then a separate playtester checks it.
- Classic must stay 1986: no motion, one beep, square corners. New shine goes in Modern or Battle.
- Not ours to use: the Chessmaster name, its wizard, art, sound or text.
- Every picture, sound, font and model gets a record in `assets.json`. Paid tools (ElevenLabs, Suno, Magnific) need a cost and Ryan's yes first.
- Private repo, but keep out: secrets, contact details, private facts about real people.
