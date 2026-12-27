# Yash Viradiya: portfolio

The Universe of an Idea. Next.js, TypeScript, Tailwind CSS, GSAP, Lenis and three.js.

## Run it

Requires Node 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run start      # serve the production build
npm run typecheck
npm run lint
```

## Edit the content

Open `/admin` and sign in. Every text, link, project, skill, milestone and photograph of the website is edited there, and saving updates the website at once. No rebuild is needed.

- **First login, or a forgotten password:** `npm run admin:login` asks for a username and password. `npm run admin:login -- <username>` makes up a strong password and shows it once. Everyone who was signed in is signed out.
- **Undo:** each save keeps the version before it, up to 30, under Login & history.
- **Projects:** name, summary and cover are enough. With a story a project gets its own page at `/work/<address>`, without one its name opens the live website.
- **Photographs:** uploads are turned upright, made smaller and stripped of camera and location data.

Everything is stored in the `content` folder:

| Path                    | Contains                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `content/site.json`     | All text and lists                                                                                                             |
| `content/media`         | All pictures, served from `/media/<name>`                                                                                      |
| `/photo/<width>/<name>` | The same pictures in the size a screen needs, made by the site itself (`src/app/photo`). Vercel only resizes files in `public` |
| `content/private`       | The login (as a hash) and earlier versions. Never served, never committed. Keep it out of anything you share                   |

Not editable in the panel: the 3D portrait, the bike, the drawings and the monogram. They are part of the design.

To add a field, describe it in `src/content/schema.ts` and `src/content/types.ts`. The form and the checks follow from that.

## How it is organised

- `src/components/sections`: the eight chapters, one file each
- `src/components/motion`: `PageMotion` runs all scroll animation from `data-*` attributes, so sections stay server-rendered
- `src/scene`: the 3D scene
  - `score.ts`: position and light of the portrait per chapter. Start here to change the staging
  - `portrait.ts`: the 3D character. Two portraits in relief, every digit an object at its measured depth (`public/portrait`)
  - `anatomy.ts`: the screen that comes apart into idea, structure, code and experience. It fills every element marked `data-stage` (`src/components/ui/Stage.tsx`)
  - `thought.ts`: the swarm of digits that acts out the four statements of the Mindset. It fills the elements marked `data-thought` (`src/components/ui/Thought.tsx`), stills are `thought-*.webp`
  - `studio.ts`: lighting
  - `warmup.ts`: starts the graphics process in a worker, so the page does not stall on load
- `src/components/world/Ride.tsx`: words, buttons and scroll of the ride. `src/scene/ride/road.ts` puts the world together, `motion.ts` is how the bike moves (weight, springs, leaning, turning around, the slide at the end; `AHEAD` is its one riding angle), `prints.ts` are the framed photographs, `landscape.ts` is sky, field and tarmac, `desk.ts` is the desk at night with everything on it, its mirror image in the wood and its depth of field (`arrange` says where things lie on wide and on tall screens), `softlight.ts` gathers the light of lamp, screen and window on the table once while loading, `lens.ts` is the camera on it that the visitor enters through, `bike.ts` is bike and traveller, `helmet.ts` the helmet, `parts.ts` loads the packed models
  - `call.ts`: the telephone at the end. Real geometry in centimetres, drawn out of sight and then set in digits. It fills the element marked `data-call` and answers to `data-call-address`. Its still is `call.webp`
- `src/components/world/Evening.tsx` and `sea.ts`: the evening at the sea after the ride. The sun follows the scroll. `public/sea.webp` is a still of it, shown before or instead of WebGL
- `scripts/camera.mjs`: packs the camera model from `src/assets/camera` into `public/ride`. Run `node scripts/camera.mjs` after changing the model
- `scripts/models.mjs`: seats the character from `src/assets/boy charachter` on the bike and packs it and the helmet from `src/assets/helmet` into `public/ride`. Run `node scripts/models.mjs` after changing one of them
- `scripts/desk.mjs`: how journal, pen, compass, plant, wood and room in `public/ride` were packed from scans. Only needed to change them
- `scripts/nature`: how trees, grass and tarmac in `public/ride` were drawn from scanned models. Only needed to change them
- `src/components/world/CodeVeil.tsx`: turns a photograph into zeros and ones and back while scrolling
- `src/assets/my images`: original photographs, not used directly. Web versions are in `content/media`.
- `src/assets/portrait-desktop.webp`, `portrait-mobile.webp`, `portrait-edge.webp`, `call.webp`, and `public/ride/still-*.webp` (the desk while the ride loads): stills shown before or instead of WebGL. Recapture them if the hero pose changes. The `anatomy-*.webp` files do the same for the screen in layers
- `src/admin`: the panel. `account.ts` is the login, `actions.ts` saves, `FieldInput.tsx` draws the forms. Uploads arrive in `src/app/admin/upload`
- `src/content`: `schema.ts` describes and checks every field, `store.ts` reads and writes the `content` folder
- `src/components/work`: `Reel.tsx` is the list of names and the screen beside it, `digits.ts` turns one picture into the next through zeros and ones
- `src/components/nav`: `SiteHeader.tsx` is the bar that folds into a capsule, `SiteMenu.tsx` the full-screen menu and its pictures
- `src/components/ui/BitField.tsx`: the animated digit drawings of the Journey. Picked per milestone in the panel, or replaced by a photo
- `src/components/Preloader.tsx`: the loader. Shown on every full page load, skipped with reduced motion

### Replace the portrait

The two portraits come from the character sheet in `src/assets/my images/character`: `up` (opening) and `edge` (What's Next). For each, `public/portrait` holds two kinds of file:

- `<name>.webp`: tone, depth and outline, stacked from top to bottom
- `<name>.bin` and `<name>-s.bin` (phones): uint16 records. The first is rows, width, height, digit count. Then one record per digit: x, y, depth, size level

They belong together, so replace them as a set. The relief is made to be seen from the front: the angle of each is `figureTurn` in `score.ts`, best kept below 0.4.

### Credits

Three models come from Sketchfab, all under CC BY 4.0: "Vintage Leica Camera" by geralt0033, "boy sherry arian" by sherry_arian (the rider) and "T1 HELMET" by Netovanniy. The licence asks for a credit, which is on the page `/credits` (`src/app/(site)/credits/page.tsx`), linked in the footer. Keep both as long as the models are used. Trees, grass, tarmac, the wood of the desk and the journal, pen, compass and plant on it are drawn from scans by Poly Haven, which are CC0 and need no credit; the page names them anyway. Bike, backpack and everything else on the desk are modelled in code.

`studio.ts` relies on three.js internals (`isPMREMTexture`). After upgrading three.js, check that the metal still looks right.

## Deploy

### Vercel

The website runs on Vercel. A disk there forgets everything, so the panel saves to a private Blob store instead (`src/content/files.ts`). It does so as soon as a store is connected to the project.

- Publish a change in the code: `npx vercel deploy --prod` in this folder. `.vercelignore` keeps source photos, models and the login file on this computer.
- **Texts and pictures are edited at `/admin` of the live website.** After the first save there, the live content is in the store, and `content/site.json` in this folder is only the starting point. Deploying never overwrites it. A panel opened on localhost changes only this computer.
- The two commands below need the key of the store, `BLOB_READ_WRITE_TOKEN`. It is in the Vercel dashboard under Settings, Environment Variables of the project. Never share or commit it.
- Copy the live content back: `npx vercel blob get site.json --access private --output content/site.json --rw-token <key>`.
- Forgotten login: `npm run admin:login`, then `npx vercel blob put content/private/account.json --access private --pathname private/account.json --force --rw-token <key>`. It works within five minutes.
- The address in links, sitemap and share cards follows the production domain of the Vercel project, not the field in the panel.

### A server of your own

1. Copy the project without `node_modules` and `.next`, then run `npm ci`, `npm run build` and `npm start`.
2. Run `npm run admin:login` on the server.
3. Use HTTPS. The proxy in front has to pass on `Host` and `X-Forwarded-Proto`.
4. Run a single instance, and include `content` in your backups. When you deploy again, do not overwrite the `content` folder on the server. With `CONTENT_DIR=/some/path` it can live outside the project.

Addresses of the previous site (`/portfolio.html`, `/service.html`, `/contact.html`) redirect to the matching chapter.
