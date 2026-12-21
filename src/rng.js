// Deterministic seedable PRNG (mulberry32) so simulation stays pure & testable.
// State is just a single uint32 `seed` field on game state.

export function nextRandom(rng) {
  let t = (rng.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(rng, min, max) {
  return min + (max - min) * nextRandom(rng);
}

export function randInt(rng, minInclusive, maxExclusive) {
  return Math.floor(randRange(rng, minInclusive, maxExclusive));
}

export function pickWeighted(rng, items) {
  let total = 0;
  for (let i = 0; i < items.length; i++) total += items[i].weight;
  if (total <= 0) return items[0];
  let r = nextRandom(rng) * total;
  for (let i = 0; i < items.length; i++) {
    r -= items[i].weight;
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}
