// Howard-supplied reference implementation (Unit 05, 2026-12-18).
// Reconstructed faithfully from his spec relay; canonical semantics:
// lanes, compareCausalOps order, explicit overflow=false.
// The JS equivalent that runs in this build is src/causal-ring.js.

export type Lane = "hard" | "soft" | "best-effort";

export interface CausalOp {
  tick: number;
  originId: string;
  seq: number;
  lane: Lane;
  slotId: string;
  payload: Record<string, unknown>;
}

const LANE_RANK: Record<Lane, number> = {
  hard: 0,
  soft: 1,
  "best-effort": 2,
};

export function compareCausalOps(a: CausalOp, b: CausalOp): number {
  if (a.tick !== b.tick) return a.tick - b.tick;
  const laneDiff = LANE_RANK[a.lane] - LANE_RANK[b.lane];
  if (laneDiff !== 0) return laneDiff;
  if (a.originId !== b.originId) return a.originId < b.originId ? -1 : 1;
  return a.seq - b.seq;
}

export class CausalOpRing {
  private buffer: (CausalOp | undefined)[];
  private head = 0;
  private count = 0;

  constructor(private capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new TypeError("capacity must be a positive integer");
    }
    this.buffer = new Array(capacity);
  }

  get size(): number {
    return this.count;
  }

  /** Returns false on overflow — explicit, never a silent drop. */
  push(op: CausalOp): boolean {
    if (this.count >= this.capacity) return false;
    this.buffer[this.head] = op;
    this.head = (this.head + 1) % this.capacity;
    this.count++;
    return true;
  }

  drainSorted(): CausalOp[] {
    const ops: CausalOp[] = [];
    for (let i = 0; i < this.count; i++) {
      const idx =
        (this.head - this.count + i + this.capacity) % this.capacity;
      ops.push(this.buffer[idx] as CausalOp);
    }
    this.buffer = new Array(this.capacity);
    this.head = 0;
    this.count = 0;
    return ops.sort(compareCausalOps);
  }
}

export function foldSlotState(
  ops: CausalOp[],
  initial: Record<string, Record<string, unknown>> = {},
): Record<string, Record<string, unknown>> {
  const state: Record<string, Record<string, unknown>> = { ...initial };
  for (const op of [...ops].sort(compareCausalOps)) {
    state[op.slotId] = {
      ...state[op.slotId],
      ...op.payload,
      lastTick: op.tick,
      lastOriginId: op.originId,
      lastSeq: op.seq,
    };
  }
  return state;
}
