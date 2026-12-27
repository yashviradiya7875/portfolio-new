import {
  BackSide,
  BoxGeometry,
  Color,
  CubeCamera,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  Scene,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from "three";

type Triple = [number, number, number];

/** [extra size, brightness] */
const HALOS = [
  [0.9, 0.42],
  [2, 0.2],
  [3.6, 0.09],
  [6, 0.04],
  [9, 0.017],
] as const;

/** Films a scene in all directions and returns it as a reflection map. */
export function bakeReflections(renderer: WebGLRenderer, scene: Scene, size: number) {
  // Three.js normally prefilters reflections with a heavy shader that takes a
  // third of a second to compile. This metal is evenly polished, so ordinary
  // mipmaps blur the softboxes just as well. The flag says: use them as they are.
  const target = new WebGLCubeRenderTarget(size, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const film = new CubeCamera(0.1, 40, target);
  film.update(renderer, scene);
  // Declares the levels the GPU just generated. Three.js reads the blur range
  // from this list and expects it to end at 8 pixels.
  target.texture.mipmaps = Array.from({ length: Math.log2(size) - 2 }, (_, level) => ({
    data: new Uint8Array(0),
    width: size >> level,
    height: size >> level,
  }));
  target.texture.isPMREMTexture = true;
  return { target, film };
}

/**
 * A dark photographic studio, built from a few softboxes and baked into a
 * reflection map. Chrome only shows what surrounds it, so this is the lighting.
 */
export function createStudio(renderer: WebGLRenderer, size: number) {
  const scene = new Scene();
  const box = new BoxGeometry(1, 1, 1);
  const materials: MeshBasicMaterial[] = [];

  const panel = (position: Triple, size: Triple, intensity: number, tint: string) => {
    const material = new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(intensity) });
    materials.push(material);
    const mesh = new Mesh(box, material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  /** A softbox with falloff: each halo stands behind the last, wider and dimmer. */
  const add = (position: Triple, size: Triple, intensity: number, tint = "#ffffff") => {
    panel(position, size, intensity, tint);
    HALOS.forEach(([grow, dim], i) => {
      const back = 1.02 + i * 0.02;
      panel(
        [position[0] * back, position[1] * back, position[2] * back],
        [size[0] + grow, size[1] + grow, 0.02],
        intensity * dim,
        tint,
      );
    });
  };

  const room = new MeshBasicMaterial({ color: 0x050606, side: BackSide });
  materials.push(room);
  const walls = new Mesh(box, room);
  walls.scale.setScalar(24);
  scene.add(walls);

  add([-7, 5, 4], [2.2, 8, 0.1], 9, "#fff7ec"); // key: tall warm softbox
  add([8, 2, 2], [0.7, 9, 0.1], 11, "#f2f6ff"); // rim: narrow cool strip
  add([0, 9, 0], [9, 1.6, 0.1], 5); // overhead bar
  add([3, -8, 3], [7, 0.8, 0.1], 1.6); // floor bounce
  add([-2, 1, -9], [5, 5, 0.1], 1.1); // back wall glow
  add([2.5, 2, 9], [0.5, 5, 0.1], 3.2); // front sliver

  const { target } = bakeReflections(renderer, scene, size);
  box.dispose();
  materials.forEach((m) => m.dispose());
  return target;
}
