# 修驴蹄 (Donkey Hoof Trim) — module contract

Mobile-first HTML5 canvas game, portrait, touch. Plain ES2019 JavaScript, no libraries, no network, no external assets.
Everything is drawn procedurally (canvas 2D) and all sound is synthesized (Web Audio). All art must be original.
Final build = one index.html that inlines, in this order: src/audio.js, src/art.js, src/game.js.
Each file attaches ONE global (`window.Sfx`, `window.HoofArt`, `window.Game`) and must not touch others' globals except as described.
Files must also run under Node with jsdom + node-canvas (used for automated testing): only use standard canvas 2D API
(createLinearGradient, createRadialGradient, Path2D is NOT available in node-canvas -> do NOT use Path2D; use arrays of points),
`document.createElement('canvas')`, getImageData/putImageData, globalCompositeOperation, shadowBlur ok, `ctx.filter` NOT ok.

## Coordinate system
Hoof space: square `S = 512` px. Hoof seen from BELOW (sole view, like a farrier holding the hoof up), toe at TOP, heel bulbs at BOTTOM.
Center ~ (256, 270). Trimmed target hoof is ~ 300 px wide, 330 px tall (donkey hooves are upright, narrow, U-shaped, more oval than a horse's).

## Gameplay (owned by game.js)
Layers from bottom to top: clean -> rot -> deadSole -> overgrowth -> roughEdge -> dirt; stones drawn above dirt.
Tools (each only affects its own layer):
- brush 刷子: removes `dirt` (mud/manure crust). Spray of mud specks.
- pick 蹄钩: drag a stone out (grab a stone, pull it > its radius*2 away and it pops out); also digs `rot` slowly.
- nippers 蹄钳: cuts `overgrowth` (excess wall outside the target outline). Each tap/drag-step bites a chunk; the chunk's pixels are copied into a falling sprite.
- knife 修蹄刀: scrapes `deadSole` (chalky flaky old sole) and `rot` fast. A curled shaving ribbon grows while dragging and falls on release.
- rasp 锉刀: files `roughEdge` (jagged burrs along trimmed outline). Fine dust.
Donkey comfort meter: working where your tool's layer is already gone (scraping clean sole with knife, nipping inside the target outline) makes the donkey flinch.
Level done when every layer is >= ~96% removed and all stones out. Stars: time + flinches. Before/after comparison at the end.

## art.js -> window.HoofArt
```
HoofArt.generate(opts) -> Hoof
  opts: { seed:int, overgrowth:0..1, dirt:0..1, deadSole:0..1, rot:0..1, cracks:0..1, stones:int(0..5), horn:'dark'|'light'|'striped' }
Hoof = {
  size: 512,
  center: {x, y},
  outline: [{x,y}, ...]          // target trimmed outline polygon (closed, ~120 pts, clockwise)
  outerOutline: [{x,y}, ...]     // outline of the overgrown hoof (outer edge of overgrowth)
  soleOutline: [{x,y}, ...]      // inner edge of the hoof wall (where sole starts)
  layers: {                      // each is a 512x512 canvas
    clean,      // the final beautiful trimmed hoof: glossy wall ring with growth rings, creamy-white waxy sole, healthy rubbery frog (V shape pointing toward toe), heel bulbs. Opaque inside outline, transparent outside.
    rot,        // black/dark grey gooey patches mainly in the frog grooves (collateral sulci). Transparent elsewhere. Empty if opts.rot==0
    deadSole,   // chalky, flaky, grey-white/yellowish dead sole with cracks and flake edges, covering the sole + frog area (inside soleOutline). Opaque where present.
    overgrowth, // ragged excess horn between outline and outerOutline: layered, cracked, darker, with chips and a flared toe. Transparent inside outline.
    roughEdge,  // a ~10-16 px jagged burr band hugging the inside of outline (sawtooth splinters, lighter fibrous color). Transparent elsewhere.
    dirt,       // brown mud/manure crust with straw bits, wet shine highlights, covering much of the sole and some wall; patchy, thicker in the middle.
  },
  stones: [{x, y, r, sprite}],   // sprite: canvas of size ceil(2r+4) square, a pebble with shading; x,y = center in hoof space; placed in sole/frog grooves
  colors: { dirt:['#..',...], deadSole:[...], overgrowth:[...], rot:[...], rough:[...], horn:[...] } // particle colors
}
HoofArt.drawBackground(ctx, w, h, t)            // scene behind the hoof: e.g. farrier's leather apron / straw barn floor, warm soft light, vignette. t = seconds (for subtle animation, optional)
HoofArt.drawLegFur(ctx, hoof, x, y, scale)      // optional: fur/coronet band peeking around the hoof top edge, drawn under the hoof layers
HoofArt.drawDonkeyHead(ctx, x, y, size, state)  // cute original donkey head (3/4 view or front), state = {mood:0..1 (0 annoyed ears back, 1 happy ears up), blink:0..1, flinch:0..1 (wince), coat:'grey'|'brown'|'cream'|'black', t}
HoofArt.drawToolIcon(ctx, tool, x, y, size, active)   // toolbar icon, tool in 'brush'|'pick'|'nippers'|'knife'|'rasp'; centered at x,y
HoofArt.drawTool(ctx, tool, x, y, angle, scale, state) // the tool in hand at the contact point x,y (tip at x,y), angle radians (direction of motion), state={pressing:bool, open:0..1 (nippers jaw)}
```
Must be deterministic per seed (write a small seeded PRNG + value noise inside art.js). generate() should take < 400 ms on a phone.
Satisfying look matters most: rich textures (noise grain, fibers, growth rings), soft shadows, and a strong before/after contrast:
dirty, dull, overgrown, black-rotted, chalky -> clean, glossy, creamy, smooth.

## audio.js -> window.Sfx
All synthesized with Web Audio (noise buffers, filters, oscillators, envelopes). Must not throw if AudioContext is missing (node) — every method becomes a no-op.
```
Sfx.unlock()                 // call on first user gesture; creates/resumes AudioContext (iOS needs this)
Sfx.setMuted(bool); Sfx.muted
Sfx.loop(name, speed)        // continuous sounds while dragging: name in 'brush'|'knife'|'rasp'|'pick'; speed 0..1 (0 = silent). Call every frame while active; smoothly ramps gain/filter by speed.
Sfx.stopLoop(name)           // fade out
Sfx.nip(size)                // crunchy horn snip, size 0..1
Sfx.chunkDrop(size)          // a cut horn chunk lands on the floor (thud/clack)
Sfx.curlRelease()            // shaving curl falls (soft papery flutter)
Sfx.stonePop()               // stone pops out of the groove (satisfying pop + tiny click)
Sfx.stoneTug(amount)         // creak/grind while pulling a stone, amount 0..1 (one-shot, may be called repeatedly, rate-limit internally)
Sfx.squelch()                // gooey rot coming out
Sfx.flinch()                 // donkey discomfort: short snort/hee
Sfx.bray()                   // happy donkey bray "hee-haw" (synth, cute not annoying)
Sfx.ding(step)               // progress milestone chime, step 0..10 rising pitch
Sfx.layerDone()              // one layer fully cleared: sparkle
Sfx.complete()               // level complete fanfare (short, warm)
Sfx.ui()                     // button tap
Sfx.toolSelect()
```
Loops must be cheap (reuse one noise buffer; one persistent graph per loop name).

## game.js -> window.Game
Owns: canvas setup (devicePixelRatio, resize, portrait layout), input (pointer events + touch, multi-touch ignored), tools, erasing via globalCompositeOperation='destination-out' on working copies of the layer canvases, progress measurement (downsampled alpha counting, incremental), particles (mud specks, dust, horn chunks, curls, rot blobs, sparkles), camera (pinch not needed; slight zoom-in when working ok), screen shake, haptics (navigator.vibrate if present, guarded), UI (title screen, level select/progress, HUD with donkey head + comfort + progress ring + tool bar, level complete card with stars and before/after swipe compare), level list (12 handmade levels of increasing difficulty + endless random), localStorage save (guarded with try/catch).
`Game.start(canvasElement)` boots. Also exposes `Game._debug` with hooks for tests: { state, hoof, progress(), setTool(name), simulateStroke(points, tool) }.
