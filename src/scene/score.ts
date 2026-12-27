/**
 * The score: where the portrait stands in each chapter, and which one it is.
 *
 * figureX and figureY are fractions of the visible half-width and half-height,
 * so a value means the same place on every screen. Sections opt in with
 * data-chapter. Other objects need no score: they fill the elements marked
 * data-stage, data-thought and data-call.
 */
export type ChapterId = "intro" | "mindset" | "work" | "craft" | "journey" | "world" | "next" | "contact";

export type Pose = {
  /** How much of the portrait is there, where, and how tall (1 = screen). */
  figure: number;
  figureX: number;
  figureY: number;
  figureScale: number;
  figureLight: number;
  /** Turn in radians. A relief: keep it below 0.4. */
  figureTurn: number;
  /** Which moment is shown: looking up, the profile. */
  up: number;
  edge: number;
};

export type Score = Record<ChapterId, Pose>;

const intro: Pose = {
  figure: 1,
  figureX: -0.07,
  figureY: -0.08,
  figureScale: 0.99,
  figureLight: 1,
  // Straight on, exactly as in the photograph.
  figureTurn: 0.04,
  up: 1,
  edge: 0,
};

/** Between chapters the portrait has dissolved, a little higher than it stood. */
const absent: Pose = { ...intro, figure: 0, figureY: 0.06, figureTurn: 0.1 };

export const DESKTOP: Score = {
  intro,
  mindset: absent,
  work: absent,
  craft: absent,
  journey: absent,
  world: absent,
  // A profile drawn by light alone. The last chapter belongs to the telephone, see call.ts.
  next: { ...intro, figureX: 0.5, figureY: -0.02, figureScale: 1, figureTurn: 0.02, up: 0, edge: 1 },
  contact: { ...absent, figureX: 0.5, up: 0, edge: 1 },
};

/** Phones get their own staging. */
export const MOBILE: Score = {
  ...DESKTOP,
  intro: { ...intro, figureTurn: 0, figureX: 0, figureY: 0.3, figureScale: 0.67 },
  // It fills the element marked data-figure, between the words, and moves with it.
  next: { ...DESKTOP.next, figureX: 0, figureY: 0 },
};

export const ORDER: ChapterId[] = [
  "intro",
  "mindset",
  "work",
  "craft",
  "journey",
  "world",
  "next",
  "contact",
];

type Mix = (from: number, to: number) => number;

/** Applies the same mix to every number in a pose. */
export function dampPose(a: Pose, b: Pose, mix: Mix): Pose {
  const out = { ...a };
  for (const key of Object.keys(intro) as (keyof Pose)[]) out[key] = mix(a[key], b[key]);
  return out;
}

export function blendPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return dampPose(a, b, (from, to) => from + (to - from) * t);
}
