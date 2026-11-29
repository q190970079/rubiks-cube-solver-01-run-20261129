// The 24 whole-cube rotations as symmetries of the two-phase search.
//
// Kociemba's two-phase algorithm is tied to one axis: phase 2 only allows
// <U, D, R2, F2, L2, B2>. The same cube seen from another orientation has a
// different phase-1/phase-2 split, so a short solution can be much easier to
// find there. For each rotation r (as a cubie permutation, built by rotating
// the solved cube's facelet string and parsing it loosely), the conjugated
// cube r * g * r^-1 is solved instead, and each move of that solution is
// mapped back through the inverse face permutation. Everything here is
// deterministic: fixed enumeration order, node-count budgets only, no clock,
// no randomness, no I/O.
//
// The rotation of a facelet string is by 3D coordinates: every facelet has a
// centre (normal * 3 + right * (c-1) * 2 + up * (1-r) * 2), right/up as seen
// from outside the face, so all 54 facelets have distinct coordinates and a
// rotation permutes them.

import { Cube, FACES } from './cube.mjs';

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/** Parses a facelet string without requiring the centres to match their faces. */
function parseLoose(s) {
  const c = new Cube();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

function faceletCoord(face, r, c) {
  const N = { U: [0, 3, 0], D: [0, -3, 0], F: [0, 0, 3], B: [0, 0, -3], R: [3, 0, 0], L: [-3, 0, 0] }[face];
  const R = { U: [1, 0, 0], D: [1, 0, 0], F: [1, 0, 0], B: [-1, 0, 0], R: [0, 0, -1], L: [0, 0, 1] }[face];
  const U = { U: [0, 0, -1], D: [0, 0, 1], F: [0, 1, 0], B: [0, 1, 0], R: [0, 1, 0], L: [0, 1, 0] }[face];
  return [N[0] + R[0] * (c - 1) * 2 + U[0] * (1 - r) * 2, N[1] + R[1] * (c - 1) * 2 + U[1] * (1 - r) * 2, N[2] + R[2] * (c - 1) * 2 + U[2] * (1 - r) * 2];
}

const pos2idx = new Map();
const idx2pos = [];
for (let fi = 0; fi < 6; fi++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const xyz = faceletCoord(FACES[fi], r, c);
      pos2idx.set(xyz.join(','), fi * 9 + r * 3 + c);
      idx2pos.push(xyz);
    }
  }
}

function perms3(a) {
  if (a.length <= 1) return [a];
  const out = [];
  for (let i = 0; i < a.length; i++) {
    const rest = [...a.slice(0, i), ...a.slice(i + 1)];
    for (const p of perms3(rest)) out.push([a[i], ...p]);
  }
  return out;
}

/** The 24 rotation matrices (axis permutation with signs, determinant +1). */
const ROTS = [];
for (const p of perms3([0, 1, 2])) {
  const parity = p.join('') === '012' || p.join('') === '120' || p.join('') === '201' ? 1 : -1;
  for (let mask = 0; mask < 8; mask++) {
    const sgn = [0, 1, 2].map((i) => ((mask >> i) & 1) ? -1 : 1);
    if (sgn[0] * sgn[1] * sgn[2] * parity !== 1) continue;
    ROTS.push({ p, sgn });
  }
}

function applyRot(v, rot) {
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) out[i] = rot.sgn[i] * v[rot.p[i]];
  return out;
}

function rotateString(s, rot) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const xyz2 = applyRot(idx2pos[i], rot);
    out[pos2idx.get(xyz2.join(','))] = s[i];
  }
  return out.join('');
}

/** Cubie multiplication in the Cube.turn convention: a after b. */
export function mul(a, b) {
  const c = new Cube();
  for (let i = 0; i < 8; i++) {
    c.cp[i] = a.cp[b.cp[i]];
    c.co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    c.ep[i] = a.ep[b.ep[i]];
    c.eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
  }
  return c;
}

export function inv(a) {
  const c = new Cube();
  for (let i = 0; i < 8; i++) {
    c.cp[a.cp[i]] = i;
    c.co[a.cp[i]] = (3 - a.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    c.ep[a.ep[i]] = i;
    c.eo[a.ep[i]] = a.eo[i];
  }
  return c;
}

const stateOf = (cube) => JSON.stringify([cube.cp, cube.co, cube.ep, cube.eo]);
const singleMap = {};
for (let m = 0; m < 18; m++) {
  const c = new Cube();
  c.turn(m);
  singleMap[stateOf(c)] = m;
}

const OPP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

/**
 * The 24 rotations, each as { r, rhoInv }: r is the rotation as a cubie
 * permutation, and rhoInv maps a face of the conjugated cube back to the
 * face of the original cube (a move's power is unchanged by a rotation).
 * Calibrated from single moves: r * (turn f) * r^-1 is the single move of
 * face rho[f], so a solution move on face f maps back to rhoInv[f].
 */
export const ROTATIONS = ROTS.map((rot) => {
  const r = parseLoose(rotateString(SOLVED, rot));
  const rho = {};
  for (const mv of ['U', 'R', 'F']) {
    const g = new Cube();
    g.turn(FACES.indexOf(mv) * 3);
    const g1 = mul(mul(r, g), inv(r));
    const m = singleMap[stateOf(g1)];
    rho[mv] = FACES[(m / 3) | 0];
    rho[OPP[mv]] = OPP[FACES[(m / 3) | 0]];
  }
  const rhoInv = {};
  for (const k in rho) rhoInv[rho[k]] = k;
  return { r, rhoInv };
});

/** The conjugated cube r * cube * r^-1 for a rotation entry. */
export function conjugate(cube, rot) {
  return mul(mul(rot.r, cube), inv(rot.r));
}

/** Maps moves solving the conjugated cube back to moves solving the cube. */
export function unmapMoves(moves, rot) {
  return moves.map((m) => FACES.indexOf(rot.rhoInv[FACES[(m / 3) | 0]]) * 3 + (m % 3));
}
