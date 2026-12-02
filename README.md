[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Dedypol22/rubiks-solver-entry/rank.svg)
![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Dedypol22/rubiks-solver-entry/reward.svg)

# Rubik's Cube Solver - Kociemba Two-Phase Near-Optimal Multi-View

A high-performance Rubik's Cube solver implementing Herbert Kociemba's two-phase algorithm with multi-view search for near-optimal solutions.

## Features

- **Kociemba Two-Phase Algorithm**: Phase 1 reaches the subgroup G1 (twist=0, flip=0, slice=solved), Phase 2 solves within G1
- **Multi-View Search**: 6 views (3 axes × {cube, inverse cube}) for better solutions
- **Near-Optimal**: Phase A finds valid solution, Phase B improves towards optimal
- **Derived from 3D Model**: All move tables and pruning tables generated at runtime from a 3D geometric model - no copied tables
- **Deterministic**: Uses node-count budgeting only - no Date, Math.random, or performance.now
- **Node.js Built-ins Only**: Zero dependencies

## Algorithm Details

### 3D Model Derivation
- Cubie positions in {−1,0,1}³ coordinate space (x=R+, y=U+, z=F+)
- Face turns as ±90°/180° rotations of layers
- Derives 18 facelet permutations, cubie moves (cp/co/ep/eo), and facelet↔cubie conversion

### Coordinates
- **twist**: base-3 of corner orientations (2187)
- **flip**: base-2 of edge orientations (2048)
- **slice**: combination index of 4 slice edges (495)
- **cornerPerm**: Lehmer code of corner permutation (40320)
- **edgePerm8**: Lehmer code of 8 UD edges (40320)
- **slicePerm**: Lehmer code of 4 slice edges (24)

### Pruning Tables (BFS from solved)
- flipSlice: 2048×495 (phase 1)
- twistSlice: 2187×495 (phase 1)
- cornerSlice: 40320×24 (phase 2)
- edgeSlice: 40320×24 (phase 2)

### Search
- Phase A: IDA* per view, keeps shortest verified solution
- Phase B: Bounded search proving/finding optimal within remaining budget
- Phase 2 memoization with 2M entry cap
- Move pruning: no same face twice, axis ordering rule

## Usage

```bash
# Run on practice set
MAKEFUN_INPUT_DIR=~/workspace/makefun/rubiks-cube-solver-01-run-20261129-kit/practice/input \
MAKEFUN_OUTPUT_DIR=/tmp/rubiks-out \
node main.ts

# Grade locally
node ~/workspace/makefun/rubiks-cube-solver-01-run-20261129-kit/cli/makefun.mjs grade-local \
  --kit ~/workspace/makefun/rubiks-cube-solver-01-run-20261129-kit \
  --bot ~/workspace/makefun/rubiks-solver-entry \
  --driver process

# Run self-tests
node test.mjs
```

## Performance Targets

- Mean solution length ≤ 17.5 moves on practice set
- Total runtime ≤ 30 seconds on practice set
- Deterministic: byte-identical outputs across runs

## License

MIT