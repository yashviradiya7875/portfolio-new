/**
 * Trees, grass and tarmac of the ride, from Poly Haven (CC0, https://polyhaven.com/license).
 *
 * Only needed to change the plants. In an empty working folder with
 * `playwright-core` installed, where Edge can start:
 *   node <here>/1-download.mjs island_tree_01 island_tree_02 tree_small_02 jacaranda_tree searsia_lucida
 *     grass_medium_01 grass_medium_02 weed_plant_02 dandelion_01 shrub_04 wild_rooibos_bush didelta_spinosa
 *   (and the 2k pictures of the texture asphalt_02 into tex/: _diff, _disp and _rough)
 *   node <here>/2-draw.mjs trees && node <here>/2-draw.mjs strips
 *   node <here>/3-pack.mjs
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
const get = async (u) => {
  const r = await fetch(u, { headers: { "user-agent": "asset-fetch" } });
  if (!r.ok) throw Error(u + r.status);
  return Buffer.from(await r.arrayBuffer());
};
await Promise.all(
  process.argv.slice(2).map(async (a) => {
    const j = JSON.parse(await get("https://api.polyhaven.com/files/" + a));
    const g = j.gltf["1k"].gltf;
    const put = async (p, u) => {
      const f = `models/${a}/${p}`;
      await mkdir(dirname(f), { recursive: true });
      await writeFile(f, await get(u));
    };
    await put("m.gltf", g.url);
    await Promise.all(
      Object.entries(g.include)
        .filter(([k]) => !/_arm_/.test(k))
        .map(([k, v]) => put(k, v.url)),
    );
    console.log(a, "ok");
  }),
);
