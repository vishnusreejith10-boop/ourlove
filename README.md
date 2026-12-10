# Our Museum – A World Made for Us

A real-time, explorable 3D romantic museum built with React + Vite + TypeScript, Three.js / React Three Fiber, Drei, postprocessing, GSAP and Zustand.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build → dist/
npm run preview    # serve the production build
```

## Personalize — edit only `src/museum.config.ts`

| What | Config key |
|---|---|
| Museum name, tagline, monogram, invitation | `museumName`, `tagline`, `monogram`, `invitation` |
| Names, start date, anniversary | `partners`, `relationshipStart`, `anniversary` |
| Memories (photo, date, message, optional video) | `memories[]` — `room` picks which of the 5 rooms it hangs in (max 6 per room) |
| Memories needed to unlock the Forever Room | `unlockAfter` |
| Floating dialogue lines | `dialogue` |
| Final question, love letter, fireworks | `finale` |
| Music | `audio.music`, `audio.finaleMusic` (empty = built-in generated ambient pad) |
| Bust sculptures (Tripo/Blender models) | `busts[]` — change `rotationY` if a bust faces the wrong way |
| Walking characters | `characters.player/companion.model` |

### Adding photos / videos
Drop files in `public/photos/` (or `public/videos/`) and set e.g. `photo: '/photos/beach.jpg'`. Frames resize to the photo's aspect ratio automatically. Memories without a photo show an elegant placeholder.

### Characters
- The two Tripo GLBs are head-and-shoulder busts (no body, no skeleton), so they are shown as sculptures in *The Beginning* room (compressed from ~65 MB to ~1.1 MB each).
- The walking couple uses a temporary procedural rig with blended walk/run/idle/hold-hands/hug/carry/sit/dance/kneel/celebrate poses.
- For real characters: put full-body rigged GLBs in `public/models/`, set `characters.*.model`, and map clip names in `characters.clips` (played through `AnimationMixer` with crossfades).
- Compress models: `npx gltf-transform optimize in.glb public/models/out.glb --compress meshopt --texture-compress false`

## Controls
Desktop: WASD/arrows move · Shift run · mouse drag look · wheel zoom · E interact · Q (or ♥) couple menu · 1–5 couple actions · Esc pause.
Mobile: left joystick · drag to look · E button · ♥ menu.

## Notes
- Graphics: Low / Medium / High in the pause menu; resolution adapts to frame rate.
- Collision uses a lightweight custom capsule-vs-box solver instead of Rapier.
- Discovered memories are saved in the browser; "Reset progress" is in the pause menu.
- Audio starts only after "Enter Our Museum". Only use music you have the rights to.

## Deploy (Netlify)
Connect this repo in Netlify — `netlify.toml` sets the build (`npm run build`) and publish folder (`dist`). Or run `npm run build` and drag `dist/` onto app.netlify.com/drop.
