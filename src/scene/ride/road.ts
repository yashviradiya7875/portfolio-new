import {
  Color,
  DirectionalLight,
  HalfFloatType,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  Group,
  HemisphereLight,
  type WebGLRenderer,
} from "three";
import { sceneSignals } from "../signals";
import { createBike, STILL } from "./bike";
import {
  createDust,
  createGrass,
  createNoise,
  createSkid,
  createSky,
  createSurroundings,
  createTarmac,
  loadNature,
  raw,
  toColor,
} from "./landscape";
import { createLens } from "./lens";
import { createMotion } from "./motion";
import { loadPicture } from "./pictures";
import { createPrints, type Print } from "./prints";

/**
 * THE ROAD
 *
 * The photographs stand beside the road as large prints, see prints.ts. They
 * light the bike that passes and lie in the puddles. Positions come from the
 * page, so words, buttons and this scene always agree. The bike rides in the
 * direction of the scroll and turns around when that changes, see motion.ts.
 */
const DISTANCE = 7;
const BEHIND = -0.4;
/** Share of the screen above the road. */
const HORIZON = 0.83;
/** The lane for which the size of the bike is set, towards the eye. */
const LANE = 0.75;
/** What the picture of the bike shows around it, in its own units. */
const VIEW = { width: 10.4, height: 7.8, low: -1.35 };

/* The filmed bike: tone mapped like film, with the glare of its own lamp. */
const BIKE_FRAGMENT = /* glsl */ `
uniform sampler2D uBike;
uniform vec3 uTint;
uniform vec4 uLamp; // position in the picture, glare, haze
uniform vec2 uAim;
varying vec2 vUv;
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec4 b = texture2D(uBike, vUv);
  vec3 c = film(b.rgb / max(b.a, 0.004) * uTint);
  c = pow(c, vec3(0.4545)) * b.a;
  vec2 d = (vUv - uLamp.xy) * vec2(9.0, 7.0);
  float r = length(d);
  float edge = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.86, vUv.x) * smoothstep(1.0, 0.86, vUv.y) * smoothstep(0.0, 0.08, vUv.y);
  // Glare: a hot core, a wide veil and the streak of a scratched lens.
  float glare = 0.55 * exp(-r * r * 9.0) + 0.20 * exp(-r * 1.5) + 0.10 * exp(-abs(d.y) * 9.0 - abs(d.x) * 0.9);
  // The beam itself, where the evening is hazy.
  float ahead = dot(d, uAim), aside = abs(dot(d, vec2(-uAim.y, uAim.x)));
  float open = 0.22 + ahead * 0.17;
  float beam = smoothstep(0.0, 0.35, ahead) * smoothstep(open, open * 0.25, aside) * exp(-ahead * 0.75) * 0.5;
  vec3 light = vec3(1.0, 0.86, 0.62) * (glare * uLamp.z + beam * uLamp.w) * edge;
  gl_FragColor = vec4(c + light, b.a);
}
`;
const PLAIN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const WHITE = new Vector3(1, 1, 1);
const WARM = new Color(1, 0.78, 0.55);

type Picture = {
  element: HTMLElement;
  print: Print;
  left: number;
  width: number;
  top: number;
  height: number;
  /** Exposure. It overshoots a little when the camera locks on. */
  light: number;
  /** How far the photograph has appeared in its frame. */
  shown: number;
  state: "far" | "loading" | "ready";
};

/** The road begins minutes after sunset and ends when the light is gone. */
const afterglow = { sky: ["#232a3a", "#d99a68"], land: "#1a1510" };
const dusk = { sky: ["#2a201c", "#4a3328"], land: "#17110e" };

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function createRoad(renderer: WebGLRenderer, compact: boolean) {
  const scene = new Scene();
  /** What the wet road mirrors. */
  const above = new Group();
  scene.add(above);
  const camera = new PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.z = DISTANCE;
  const halfH = Math.tan((16 * Math.PI) / 180) * DISTANCE;
  const ground = -halfH * (HORIZON * 2 - 1) * ((DISTANCE - BEHIND) / DISTANCE);
  const flat = { depthTest: false, depthWrite: false };
  const shared = {
    uNoise: { value: createNoise() },
    uTop: { value: raw(afterglow.sky[0]) },
    uLow: { value: raw(afterglow.sky[1]) },
    uLand: { value: raw(afterglow.land) },
    /** Metres travelled, seconds, speed 0..1, darkness 0..1. */
    uX: { value: 0 },
    uTime: { value: 0 },
    uRush: { value: 0 },
    uNight: { value: 0 },
  };
  const nature = await loadNature(renderer, compact);
  const sky = createSky(shared, nature);
  scene.add(sky.mesh);
  const tarmac = createTarmac(shared, nature);
  tarmac.mesh.position.set(0, ground, 1.35);
  tarmac.mesh.scale.set(30, 3.2, 1);
  const grass = createGrass(shared, nature, ground);
  const dust = createDust(shared, ground, compact);
  const skid = createSkid(shared, ground, 0.095, 0.95);
  scene.add(tarmac.mesh, skid.mesh, grass, dust.points);
  await pause();

  // Bike and traveller are filmed by their own camera, with real shadows.
  const surroundings = createSurroundings(renderer, shared);
  await pause();
  const model = await createBike(renderer);
  model.bike.rotation.order = "YXZ";
  const film = new Scene();
  film.environment = surroundings.texture;
  film.environmentIntensity = 1;
  // It stands where the eye of the scene is, and its picture is a window in
  // front of the bike. So the tyres meet the road wherever the bike goes.
  const lens = new PerspectiveCamera();
  const aimAt = (x: number, y: number, far: number) => {
    const [near, end] = [far * 0.3, far * 1.9];
    const by = near / far;
    lens.position.set(x, y, far);
    lens.projectionMatrix.makePerspective(
      (-VIEW.width / 2 - x) * by,
      (VIEW.width / 2 - x) * by,
      (VIEW.low + VIEW.height - y) * by,
      (VIEW.low - y) * by,
      near,
      end,
      lens.coordinateSystem,
    );
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    lens.updateMatrixWorld();
  };
  aimAt(0, 3.6, 16);
  const sun = new DirectionalLight(0xffe2ba, 3.4);
  sun.position.set(4.5, 8.5, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(compact ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -4.8, right: 4.8, top: 4.8, bottom: -4.8, near: 1, far: 28 });
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  const rim = new DirectionalLight(0xcfe0ff, 2.4);
  rim.position.set(3.5, 3.4, -8);
  // The road under the wheels, for the shadow only
  const floor = new Mesh(new PlaneGeometry(13, 9), new ShadowMaterial({ opacity: 0.5 }));
  floor.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSpot;")
      .replace(
        "#include <tonemapping_fragment>",
        "gl_FragColor.a *= smoothstep(1.0, 0.55, length(vSpot / vec2(4.3, 3.4)));\n#include <tonemapping_fragment>",
      );
  };
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.01;
  floor.receiveShadow = true;
  /** The open sky, blue long after the sun has gone. */
  const open = new HemisphereLight(0xffffff, 0x2a2622, 0.8);
  film.add(model.bike, floor, sun, sun.target, rim, open);
  sun.target.position.set(0, 2.2, 0);
  const shadows = renderer.shadowMap;
  shadows.enabled = true;
  shadows.type = PCFShadowMap;
  // Only the ride needs shadows, and it asks for them itself.
  shadows.autoUpdate = false;
  const target = new WebGLRenderTarget(16, 16, { samples: 4, type: HalfFloatType });
  const bikeUniforms = {
    uBike: { value: target.texture },
    uTint: { value: new Vector3(1, 1, 1) },
    uLamp: { value: new Vector4(0.5, 0.5, 0, 0) },
    uAim: { value: new Vector2(1, 0) },
  };
  const print = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      ...flat,
      uniforms: bikeUniforms,
      transparent: true,
      premultipliedAlpha: true,
      vertexShader: PLAIN_VERTEX,
      fragmentShader: BIKE_FRAGMENT,
    }),
  );
  print.renderOrder = 60;
  above.add(print);
  await pause();

  // What lies behind the lens, for as long as we look through it.
  const beyond = new WebGLRenderTarget(4, 4, { samples: compact ? 0 : 4 });
  const mirror = new WebGLRenderTarget(4, 4, { depthBuffer: false });
  tarmac.uniforms.uMirror.value = mirror.texture;
  const device = await createLens(renderer, compact, beyond.texture);
  const screen = new Vector2();
  const offset = new Vector2();

  const prints = createPrints(shared);
  const uFlip = sky.uniforms.uFlip;
  const root = document.getElementById("road")!;
  const stage = root.querySelector<HTMLElement>(".ride__stage")!;
  const track = root.querySelector<HTMLElement>(".ride__track")!;
  const pictures: Picture[] = [...root.querySelectorAll<HTMLElement>(".ride__photo")].map((element, i) => {
    const print = prints.make(i);
    above.add(print.stand);
    return { element, print, left: 0, width: 1, top: 0, height: 1, light: 1, shown: 0, state: "far" };
  });

  let w = 1;
  let h = 1;
  let unit = 1; // pixels per world unit at z = 0
  let marks: Array<{ at: number; top: Vector3; low: Vector3; land: Vector3 }> = [];
  let alive = true;
  /** Size of the bike's picture on the road, and room for the opening words. */
  const frame = { width: 1, height: 1, opening: 1 };

  const far = (DISTANCE - BEHIND) / DISTANCE;
  const fit = (p: Picture) => {
    const y = (halfH - (p.top + p.height / 2) / unit) * far;
    p.print.stand.position.set(0, y, BEHIND);
    const border = parseFloat(getComputedStyle(p.element).paddingLeft);
    p.print.size((p.width / unit) * far, (p.height / unit) * far, (border / unit) * far, ground - y);
  };

  /** Set on slow devices. */
  let light = false;
  const measure = () => {
    w = stage.clientWidth;
    h = stage.clientHeight;
    unit = h / (halfH * 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const x0 = track.getBoundingClientRect().left;
    const stageTop = stage.getBoundingClientRect().top;
    pictures.forEach((p) => {
      const box = p.element.getBoundingClientRect();
      p.left = box.left - x0;
      p.width = box.width;
      p.top = box.top - stageTop;
      p.height = box.height;
    });
    pictures.forEach(fit);
    // Every stretch of the road names its own light, see Ride.tsx.
    const stretches = [...track.querySelectorAll<HTMLElement>(".ride__light")];
    const mark = (at: number, s: { sky: string[]; land: string }) => ({
      at,
      top: raw(s.sky[0]),
      low: raw(s.sky[1]),
      land: raw(s.land),
    });
    marks = [
      mark(0, afterglow),
      ...stretches.map((e) => {
        const { sky, low, land, line } = e.dataset;
        const at = e.getBoundingClientRect().left - x0;
        return mark(at - w * (line === undefined ? 0.5 : 1), { sky: [sky!, low!], land: land! });
      }),
      mark(track.scrollWidth, dusk),
    ];
    frame.opening = Math.max(1, (stretches[0]?.getBoundingClientRect().left ?? w * 1.6) - x0 - w);

    const ratio = renderer.getPixelRatio();
    const size = (Math.min(w * (compact ? 0.98 : 0.46), h * 0.86) * VIEW.width) / 9;
    const near = (DISTANCE - LANE) / DISTANCE;
    frame.width = (size / unit) * near;
    frame.height = (frame.width * VIEW.height) / VIEW.width;
    const sharp = ratio * (ratio < 1.5 && !light ? 1.25 : 1);
    target.setSize(Math.round(size * sharp), Math.round(((size * VIEW.height) / VIEW.width) * sharp));
    screen.set(Math.round(w * ratio), Math.round(h * ratio));
    const third = compact ? 0.3 : 0.36;
    mirror.setSize(Math.round(screen.x * third), Math.round(screen.y * third));
    tarmac.uniforms.uScreen.value.copy(screen);
    tarmac.uniforms.uGap.value = compact ? 2.4 : 3.4;
    dust.uniforms.uUnit.value = screen.y / 0.5735;
    sky.uniforms.uAspect.value = camera.aspect;
  };

  const wanted = () => alive;
  const prepare = (t: Texture) => (t.anisotropy = 8);
  const load = async (p: Picture) => {
    p.state = "loading";
    try {
      const { src, small } = p.element.dataset;
      const { texture } = await loadPicture(renderer, (compact && small) || src!, {
        flip: true,
        wanted,
        prepare,
      });
      if (!alive) return texture.dispose();
      p.print.uniforms.uColor.value = texture;
      p.state = "ready";
    } catch {
      // The words and the photograph's dialog still work without it.
    }
  };

  /** Pictures that are far behind or ahead give their memory back. */
  const unload = (p: Picture) => {
    const { uColor } = p.print.uniforms;
    if (surroundings.uniforms.uPhoto.value === uColor.value) surroundings.uniforms.uPhoto.value = null;
    uColor.value?.dispose();
    uColor.value = null;
    p.shown = 0;
    p.state = "far";
  };

  const motion = createMotion(compact);
  /** The last photograph has been reached. */
  let last = false;
  let filmed = -1;
  let step = 0;
  let beat = 0;
  const look = { x: 0, y: 0 };
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const ease = (t: number) => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const lamp = new Vector3();
  const tip = new Vector3();
  const tone = new Color();

  measure();

  // Shaders are prepared in the background, each for the target it will draw
  // to. Left to the first frame, they would hold up the page for a second.
  const ready = async (to: WebGLRenderTarget | null, what: Scene, by: PerspectiveCamera) => {
    const held = renderer.getRenderTarget();
    renderer.setRenderTarget(to);
    const compiled = renderer.compileAsync(what, by);
    renderer.setRenderTarget(held);
    await compiled;
    await pause();
  };
  await ready(target, film, lens);
  await ready(beyond, scene, camera);
  await ready(null, scene, camera);
  await ready(null, device.scene, device.camera);
  for (const [to, what] of device.desk.steps) await ready(to, what, device.desk.camera);
  // One frame out of sight sends the bike and its shadow to the graphics card.
  // Some drivers finish a shader only when it draws for the first time, so
  // everything that comes later draws now as well.
  model.pose({ ...STILL, blur: 0.5 });
  shadows.needsUpdate = true;
  renderer.setRenderTarget(target);
  renderer.render(film, lens);
  await pause();
  // On the screen itself a single pixel is enough. The next frame covers it.
  const corner = () => {
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 1, 1);
  };
  const first = pictures[0];
  if (first) {
    const { uColor } = first.print.uniforms;
    uColor.value = surroundings.uniforms.uPhoto.value = shared.uNoise.value;
    surroundings.uniforms.uShow.value = 1;
    first.print.stand.visible = dust.points.visible = skid.mesh.visible = true;
    for (const to of [mirror, beyond, null]) {
      // The road cannot mirror itself.
      tarmac.mesh.visible = to !== mirror;
      renderer.setRenderTarget(to);
      if (!to) corner();
      renderer.render(scene, camera);
      if (!to) renderer.setScissorTest(false);
      await pause();
    }
    surroundings.refresh();
    first.print.stand.visible = skid.mesh.visible = false;
    uColor.value = surroundings.uniforms.uPhoto.value = null;
    surroundings.uniforms.uShow.value = 0;
    await pause();
  }
  // In the shape of the window, because the desk is laid out for it.
  device.pose(0, 0, look, innerWidth / innerHeight, screen, offset);
  shadows.needsUpdate = true;
  device.draw(0, screen);
  await pause();
  shadows.needsUpdate = true;
  renderer.setRenderTarget(null);
  corner();
  renderer.render(device.scene, device.camera);
  renderer.setScissorTest(false);
  await pause();

  const grounded = [tarmac.mesh, skid.mesh, grass, dust.points];

  return {
    measure,
    /** Less work in the puddles and around the bike. The photographs stay as they are. */
    lighten() {
      light = true;
      measure();
    },
    render(dt: number, time: number, pointer: { x: number; y: number }) {
      const { x, speed, hold, drag, framed, course: heading, lens: through } = sceneSignals.road;
      const soft = (rate: number) => 1 - Math.exp(-rate * dt);

      // Light of this stretch of road
      let next = marks.findIndex((m) => m.at > x);
      if (next < 1) next = marks.length - 1;
      const from = marks[next - 1];
      const to = marks[next];
      const span = Math.max(1, Math.min(w * (next === 1 ? 0.3 : 0.55), to.at - from.at));
      const t = ease(clamp((x - (to.at - span)) / span));
      const { uTop, uLow, uLand } = shared;
      uTop.value.lerpVectors(from.top, to.top, t);
      uLow.value.lerpVectors(from.low, to.low, t);
      uLand.value.lerpVectors(from.land, to.land, t);
      const high = (uTop.value.x + uTop.value.y + uTop.value.z) / 3;
      const night = 1 - ease(clamp((high - 0.16) / 0.42));
      shared.uNight.value = night;
      shared.uTime.value = time;

      // The bike
      const metre = frame.width / VIEW.width;
      const size = 1 / (1 - LANE / DISTANCE);
      last = hold > (last ? 0.012 : 0.04);
      motion.step({
        dt,
        time,
        x,
        w,
        unit: metre * motion.now.zoom * unit * size,
        metre: metre * motion.now.zoom,
        opening: frame.opening,
        back: heading < 0,
        before: through < 0.5,
        last,
      });
      const { now } = motion;
      const opening = 1 - ease(clamp(x / frame.opening));
      const width = frame.width * now.zoom;
      const own = metre * now.zoom;
      const spot = now.spot;
      print.scale.set(width, frame.height * now.zoom, 1);
      // y = 0 of the model touches the road.
      print.position.set(
        ((spot * w - w / 2) / unit) * ((DISTANCE - now.lane) / DISTANCE),
        ground + (VIEW.low + VIEW.height / 2) * own,
        now.lane,
      );
      const pace = Math.min(1, Math.abs(speed) / 2600);
      shared.uRush.value += (pace - shared.uRush.value) * soft(9);
      shared.uX.value = x / unit;

      let covered = 0;
      let beside: Picture | null = null;
      // Two at a time, the nearest first.
      let busy = 0;
      let nearest = w * 2.4;
      let coming: Picture | null = null;
      const at = x + w * spot;
      pictures.forEach((p, i) => {
        const centre = (p.left + p.width / 2 - x - w / 2) / unit;
        const gap = Math.abs(centre) * unit - p.width / 2 - w / 2;
        if (p.state === "loading") busy++;
        else if (p.state === "far" && gap < nearest) {
          nearest = gap;
          coming = p;
        } else if (p.state === "ready" && gap > w * 3.4) unload(p);
        const { stand, uniforms } = p.print;
        stand.visible = gap < unit * 0.6;
        stand.position.x = centre * far;
        // Prints at the side turn towards us, the one ahead stands square.
        const off = Math.max(-1.2, Math.min(1.2, centre / (halfH * camera.aspect)));
        stand.rotation.y = -Math.sign(off) * Math.max(0, Math.abs(off) - 0.22) * 0.46;
        uniforms.uSheen.value = off;
        // When the viewfinder locks on, the exposure swings and settles.
        const found = i === framed || (framed >= 0 && Math.abs(pictures[framed].left - p.left) < 2);
        const goal = found || hold > 0.02 ? 1 : 0.9;
        p.light += (goal + Math.max(0, goal - p.light) * 0.9 - p.light) * soft(4);
        uniforms.uLight.value = p.light;
        if (p.state === "ready") p.shown += (1 - p.shown) * soft(5);
        uniforms.uShown.value = p.shown;
        // The space between two prints still counts as beside them.
        const near = Math.min(at - p.left, p.left + p.width - at) + h * 0.09;
        const inside = clamp(near / (w * 0.12));
        if (inside > covered && p.state === "ready") beside = p;
        covered = Math.max(covered, inside);
      });

      if (coming && busy < 2) void load(coming);

      const aim = now.heading + drag;
      model.bike.rotation.set(now.lean, aim, 0);
      model.pose(now.stance);

      look.x += (pointer.x * 0.22 - look.x) * soft(2.5);
      look.y += (-pointer.y * 0.08 - look.y) * soft(2.5);
      camera.position.set(look.x, look.y, DISTANCE);
      // Turning around the picture plane keeps words and pictures aligned.
      camera.lookAt(0, 0, BEHIND);
      aimAt((look.x - print.position.x) / own, (look.y - ground) / own, (DISTANCE - now.lane) / own);
      sky.uniforms.uLook.value.set(-look.x / (DISTANCE - BEHIND), -look.y / (DISTANCE - BEHIND));

      // Sun, last light and lamp follow the hour.
      const low = uLow.value;
      const mean = Math.max(0.2, (low.x + low.y + low.z) / 3);
      toColor(low, tone);
      sun.color
        .setRGB(mix(1, 0.8, night), mix(0.93, 0.87, night), mix(0.82, 1, night))
        .lerp(tone, 0.3 * (1 - night));
      sun.intensity = mix(3.4, 1.9, night);
      toColor(uTop.value, open.color)
        .multiplyScalar(1 / Math.max(0.12, high * high))
        .lerp(sun.color, 0.35);
      open.intensity = mix(0.7, 1.15, night);
      rim.color.copy(tone).lerp(WARM, 0.35);
      rim.intensity = mix(2.4, 4.6, night) / Math.max(0.35, tone.r);
      floor.material.opacity = mix(0.6, 0.34, night);
      bikeUniforms.uTint.value
        .set(low.x / mean, low.y / mean, low.z / mean)
        .lerp(WHITE, 0.86)
        .multiplyScalar(mix(1.04, 1.12, night));

      model.bike.updateMatrixWorld(true);
      lamp.set(1.76, 2.9, 0).applyMatrix4(model.bike.matrixWorld).project(lens);
      tip.set(3.4, 2.72, 0).applyMatrix4(model.bike.matrixWorld).project(lens);
      const facing = -Math.sin(aim);
      const glare = ease(clamp((facing + 0.12) / 0.9));
      bikeUniforms.uLamp.value.set(
        lamp.x / 2 + 0.5,
        lamp.y / 2 + 0.5,
        glare * mix(0.42, 1.15, night),
        night * 0.55 * (0.35 + 0.65 * Math.abs(Math.cos(aim))),
      );
      bikeUniforms.uAim.value.set((tip.x - lamp.x) * VIEW.width, (tip.y - lamp.y) * VIEW.height).normalize();
      const [dx, dz] = [Math.cos(aim), -Math.sin(aim)];
      tarmac.uniforms.uBeam.value.set(
        print.position.x + dx * 2.2 * own,
        now.lane + dz * 2.2 * own,
        dx * mix(0.12, 1, night),
        dz * mix(0.12, 1, night),
      );
      tarmac.uniforms.uBike.value.set(print.position.x, width * 0.36, now.lane);
      dust.step(
        dt,
        (now.speed / unit) * Math.max(pace, now.burn),
        print.position.x - dx * 2.2 * own,
        now.lane - dz * 2.2 * own,
        now.burn,
      );
      // The black line stays where it was drawn while the road moves on.
      const { trace } = now;
      skid.mesh.visible = trace.length > 3;
      if (skid.mesh.visible) {
        const from = trace[0].x;
        if (now.burn > 0)
          skid.draw((t) => {
            const p = trace[Math.round(t * (trace.length - 1))];
            return { x: ((p.x - from) / unit) * ((DISTANCE - now.lane) / DISTANCE), z: p.z };
          });
        skid.mesh.position.x = ((from - x - w / 2) / unit) * ((DISTANCE - now.lane) / DISTANCE);
      }

      // What the paint sees changes with every metre, but slowly enough to
      // film it again only now and then.
      if (beside) {
        const { uniforms } = (beside as Picture).print;
        surroundings.uniforms.uPhoto.value = uniforms.uColor.value;
        surroundings.uniforms.uSlide.value =
          ((at - (beside as Picture).left) / (beside as Picture).width - 0.5) * 0.7;
      }
      surroundings.uniforms.uShow.value = beside ? ease(covered) : 0;
      if (Math.abs(x - filmed) > 0.5 && step++ % (compact ? 4 : 2) === 0) {
        filmed = x;
        surroundings.refresh();
      }

      // Behind the closed aperture the road only needs a look now and then.
      const looking = through < 0.985;
      const seen = through > 0.5 || beat++ % 8 === 0;
      renderer.setClearColor(0x000000, 0);
      if (seen) {
        renderer.setRenderTarget(target);
        shadows.needsUpdate = true;
        renderer.clear();
        renderer.render(film, lens);
      }

      // The world upside down, for the wet road
      above.scale.y = -1;
      above.position.y = ground * 2;
      uFlip.value = 1;
      sky.uniforms.uTall.value = mirror.height;
      const kept = grounded.map((m) => m.visible);
      grounded.forEach((m) => (m.visible = false));
      if (seen && (!light || beat++ % 2 === 0)) {
        renderer.setRenderTarget(mirror);
        renderer.render(scene, camera);
      }
      above.scale.y = 1;
      above.position.y = 0;
      uFlip.value = 0;
      grounded.forEach((m, i) => (m.visible = kept[i]));
      sky.uniforms.uTall.value = screen.y;

      // The stage can be partly scrolled in, so the picture follows it.
      const view = renderer.domElement.clientHeight;
      const y = view - stage.getBoundingClientRect().top - h;
      const fromBelow = Math.round(y * renderer.getPixelRatio());
      if (looking) {
        if (seen) {
          // Until the opening fills the screen, half the points are plenty.
          const fine = through > 0.8 ? 1 : 0.7;
          // Always the same picture, or a new one would stop the ride.
          if (beyond.width !== screen.x || beyond.height !== screen.y) beyond.setSize(screen.x, screen.y);
          beyond.viewport.set(0, 0, screen.x * fine, screen.y * fine);
          device.share.value = fine;
          tarmac.uniforms.uScreen.value.copy(screen).multiplyScalar(fine);
          tarmac.uniforms.uOffset.value.set(0, 0);
          renderer.setRenderTarget(beyond);
          renderer.clear();
          renderer.render(scene, camera);
        }
        offset.set(0, fromBelow);
        device.pose(through, time, { x: look.x * 0.9, y: -look.y * 1.5 }, w / h, screen, offset);
        device.draw(time, screen);
        shadows.needsUpdate = true;
      }
      tarmac.uniforms.uScreen.value.copy(screen);
      tarmac.uniforms.uOffset.value.set(0, fromBelow);
      renderer.setRenderTarget(null);
      renderer.setScissorTest(true);
      renderer.setScissor(0, y, w, h);
      renderer.setViewport(0, y, w, h);
      if (looking) renderer.render(device.scene, device.camera);
      else renderer.render(scene, camera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, renderer.domElement.clientWidth, view);
    },
    dispose() {
      alive = false;
      model.dispose();
      [target, beyond, mirror].forEach((t) => t.dispose());
      [sun, rim].forEach((l) => l.dispose());
      device.dispose();
      surroundings.dispose();
      shadows.enabled = false;
      shared.uNoise.value.dispose();
      tarmac.dispose();
      Object.values(nature).forEach((t) => t.dispose());
      [sky.mesh, print, floor, skid.mesh, grass, dust.points].forEach((m) => {
        m.geometry.dispose();
        m.material.dispose();
      });
      pictures.forEach((p) => {
        if (p.state === "ready") unload(p);
        p.print.dispose();
      });
      prints.dispose();
    },
  };
}
