// Rubik's Cube solver: Herbert Kociemba's two-phase algorithm (twophase.mjs,
// as cubejs 1.3.2 implements it; MIT, see NOTICE), run under all 24
// whole-cube rotations (rotations.mjs) and kept to the shortest solution
// found. Each instance is one scrambled 3x3x3 cube; the answer is a move
// string in the half-turn metric.
//
// Budgeting is by search nodes only, never by the clock, so two executions
// on the same set write the same bytes: first every rotation is screened
// for its first solution of at most 22 moves, then every rotation is
// searched again for a shorter one, with a fixed node budget each. The
// tables are built once and shared by all ten instances.
//
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, conjugate, unmapMoves } from './rotations.mjs';

const MAX_LENGTH = 22;
const DEEPEN_NODES = 1500000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function solveCube(cube) {
  let best = null;
  let bestLen = MAX_LENGTH + 1;
  const per = [];
  for (const rot of ROTATIONS) {
    const gp = conjugate(cube, rot);
    const res = solve(gp, { maxLength: MAX_LENGTH, first: true });
    if (res.moves !== null) {
      const moves = unmapMoves(res.moves, rot);
      per.push({ gp, rot, len: res.moves.length });
      if (res.moves.length < bestLen) {
        bestLen = res.moves.length;
        best = moves;
      }
    }
  }
  for (const t of per) {
    if (bestLen <= 16) break;
    const res = solve(t.gp, { maxLength: bestLen - 1, nodes: DEEPEN_NODES });
    if (res.moves !== null && res.moves.length < bestLen) {
      bestLen = res.moves.length;
      best = unmapMoves(res.moves, t.rot);
    }
  }
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
