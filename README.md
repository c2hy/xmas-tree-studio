# 🎄 Christmas Tree Studio

A pure front-end 3D Christmas tree designer built with Three.js. Pick a shape,
colors, lights, ornaments, a topper and an atmosphere, then share the tree as a
link that carries the entire configuration.

## Stack

- [Three.js](https://threejs.org/) for the 3D scene, bloom post-processing and orbit controls
- [Vite](https://vitejs.dev/) for dev server and bundling
- No backend, no database, no tracking; sharing checks purchase through Yipa's API

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
npm run preview  # preview the production build
```

`dist/` is a fully static site: host it anywhere (GitHub Pages, Netlify,
Vercel, an S3 bucket, …).

## Deploying to Vercel

Import the repository in Vercel. The included `vercel.json` configures Vite
builds with `npm run build` and publishes the generated `dist/` directory.

Production is `https://xmas-tree-studio.willopc.com`.

## Publishing to Yipa

Yipa's registry stores only the link row; the icon, cover, background, copy and
screenshots live on the site itself in `/.well-known/yipa.json`. Vite copies
`public/` into `dist/`, so the manifest and artwork are deployed with the site:

| File | Use | Size |
| --- | --- | --- |
| `public/yipa/icon.png` | square thumbnail | 1024×1024 |
| `public/yipa/banner.jpg` | catalog banner shared by discover and detail; tree and star stay in the middle safe band | 1600×900 |
| `public/yipa/cover.jpg` | legacy manifest discovery card (cropped to ≈2.2:1) | 1600×1067 |
| `public/yipa/background.jpg` | legacy manifest detail header, no text | 1600×1200 |
| `public/yipa/shot-1.webp` | screenshot: designer | 1080×675 |
| `public/yipa/shot-2.webp` | screenshot: phone | 780×1688 |
| `public/yipa/shot-3.webp` | screenshot: phone designer | 780×1688 |

Change an image's content and bump its `?v=` in the manifest: Yipa caches
images by URL. Check the deployed contract before touching the registry:

```bash
curl -fsS -o /dev/null -w '%{http_code} %{content_type}\n' \
  https://xmas-tree-studio.willopc.com/.well-known/yipa.json
curl -fsS -o /dev/null -w '%{http_code} %{content_type}\n' \
  https://xmas-tree-studio.willopc.com/yipa/icon.png
```

Expect `200 application/json` and `200 image/png`. Registration is idempotent
and lives in the `s1-srv` repository:

```bash
cd ../s1-srv
npm run yipa:work -- --slug xmas-tree-studio --title "圣诞树工作室" \
  --title-en "Christmas Tree Studio" --kind web \
  --site-url https://xmas-tree-studio.willopc.com \
  --launch-url https://xmas-tree-studio.willopc.com \
  --price 5
```

`--price 5` is the one-time price in Yipa credits (¥0.5; the smallest top-up
is the 60-credit `starter` pack). Omitting `--price` makes the work free again,
so keep it in the registration command.

Sharing is gated on purchase. Register the public OAuth client once (it must
stay bound to the work, with the exact launch URL as its redirect URI):

```bash
cd ../s1-srv
npm run yipa:oauth-client -- --client-id xmas-tree-studio \
  --name "圣诞树工作室" --type public \
  --redirect-uri https://xmas-tree-studio.willopc.com \
  --scopes "openid,profile,offline_access,entitlements.read" \
  --work xmas-tree-studio --website https://xmas-tree-studio.willopc.com
```

Yipa App opens this work in its in-app browser and appends a one-time
`?yipa=<code>` handoff code. `src/yipa.js` redeems that code at
`POST /v1/yipa/oauth/token`, removes it from the address bar, keeps the
work-scoped tokens in `localStorage`, and checks `GET /v1/yipa/entitlements`
whenever the person taps Share. Sharing only proceeds when the account has an
active entitlement for `xmas-tree-studio`; otherwise the page explains whether
the work needs to be bought or opened from Yipa. A direct web visitor without
a Yipa handoff cannot share until they open the work from Yipa.

## Sharing

The whole configuration is encoded into the URL hash:

```
JSON  ->  deflate-raw (CompressionStream)  ->  base64url  ->  #t=<payload>
```

The hash is never sent to the server, so links work from any static host and
your tree stays private to whoever has the link. The address bar is kept in
sync with the current tree, so copying it always shares what you see.
Old or malformed links fall back to the default tree instead of breaking.

## Features

- **Tree**: a frosted ice-crystal sculpture (no pine needles) — three
  silhouettes, six crystal tints, height, frost dusting
- **Lights**: six color modes, count, glow (drives bloom)
- **Ornaments**: count, six shapes (mixed, bauble, bell, candy cane,
  snowflake, gift) and six palettes that change color, finish (lacquer, metal
  or glass) and glow — not just a faint tint
- **Topper**: star, angel, bauble or none
- **Atmosphere**: four scenes (sky, fog, ground and lighting), falling snow or
  fireflies, and music: a synthesized carol (WebAudio, no audio files) or any
  audio link you paste in (mp3, m4a, ogg, wav…)
- **Share**: one link carries everything; presets and "Surprise me" included
- Responsive layout (side panel on desktop, bottom sheet on phones)

## Project layout

```
index.html
src/
  main.js       wires the scene, UI, state and share links together
  config.js     config schema, defaults, presets, normalization
  share.js      URL-hash encoding/decoding
  scene.js      renderer, environment, lights, bloom, ground
  tree.js       procedural crystal tree, lights, tinsel, ornaments, topper
  particles.js  falling snow / fireflies
  audio.js      WebAudio carol synth
  ui.js         designer panel bindings and toast
  ui/*.css      styling
```

## Notes

- Trees are deterministic for a given shape and height, so a shared link
  grows exactly the same tree.
- Hand-made procedural geometry and canvas textures: no external assets.
- A custom music link is part of the shared configuration. It streams straight
  from its host, so the link must stay publicly reachable; hosts that block
  hotlinking or need a login will not play. Browsers also block autoplay, so a
  visitor may need to click once before the music starts.
