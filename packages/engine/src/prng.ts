const MASK = (1n << 64n) - 1n;

/** splitmix64 PRNG with 64-bit wraparound. */
export class Prng {
  private state: bigint;

  constructor(seed: bigint) {
    this.state = BigInt.asUintN(64, seed);
  }

  nextU64(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    return (z ^ (z >> 31n)) & MASK;
  }

  nextInt(maxExclusive: number): number {
    return Number(this.nextU64() % BigInt(maxExclusive));
  }

  nextBit(): 0 | 1 {
    return Number(this.nextU64() & 1n) as 0 | 1;
  }
}
