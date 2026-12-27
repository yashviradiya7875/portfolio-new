/** Lets the hero wait for the preloader without the two knowing each other. */
let played = false;
const waiting = new Set<() => void>();

export const introHasPlayed = () => played;

export function finishIntro() {
  played = true;
  waiting.forEach((fn) => fn());
  waiting.clear();
}

export function afterIntro(fn: () => void) {
  if (played) {
    fn();
    return () => {};
  }
  waiting.add(fn);
  return () => {
    waiting.delete(fn);
  };
}
