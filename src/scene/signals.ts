/**
 * The thin line between the page and the 3D scene. DOM components write intent
 * here, the render loop reads it. Neither side imports the other.
 */
export const sceneSignals = {
  /** Layer of the screen that a pointed-at skill belongs to, -1 for none. */
  layer: -1,
  /** 0 = the portrait is still loose digits, 1 = fully there. Driven by the preloader. */
  ignition: 1,
  /**
   * The ride: way through the lens 0..1, distance in px, speed in px/s, final
   * turn 0..1, dragged angle, and the photograph in the viewfinder.
   * course is 1 on the way there and -1 on the way back.
   */
  road: { lens: 0, x: 0, speed: 0, hold: 0, drag: 0, framed: -1, course: 1 },
  /** True while the ride can be drawn. Until then a still of the desk is shown. */
  rideReady: false,
  /** True while a photograph or the menu covers the screen, so nothing is drawn. */
  covered: false,
  /** True when there will be no 3D scene on this visit. */
  failed: false,
};

let ready = false;
const listeners = new Set<() => void>();

/** Called once the first frame is on screen, or once we know there won't be one. */
export function markSceneReady() {
  ready = true;
  listeners.forEach((fn) => fn());
  listeners.clear();
}

/** The ride is loaded late and can fail on its own. */
export const RIDE_FAILED = "ride:failed";
export function onRideFailed(fn: () => void) {
  window.addEventListener(RIDE_FAILED, fn, { once: true });
  return () => window.removeEventListener(RIDE_FAILED, fn);
}

const failures = new Set<() => void>();

/** Called when there is no 3D scene, or when it is lost for good. */
export function markSceneFailed() {
  sceneSignals.failed = true;
  failures.forEach((fn) => fn());
  failures.clear();
}

export function onSceneFailed(fn: () => void) {
  if (sceneSignals.failed) {
    fn();
    return () => {};
  }
  failures.add(fn);
  return () => {
    failures.delete(fn);
  };
}

export function onSceneReady(fn: () => void) {
  if (ready) {
    fn();
    return () => {};
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
