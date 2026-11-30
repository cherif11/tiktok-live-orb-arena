import { PlayerOrb } from '@/types/game';

/**
 * Zero-allocation-friendly Spatial Hash Grid for O(N) collision queries
 * across hundreds of circular orbs at 60 FPS.
 */
export class SpatialGrid {
  private cellSize: number;
  private cols: number;
  private rows: number;
  private buckets: number[][];
  private seenStamp: Int32Array;
  private currentStamp = 1;

  constructor(worldWidth: number, worldHeight: number, cellSize: number) {
    this.cellSize = cellSize;
    this.cols = Math.max(1, Math.ceil(worldWidth / cellSize));
    this.rows = Math.max(1, Math.ceil(worldHeight / cellSize));
    const total = this.cols * this.rows;
    this.buckets = Array.from({ length: total }, () => []);
    this.seenStamp = new Int32Array(2048);
  }

  public clear(orbCount: number): void {
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i].length = 0;
    }
    if (orbCount > this.seenStamp.length) {
      this.seenStamp = new Int32Array(orbCount * 2);
    }
  }

  public insert(index: number, orb: PlayerOrb): void {
    const r = orb.radius;
    const minCol = Math.max(0, Math.floor((orb.position.x - r) / this.cellSize));
    const maxCol = Math.min(this.cols - 1, Math.floor((orb.position.x + r) / this.cellSize));
    const minRow = Math.max(0, Math.floor((orb.position.y - r) / this.cellSize));
    const maxRow = Math.min(this.rows - 1, Math.floor((orb.position.y + r) / this.cellSize));

    for (let row = minRow; row <= maxRow; row++) {
      const rowOffset = row * this.cols;
      for (let col = minCol; col <= maxCol; col++) {
        this.buckets[rowOffset + col].push(index);
      }
    }
  }

  public queryNeighbors(index: number, orb: PlayerOrb, out: number[]): number {
    out.length = 0;
    this.currentStamp++;
    if (this.currentStamp > 1_000_000_000) {
      this.seenStamp.fill(0);
      this.currentStamp = 1;
    }
    const stamp = this.currentStamp;
    this.seenStamp[index] = stamp;

    const r = orb.radius;
    const minCol = Math.max(0, Math.floor((orb.position.x - r) / this.cellSize));
    const maxCol = Math.min(this.cols - 1, Math.floor((orb.position.x + r) / this.cellSize));
    const minRow = Math.max(0, Math.floor((orb.position.y - r) / this.cellSize));
    const maxRow = Math.min(this.rows - 1, Math.floor((orb.position.y + r) / this.cellSize));

    for (let row = minRow; row <= maxRow; row++) {
      const rowOffset = row * this.cols;
      for (let col = minCol; col <= maxCol; col++) {
        const bucket = this.buckets[rowOffset + col];
        for (let i = 0; i < bucket.length; i++) {
          const otherIdx = bucket[i];
          if (otherIdx <= index) continue; // symmetric pair check once
          if (this.seenStamp[otherIdx] !== stamp) {
            this.seenStamp[otherIdx] = stamp;
            out.push(otherIdx);
          }
        }
      }
    }

    return out.length;
  }
}
