/**
 * Draws the models into pictures that hold light, not colour: red is what the
 * open sky reaches, green what a low sun behind them reaches, blue is how
 * green the leaf is. `trees` are eight single trees, `strips` four rows of grass.
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { serve } from "./serve.mjs";
const { chromium } = createRequire(process.cwd() + "/x.js")("playwright-core");
mkdirSync("out", { recursive: true });
const what = process.argv[2],
  s = await serve(what == "trees" ? 3177 : 3178);
const b = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const p = await b.newPage();
p.on("pageerror", (e) => console.log(e.message));
await p.goto(`http://127.0.0.1:${what == "trees" ? 3177 : 3178}/bake.html`);
await p.waitForFunction("window.ok");
await p.evaluate(() => {
  const r = (window.R = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  }));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.outputColorSpace = THREE.LinearSRGBColorSpace;
  r.toneMapping = THREE.NoToneMapping;
  // scene -> four pictures as base64 raw: albedo, sky, sun
  const cutOf = (m) => m.transparent || m.alphaTest;
  window.shoot = async (scene, box, W, H, { tilt = 0, rays = 26 } = {}) => {
    const sz = box.getSize(new THREE.Vector3()),
      c = box.getCenter(new THREE.Vector3()),
      rad = sz.length() / 2 + 0.3;
    const cam = new THREE.OrthographicCamera(
      box.min.x - c.x,
      box.max.x - c.x,
      box.max.y - c.y,
      box.min.y - c.y,
      0.01,
      rad * 6,
    );
    cam.position.copy(c).add(new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(rad * 2.5));
    cam.lookAt(c);
    r.setSize(W, H, false);
    r.setClearColor(0, 0);
    const read = () => {
      const g = r.getContext(),
        a = new Uint8Array(W * H * 4);
      g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, a);
      return a;
    };
    const mats = new Map();
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const m = o.material;
      if (!mats.has(m)) {
        const leaf = /lea|twig|grass|shrub|weed|dand|didel|rooibos/i.test(m.name);
        if (m.map) m.map.anisotropy = 8;
        const cut = m.transparent || m.alphaTest ? 0.4 : 0;
        mats.set(m, {
          flat: new THREE.MeshBasicMaterial({ map: m.map, alphaTest: cut, side: 2 }),
          lit: Object.assign(
            new THREE.MeshLambertMaterial({
              map: cut ? m.map : null,
              alphaTest: cut,
              side: 2,
              normalMap: m.normalMap,
            }),
            { leaf },
          ),
        });
        const l = mats.get(m).lit;
        if (cut)
          mats.get(m).flat.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace(
              "#include <map_fragment>",
              "#include <map_fragment>\ndiffuseColor.a*=smoothstep(0.004,0.02,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));",
            );
          };
        l.onBeforeCompile = (sh) => {
          sh.uniforms.uSun = window.uSun;
          sh.fragmentShader = sh.fragmentShader
            .replace(
              "#include <common>",
              "#include <common>\nuniform float uSun;\nfloat CUT(vec3 c){return smoothstep(0.004,0.02,max(c.r,max(c.g,c.b)));}",
            )
            .replace(
              "#include <map_fragment>",
              cut ? "{vec4 tx=texture2D(map,vMapUv);diffuseColor.a*=tx.a*CUT(tx.rgb);}" : "",
            )
            .replace(
              "#include <opaque_fragment>",
              `
   #if NUM_DIR_LIGHTS>0
   vec3 L=directionalLights[0].direction;float nl=dot(normal,L);float lit=max(nl,0.0)+${leaf ? "max(-nl,0.0)*0.75+0.15" : "0.0"};float sh=1.0;
   #if NUM_DIR_LIGHT_SHADOWS>0
   sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.0,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
   #endif
   outgoingLight=vec3(lit*sh);
   #endif
   #include <opaque_fragment>`,
            );
        };
      }
      o.userData.m = mats.get(m);
      if (cutOf(m)) {
        const d = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: m.map,
          alphaTest: 0.4,
          side: 2,
        });
        d.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(
            "#include <map_fragment>",
            "#include <map_fragment>\ndiffuseColor.a*=smoothstep(0.004,0.02,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));",
          );
        };
        o.customDepthMaterial = d;
      }
    });
    window.uSun = { value: 0 };
    const set = (k) =>
      scene.traverse((o) => {
        if (o.isMesh) o.material = o.userData.m[k];
      });
    scene.updateMatrixWorld(true);
    set("flat");
    r.render(scene, cam);
    const flat = read();
    set("lit");
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(4096);
    Object.assign(sun.shadow.camera, {
      left: -rad,
      right: rad,
      top: rad,
      bottom: -rad,
      near: 0.01,
      far: rad * 5,
    });
    sun.shadow.normalBias = 0;
    sun.shadow.bias = -0.0006;
    sun.shadow.radius = 1.5;
    scene.add(sun, sun.target);
    sun.target.position.copy(c);
    const from = (x, y, z) => {
      sun.position.copy(c).add(new THREE.Vector3(x, y, z).normalize().multiplyScalar(rad * 2));
      r.render(scene, cam);
      return read();
    };
    const sky = new Float32Array(W * H);
    for (let i = 0; i < rays; i++) {
      const y = 0.12 + (0.88 * (i + 0.5)) / rays,
        a = i * 2.399963,
        q = Math.sqrt(1 - y * y);
      const v = from(q * Math.cos(a), y, q * Math.sin(a));
      for (let k = 0; k < W * H; k++) sky[k] += v[k * 4];
      if (i % 4 == 3) await new Promise((r) => setTimeout(r));
    }
    const S = [from(0.5, 0.32, -0.8), from(0.3, 0.22, -0.93), from(0.75, 0.4, -0.5)];
    const out = new Uint8Array(W * H * 8);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const a = (H - 1 - y) * W + x,
          o = (y * W + x) * 8;
        for (let k = 0; k < 4; k++) out[o + k] = flat[a * 4 + k];
        out[o + 4] = Math.min(255, (sky[a] / rays) * 1.6);
        out[o + 5] = (S[0][a * 4] + S[1][a * 4] + S[2][a * 4]) / 3;
      }
    scene.remove(sun, sun.target);
    mats.forEach((m) => {
      m.flat.dispose();
      m.lit.dispose();
    });
    let t = "";
    for (let i = 0; i < out.length; i += 32768)
      t += String.fromCharCode.apply(null, out.subarray(i, i + 32768));
    return btoa(t);
  };
});
// supersampled raw -> R sky, G sun, B hue, A
const pack = async (b64, W, H, k, opt = {}) => {
  const d = Buffer.from(b64, "base64"),
    w = W / k,
    h = H / k,
    o = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let A = 0,
        R = 0,
        G = 0,
        B = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const q = ((y * k + j) * W + x * k + i) * 8,
            a = d[q + 3] / 255;
          if (!a) continue;
          const lum = (d[q] * 0.3 + d[q + 1] * 0.6 + d[q + 2] * 0.1) / 255 / a;
          A += a;
          R += (a * lum * d[q + 4]) / 255;
          G += (a * lum * d[q + 5]) / 255;
          B += a * Math.min(1, Math.max(0, 0.5 + ((d[q + 1] - d[q]) / Math.max(20, d[q] + d[q + 1])) * 2.2));
        }
      const n = k * k,
        z = (y * w + x) * 4;
      if (A > 0) {
        o[z] = R / A;
        o[z + 1] = G / A;
        o[z + 2] = B / A;
        o[z + 3] = A / n;
      }
    }
  return { o, w, h };
};
// fills colour under transparent pixels (push-pull) so that mipmaps have no fringe
const fill = (o, w, h) => {
  const go = (o, w, h) => {
    if (w < 2 || h < 2) return;
    const W = w >> 1,
      H = h >> 1,
      s = new Float32Array(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let A = 0,
          c = [0, 0, 0];
        for (const [i, j] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          const q = ((y * 2 + j) * w + x * 2 + i) * 4,
            a = o[q + 3];
          A += a;
          for (let k = 0; k < 3; k++) c[k] += o[q + k] * a;
        }
        const z = (y * W + x) * 4;
        if (A > 0) {
          for (let k = 0; k < 3; k++) s[z + k] = c[k] / A;
          s[z + 3] = Math.min(1, A);
        }
      }
    go(s, W, H);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const q = (y * w + x) * 4,
          a = o[q + 3];
        if (a >= 1) continue;
        const z = (Math.min(H - 1, y >> 1) * W + Math.min(W - 1, x >> 1)) * 4;
        for (let k = 0; k < 3; k++) o[q + k] = o[q + k] * a + s[z + k] * (1 - a);
        o[q + 3] = 1;
      }
  };
  const a = Float32Array.from({ length: w * h }, (_, i) => o[i * 4 + 3]);
  go(o, w, h);
  for (let i = 0; i < w * h; i++) o[i * 4 + 3] = a[i];
  return o;
};
const save = async (tiles, W, H, file) => {
  const out = new Float32Array(W * H * 4);
  for (const { o, w, h, x: X, y: Y } of tiles)
    for (let y = 0; y < h; y++) out.set(o.subarray(y * w * 4, (y + 1) * w * 4), ((Y + y) * W + X) * 4);
  // even use of the range per tile
  const by = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++)
    for (let k = 0; k < 4; k++)
      by[i * 4 + k] = Math.round(255 * (k < 2 ? Math.sqrt(Math.min(1, out[i * 4 + k])) : out[i * 4 + k]));
  await sharp(by, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toFile(`out/${file}.png`);
};
const norm = (t) => {
  for (const k of [0, 1]) {
    const v = [];
    for (let i = 0; i < t.o.length; i += 4 * 7) if (t.o[i + 3] > 0.5) v.push(t.o[i + k]);
    v.sort((a, b) => a - b);
    const m = v[Math.floor(v.length * 0.985)] || 1;
    for (let i = 0; i < t.o.length; i += 4) t.o[i + k] = Math.min(1, t.o[i + k] / m);
  }
  return t;
};
export { p, b, s, pack, fill, save, norm };
if (what == "trees") {
  const list = [
    ["jacaranda_tree", 0],
    ["jacaranda_tree", 2.1],
    ["island_tree_01", 0.4],
    ["tree_small_02", 0],
    ["island_tree_01", 2.6],
    ["island_tree_02", 0],
    ["tree_small_02", 1.9],
    ["searsia_lucida", 0],
  ];
  const tiles = [];
  const info = [];
  let i = 0;
  for (const [a, turn] of list) {
    const k = 3,
      N = 512 * k;
    const [t, m] = await p.evaluate(
      async ([a, turn, N]) => {
        window.C ??= {};
        const src = (C[a] ??= await load(a));
        const sc = new THREE.Scene();
        const g = new THREE.Group();
        const o = a == "searsia_lucida" ? src.children[0] : src;
        const cl = o.clone();
        if (a == "searsia_lucida") cl.position.set(0, 0, 0);
        g.add(cl);
        g.rotation.y = turn;
        sc.add(g);
        sc.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(g, true),
          z = b.getSize(new THREE.Vector3()),
          q = Math.max(z.x, z.y) * 1.03,
          c = b.getCenter(new THREE.Vector3());
        b.min.x = c.x - q / 2;
        b.max.x = c.x + q / 2;
        b.max.y = b.min.y + q;
        return [await shoot(sc, b, N, N, { rays: 22 }), [z.x / q, z.y / q, q]];
      },
      [a, turn, N],
    );
    const u = norm(await pack(t, N, N, k));
    fill(u.o, u.w, u.h);
    tiles.push({ ...u, x: (i % 4) * 512, y: (i >> 2) * 512 });
    info.push(m.map((v) => +v.toFixed(3)));
    i++;
  }
  console.log(JSON.stringify(info));
  await save(tiles, 2048, 1024, "trees");
} else {
  const tiles = [];
  let i = 0;
  for (const row of [
    { L: 4.8, h: 0.6, depth: 0.55, n: 260, big: 1.7, mix: "verge", seed: 3 },
    { L: 4.8, h: 0.6, depth: 0.5, n: 170, big: 1.9, mix: "weeds", seed: 8 },
    { L: 8, h: 1, depth: 1.5, n: 560, big: 2.5, mix: "meadow", seed: 5 },
    { L: 8, h: 1, depth: 1.2, n: 330, big: 2.4, mix: "bush", seed: 11 },
  ]) {
    const k = 3,
      W = 2048 * k,
      H = 256 * k;
    const t = await p.evaluate(
      async ([row, W, H]) => {
        window.C ??= {};
        const get = async (a) => (C[a] ??= await load(a));
        const [g1, g2, w1, d, sh, ro, di] = [
          await get("grass_medium_01"),
          await get("grass_medium_02"),
          await get("weed_plant_02"),
          await get("dandelion_01"),
          await get("shrub_04"),
          await get("wild_rooibos_bush"),
          await get("didelta_spinosa"),
        ];
        let q = row.seed * 7919;
        const R = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646;
        const sc = new THREE.Scene();
        const by = (g, re) => g.children.filter((o) => re.test(o.name));
        const tall = by(g1, /tall|mid/),
          low = by(g1, /large|small/),
          dry = g2.children;
        const put = (o, x, z, s, sy = s) => {
          for (const w of [-row.L, 0, row.L]) {
            if (Math.abs(x + w) > row.L / 2 + 1) continue;
            const c = o.clone();
            const g = new THREE.Group();
            c.position.set(0, 0, 0);
            const bx = new THREE.Box3().setFromObject(c),
              m = bx.getCenter(new THREE.Vector3());
            c.position.set(-m.x, -Math.max(0, bx.min.y), -m.z);
            g.add(c);
            g.position.set(x + w, 0, z);
            g.rotation.y = put.a;
            g.scale.set(s, sy, s);
            sc.add(g);
          }
        };
        const pick = (a) => a[Math.floor(R() * a.length)];
        for (let i = 0; i < row.n; i++) {
          put.a = R() * 6.28;
          const x = (R() - 0.5) * row.L,
            z = (R() - 0.5) * row.depth,
            u = R();
          const patch =
            0.5 + 0.5 * Math.sin((x / row.L) * 6.283 * 3 + row.seed) * Math.sin((x / row.L) * 6.283 * 2 + 1);
          const s = row.big * (0.65 + R() * 0.55) * (0.7 + 0.5 * patch);
          if (row.mix == "verge") put(u < 0.2 ? pick(tall) : u < 0.6 ? pick(dry) : pick(low), x, z, s);
          else if (row.mix == "weeds")
            put(
              u < 0.3
                ? pick(low)
                : u < 0.52
                  ? pick(tall)
                  : u < 0.84
                    ? pick(dry)
                    : u < 0.94
                      ? pick(w1.children)
                      : pick(d.children),
              x,
              z,
              s * (u > 0.84 ? 0.9 : 1),
            );
          else put(u < 0.24 ? pick(tall) : u < 0.8 ? pick(dry) : pick(low), x, z, s, s * 1.15);
        }
        if (row.mix == "bush")
          for (let i = 0; i < 9; i++) {
            put.a = R() * 6.28;
            const x = ((i + R() * 0.8) / 9 - 0.5) * row.L;
            R() < 0.6
              ? put(pick(ro.children), x, R() * 0.5, 1.25 + R() * 0.4)
              : put(di.children[2], x, 0, 0.7 + R() * 0.25);
          }
        const b = new THREE.Box3(
          new THREE.Vector3(-row.L / 2, 0, -row.depth / 2 - 0.3),
          new THREE.Vector3(row.L / 2, row.h, row.depth / 2 + 0.3),
        );
        return shoot(sc, b, W, H, { tilt: 0.1, rays: 20 });
      },
      [row, W, H],
    );
    const u = norm(await pack(t, W, H, k));
    fill(u.o, u.w, u.h);
    tiles.push({ ...u, x: 0, y: i * 256 });
    i++;
  }
  await save(tiles, 2048, 1024, "strips");
}
await b.close();
s.close();
