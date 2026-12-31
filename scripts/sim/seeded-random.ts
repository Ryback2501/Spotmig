const MODULUS = 2 ** 31 - 1
const MULTIPLIER = 48271
const SEED = 20261231

export function seededRandom(): () => number {
  let state = SEED
  return () => {
    state = (state * MULTIPLIER) % MODULUS
    return state / MODULUS
  }
}
