// Battle mode's fights, as data: one per matchup, thirty in all. No browser code, so a test can check every one.
// "a" is the attacker (always wins), "v" the victim. Clip names are the KayKit ones listed in tools/battle-assets.json.
// The stage (battle3d.ts) acts these out. Kings are never captured, so nobody has a fight against one.
import { PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING } from "./chess.ts";

export type Who = "a" | "v";
export type React = "block" | "dodge" | "duck" | "hit" | "shrug" | "none";
export type Ending = "fall" | "launch" | "flatten" | "poof" | "chess" | "timber" | "crumble" | "freeze" | "shrink" | "ascend" | "bury" | "spin" | "throwoff";
export type Beat =
  /** A blow. `at` is the moment in the clip, in seconds, when it lands. */
  | { do: "swing"; by: Who; clip: string; at: number; vs: React; rate?: number }
  /** A bolt of magic, let go at `at`. "reflect" sends it back to the caster. */
  | { do: "bolt"; by: Who; clip: string; at: number; vs: React | "reflect"; rate?: number }
  /** Both cast at once and the bolts meet in the middle. */
  | { do: "clash" }
  /** Just acting: play the clip, or only its first `cut` seconds. */
  | { do: "act"; by: Who; clip: string; cut?: number; rate?: number }
  /** Run at the other one and out the far side. */
  | { do: "charge"; by: Who; vs: React; both?: boolean }
  /** Jump clean over the other one. */
  | { do: "leap"; by: Who }
  | { do: "end"; how: Ending };
export interface Fight { title: string; beats: Beat[] }

const stab = "Melee_1H_Attack_Stab", chop = "Melee_1H_Attack_Chop", slice = "Melee_1H_Attack_Slice_Horizontal", diag = "Melee_1H_Attack_Slice_Diagonal";
const kick = "Melee_Unarmed_Attack_Kick", punch = "Melee_Unarmed_Attack_Punch_A", shoot = "Ranged_Magic_Shoot", raise = "Ranged_Magic_Raise", summon = "Ranged_Magic_Summon";
const big = "Melee_2H_Attack_Chop", bigSlice = "Melee_2H_Attack_Slice", whirl = "Melee_2H_Attack_Spin";
const rPunch = "Melee_Unarmed_Punch", rKick = "Melee_Unarmed_Kick", rSmash = "Melee_Unarmed_Smash"; // the rook has its own, bigger skeleton
/** When each blow lands, in seconds into its clip: measured from where the weapon, hand or foot reaches furthest forward. */
export const LANDS: Record<string, number> = { [stab]: 0.45, [chop]: 0.65, [slice]: 0.27, [diag]: 0.4, [kick]: 0.43, [punch]: 0.5, [shoot]: 0.3, [big]: 0.83, [bigSlice]: 0.42, [whirl]: 1.2, [rPunch]: 0.6, [rKick]: 0.77, [rSmash]: 0.95 };
const swing = (by: Who, clip: string, vs: React, rate = 1): Beat => ({ do: "swing", by, clip, at: LANDS[clip]!, vs, rate });
const bolt = (by: Who, vs: React | "reflect", clip = shoot): Beat => ({ do: "bolt", by, clip, at: LANDS[clip]!, vs });
const act = (by: Who, clip: string, cut?: number, rate = 1): Beat => ({ do: "act", by, clip, cut, rate });
const end = (how: Ending): Beat => ({ do: "end", how });
const clash: Beat = { do: "clash" };

export const FIGHTS: Record<number, Record<number, Fight>> = {
  [PAWN]: {
    [PAWN]: { title: "Rookie mistake", beats: [swing("a", stab, "block", 1.3), swing("v", chop, "block"), swing("a", kick, "hit"), end("fall")] },
    [KNIGHT]: { title: "The low road", beats: [swing("v", slice, "duck"), swing("v", diag, "duck"), swing("a", stab, "hit", 1.2), end("throwoff")] },
    [BISHOP]: { title: "Long sermon", beats: [act("v", summon, 1.7), act("a", "Idle_B", 0.9), swing("a", punch, "hit"), end("spin")] },
    [ROOK]: { title: "Timber!", beats: [swing("a", stab, "shrug", 1.4), act("v", "Idle_B", 0.7, 1.5), swing("a", kick, "hit"), end("timber")] },
    [QUEEN]: { title: "The upset", beats: [act("v", raise, 0.9), bolt("v", "reflect"), end("chess")] },
  },
  [KNIGHT]: {
    [PAWN]: { title: "Ride-by", beats: [act("v", "Melee_Blocking", 0.5), { do: "charge", by: "a", vs: "hit" }, end("spin")] },
    [KNIGHT]: { title: "The joust", beats: [{ do: "charge", by: "a", vs: "none", both: true }, { do: "charge", by: "a", vs: "hit", both: true }, end("throwoff")] },
    [BISHOP]: { title: "Over your head", beats: [bolt("v", "none"), { do: "leap", by: "a" }, swing("a", slice, "hit", 1.2), end("launch")] },
    [ROOK]: { title: "Siege", beats: [swing("a", diag, "shrug", 1.2), swing("v", rPunch, "dodge", 1.2), { do: "charge", by: "a", vs: "hit" }, end("timber")] },
    [QUEEN]: { title: "Hard to hit", beats: [bolt("v", "dodge"), { do: "leap", by: "a" }, bolt("v", "dodge"), swing("a", diag, "hit"), end("fall")] },
  },
  [BISHOP]: {
    [PAWN]: { title: "Blessing", beats: [swing("v", stab, "dodge", 1.4), act("a", raise, 1.2), end("ascend")] },
    [KNIGHT]: { title: "Small mercies", beats: [{ do: "charge", by: "v", vs: "dodge" }, bolt("a", "hit"), end("shrink")] },
    [BISHOP]: { title: "Difference of opinion", beats: [clash, clash, swing("a", big, "hit", 1.2), end("flatten")] },
    [ROOK]: { title: "Walls come down", beats: [swing("v", rPunch, "dodge"), act("a", summon, 2, 1.2), end("crumble")] },
    [QUEEN]: { title: "Cold shoulder", beats: [bolt("v", "block"), clash, bolt("a", "hit"), end("freeze")] },
  },
  [ROOK]: {
    [PAWN]: { title: "Squish", beats: [swing("v", stab, "shrug", 1.3), swing("v", chop, "shrug", 1.2), swing("a", rSmash, "none", 1.2), end("flatten")] },
    [KNIGHT]: { title: "Goal kick", beats: [swing("v", slice, "shrug"), swing("a", rKick, "hit"), end("launch")] },
    [BISHOP]: { title: "Unmoved", beats: [bolt("v", "shrug"), bolt("v", "shrug"), swing("a", rPunch, "hit"), end("spin")] },
    [ROOK]: { title: "Demolition day", beats: [swing("v", rPunch, "block"), swing("a", rPunch, "block"), swing("a", rSmash, "hit", 1.2), end("crumble")] },
    [QUEEN]: { title: "Tent peg", beats: [bolt("v", "hit"), bolt("v", "shrug"), swing("a", rSmash, "none", 1.15), end("bury")] },
  },
  [QUEEN]: {
    [PAWN]: { title: "Not today", beats: [act("v", "Melee_Blocking", 0.6), bolt("a", "hit"), end("poof")] },
    [KNIGHT]: { title: "Toy soldier", beats: [{ do: "charge", by: "v", vs: "dodge" }, bolt("a", "hit"), end("chess")] },
    [BISHOP]: { title: "Going up", beats: [bolt("v", "block"), act("a", raise, 1.1, 1.2), bolt("a", "hit"), end("launch")] },
    [ROOK]: { title: "Downsizing", beats: [swing("v", rPunch, "dodge"), act("a", raise, 1.1), bolt("a", "hit"), end("shrink")] },
    [QUEEN]: { title: "Two crowns, one throne", beats: [clash, bolt("v", "dodge"), clash, swing("a", whirl, "hit", 1.3), end("freeze")] },
  },
  [KING]: {
    [PAWN]: { title: "The royal boot", beats: [swing("v", stab, "block", 1.3), swing("a", kick, "hit"), end("launch")] },
    [KNIGHT]: { title: "Pulled over", beats: [act("a", "Waving", 1.1, 1.2), swing("v", slice, "block"), swing("a", bigSlice, "hit"), end("throwoff")] },
    [BISHOP]: { title: "Early retirement", beats: [swing("a", big, "block", 1.2), bolt("v", "block"), swing("a", bigSlice, "hit"), end("fall")] },
    [ROOK]: { title: "Giant killer", beats: [swing("v", rPunch, "dodge"), swing("a", bigSlice, "shrug"), swing("a", whirl, "hit", 1.3), end("timber")] },
    [QUEEN]: { title: "The old magic", beats: [bolt("v", "block"), bolt("v", "reflect"), swing("a", big, "hit", 1.3), end("poof")] },
  },
};
export const ATTACKERS = [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] as const, VICTIMS = [PAWN, KNIGHT, BISHOP, ROOK, QUEEN] as const;
export const fightKey = (a: number, v: number): string => `${a}x${v}`;
/** The short version for "quick": just the last thing that happens before the ending, and the ending. */
export const quick = (f: Fight): Beat[] => f.beats.slice(-2);
