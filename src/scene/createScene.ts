import {
  CanvasTexture,
  MathUtils,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  ACESFilmicToneMapping,
} from "three";
import { createAnatomy } from "./anatomy";
import { blendPose, dampPose, DESKTOP, MOBILE, ORDER, type Pose } from "./score";
import { RIDE_FAILED, sceneSignals } from "./signals";
import type { createCall } from "./call";
import type { createThought } from "./thought";
import type { createRoad } from "./ride/road";
import { createPortrait } from "./portrait";
import { createStudio } from "./studio";

const CAMERA_Z = 7;
const { damp, clamp, smootherstep } = MathUtils;

function sparkTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,250,240,1)");
  g.addColorStop(0.08, "rgba(255,244,226,.75)");
  g.addColorStop(0.3, "rgba(255,240,220,.14)");
  g.addColorStop(1, "rgba(255,240,220,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

/** Hands the main thread back, so setup never becomes one long task. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Builds the persistent scene. Throws when WebGL is missing or would run in
 * software, and the caller keeps the still image instead.
 */
export async function createScene(canvas: HTMLCanvasElement) {
  const compact = window.matchMedia("(max-width: 1023px)").matches;
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) throw new Error("No hardware-accelerated WebGL");
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  // Reading compile logs forces the browser to wait for the shader compiler.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  await breathe();

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.z = CAMERA_Z;

  const studio = createStudio(renderer, compact ? 256 : 512);
  scene.environment = studio.texture;
  await breathe();

  // The screen that comes apart. It lives inside the stages the page reserves
  // for it, so it can never run into the words.
  const texture = sparkTexture();
  const anatomy = createAnatomy(compact, texture);
  anatomy.textures.forEach((t) => renderer.initTexture(t));
  scene.add(anatomy.group);
  scene.environmentIntensity = 0.55;

  await breathe();
  const portrait = await createPortrait(compact);
  portrait.textures.forEach((t) => renderer.initTexture(t));
  scene.add(portrait.mesh);

  // The ride is a scene of its own. It loads when the visitor comes close.
  let ride: Awaited<ReturnType<typeof createRoad>> | null = null;
  let rideState: "idle" | "loading" | "ready" = "idle";
  let gone = false;

  let halfW = 1;
  let halfH = 1;
  let pixelRatio = Math.min(window.devicePixelRatio, compact ? 1.5 : 1.75);
  /** Photographs stay sharp on every device. */
  const sharpest = pixelRatio;
  const softest = Math.min(sharpest, Math.max(1, sharpest * 0.8));
  let lightened = false;
  let score = DESKTOP;

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    halfH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * CAMERA_Z;
    halfW = halfH * camera.aspect;
    score = w < 1024 && w < h * 1.1 ? MOBILE : DESKTOP;
    ride?.measure();
  };

  const pointer = { x: 0, y: 0, seen: false };
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.seen = true;
  };

  const chapters = () => ORDER.map((id) => document.querySelector<HTMLElement>(`[data-chapter="${id}"]`));
  let sections = chapters();
  let road = document.getElementById("road");
  /** Lines that need the full width of the screen. */
  const wideLines = () => sections.map((section) => section?.querySelector("[data-clear]") ?? null);
  let lines = wideLines();
  /** On phones the profile has a place of its own between the words. */
  let slot = document.querySelector("[data-figure]");
  /** The telephone at the end, and the address it asks you to write to. */
  const findCall = () => ({
    place: document.querySelector("[data-call]"),
    address: document.querySelector("[data-call-address]"),
  });
  let call = findCall();
  let phone: Awaited<ReturnType<typeof createCall>> | null = null;
  let phoneAsked = false;
  const findStages = () => [...document.querySelectorAll<HTMLElement>("[data-stage]")];
  let stages = findStages();
  const findThoughts = () => [...document.querySelectorAll<HTMLElement>("[data-thought]")];
  let thoughts = findThoughts();
  let finale = document.querySelector("[data-finale]");
  let thought: ReturnType<typeof createThought> | null = null;
  let thoughtAsked = false;

  /** Where the scroll position says the portrait should be. */
  const target = (): Pose & { hidden: boolean; carried: number } => {
    const vh = window.innerHeight;
    let pose = score.intro;
    let hidden = false;
    let carried = 0;
    ORDER.forEach((id, i) => {
      const rect = sections[i]?.getBoundingClientRect();
      if (!rect) return;
      const enter = i === 0 ? 1 : smootherstep((vh * 0.9 - rect.top) / (vh * 0.85), 0, 1);
      if (enter <= 0) return;
      // My World is daylight and photography. The scene rests behind it.
      if (id === "world") hidden = rect.top <= 0 && rect.bottom >= vh * 2;
      pose = blendPose(pose, score[id], enter);
      // Words never cross the portrait. In the opening, and on phones, it
      // scrolls away with its chapter. Later it rises to make room for wide lines.
      let past = 0;
      if (score[id].figure) {
        const line = lines[i]?.getBoundingClientRect().top ?? vh;
        past = Math.max(0, id === "intro" || score === MOBILE ? -rect.top : vh - line) / vh;
      }
      carried = carried * (1 - enter) + past * enter;
    });
    if (score === MOBILE && slot) {
      const box = slot.getBoundingClientRect();
      if (box.top < vh * 1.3) {
        const { figureX, figureY } = score.next;
        pose = { ...pose, figureX, figureY, figureScale: box.height / vh };
        carried = 0.5 - (box.top + box.height / 2) / vh;
      }
    }
    return { ...pose, hidden, carried };
  };

  let now: Pose = { ...score.intro };
  const lean = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  let time = 0;
  let slow = 0;

  /** Puts the anatomy into the stage on screen, if there is one. */
  const showAnatomy = (dt: number) => {
    const { group } = anatomy;
    const vh = window.innerHeight;
    // Phones have several stages. The one nearest the middle of the screen plays.
    let stage: HTMLElement | null = null;
    let nearest = vh * 0.5 + vh * 0.1;
    for (const s of stages) {
      const { top, bottom, height } = s.getBoundingClientRect();
      if (!height) continue;
      const gap = Math.max(top - vh * 0.5, vh * 0.5 - bottom, 0);
      if (gap < nearest) {
        nearest = gap;
        stage = s;
      }
    }
    group.visible = !!stage;
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    // The stage stays put while its track scrolls by. That way is the story.
    const track = (stage.parentElement?.parentElement ?? stage).getBoundingClientRect();
    const open = clamp((vh * 0.55 - track.top) / Math.max(track.height - vh * 0.45, vh * 0.55), 0, 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const fit = anatomy.update(
      dt,
      time,
      {
        craft: stage.dataset.stage === "craft" ? Number(stage.dataset.act) : null,
        layer: stage.dataset.stage === "craft" ? sceneSignals.layer : -1,
        open,
        look: { x: pointer.seen ? pointer.x : Math.sin(time * 0.5) * 0.7, y: pointer.seen ? -pointer.y : 0 },
      },
      lean,
    );
    const unit = (halfH * 2) / h;
    group.scale.setScalar(Math.min((box.width * unit) / fit[0], (box.height * unit) / fit[1]));
    group.position.set(
      (((box.left + box.width / 2) / w) * 2 - 1) * halfW,
      (1 - ((box.top + box.height / 2) / h) * 2) * halfH,
      0,
    );
  };

  /** Built in a quiet moment after the opening, so it costs the start nothing. */
  const loadThought = async () => {
    thoughtAsked = true;
    const made = (await import("./thought")).createThought(compact, texture);
    if (gone) return made.dispose();
    await breathe();
    made.textures.forEach((t) => renderer.initTexture(t));
    await renderer.compileAsync(made.group, camera, scene);
    if (gone) return made.dispose();
    thought = made;
    scene.add(made.group);
  };

  /** The four statements: tells the swarm where its stages are, and how far along. */
  const showThought = (dt: number) => {
    if (thoughts.length < 4) return;
    const vh = window.innerHeight;
    const boxes = thoughts.map((s) => s.getBoundingClientRect());
    if (!thoughtAsked && (time > 3 || boxes[0].top < vh * 3)) void loadThought();
    if (!thought) return;
    const seen = boxes[0].top < vh * 1.1 && boxes[3].bottom > -vh * 0.2;
    thought.group.visible = seen;
    if (!seen) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const unit = (halfH * 2) / h;
    const middles = boxes.map((b) => b.top + b.height / 2);
    let at = 0;
    for (let i = 0; i < 3; i++) {
      const way = (vh * 0.5 - middles[i]) / (middles[i + 1] - middles[i]);
      at += clamp((way - 0.26) / 0.46, 0, 1);
    }
    thought.update(
      dt,
      time,
      {
        at,
        arrival: clamp((vh * 1.12 - middles[0]) / (vh * 0.5), 0, 1),
        places: boxes.map((b, i) => ({
          x: (((b.left + b.width / 2) / w) * 2 - 1) * halfW,
          y: (1 - (middles[i] / h) * 2) * halfH,
          size: Math.min(b.width / 2.95, b.height / 2.15) * unit,
        })),
        right: (finale?.getBoundingClientRect().bottom ?? 0) < vh * 1.01,
        pointer: pointer.seen ? { x: pointer.x * halfW, y: -pointer.y * halfH } : null,
      },
      lean,
    );
  };

  const loadPhone = async () => {
    phoneAsked = true;
    const { createCall } = await import("./call");
    if (gone) return;
    const made = await createCall(renderer, compact, studio.texture, breathe);
    if (gone) return made.dispose();
    await breathe();
    made.textures.forEach((t) => renderer.initTexture(t));
    renderer.shadowMap.enabled = true;
    // Shaders are prepared for the target they will draw to.
    renderer.setRenderTarget(made.picture);
    const hidden = renderer.compileAsync(made.scene, made.eye);
    renderer.setRenderTarget(null);
    await Promise.all([hidden, renderer.compileAsync(made.group, camera, scene)]);
    if (gone) return made.dispose();
    // The first drawing prepares shadows and textures. Better now than in view.
    await breathe();
    made.draw();
    phone = made;
    scene.add(made.group);
  };

  /** The telephone fills its place at the end of the page. */
  const showPhone = (dt: number) => {
    if (!call.place) return;
    const vh = window.innerHeight;
    const box = call.place.getBoundingClientRect();
    if (!phoneAsked && box.top < vh * 3.5) void loadPhone();
    if (!phone) return;
    const seen = box.top < vh && box.bottom > 0;
    phone.group.visible = seen;
    if (!seen) return phone.rest();
    const unit = (halfH * 2) / canvas.clientHeight;
    const high = Math.min(box.height, box.width / phone.frame);
    const wide = high * phone.frame;
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    phone.group.scale.setScalar(high * unit);
    phone.group.position.set((x - canvas.clientWidth / 2) * unit, (canvas.clientHeight / 2 - y) * unit, 0);
    const at = {
      x: (((pointer.x + 1) / 2) * window.innerWidth - x) / wide + 0.5,
      y: (((pointer.y + 1) / 2) * vh - y) / high + 0.5,
    };
    phone.update(
      dt,
      time,
      (Math.min(box.bottom, vh) - Math.max(box.top, 0)) / Math.min(box.height, vh),
      pointer.seen && at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1 ? at : null,
      lean,
      !!call.address?.matches(":hover, :focus-visible"),
    );
    phone.draw();
  };

  /** On phones the ride starts early, but lets the photographs before it load first. */
  const rideMayLoad = (top: number, vh: number) => {
    if (!compact || top < vh * 1.5) return top < vh * 4;
    const before = document.querySelectorAll<HTMLImageElement>(".threshold img, .world__sky-photo img");
    return top < vh * 9 && [...before].every((image) => image.complete);
  };

  /** Draws the ride when it is on screen. Returns whether it did. */
  const drivesBy = (dt: number) => {
    if (!road?.classList.contains("ride--live")) return false;
    const { top, bottom } = road.getBoundingClientRect();
    const vh = window.innerHeight;
    if (rideState === "idle" && bottom > -vh && rideMayLoad(top, vh)) {
      rideState = "loading";
      const current = road;
      void import("./ride/road")
        .then((m) => m.createRoad(renderer, compact))
        .then((made) => {
          if (gone || road !== current) return made.dispose();
          ride = made;
          rideState = "ready";
          sceneSignals.rideReady = true;
        })
        // Without its files it stays what it is without a scene: a photo story.
        .catch(() => window.dispatchEvent(new Event(RIDE_FAILED)));
    }
    if (top >= vh || bottom <= 0) return false;
    if (ride) ride.render(dt, time, pointer);
    else renderer.clear();
    return true;
  };

  const render = (dt: number) => {
    if (sceneSignals.covered) return;
    if (drivesBy(dt)) return;
    const t = target();
    const k = 5.5;
    if (t.hidden) {
      now = { ...t };
      return;
    }
    now = dampPose(now, t, (a, b) => damp(a, b, k, dt));

    const { ignition } = sceneSignals;
    lean.x = damp(lean.x, pointer.y * 0.16, 2.6, dt);
    lean.y = damp(lean.y, pointer.x * 0.26, 2.6, dt);
    showAnatomy(dt);
    showThought(dt);
    showPhone(dt);

    // The portrait holds its angle. It breathes, and the light follows the pointer.
    // On squarer screens it gives way to the column of text beside it.
    const room = score === DESKTOP ? Math.min(1, camera.aspect / 1.6) : 1;
    const size = halfH * 2 * now.figureScale * room;
    const figure = portrait.mesh;
    figure.visible = now.figure > 0.01;
    if (figure.visible) {
      figure.position.set(now.figureX * halfW, (now.figureY + t.carried * 2) * halfH, 0);
      figure.scale.setScalar(size);
      figure.rotation.set(lean.x * 0.08, now.figureTurn + lean.y * 0.12 + Math.sin(time * 0.35) * 0.006, 0);
      portrait.moments.forEach(({ name, mesh: moment, uniforms: skin }) => {
        // One moment lets go of its digits before the next one gathers them.
        const presence = now.figure * clamp(now[name] * 1.5 - 0.5, 0, 1);
        moment.visible = presence > 0.01;
        if (!moment.visible) return;
        skin.uPresence.value = presence;
        skin.uReveal.value = ignition;
        skin.uDim.value = now.figureLight;
        skin.uTime.value = time;
        skin.uKeyDir.value.set(-0.1 + lean.y * 1.6, 0.35 - lean.x * 1.6, 0.8);
        skin.uPointer.value.set(
          damp(skin.uPointer.value.x, (pointer.x * halfW - figure.position.x) / size, 9, dt),
          damp(skin.uPointer.value.y, (-pointer.y * halfH - figure.position.y) / size, 9, dt),
        );
        skin.uLens.value = damp(skin.uLens.value, pointer.seen ? 1 : 0, 3, dt);
      });
    }

    renderer.render(scene, camera);
  };

  const loop = (ms: number) => {
    frame = requestAnimationFrame(loop);
    // The first frame can be older than the moment it was asked for.
    const raw = Math.max(0, ms - last) / 1000;
    last = ms;
    const dt = Math.min(raw, 0.05);
    time += dt;
    render(dt);
    // A device that struggles first saves where nobody looks, then a little sharpness.
    slow = raw > 0.026 && raw < 0.2 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40) {
      slow = 0;
      if (ride && !lightened) {
        lightened = true;
        ride.lighten();
      } else if (pixelRatio > softest) {
        pixelRatio = softest;
        resize();
      }
    }
  };

  let wanted = false;
  const sync = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (wanted && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  };

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("visibilitychange", sync);
  resize();

  return {
    compile: () => renderer.compileAsync(scene, camera),
    renderOnce: () => render(0.016),
    setActive(active: boolean) {
      wanted = active;
      sections = chapters();
      lines = wideLines();
      slot = document.querySelector("[data-figure]");
      call = findCall();
      stages = findStages();
      thoughts = findThoughts();
      finale = document.querySelector("[data-finale]");
      const current = document.getElementById("road");
      if (current !== road) {
        // Coming back from another page: the old elements are gone.
        road = current;
        ride?.dispose();
        sceneSignals.rideReady = false;
        ride = null;
        lightened = false;
        rideState = "idle";
      }
      sync();
    },
    dispose() {
      wanted = false;
      gone = true;
      ride?.dispose();
      sceneSignals.rideReady = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", sync);
      anatomy.dispose();
      thought?.dispose();
      phone?.dispose();
      portrait.dispose();
      texture.dispose();
      studio.dispose();
      renderer.dispose();
    },
  };
}

export type SceneHandle = Awaited<ReturnType<typeof createScene>>;
