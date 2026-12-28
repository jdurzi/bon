/** The same "random" numbers on every run, so a failing test can be repeated. */
export function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}
