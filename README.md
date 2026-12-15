# 🎄 Christmas Tree Studio

A pure front-end 3D Christmas tree designer built with Three.js. Pick a shape,
colors, lights, ornaments, a topper and an atmosphere, then share the tree as a
link that carries the entire configuration.

## Stack

- [Three.js](https://threejs.org/) for the 3D scene, bloom post-processing and orbit controls
- [Vite](https://vitejs.dev/) for dev server and bundling
- No backend, no database, no tracking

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
- **Ornaments**: count and six palettes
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
