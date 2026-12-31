# Battle mode: the plan (one page)

**The feeling:** I can't wait to see what happens when my pawn takes his queen.

**What it is:** the same chess, on the same rules (`chess.ts`), with the pieces alive. The Living Crown (White) plays the Bone Court (Black). They walk, run or leap to their squares. A capture is a real fight, and the loser is gone.

| Piece | Living Crown | Bone Court |
| --- | --- | --- |
| Pawn | squire with a spear | skeleton footsoldier |
| Knight | armoured knight on horseback | hooded rider on a black horse |
| Bishop | robed priest in a mitre, sun staff | bone priest in a dark mitre, skull staff |
| Rook | a castle tower with arms and legs | the same, in dark stone, with a golem inside |
| Queen | crowned sorceress | crowned necromancer |
| King | red-bearded king, big sword | skeleton king, big axe |

**Rules we hold to**
- The move is decided first and shown second. Nothing on screen can change the game, and a skipped or broken fight can never leave the board wrong.
- Any tap during a fight skips it. Fights: full, quick or off. "Reduce motion" on the device starts at off.
- Thirty matchups (six attackers, five victims), each its own fight, written as data in `src/battle-fights.ts`.
- The 64 real buttons stay, as in Modern.
- The old animated chess games are where the idea comes from. None of their characters, jokes, sounds or names are used.
- No blood. Kid-friendly slapstick.

**Order:** walk, fight, removal → speed control → thirty fights → checkmate finale → promotion → idle personality → grudges → fight album. Playable after each.

**Files:** `battle3d.ts` (the stage), `battle-cast.ts` (who they are), `battle-fights.ts` (fights as data), `battle-story.ts` (grudges and names, no browser code), `battle-sfx.ts` (sounds made in code), `public/battle/` (models). All loaded only when Battle opens.

**Art:** KayKit characters by Kay Lousberg, CC0, free. Crowns, mitres and effects are made in code. Nothing paid.
