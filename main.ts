// Rubik's Cube Solver - Kociemba Two-Phase Near-Optimal Multi-View
// Written from scratch according to rubiks-author-spec.md

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import url from 'node:url';

const FACES = 'URFDLB';
export const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

const f = (face: string, n: number) => 9 * FACES.indexOf(face) + n - 1;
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

// 3D Model facelet positions & rotations
const faceletPos = new Array(6);
for (let fIdx = 0; fIdx < 6; fIdx++) {
  faceletPos[fIdx] = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      let x = 0, y = 0, z = 0;
      const u = (c - 1) * (2/3);
      const v = (r - 1) * (2/3);
      switch (fIdx) {
        case 0: y = 1; x = u; z = v; break;
        case 3: y = -1; x = u; z = -v; break;
        case 2: z = 1; x = u; y = -v; break;
        case 5: z = -1; x = -u; y = -v; break;
        case 1: x = 1; y = -v; z = -u; break;
        case 4: x = -1; y = -v; z = u; break;
      }
      faceletPos[fIdx][r * 3 + c] = [x, y, z];
    }
  }
}

const rotX = (pos: number[], dir: number) => {
  const [x, y, z] = pos;
  if (dir === 1) return [x, -z, y];
  if (dir === 2 || dir === -2) return [x, -y, -z];
  if (dir === -1) return [x, z, -y];
  return pos;
};
const rotY = (pos: number[], dir: number) => {
  const [x, y, z] = pos;
  if (dir === 1) return [z, y, -x];
  if (dir === 2 || dir === -2) return [-x, y, -z];
  if (dir === -1) return [-z, y, x];
  return pos;
};
const rotZ = (pos: number[], dir: number) => {
  const [x, y, z] = pos;
  if (dir === 1) return [-y, x, z];
  if (dir === 2 || dir === -2) return [-x, -y, z];
  if (dir === -1) return [y, -x, z];
  return pos;
};

const faceRot = [
  (p: number[], d: number) => rotY(p, -d),  // U
  (p: number[], d: number) => rotX(p, -d),  // R
  (p: number[], d: number) => rotZ(p, -d),  // F
  (p: number[], d: number) => rotY(p, d),   // D
  (p: number[], d: number) => rotX(p, d),   // L
  (p: number[], d: number) => rotZ(p, d),   // B
];
const faceLayer = [1, 1, 1, -1, -1, -1];
const faceAxis = [1, 0, 2, 1, 0, 2];

export const faceletPerms = new Array(18);
for (let fIdx = 0; fIdx < 6; fIdx++) {
  for (let pow = 1; pow <= 3; pow++) {
    const moveIdx = fIdx * 3 + (pow - 1);
    const perm = new Array(54);
    for (let i = 0; i < 54; i++) perm[i] = i;
    const axis = faceAxis[fIdx];
    const layer = faceLayer[fIdx];
    for (let i = 0; i < 54; i++) {
      const [x, y, z] = faceletPos[Math.floor(i / 9)][i % 9];
      const coord = Math.round(axis === 0 ? x : axis === 1 ? y : z);
      if (coord === layer) {
        const np = faceRot[fIdx]([x, y, z], pow === 3 ? -1 : pow);
        for (let j = 0; j < 54; j++) {
          const [x2, y2, z2] = faceletPos[Math.floor(j / 9)][j % 9];
          if (Math.abs(x2 - np[0]) < 0.01 && Math.abs(y2 - np[1]) < 0.01 && Math.abs(z2 - np[2]) < 0.01) {
            perm[i] = j; break;
          }
        }
      }
    }
    faceletPerms[moveIdx] = perm;
  }
}

export function applyFaceletPerm(str: string, perm: number[]) {
  const arr = str.split('');
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = arr[i];
  return out.join('');
}

// Verification (a) Identities & Invariant
for (let face = 0; face < 6; face++) {
  let s = SOLVED;
  const m = face * 3;
  for (let i = 0; i < 4; i++) s = applyFaceletPerm(s, faceletPerms[m]);
  if (s !== SOLVED) throw new Error(`Identity check failed: ${FACES[face]}^4 !== I`);
}
{
  let s = SOLVED;
  const R = 1 * 3 + 0, U = 0 * 3 + 0, Rp = 1 * 3 + 2, Up = 0 * 3 + 2;
  const seq = [R, U, Rp, Up];
  for (let i = 0; i < 6; i++) {
    for (const m of seq) s = applyFaceletPerm(s, faceletPerms[m]);
  }
  if (s !== SOLVED) throw new Error('Identity check failed: (R U R\' U\')^6 !== I');
}

export class Cubie {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;
  constructor() {
    this.cp = new Uint8Array([0,1,2,3,4,5,6,7]);
    this.co = new Uint8Array(8);
    this.ep = new Uint8Array([0,1,2,3,4,5,6,7,8,9,10,11]);
    this.eo = new Uint8Array(12);
  }
  set(other: Cubie) {
    this.cp.set(other.cp);
    this.co.set(other.co);
    this.ep.set(other.ep);
    this.eo.set(other.eo);
  }
  clone() {
    const c = new Cubie();
    c.set(this);
    return c;
  }
}

export function faceletsToCubie(s: string) {
  if (typeof s !== 'string' || s.length !== 54) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = new Cubie();
  const seenC = new Array(8).fill(false);
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    let j = -1;
    for (let k = 0; k < 8; k++) {
      if (CORNER_COLOR[k][0] === s[CORNER_FACELET[i][ori]] && CORNER_COLOR[k][1] === col1 && CORNER_COLOR[k][2] === col2) {
        j = k; break;
      }
    }
    if (j < 0 || seenC[j]) return null;
    seenC[j] = true;
    c.cp[i] = j; c.co[i] = ori;
  }
  const seenE = new Array(12).fill(false);
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let j = -1, o = 0;
    for (let k = 0; k < 12; k++) {
      if (EDGE_COLOR[k][0] === a && EDGE_COLOR[k][1] === b) { j = k; o = 0; break; }
      if (EDGE_COLOR[k][0] === b && EDGE_COLOR[k][1] === a) { j = k; o = 1; break; }
    }
    if (j < 0 || seenE[j]) return null;
    seenE[j] = true;
    c.ep[i] = j; c.eo[i] = o;
  }
  return c;
}

export function cubieToFacelets(c: Cubie) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  }
  return out.join('');
}

const moveDeltas = new Array(18);
for (let m = 0; m < 18; m++) {
  const scrambled = applyFaceletPerm(SOLVED, faceletPerms[m]);
  const cubie = faceletsToCubie(scrambled);
  if (!cubie) throw new Error(`Failed delta for move ${m}`);
  moveDeltas[m] = { cp: Array.from(cubie.cp), co: Array.from(cubie.co), ep: Array.from(cubie.ep), eo: Array.from(cubie.eo) };
}

export function applyMove(c: Cubie, moveIdx: number) {
  const delta = moveDeltas[moveIdx];
  const cp = c.cp, co = c.co, ep = c.ep, eo = c.eo;
  const dcp = delta.cp, dco = delta.co, dep = delta.ep, deo = delta.eo;

  const n0 = cp[dcp[0]], n1 = cp[dcp[1]], n2 = cp[dcp[2]], n3 = cp[dcp[3]],
        n4 = cp[dcp[4]], n5 = cp[dcp[5]], n6 = cp[dcp[6]], n7 = cp[dcp[7]];
  const o0 = (co[dcp[0]] + dco[0]) % 3, o1 = (co[dcp[1]] + dco[1]) % 3,
        o2 = (co[dcp[2]] + dco[2]) % 3, o3 = (co[dcp[3]] + dco[3]) % 3,
        o4 = (co[dcp[4]] + dco[4]) % 3, o5 = (co[dcp[5]] + dco[5]) % 3,
        o6 = (co[dcp[6]] + dco[6]) % 3, o7 = (co[dcp[7]] + dco[7]) % 3;

  cp[0] = n0; cp[1] = n1; cp[2] = n2; cp[3] = n3; cp[4] = n4; cp[5] = n5; cp[6] = n6; cp[7] = n7;
  co[0] = o0; co[1] = o1; co[2] = o2; co[3] = o3; co[4] = o4; co[5] = o5; co[6] = o6; co[7] = o7;

  const ep0 = ep[dep[0]], ep1 = ep[dep[1]], ep2 = ep[dep[2]], ep3 = ep[dep[3]],
        ep4 = ep[dep[4]], ep5 = ep[dep[5]], ep6 = ep[dep[6]], ep7 = ep[dep[7]],
        ep8 = ep[dep[8]], ep9 = ep[dep[9]], ep10 = ep[dep[10]], ep11 = ep[dep[11]];
  const eo0 = (eo[dep[0]] + deo[0]) % 2, eo1 = (eo[dep[1]] + deo[1]) % 2,
        eo2 = (eo[dep[2]] + deo[2]) % 2, eo3 = (eo[dep[3]] + deo[3]) % 2,
        eo4 = (eo[dep[4]] + deo[4]) % 2, eo5 = (eo[dep[5]] + deo[5]) % 2,
        eo6 = (eo[dep[6]] + deo[6]) % 2, eo7 = (eo[dep[7]] + deo[7]) % 2,
        eo8 = (eo[dep[8]] + deo[8]) % 2, eo9 = (eo[dep[9]] + deo[9]) % 2,
        eo10 = (eo[dep[10]] + deo[10]) % 2, eo11 = (eo[dep[11]] + deo[11]) % 2;

  ep[0] = ep0; ep[1] = ep1; ep[2] = ep2; ep[3] = ep3; ep[4] = ep4; ep[5] = ep5;
  ep[6] = ep6; ep[7] = ep7; ep[8] = ep8; ep[9] = ep9; ep[10] = ep10; ep[11] = ep11;
  eo[0] = eo0; eo[1] = eo1; eo[2] = eo2; eo[3] = eo3; eo[4] = eo4; eo[5] = eo5;
  eo[6] = eo6; eo[7] = eo7; eo[8] = eo8; eo[9] = eo9; eo[10] = eo10; eo[11] = eo11;
  return c;
}

// Verify Invariant
let rngState = 1337;
const nextRng = () => { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 0x100000000; };
const nextInt = (max: number) => Math.floor(nextRng() * max);

for (let i = 0; i < 20; i++) {
  let c = faceletsToCubie(SOLVED)!;
  let lastFace = -1;
  for (let step = 0; step < 10; step++) {
    const faces = [0,1,2,3,4,5].filter(f => f !== lastFace && f !== (lastFace + 3) % 6);
    const face = faces[nextInt(faces.length)];
    const pow = nextInt(3);
    applyMove(c, face * 3 + pow);
    lastFace = face;
  }
  for (let m = 0; m < 18; m++) {
    const cCopy = c.clone();
    applyMove(cCopy, m);
    const res1 = cubieToFacelets(cCopy);
    const res2 = applyFaceletPerm(cubieToFacelets(c), faceletPerms[m]);
    if (res1 !== res2) throw new Error(`Invariant failed at move ${m}`);
  }
}

// Coordinates & Combinatorics
const Cnk = (n: number, k: number) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i; s /= j;
  }
  return s;
};

export function getTwist(c: Cubie) {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + c.co[i];
  return v;
}
export function setTwist(c: Cubie, v: number) {
  let parity = 0;
  for (let i = 6; i >= 0; i--) {
    c.co[i] = v % 3;
    v = (v / 3) | 0;
    parity += c.co[i];
  }
  c.co[7] = (3 - (parity % 3)) % 3;
  return c;
}

export function getFlip(c: Cubie) {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + c.eo[i];
  return v;
}
export function setFlip(c: Cubie, v: number) {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    c.eo[i] = v % 2;
    v = (v / 2) | 0;
    parity += c.eo[i];
  }
  c.eo[11] = (2 - (parity % 2)) % 2;
  return c;
}

export function getSlice(c: Cubie) {
  let idx = 0, k = 4;
  for (let i = 11; i >= 0 && k > 0; i--) {
    if (c.ep[i] >= 8) {
      idx += Cnk(i, k);
      k--;
    }
  }
  return idx;
}
export function setSlice(c: Cubie, v: number) {
  c.ep.fill(255);
  let k = 4;
  const sliceEdges = [8, 9, 10, 11];
  let seIdx = 0, nonSeIdx = 0;
  const nonSliceEdges = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 11; i >= 0 && k > 0; i--) {
    const cVal = Cnk(i, k);
    if (v >= cVal) {
      v -= cVal;
      c.ep[i] = sliceEdges[seIdx++];
      k--;
    } else {
      c.ep[i] = nonSliceEdges[nonSeIdx++];
    }
  }
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] === 255) c.ep[i] = nonSliceEdges[nonSeIdx++];
  }
  return c;
}

export function getFRtoBR(c: Cubie) {
  let a = 0, b = 0;
  let k = 4;
  const sliceEdges = new Uint8Array(4);
  let seCount = 0;
  for (let i = 11; i >= 0 && k > 0; i--) {
    if (c.ep[i] >= 8) {
      a += Cnk(i, k);
      sliceEdges[seCount++] = c.ep[i] - 8;
      k--;
    }
  }
  const used = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    const val = sliceEdges[i];
    let count = 0;
    for (let j = 0; j < val; j++) {
      if (!used[j]) count++;
    }
    used[val] = 1;
    let fact = 1; for (let j = 1; j <= 3 - i; j++) fact *= j;
    b += count * fact;
  }
  return a * 24 + b;
}

export function setFRtoBR(c: Cubie, idx: number) {
  c.ep.fill(255);
  let a = (idx / 24) | 0;
  let b = idx % 24;
  let k = 4;
  const perm = new Array(4);
  const used = new Uint8Array(4);
  let tempB = b;
  for (let i = 0; i < 4; i++) {
    let fact = 1; for (let j = 1; j <= 3 - i; j++) fact *= j;
    const count = Math.floor(tempB / fact);
    tempB %= fact;
    let c2 = 0, val = -1;
    for (let j = 0; j < 4; j++) {
      if (!used[j]) {
        if (c2 === count) { val = j; break; }
        c2++;
      }
    }
    used[val] = 1;
    perm[i] = val + 8;
  }
  let seIdx = 0, nonSeIdx = 0;
  const nonSliceEdges = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 11; i >= 0 && k > 0; i--) {
    const cVal = Cnk(i, k);
    if (a >= cVal) {
      a -= cVal;
      c.ep[i] = perm[seIdx++];
      k--;
    } else {
      c.ep[i] = nonSliceEdges[nonSeIdx++];
    }
  }
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] === 255) c.ep[i] = nonSliceEdges[nonSeIdx++];
  }
  return c;
}

export function getCornerPerm(c: Cubie) {
  let idx = 0;
  const used = new Uint8Array(8);
  for (let i = 0; i < 8; i++) {
    let count = 0;
    const cp = c.cp[i];
    for (let j = 0; j < cp; j++) {
      if (!used[j]) count++;
    }
    used[cp] = 1;
    let fact = 1; for (let k = 1; k <= 7 - i; k++) fact *= k;
    idx += count * fact;
  }
  return idx;
}
export function setCornerPerm(c: Cubie, val: number) {
  const nums = [0,1,2,3,4,5,6,7];
  for (let i = 0; i < 8; i++) {
    let fact = 1; for (let k = 1; k <= 7 - i; k++) fact *= k;
    const count = Math.floor(val / fact);
    val %= fact;
    c.cp[i] = nums[count];
    for (let j = count; j < 7 - i; j++) nums[j] = nums[j + 1];
  }
  return c;
}

export function getEdgePerm8(c: Cubie) {
  let idx = 0;
  const used = new Uint8Array(8);
  for (let i = 0; i < 8; i++) {
    let count = 0;
    const ep = c.ep[i];
    for (let j = 0; j < ep; j++) {
      if (!used[j]) count++;
    }
    used[ep] = 1;
    let fact = 1; for (let k = 1; k <= 7 - i; k++) fact *= k;
    idx += count * fact;
  }
  return idx;
}
export function setEdgePerm8(c: Cubie, val: number) {
  const nums = [0,1,2,3,4,5,6,7];
  for (let i = 0; i < 8; i++) {
    let fact = 1; for (let k = 1; k <= 7 - i; k++) fact *= k;
    const count = Math.floor(val / fact);
    val %= fact;
    c.ep[i] = nums[count];
    for (let j = count; j < 7 - i; j++) nums[j] = nums[j + 1];
  }
  return c;
}

export function getSlicePerm(c: Cubie) {
  let idx = 0;
  const used = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    const val = c.ep[8 + i] - 8;
    let count = 0;
    for (let j = 0; j < val; j++) {
      if (!used[j]) count++;
    }
    used[val] = 1;
    let fact = 1; for (let k = 1; k <= 3 - i; k++) fact *= k;
    idx += count * fact;
  }
  return idx;
}
export function setSlicePerm(c: Cubie, val: number) {
  const nums = [0,1,2,3];
  for (let i = 0; i < 4; i++) {
    let fact = 1; for (let k = 1; k <= 3 - i; k++) fact *= k;
    const count = Math.floor(val / fact);
    val %= fact;
    c.ep[8 + i] = nums[count] + 8;
    for (let j = count; j < 3 - i; j++) nums[j] = nums[j + 1];
  }
  return c;
}

export function buildMoveTable(size: number, getCoord: (c: Cubie) => number, setCoord: (c: Cubie, v: number) => Cubie) {
  const table = new Int32Array(size * 18);
  const c = new Cubie();
  const cCopy = new Cubie();
  for (let i = 0; i < size; i++) {
    setCoord(c, i);
    for (let m = 0; m < 18; m++) {
      cCopy.set(c);
      applyMove(cCopy, m);
      table[i * 18 + m] = getCoord(cCopy);
    }
  }
  return table;
}

export function pruningTable(size: number, moves: number[], getNext: (i: number, m: number) => number, solvedIndex = 0) {
  const table = new Uint8Array(size).fill(255);
  table[solvedIndex] = 0;
  const queue = new Int32Array(size);
  let head = 0, tail = 0;
  queue[tail++] = solvedIndex;

  while (head < tail) {
    const i = queue[head++];
    const d = table[i];
    const nextDepth = d + 1;
    for (const m of moves) {
      const j = getNext(i, m);
      if (table[j] === 255) {
        table[j] = nextDepth;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

export let T: any = null;
export function initTables() {
  if (T) return;
  const twistTable = buildMoveTable(2187, getTwist, setTwist);
  const flipTable = buildMoveTable(2048, getFlip, setFlip);
  const frtobrTable = buildMoveTable(11880, getFRtoBR, setFRtoBR);
  const cornerPermTable = buildMoveTable(40320, getCornerPerm, setCornerPerm);
  const edgePerm8Table = new Int32Array(40320 * 18).fill(-1);
  const tempC = new Cubie();
  const tempCCopy = new Cubie();
  const moves2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
  for (let i = 0; i < 40320; i++) {
    setEdgePerm8(tempC, i);
    for (const m of moves2) {
      tempCCopy.set(tempC);
      applyMove(tempCCopy, m);
      edgePerm8Table[i * 18 + m] = getEdgePerm8(tempCCopy);
    }
  }
  const slicePermTable = buildMoveTable(24, getSlicePerm, setSlicePerm);

  // Verify coordinate invariants as requested by author spec / prompt
  {
    let testC = faceletsToCubie(SOLVED)!;
    for (let step = 0; step < 5; step++) applyMove(testC, (step * 3) % 18);
    for (let m = 0; m < 18; m++) {
      const c1 = testC.clone();
      const c2 = testC.clone();
      applyMove(c1, m);
      if (twistTable[getTwist(c2) * 18 + m] !== getTwist(c1)) throw new Error(`Twist invariant failed at move ${m}`);
      if (flipTable[getFlip(c2) * 18 + m] !== getFlip(c1)) throw new Error(`Flip invariant failed at move ${m}`);
      if (frtobrTable[getFRtoBR(c2) * 18 + m] !== getFRtoBR(c1)) throw new Error(`FRtoBR invariant failed at move ${m}`);
    }
    let g1C = faceletsToCubie(SOLVED)!;
    for (const m of [0, 4, 10, 13]) applyMove(g1C, m);
    for (const m of moves2) {
      const c1 = g1C.clone();
      const c2 = g1C.clone();
      applyMove(c1, m);
      if (cornerPermTable[getCornerPerm(c2) * 18 + m] !== getCornerPerm(c1)) throw new Error(`CornerPerm invariant failed at move ${m}`);
      if (edgePerm8Table[getEdgePerm8(c2) * 18 + m] !== getEdgePerm8(c1)) throw new Error(`EdgePerm8 invariant failed at move ${m}`);
      if (slicePermTable[getSlicePerm(c2) * 18 + m] !== getSlicePerm(c1)) throw new Error(`SlicePerm invariant failed at move ${m}`);
    }
  }

  const solvedSlice = getSlice(new Cubie()); // 494
  const solvedFlipSlice = 0 * 495 + solvedSlice;
  const solvedTwistSlice = 0 * 495 + solvedSlice;

  const allMoves = Array.from({length: 18}, (_, i) => i);
  const flipSliceTable = pruningTable(2048 * 495, allMoves, (i, m) => {
    const slice = i % 495;
    const flip = (i / 495) | 0;
    const frtobr = slice * 24;
    return flipTable[flip * 18 + m] * 495 + ((frtobrTable[frtobr * 18 + m] / 24) | 0);
  }, solvedFlipSlice);

  const twistSliceTable = pruningTable(2187 * 495, allMoves, (i, m) => {
    const slice = i % 495;
    const twist = (i / 495) | 0;
    const frtobr = slice * 24;
    return twistTable[twist * 18 + m] * 495 + ((frtobrTable[frtobr * 18 + m] / 24) | 0);
  }, solvedTwistSlice);

  const twistFlipTable = pruningTable(2187 * 2048, allMoves, (i, m) => {
    const flip = i % 2048;
    const twist = (i / 2048) | 0;
    return twistTable[twist * 18 + m] * 2048 + flipTable[flip * 18 + m];
  }, 0);

  const cornerSliceTable = pruningTable(40320 * 24, moves2, (i, m) => {
    const slicePerm = i % 24;
    const corner = (i / 24) | 0;
    return cornerPermTable[corner * 18 + m] * 24 + slicePermTable[slicePerm * 18 + m];
  }, 0);

  const edgeSliceTable = pruningTable(40320 * 24, moves2, (i, m) => {
    const slicePerm = i % 24;
    const edge = (i / 24) | 0;
    return edgePerm8Table[edge * 18 + m] * 24 + slicePermTable[slicePerm * 18 + m];
  }, 0);

  T = {
    twist: twistTable,
    flip: flipTable,
    FRtoBR: frtobrTable,
    cornerPerm: cornerPermTable,
    edgePerm8: edgePerm8Table,
    slicePerm: slicePermTable,
    flipSlice: flipSliceTable,
    twistSlice: twistSliceTable,
    twistFlip: twistFlipTable,
    cornerSlice: cornerSliceTable,
    edgeSlice: edgeSliceTable,
    moves2: moves2,
    inMoves2: new Uint8Array(18)
  };
  for (const m of moves2) T.inMoves2[m] = 1;
}

function getNextMoves(lastFace: number, isPhase2: boolean) {
  const moves = isPhase2 ? T.moves2 : Array.from({length: 18}, (_, i) => i);
  const out = [];
  for (const m of moves) {
    const face = (m / 3) | 0;
    if (lastFace === 6) {
      out.push(m);
    } else {
      if (face === lastFace) continue;
      if (face === lastFace + 3 || face + 3 === lastFace) {
        if (face < lastFace) out.push(m);
      } else {
        out.push(m);
      }
    }
  }
  return out;
}

export function solveCubeTwoPhase(cubie: Cubie, maxNodes = 1000000, stats?: { nodes: number }) {
  initTables();
  const flip0 = getFlip(cubie);
  const twist0 = getTwist(cubie);
  const frtobr0 = getFRtoBR(cubie);

  const dist1 = (flip: number, twist: number, frtobr: number) => Math.max(T.flipSlice[flip * 495 + ((frtobr / 24) | 0)], T.twistSlice[twist * 495 + ((frtobr / 24) | 0)], T.twistFlip[twist * 2048 + flip]);
  const dist2 = (corner: number, edge: number, slicePerm: number) => Math.max(T.cornerSlice[corner * 24 + slicePerm], T.edgeSlice[edge * 24 + slicePerm]);
  // Memo key includes lastFace: its move restriction makes a failure proof
  // under one lastFace invalid under another.
  const memoKey = (corner: number, edge: number, slicePerm: number, lastFace: number) => (corner * 967680 + edge * 24 + slicePerm) * 7 + lastFace;

  const path = new Int8Array(64);
  let bestSolution: number[] | null = null;
  let nodes = 0;
  let stop = false;
  const phase2Memo = new Map<number, number>();

  function phase2(depth: number, togo: number, corner: number, edge: number, slicePerm: number, lastFace: number): boolean {
    if (++nodes > maxNodes) {
      stop = true;
      return false;
    }
    const key = memoKey(corner, edge, slicePerm, lastFace);
    const memoVal = phase2Memo.get(key);
    if (memoVal !== undefined && memoVal > togo) return false;

    const d2 = dist2(corner, edge, slicePerm);
    if (d2 > togo) return false;
    if (togo === 0) {
      const ok = (d2 === 0);
      if (ok && phase2Memo.size < 2000000) phase2Memo.set(key, 0);
      return ok;
    }

    const nextMoves = getNextMoves(lastFace, true);
    for (const m of nextMoves) {
      path[depth] = m;
      const nf = (m / 3) | 0;
      if (phase2(depth + 1, togo - 1, T.cornerPerm[corner * 18 + m], T.edgePerm8[edge * 18 + m], T.slicePerm[slicePerm * 18 + m], nf)) {
        // No memo store on success: the memo holds proven LOWER bounds only.
        // Storing the current budget here would prune states whose true
        // distance is smaller, falsely proving infeasibility.
        return true;
      }
      if (stop) return false;
    }
    if (phase2Memo.size < 2000000 && (memoVal === undefined || memoVal < togo + 1)) {
      phase2Memo.set(key, togo + 1);
    }
    return false;
  }

  const cWork = cubie.clone();

  function phase1Collect(depth: number, togo: number, flip: number, twist: number, frtobr: number, lastFace: number, g1Leaves: any[], c: Cubie) {
    if (++nodes > maxNodes) {
      stop = true;
      return;
    }
    const d1 = dist1(flip, twist, frtobr);
    if (d1 > togo) return;
    if (togo === 0) {
      if (d1 === 0 && (depth === 0 || !T.inMoves2[path[depth - 1]])) {
        const corner = getCornerPerm(c);
        const edge = getEdgePerm8(c);
        const slicePerm = getSlicePerm(c);
        const p2LB = dist2(corner, edge, slicePerm);
        g1Leaves.push({
          depth,
          corner,
          edge,
          slicePerm,
          p2LB,
          pathSlice: path.subarray(0, depth).slice()
        });
      }
      return;
    }

    const nextMoves = getNextMoves(lastFace, false);
    const scored = nextMoves.map(m => ({
      m,
      d: dist1(T.flip[flip * 18 + m], T.twist[twist * 18 + m], T.FRtoBR[frtobr * 18 + m])
    }));
    scored.sort((a, b) => a.d - b.d);

    for (const sm of scored) {
      const m = sm.m;
      path[depth] = m;
      const nf = (m / 3) | 0;
      applyMove(c, m);
      phase1Collect(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], T.FRtoBR[frtobr * 18 + m], nf, g1Leaves, c);
      applyMove(c, invMove(m));
      if (stop) return;
    }
  }

  const d1min = dist1(flip0, twist0, frtobr0);
  for (let d1 = d1min; d1 < 22 && !bestSolution && !stop; d1++) {
    const g1Leaves: any[] = [];
    phase1Collect(0, d1, flip0, twist0, frtobr0, 6, g1Leaves, cWork);
    if (stop) break;
    g1Leaves.sort((a, b) => (a.depth + a.p2LB) - (b.depth + b.p2LB));
    for (const leaf of g1Leaves) {
      if (stop) break;
      path.set(leaf.pathSlice, 0);
      const d2min = dist2(leaf.corner, leaf.edge, leaf.slicePerm);
      for (let d2 = d2min; leaf.depth + d2 <= 30; d2++) {
        const lastFace = leaf.depth === 0 ? 6 : ((path[leaf.depth - 1] / 3) | 0);
        if (phase2(leaf.depth, d2, leaf.corner, leaf.edge, leaf.slicePerm, lastFace)) {
          bestSolution = Array.from(path.subarray(0, leaf.depth + d2));
          if (stats) stats.nodes = nodes;
          return bestSolution;
        }
        if (stop) {
          if (stats) stats.nodes = nodes;
          return bestSolution;
        }
      }
    }
  }

  if (stats) stats.nodes = nodes;
  return bestSolution;
}

function searchViewBounded(v: any, targetT: number, maxNodes: number, stats: { nodes: number }) {
  const { flip0, twist0, frtobr0, cubie } = v;
  const dist1 = (flip: number, twist: number, frtobr: number) => Math.max(T.flipSlice[flip * 495 + ((frtobr / 24) | 0)], T.twistSlice[twist * 495 + ((frtobr / 24) | 0)], T.twistFlip[twist * 2048 + flip]);
  const dist2 = (corner: number, edge: number, slicePerm: number) => Math.max(T.cornerSlice[corner * 24 + slicePerm], T.edgeSlice[edge * 24 + slicePerm]);
  // The memo key must include lastFace: the move restriction it imposes
  // makes a failure proof under one lastFace invalid under another.
  const memoKey = (corner: number, edge: number, slicePerm: number, lastFace: number) => (corner * 967680 + edge * 24 + slicePerm) * 7 + lastFace;

  const path = new Int8Array(64);
  let solution: number[] | null = null;
  let nodes = 0;
  let stop = false;
  const phase2Memo = new Map<number, number>();

  function phase2(depth: number, togo: number, corner: number, edge: number, slicePerm: number, lastFace: number): boolean {
    if (++nodes > maxNodes) {
      stop = true;
      return false;
    }
    const key = memoKey(corner, edge, slicePerm, lastFace);
    const memoVal = phase2Memo.get(key);
    if (memoVal !== undefined && memoVal > togo) return false;

    const d2 = dist2(corner, edge, slicePerm);
    if (d2 > togo) return false;
    if (togo === 0) {
      const ok = (d2 === 0);
      if (ok && phase2Memo.size < 2000000) phase2Memo.set(key, 0);
      return ok;
    }

    const nextMoves = getNextMoves(lastFace, true);
    for (const m of nextMoves) {
      path[depth] = m;
      const nf = (m / 3) | 0;
      if (phase2(depth + 1, togo - 1, T.cornerPerm[corner * 18 + m], T.edgePerm8[edge * 18 + m], T.slicePerm[slicePerm * 18 + m], nf)) {
        // No memo store on success: the memo holds proven LOWER bounds only.
        return true;
      }
      if (stop) return false;
    }
    if (phase2Memo.size < 2000000 && (memoVal === undefined || memoVal < togo + 1)) {
      phase2Memo.set(key, togo + 1);
    }
    return false;
  }

  const cWork = cubie.clone();

  // Interleaved search: try phase 2 the moment a G1 leaf is reached instead
  // of collecting every leaf first (leaf counts at depth 10-12 are huge and
  // starved the phase-2 trials that actually find solutions).
  function phase1Search(depth: number, togo: number, flip: number, twist: number, frtobr: number, lastFace: number, c: Cubie) {
    if (++nodes > maxNodes) {
      stop = true;
      return;
    }
    const d1 = dist1(flip, twist, frtobr);
    if (d1 > togo) return;
    if (togo === 0) {
      if (d1 === 0 && (depth === 0 || !T.inMoves2[path[depth - 1]])) {
        const corner = getCornerPerm(c);
        const edge = getEdgePerm8(c);
        const slicePerm = getSlicePerm(c);
        const bound2 = targetT - depth;
        const d2min = dist2(corner, edge, slicePerm);
        if (d2min <= bound2) {
          for (let d2 = d2min; d2 <= bound2; d2++) {
            if (phase2(depth, d2, corner, edge, slicePerm, lastFace)) {
              solution = Array.from(path.subarray(0, depth + d2));
              return;
            }
            if (stop) return;
          }
        }
      }
      return;
    }

    const nextMoves = getNextMoves(lastFace, false);
    const scored = nextMoves.map(m => ({
      m,
      d: dist1(T.flip[flip * 18 + m], T.twist[twist * 18 + m], T.FRtoBR[frtobr * 18 + m])
    }));
    scored.sort((a, b) => a.d - b.d);

    for (const sm of scored) {
      const m = sm.m;
      path[depth] = m;
      const nf = (m / 3) | 0;
      applyMove(c, m);
      phase1Search(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], T.FRtoBR[frtobr * 18 + m], nf, c);
      applyMove(c, invMove(m));
      if (stop || solution) return;
    }
  }

  const d1min = dist1(flip0, twist0, frtobr0);
  const minD1 = Math.max(d1min, targetT - 18);
  const maxD1 = Math.min(12, targetT);

  for (let d1 = minD1; d1 <= maxD1 && !solution && !stop; d1++) {
    phase1Search(0, d1, flip0, twist0, frtobr0, 6, cWork);
  }

  stats.nodes = nodes;
  return { solution, stopped: stop };
}

// Multi-View & Rotations
const CUBE_ROTATIONS = [
  [0, 1, 2, 3, 4, 5],
  [3, 0, 2, 4, 1, 5],
  [5, 1, 0, 2, 4, 3],
  [3, 4, 5, 0, 1, 2],
  [4, 3, 2, 1, 0, 5],
  [2, 1, 3, 5, 4, 0],
];

const rotMatrices = [
  [[1,0,0],[0,1,0],[0,0,1]],
  [[0,1,0],[-1,0,0],[0,0,1]],
  [[1,0,0],[0,0,1],[0,-1,0]],
  [[1,0,0],[0,-1,0],[0,0,-1]],
  [[0,-1,0],[1,0,0],[0,0,1]],
  [[1,0,0],[0,0,-1],[0,1,0]],
];
const faceNormalsArr = [[0,1,0], [1,0,0], [0,0,1], [0,-1,0], [-1,0,0], [0,0,-1]];
const faceTangentUArr = [[1,0,0], [0,0,-1], [1,0,0], [1,0,0], [0,0,1], [-1,0,0]];
const faceTangentVArr = [[0,0,1], [0,1,0], [0,1,0], [0,0,-1], [0,1,0], [0,1,0]];

// Rotation perms derived from the cubie tables: every facelet gets a 3D
// position (from its corner/edge) and its face normal; a rotation sends
// (pos, normal) to (R*pos, R*normal), and perm[i] is the facelet index
// holding that pair. Face mapping for moves comes from the same matrices.
const CORNER_POS = [[1,1,1],[-1,1,1],[-1,1,-1],[1,1,-1],[1,-1,1],[-1,-1,1],[-1,-1,-1],[1,-1,-1]];
const EDGE_POS = [[1,1,0],[0,1,1],[-1,1,0],[0,1,-1],[1,-1,0],[0,-1,1],[-1,-1,0],[0,-1,-1],[1,0,1],[-1,0,1],[-1,0,-1],[1,0,-1]];
const rotFaceletPos = new Array(54);
const rotFaceletNormal = new Array(54);
for (let f = 0; f < 6; f++) {
  rotFaceletPos[9 * f + 4] = faceNormalsArr[f];
  rotFaceletNormal[9 * f + 4] = faceNormalsArr[f];
}
for (let i = 0; i < 8; i++) for (const fi of CORNER_FACELET[i]) {
  rotFaceletPos[fi] = CORNER_POS[i];
  rotFaceletNormal[fi] = faceNormalsArr[(fi / 9) | 0];
}
for (let i = 0; i < 12; i++) for (const fi of EDGE_FACELET[i]) {
  rotFaceletPos[fi] = EDGE_POS[i];
  rotFaceletNormal[fi] = faceNormalsArr[(fi / 9) | 0];
}
const rotPosNormalKey = (p: number[], n: number[]) => p.join(',') + '|' + n.join(',');
const rotFaceletByPosNormal = new Map<string, number>();
for (let i = 0; i < 54; i++) rotFaceletByPosNormal.set(rotPosNormalKey(rotFaceletPos[i], rotFaceletNormal[i]), i);
const rotApplyMat = (R: number[][], v: number[]) => [
  R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
  R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
  R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2],
];
const rotFaceByNormal = new Map<string, number>();
for (let f = 0; f < 6; f++) rotFaceByNormal.set(faceNormalsArr[f].join(','), f);

const FACELET_ROTATIONS = [];
const ROT_FACE_FWD: number[][] = []; // original face -> rotated-frame face
const ROT_FACE_BACK: number[][] = []; // rotated-frame face -> original face
for (let rotIdx = 0; rotIdx < 6; rotIdx++) {
  const R = rotMatrices[rotIdx];
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    perm[i] = rotFaceletByPosNormal.get(rotPosNormalKey(rotApplyMat(R, rotFaceletPos[i]), rotApplyMat(R, rotFaceletNormal[i])));
  }
  FACELET_ROTATIONS.push(perm);
  const fwd = new Array(6), back = new Array(6);
  for (let f = 0; f < 6; f++) {
    const nf = rotFaceByNormal.get(rotApplyMat(R, faceNormalsArr[f]).join(','))!;
    fwd[f] = nf;
    back[nf] = f;
  }
  ROT_FACE_FWD.push(fwd);
  ROT_FACE_BACK.push(back);
}

function conjugateMove(moveIdx: number, rotIdx: number, forward = true) {
  const face = Math.floor(moveIdx / 3);
  const pow = moveIdx % 3;
  const targetFace = forward ? ROT_FACE_FWD[rotIdx][face] : ROT_FACE_BACK[rotIdx][face];
  return targetFace * 3 + pow;
}

function normalizeView(facelets: string, rotIdx: number) {
  const perm = FACELET_ROTATIONS[rotIdx];
  const rotated = new Array(54);
  for (let i = 0; i < 54; i++) rotated[perm[i]] = facelets[i];
  const rotStr = rotated.join('');
  const centerIndices = [4, 13, 22, 31, 40, 49];
  const currentCenters = centerIndices.map(idx => rotStr[idx]);
  const colorMap: any = {};
  for (let i = 0; i < 6; i++) {
    colorMap[currentCenters[i]] = FACES[i];
  }
  return rotStr.split('').map(c => colorMap[c] || c).join('');
}

function invertCubie(c: Cubie) {
  const inv = new Cubie();
  for (let i = 0; i < 8; i++) {
    inv.cp[c.cp[i]] = i;
    inv.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[c.ep[i]] = i;
    inv.eo[c.ep[i]] = c.eo[i];
  }
  return inv;
}

function invertMoves(moves: number[]) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    const face = (m / 3) | 0;
    const pow = m % 3;
    const invPow = pow === 0 ? 2 : pow === 2 ? 0 : 1;
    out.push(face * 3 + invPow);
  }
  return out;
}

function mergeMoves(moves: number[]) {
  if (!moves || moves.length === 0) return [];
  const result = [];
  for (const m of moves) {
    const face = Math.floor(m / 3);
    const pow = m % 3;
    if (result.length > 0 && Math.floor(result[result.length - 1] / 3) === face) {
      const lastPow = result[result.length - 1] % 3;
      const q1 = lastPow === 0 ? 1 : lastPow === 1 ? 2 : 3;
      const q2 = pow === 0 ? 1 : pow === 1 ? 2 : 3;
      const qSum = (q1 + q2) % 4;
      if (qSum === 0) {
        result.pop();
      } else {
        const newPow = qSum === 1 ? 0 : qSum === 2 ? 1 : 2;
        result[result.length - 1] = face * 3 + newPow;
      }
    } else {
      result.push(m);
    }
  }
  return result;
}

const moveName = (m: number) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

const invMove = (m: number) => {
  const face = (m / 3) | 0;
  const pow = m % 3;
  const invPow = pow === 0 ? 2 : pow === 2 ? 0 : 1;
  return face * 3 + invPow;
};

export function solveCubeFacelets(facelets: string) {
  initTables();
  let bestSolution: number[] | null = null;
  let bestLen = 100;
  let remainingBudget = 5000000;
  const phaseABudget = 800000;
  const phaseBBudget = 1500000;

  const views: any[] = [];

  for (let rotIdx = 0; rotIdx < 6; rotIdx++) {
    for (const isInv of [false, true]) {
      if (remainingBudget <= 0) break;
      const budget = Math.min(phaseABudget, remainingBudget);
      const norm = normalizeView(facelets, rotIdx);
      let c = faceletsToCubie(norm);
      if (!c) continue;
      if (isInv) c = invertCubie(c);

      const flip0 = getFlip(c);
      const twist0 = getTwist(c);
      const frtobr0 = getFRtoBR(c);
      const d1min = Math.max(T.flipSlice[flip0 * 495 + ((frtobr0 / 24) | 0)], T.twistSlice[twist0 * 495 + ((frtobr0 / 24) | 0)]);

      const stats = { nodes: 0 };
      // Once Phase A holds a decent solution, stop spending on more Phase A
      // views and leave the budget to Phase B improvement.
      const sol = bestLen <= 21 ? null : solveCubeTwoPhase(c, budget, stats);
      remainingBudget -= stats.nodes;

      let viewSolLen = 100;
      if (sol) {
        let orig = sol;
        if (isInv) orig = invertMoves(sol);
        const mapped = orig.map(m => conjugateMove(m, rotIdx, false));
        const merged = mergeMoves(mapped);
        const testC = faceletsToCubie(facelets);
        if (testC) {
          for (const m of merged) applyMove(testC, m);
          const solvedCheck = (getTwist(testC) === 0 && getFlip(testC) === 0 && getSlice(testC) === getSlice(new Cubie()) && getCornerPerm(testC) === 0 && getEdgePerm8(testC) === 0 && getSlicePerm(testC) === 0);
          if (solvedCheck) {
            viewSolLen = merged.length;
            if (merged.length < bestLen) {
              bestLen = merged.length;
              bestSolution = merged;
            }
          }
        }
      }

      views.push({
        rotIdx,
        isInv,
        solLen: viewSolLen,
        cubie: c,
        flip0,
        twist0,
        frtobr0,
        d1min,
        provenLB: Math.max(d1min, 14)
      });
    }
  }

  // Phase B T-ascending interleaved across 12 views
  // Improvement-descending Phase B: spend the whole budget on the single
  // most valuable target, bestLen-1, instead of proving every lower total
  // infeasible on the way up. Views ordered by phase-1 lower bound.
  views.sort((a, b) => (a.solLen - b.solLen) || (a.d1min - b.d1min));
  let improved = true;
  while (improved && remainingBudget > 0 && bestSolution) {
    improved = false;
    const targetT = bestLen - 1;
    for (const v of views) {
      if (targetT < v.provenLB || remainingBudget <= 0) continue;
      const budget = Math.min(phaseBBudget, remainingBudget);
      const stats = { nodes: 0 };
      const res = searchViewBounded(v, targetT, budget, stats);
      remainingBudget -= stats.nodes;

      if (res.solution) {
        let orig = res.solution;
        if (v.isInv) orig = invertMoves(res.solution);
        const mapped = orig.map(m => conjugateMove(m, v.rotIdx, false));
        const merged = mergeMoves(mapped);
        const testC = faceletsToCubie(facelets);
        if (testC) {
          for (const m of merged) applyMove(testC, m);
          const solvedCheck = (getTwist(testC) === 0 && getFlip(testC) === 0 && getSlice(testC) === getSlice(new Cubie()) && getCornerPerm(testC) === 0 && getEdgePerm8(testC) === 0 && getSlicePerm(testC) === 0);
          if (solvedCheck && merged.length < bestLen) {
            bestLen = merged.length;
            bestSolution = merged;
            improved = true;
            break;
          }
        }
      } else if (!res.stopped) {
        v.provenLB = targetT + 1;
      }
    }
  }

  // Ultimate fallback (Point 4): plain two-phase identity view with large budget
  if (!bestSolution && remainingBudget > 0) {
    const c = faceletsToCubie(facelets);
    if (c) {
      const stats = { nodes: 0 };
      const sol = solveCubeTwoPhase(c, Math.min(50000000, remainingBudget), stats);
      remainingBudget -= stats.nodes;
      if (sol) {
        const merged = mergeMoves(sol);
        const testC = faceletsToCubie(facelets);
        if (testC) {
          for (const m of merged) applyMove(testC, m);
          const solvedCheck = (getTwist(testC) === 0 && getFlip(testC) === 0 && getSlice(testC) === getSlice(new Cubie()) && getCornerPerm(testC) === 0 && getEdgePerm8(testC) === 0 && getSlicePerm(testC) === 0);
          if (solvedCheck) {
            bestSolution = merged;
          }
        }
      }
    }
  }

  if (!bestSolution) return '';
  return bestSolution.map(moveName).join(' ');
}

if (import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'test') {
    initTables();
    let c = faceletsToCubie(SOLVED)!;
    applyMove(c, 3); // R
    console.log('Solving 1-move R scramble...');
    const sol = solveCubeTwoPhase(c);
    console.log('Solution for R:', sol);
  } else {
    const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
    const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

    for (const id of readdirSync(I).sort()) {
      try {
        const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
        const solution = solveCubeFacelets(facelets);
        mkdirSync(join(O, id), { recursive: true });
        writeFileSync(join(O, id, 'solution.txt'), solution + '\n');
      } catch (e: any) {
        console.error(`Error solving ${id}:`, e, e?.stack);
        mkdirSync(join(O, id), { recursive: true });
        writeFileSync(join(O, id, 'solution.txt'), '\n');
      }
    }
  }
}
