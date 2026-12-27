import { STILL, type Stance } from "./bike";

/**
 * HOW THE BIKE MOVES
 *
 * The page says where the bike should be; this file gives it weight. It takes
 * time to pick up speed and to lose it, each wheel has its own spring, the
 * bike leans into bends, and tyres roll or, with the brake on, slide.
 *
 * Lengths along the road are pixels, those of the bike are its own units (one
 * is the radius of a wheel). Headings: 0 looks down the road, negative values
 * turn to the right, towards the viewer.
 */
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** A curve through [time, value] points, level at each of them. */
const curve = (points: Array<[number, number]>) => (t: number) => {
  const next = points.findIndex(([at]) => at > t);
  if (next === 0) return points[0][1];
  if (next < 0) return points[points.length - 1][1];
  const [a, b] = [points[next - 1], points[next]];
  return mix(a[1], b[1], ease((t - a[0]) / (b[0] - a[0])));
};

/** The one angle at which the bike rides, whatever it passes. */
const AHEAD = -0.13;
/** How it stands before the ride begins. */
const PARKED = -1.12;
/** Its lane on the way there and on the way back, towards the viewer. */
const LANES = [0.75, 1.08];
/** Half the distance between the axles. */
const AXLE = 2.28;

/**
 * The last stop, in seconds: a burst of throttle, a flick to the left, then the
 * rear brake locks its wheel and the tail comes around. The front wheel steers
 * against the slide until the tyre bites and the bike rocks upright.
 */
const SLIDE = { from: 0.95, to: 2.02, end: 3.4 };
const slide = {
  speed: (t: number) =>
    t < 0.8
      ? ease(t / 0.8)
      : t < SLIDE.from
        ? 1
        : Math.max(0, 1 - (t - SLIDE.from) / (SLIDE.to - SLIDE.from)),
  heading: curve([
    [0.66, 0],
    [0.92, 0.12],
    [1.66, -1.2],
    [2.16, -0.94],
  ]),
  lean: curve([
    [0.65, 0],
    [0.9, -0.09],
    [1.38, 0.46],
    [1.9, -0.05],
    [2.25, 0.02],
    [2.6, 0],
  ]),
  steer: curve([
    [0.7, 0],
    [0.92, -0.07],
    [1.34, 0.36],
    [1.8, 0.1],
    [2.4, -0.13],
  ]),
  /** The rider stays above the tyres while the bike lies down. */
  rider: curve([
    [0.8, 0],
    [1.34, -0.13],
    [2.0, 0.02],
    [2.5, 0],
  ]),
  look: curve([
    [0.8, 0],
    [1.3, 0.42],
    [2.1, 0.3],
    [2.9, 0],
  ]),
};
const STEP = 0.02;
/** Share of the way that is done, second by second. */
const covered = (() => {
  const sums = [0];
  for (let t = 0; t < SLIDE.to; t += STEP) sums.push(sums[sums.length - 1] + slide.speed(t + STEP / 2));
  return sums.map((v) => v / sums[sums.length - 1]);
})();
const way = (t: number) => {
  const i = clamp(t / STEP, 0, covered.length - 1);
  const low = Math.floor(i);
  return mix(covered[low], covered[Math.min(covered.length - 1, low + 1)], i - low);
};

/** The road is never quite flat. */
const bump = (at: number) =>
  Math.sin(at * 0.83) * 0.5 +
  Math.sin(at * 1.9 + 1.3) * 0.32 +
  Math.sin(at * 4.7) * 0.2 +
  Math.sin(at * 11.3 + 0.6) * 0.1;

export type Road = {
  dt: number;
  time: number;
  /** Scrolled road, and its speed. */
  x: number;
  /** Width of the screen. */
  w: number;
  /** Pixels of one unit of the bike. */
  unit: number;
  /** The same in units of the landscape. */
  metre: number;
  /** Length of road that belongs to the opening. */
  opening: number;
  back: boolean;
  /** The way through the lens is not over yet. */
  before: boolean;
  /** The last photograph has been reached. */
  last: boolean;
};

export function createMotion(compact: boolean) {
  const stance: Stance = { ...STILL, hops: [0, 0], foot: 1 };
  const now = {
    stance,
    /** Place on the road, and on the screen as a share of its width. */
    at: 0,
    spot: 0.67,
    lane: LANES[0],
    heading: PARKED,
    lean: 0,
    /** Size of the bike's picture. It is larger until the ride begins. */
    zoom: 1,
    speed: 0,
    /** How hard the rear tyre slides. */
    burn: 0,
    /** Where the rear tyre has slid during the last stop. */
    trace: [] as Array<{ x: number; z: number }>,
  };
  let fresh = true;
  let goalBefore = 0;
  let laneBefore = now.lane;
  let turning = 0;
  let side = 0;
  let still = 1;
  let push = 0;
  /** Springs of the rear and the front wheel: how far they are pressed. */
  const springs = [
    { at: 0, speed: 0 },
    { at: 0, speed: 0 },
  ];
  const stop = { time: 0, share: 0 };

  return {
    now,
    step({ dt, time, x, w, unit, metre, opening, back, before, last }: Road) {
      const soft = (rate: number) => 1 - Math.exp(-rate * dt);
      const second = Math.max(dt, 0.004);
      if (before) {
        fresh = true;
        stop.time = stop.share = turning = push = 0;
        side = 0;
        now.trace.length = 0;
      }

      // The last stop plays in its own time once the road ends. A slide cannot
      // be halted halfway by a hand that stops scrolling.
      if (last && !back) {
        if (stop.share < 0.02) {
          stop.time = 0;
          now.trace.length = 0;
        }
        stop.share = stop.time < 0.1 ? 1 : Math.min(1, stop.share + dt * 1.6);
        stop.time = Math.min(SLIDE.end, stop.time + dt);
      } else stop.share = Math.max(0, stop.share - dt * 1.1);
      const share = ease(stop.share);
      const t = stop.time;

      // Where it should be
      const start = 1 - clamp(x / opening);
      const parked = ease(start);
      side += ((back ? 1 : 0) - side) * soft(1.9);
      const edge = compact ? 0.45 : 0.27;
      const riding = mix(edge, 1 - edge, ease(side));
      const run = way(t) * (compact ? 0.15 : 0.41) * share;
      const goal = x + (mix(riding, compact ? 0.5 : 0.66, parked) + run) * w;
      const goalSpeed = fresh ? 0 : (goal - goalBefore) / second;
      goalBefore = goal;

      // Weight: it follows with a limited push, so it falls back when the road
      // speeds up and runs on when it halts.
      if (fresh || Math.abs(goal - now.at) > w * 1.5) {
        now.at = goal;
        now.speed = goalSpeed;
      }
      const was = now.at;
      const wish = (goal - now.at) * 30 + (goalSpeed - now.speed) * 11;
      const force = clamp(wish, -11000, 11000);
      now.speed += force * Math.min(dt, 0.05);
      now.at += now.speed * dt;
      const slack = w * (compact ? 0.07 : 0.11);
      now.at = clamp(now.at, goal - slack, goal + slack);
      const moved = fresh ? 0 : now.at - was;
      now.speed = fresh ? 0 : mix(now.speed, moved / second, 0.5);
      now.spot = (now.at - x) / w;
      const pace = Math.abs(now.speed) / unit;
      const fast = clamp(pace / 30);

      now.lane = mix(LANES[0], LANES[1], ease(side)) + way(t) * share * 0.26;
      now.zoom = mix(1, compact ? 1.04 : 1.26, parked);

      // Heading. Turning around is a bend like any other: it begins gently,
      // and the bike lies into it.
      const leaves = ease(1 - clamp(x / (opening * 0.62)));
      const aim = back ? -Math.PI - AHEAD : mix(AHEAD, PARKED, leaves);
      if (fresh) now.heading = aim;
      const headed = now.heading;
      const plain = now.heading - slide.heading(t) * share;
      if (!fresh) {
        turning += ((aim - plain) * 19 - turning * 8.4) * Math.min(dt, 0.05);
        turning = clamp(turning, -3.4, 3.4);
      }
      now.heading = plain + turning * dt + slide.heading(t) * share;
      const weave = Math.sin(time * 1.13) * 0.6 + Math.sin(time * 2.31 + 1) * 0.4;
      const sway = clamp(fast * 3);
      const bend = clamp(turning * -0.115, -0.34, 0.34);
      now.lean = bend * clamp(0.35 + pace / 6) + weave * 0.012 * sway + slide.lean(t) * share;

      // Tyres
      const drift = fresh ? 0 : ((now.lane - laneBefore) / metre) * unit;
      laneBefore = now.lane;
      const along = (moved * Math.cos(headed) - drift * Math.sin(headed)) / unit;
      const locked = share > 0.5 && t > SLIDE.from && t < SLIDE.to + 0.25;
      if (Math.abs(along) < 20) {
        stance.front += along;
        if (!locked) stance.rear += along;
      }
      // A phone leaves little room, but the tyre slides as hard.
      now.burn = locked ? Math.max(clamp(pace / 5), slide.speed(t) * 0.8) * share : 0;
      if (locked && t < SLIDE.to + 0.05)
        now.trace.push({
          x: now.at - Math.cos(now.heading) * AXLE * unit,
          z: now.lane + Math.sin(now.heading) * AXLE * metre,
        });

      // Springs: bumps come to the front wheel first. Throttle presses the tail
      // down, brakes the nose.
      const facing = Math.cos(now.heading) >= 0 ? 1 : -1;
      const pull = clamp((force / unit / 60) * facing, -1, 1);
      push += (pull - push) * soft(9);
      const place = (now.at / unit) * 0.5 * facing;
      const rough = 0.25 + 0.75 * fast;
      const roll = clamp(pace / 3);
      [-1, 1].forEach((end, i) => {
        const height = bump(place + end * AXLE * 0.5) * roll;
        stance.hops[i] = height * 0.018 * rough;
        const spring = springs[i];
        const load = -height * 0.085 * rough - push * end * 0.1 + Math.abs(now.lean) * 0.08;
        const tick = Math.min(dt, 0.033);
        spring.speed += ((load - spring.at) * 150 - spring.speed * 10) * tick;
        spring.at = clamp(spring.at + spring.speed * tick, -0.2, 0.24);
      });
      const idle = Math.sin(time * 71) * 0.0028 * (1 - clamp(pace / 4));
      stance.sink = (springs[0].at + springs[1].at) / 2 + 0.02 + idle;
      stance.dive = (springs[1].at - springs[0].at) / (AXLE * 2);

      // The foot goes down when the bike has nearly stopped, and up as it pulls away.
      const sliding = share > 0.5 && t > 0.05 && t < SLIDE.to;
      still = !sliding && pace < 1.1 && Math.abs(turning) < 0.5 ? still + dt : 0;
      const stands = fresh || still > 0.16 ? 1 : 0;
      stance.foot = fresh ? 1 : stance.foot + (stands - stance.foot) * soft(stands ? 7 : 6);
      now.lean += stance.foot * 0.035;

      stance.steer = clamp(
        turning * 0.1 * (1 - fast * 0.6) - weave * 0.012 * sway + slide.steer(t) * share,
        -0.36,
        0.36,
      );
      if (stance.foot > 0.01) stance.steer += -0.05 * stance.foot * (1 - share);
      // Forward against the throttle, upright against the brake, low in the wind
      stance.tuck += (0.05 * fast + clamp(push, -0.8, 1) * 0.1 - stance.tuck) * soft(6);
      const hang = bend * 0.45 + slide.rider(t) * share - stance.foot * 0.03;
      stance.lean += (hang - stance.lean) * soft(7);
      // The helmet stays level while the bike moves under it.
      const seek = slide.look(t) * share + clamp(turning * 0.16, -0.5, 0.5) + parked * -0.12;
      stance.look += (seek + Math.sin(time * 0.43) * 0.03 - stance.look) * soft(4);
      stance.nod = stance.dive * 0.8 + 0.04 * fast + Math.sin(time * 0.9) * 0.008 + springs[0].speed * 0.012;
      stance.brake += ((push < -0.12 || locked || stance.foot > 0.5 ? 1 : 0) - stance.brake) * soft(10);
      stance.blur = ease(clamp((pace - 6) / 20));
      stance.wind += (fast - stance.wind) * soft(3);
      stance.time = time % 600;
      fresh = false;
    },
  };
}
