import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { SOLVED, faceletPerms, applyFaceletPerm, faceletsToCubie, applyMove, getTwist, getFlip, getCornerPerm, getEdgePerm8, solveCubeFacelets } from './main.ts';

const FACES = 'URFDLB';
const movesMap = {'U':0,'U2':1,"U'":2,'R':3,'R2':4,"R'":5,'F':6,'F2':7,"F'":8,'D':9,'D2':10,"D'":11,'L':12,'L2':13,"L'":14,'B':15,'B2':16,"B'":17};
function parseMoves(str) {
  if (!str || !str.trim()) return [];
  return str.trim().split(/\s+/).map(m => {
    const val = movesMap[m];
    if (val === undefined) throw new Error(`Unknown move: ${m}`);
    return val;
  });
}

const EXPECTED_18 = [
  'UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB',
  'UUUUUUUUULLLRRRRRRBBBFFFFFFDDDDDDDDDRRRLLLLLLFFFBBBBBB',
  'UUUUUUUUUFFFRRRRRRLLLFFFFFFDDDDDDDDDBBBLLLLLLRRRBBBBBB',
  'UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB',
  'UUDUUDUUDRRRRRRRRRFFBFFBFFBDDUDDUDDULLLLLLLLLFBBFBBFBB',
  'UUBUUBUUBRRRRRRRRRFFUFFUFFUDDFDDFDDFLLLLLLLLLDBBDBBDBB',
  'UUUUUULLLURRURRURRFFFFFFFFFRRRDDDDDDLLDLLDLLDBBBBBBBBB',
  'UUUUUUDDDLRRLRRLRRFFFFFFFFFUUUDDDDDDLLRLLRLLRBBBBBBBBB',
  'UUUUUURRRDRRDRRDRRFFFFFFFFFLLLDDDDDDLLULLULLUBBBBBBBBB',
  'UUUUUUUUURRRRRRFFFFFFFFFLLLDDDDDDDDDLLLLLLBBBBBBBBBRRR',
  'UUUUUUUUURRRRRRLLLFFFFFFBBBDDDDDDDDDLLLLLLRRRBBBBBBFFF',
  'UUUUUUUUURRRRRRBBBFFFFFFRRRDDDDDDDDDLLLLLLFFFBBBBBBLLL',
  'BUUBUUBUURRRRRRRRRUFFUFFUFFFDDFDDFDDLLLLLLLLLBBDBBDBBD',
  'DUUDUUDUURRRRRRRRRBFFBFFBFFUDDUDDUDDLLLLLLLLLBBFBBFBBF',
  'FUUFUUFUURRRRRRRRRDFFDFFDFFBDDBDDBDDLLLLLLLLLBBUBBUBBU',
  'RRRUUUUUURRDRRDRRDFFFFFFFFFDDDDDDLLLULLULLULLBBBBBBBBB',
  'DDDUUUUUURRLRRLRRLFFFFFFFFFDDDDDDUUURLLRLLRLLBBBBBBBBB',
  'LLLUUUUUURRURRURRUFFFFFFFFFDDDDDDRRRDLLDLLDLLBBBBBBBBB',
];

// Check 18 moves vs expected literal strings
console.log('Checking 18 moves vs expected literal strings...');
for (let m = 0; m < 18; m++) {
  const modelRes = applyFaceletPerm(SOLVED, faceletPerms[m]);
  const expectedRes = EXPECTED_18[m];
  if (modelRes !== expectedRes) {
    throw new Error(`Move ${m} (${['U','U2',"U'",'R','R2',"R'",'F','F2',"F'",'D','D2',"D'",'L','L2',"L'",'B','B2',"B'"][m]}) mismatch vs expected!\nModel:    ${modelRes}\nExpected: ${expectedRes}`);
  }
}
console.log('  PASS: 18/18 moves match expected literal strings perfectly.\n');

// (b) Check identities: each face ^4, (R U R' U')^6
console.log('Checking identities...');
for (let face = 0; face < 6; face++) {
  let s = SOLVED;
  const m = face * 3;
  for (let i = 0; i < 4; i++) s = applyFaceletPerm(s, faceletPerms[m]);
  if (s !== SOLVED) throw new Error(`Identity check failed: ${FACES[face]}^4 !== I`);
}

{
  let s = SOLVED;
  const R = 1 * 3 + 0;
  const U = 0 * 3 + 0;
  const Rp = 1 * 3 + 2;
  const Up = 0 * 3 + 2;
  const seq = [R, U, Rp, Up];
  for (let i = 0; i < 6; i++) {
    for (const m of seq) s = applyFaceletPerm(s, faceletPerms[m]);
  }
  if (s !== SOLVED) throw new Error('Identity check failed: (R U R\' U\')^6 !== I');
}
console.log('  PASS identities\n');

// (c) 60 random scrambles 16-18 moves
class SeededRNG {
  constructor(seed = 123) { this.state = seed >>> 0; }
  next() { this.state = (this.state * 1664525 + 1013904223) >>> 0; return this.state / 0x100000000; }
  nextInt(max) { return Math.floor(this.next() * max); }
}

const rng = new SeededRNG(1337);
const tmpIn = '/tmp/test-in';
const tmpOut = '/tmp/test-out';
rmSync(tmpIn, { recursive: true, force: true });
rmSync(tmpOut, { recursive: true, force: true });
mkdirSync(tmpIn, { recursive: true });
mkdirSync(tmpOut, { recursive: true });

for (let i = 0; i < 60; i++) {
  const len = 16 + rng.nextInt(3);
  const moves = [];
  let lastFace = -1;
  while (moves.length < len) {
    const faces = [0,1,2,3,4,5].filter(f => f !== lastFace && f !== (lastFace + 3) % 6);
    const face = faces[rng.nextInt(faces.length)];
    const pow = rng.nextInt(3);
    moves.push(face * 3 + pow);
    lastFace = face;
  }
  let curStr = SOLVED;
  for (const m of moves) curStr = applyFaceletPerm(curStr, faceletPerms[m]);
  const id = 't' + String(i + 1).padStart(3, '0');
  mkdirSync(join(tmpIn, id), { recursive: true });
  writeFileSync(join(tmpIn, id, 'cube.txt'), curStr + '\n');
}

console.log('Running solveCubeFacelets on 60 scrambles...');
const startTime = Math.round(Number(process.hrtime.bigint()) / 1e6);
const moveCounts = [];

for (let i = 0; i < 60; i++) {
  const id = 't' + String(i + 1).padStart(3, '0');
  const cubeTxt = readFileSync(join(tmpIn, id, 'cube.txt'), 'utf8').trim();
  const solTxt = solveCubeFacelets(cubeTxt);
  const solMoves = parseMoves(solTxt);

  const c = faceletsToCubie(cubeTxt);
  if (!c) throw new Error(`Invalid cube for ${id}`);
  for (const m of solMoves) applyMove(c, m);
  if (getTwist(c) !== 0 || getFlip(c) !== 0 || getCornerPerm(c) !== 0 || getEdgePerm8(c) !== 0) {
    throw new Error(`Solution for ${id} failed replay (not solved)`);
  }
  moveCounts.push(solMoves.length);
}

const duration = Math.round(Number(process.hrtime.bigint()) / 1e6) - startTime;
moveCounts.sort((a, b) => a - b);
const min = moveCounts[0];
const max = moveCounts[moveCounts.length - 1];
const mean = moveCounts.reduce((a, b) => a + b, 0) / moveCounts.length;

console.log(`PASS: 60/60 solved successfully.`);
console.log(`Moves: min=${min}, mean=${mean.toFixed(2)}, max=${max}`);
console.log(`Total time: ${duration}ms`);
