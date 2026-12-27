import { DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial } from "three";
import { loadParts } from "./parts";

/**
 * The traveller's helmet: "T1 HELMET" by Netovanniy, CC BY 4.0, packed by
 * scripts/models.mjs. It lies on the desk first and is worn on the road later.
 * One unit is 36 cm, it looks along x and its middle is the origin.
 */
type Piece = "shell" | "trim" | "grille" | "rubber" | "liner" | "visor";
let file: ReturnType<typeof loadParts<Piece>> | null = null;

export async function createHelmet(
  finish: (material: MeshStandardMaterial) => MeshStandardMaterial = (m) => m,
) {
  const { parts, range } = await (file ??= loadParts<Piece>("/ride/helmet.bin.gz"));
  const materials: Record<Piece, MeshStandardMaterial> = {
    shell: finish(
      new MeshPhysicalMaterial({
        color: 0x232c58,
        roughness: 0.34,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        side: DoubleSide,
      }),
    ),
    trim: new MeshStandardMaterial({ color: 0xc9c2ba, roughness: 0.28, metalness: 1 }),
    grille: new MeshStandardMaterial({ color: 0x8d8782, roughness: 0.4, metalness: 1 }),
    rubber: new MeshStandardMaterial({ color: 0x141312, roughness: 0.6, side: DoubleSide }),
    liner: new MeshStandardMaterial({ color: 0x1c1816, roughness: 0.95, side: DoubleSide }),
    // Smoked, with a hard reflection
    visor: new MeshPhysicalMaterial({
      color: 0x050608,
      roughness: 0.05,
      metalness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.9,
      side: DoubleSide,
      forceSinglePass: true,
    }),
  };
  const helmet = new Group();
  parts.forEach((geometry, name) => {
    const mesh = new Mesh(geometry, materials[name]);
    mesh.scale.setScalar(range);
    mesh.castShadow = name !== "visor";
    mesh.receiveShadow = true;
    helmet.add(mesh);
  });
  return {
    helmet,
    materials,
    dispose() {
      // Both helmets share the shapes; three.js uploads them again if needed.
      parts.forEach((geometry) => geometry.dispose());
      Object.values(materials).forEach((material) => material.dispose());
    },
  };
}
