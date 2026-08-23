# Yardmaster

**Yardmaster** is a vector-native hump-tower arcade game for NW.js, set at the fictional Queen City Classification Yard in Cincinnati. Read the inbound consist, line each gravity cut into the right classification track, and work the master retarder closely enough to make clean couplings without stopping a car short.

The game takes place at the control console. The rolling stock is not scenery: every car has weight, length, equipment type, rolling resistance, block destination, and sometimes a condition that changes how it behaves. Weather changes the yard underneath you. The cars do not wait while you read the next card.

> Dedicated to James Howard’s grandmother, who worked at Queensgate Yard in Cincinnati.

## Play

Yardmaster includes its pinned NW.js runtime as a development dependency.

```sh
npm install
npm start
```

For a more immersive console, press `F11` after launch. Headphones are recommended: relays, retarder jaws, couplings, alarms, and the tower’s electrical hum are synthesized at runtime.

## Tower controls

| Control | Keyboard | Purpose |
|---|---:|---|
| Track selectors | `1`–`8` | Line the route that will be latched when the next cut crests |
| Retarder pressure | `A` / `D` | Decrease or increase the master retarder notch |
| Hump rate | `S` / `W` | Slow, stop, or accelerate the stream of cars |
| Emergency hold | `Space` | Toggle between stop and the previous hump rate |
| Pause | `P` | Hold the shift |
| Sound | `M` | Toggle synthesized audio |
| Fullscreen | `F11` | Toggle the full control-room view |

The green band on the impact gauge is the desired coupling range. It is a prediction, not an autopilot: the needle assumes the present retarder notch remains set. Gross tonnage, rolling condition, frost or rain, and how far the standing cut has filled its track all matter.

## The shift

- Every shift receives a reproducible 32-bit seed and a freshly shuffled block plan.
- Hump rate controls risk and throughput. Faster settings put multiple cars on the slope at once.
- Routes latch as cars crest; changing the selector afterward prepares the next cut.
- Retarder pressure acts on every car currently crossing the jaws.
- Clean couplings build a score multiplier. Rough impacts, misroutes, short cars, lockups, and unsafe handling of placarded loads cost yardmaster confidence.
- A full, clean classification track is pulled outbound for a block bonus.
- Conditions and traffic pressure escalate indefinitely. The shift ends only when confidence reaches zero.

## Development

The deterministic simulation is separate from the browser presentation. It can be advanced in small time steps, reproduced by seed, and tested without launching NW.js.

```sh
npm test
npm run test:watch
```

The test suite covers seeded generation, complete block plans, route latching, retarder behavior, arrival prediction, coupling grades, retarder-lockup recovery, pause semantics, deterministic replay, and a DOM-level boot/control smoke test.

```
src/sim.js      deterministic yard model and scoring
src/main.js     SVG control room, input, and rendering
src/audio.js    procedural Web Audio soundscape
src/styles.css  console materials, lamps, gauges, and layout
test/           Node test runner suites
```

No raster artwork, downloaded fonts, sound files, framework, bundler, or game engine is required. The yard diagram, cars, skyline, control surfaces, and icon are SVG/CSS vectors; sound is synthesized with the Web Audio API.

## Authenticity and abstraction

Railroad sources define a hump yard as a switching yard where cars are pushed over an elevated track and roll by gravity into classification tracks, and a retarder as the device used to reduce their speed for safe coupling. Yardmaster uses that real operating chain as its foundation, then compresses distance, time, staffing, automation, and operating rules into an arcade-scale tower job.

- [CSX Railroad Dictionary: Hump Yard](https://www.csx.com/index.cfm/about-us/company-overview/railroad-dictionary/?i=)
- [CSX Railroad Dictionary: Retarder](https://www.csx.com/index.cfm/about-us/company-overview/railroad-dictionary/?i=R)
- [Federal Railroad Administration classification-yard design study](https://railroads.dot.gov/sites/fra.dot.gov/files/fra_net/16765/1742%20Railroad%20Classification%20Yard%20Technology%20Design%20Methodology%20Study.pdf)

This is a game, not a training system or a representation of current CSX procedures at Queensgate Yard.

## Project status

The current `0.1.0` build is a complete playable foundation: an endless deterministic shift, eight-track classification bowl, procedural consists, live retarder physics, escalating conditions, scoring, audio, keyboard/mouse controls, local high scores, and game-over/restart flow.

Copyright © 2026 Riave Systems. All rights reserved.
