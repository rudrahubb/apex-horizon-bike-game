# APEX HORIZON — 10-Bike Open World

A zero-dependency 3D open-world browser motorcycle game built with pure **WebGL, HTML5, CSS, and vanilla JavaScript**. Roam a coastal-to-mountain island across 5 seamless biomes on **10 uniquely modeled 3D bikes** with live paint customization, stunts, boost pads, and dynamic day/sunset/night lighting.

**Play Live:** https://rudrahubb.github.io/apex-horizon-bike-game/

## Features

- **10 Distinct 3D Motorcycles** (with custom geometry, riders, physics stats, engine sound profiles & 6 paint swatches each)
  1. **Viper R1** — Superbike
  2. **DuneCross 450** — Motocross Dirt Bike
  3. **IronHorse 1800** — Cruiser Chopper
  4. **VoltX-9** — Cyber Electric Hyperbike
  5. **CafeRacer 75** — Vintage Classic
  6. **Titan ADV 1250** — Adventure Tourer
  7. **NukeStreet 900** — Naked Streetfighter
  8. **VespaLuna 300** — Retro Scooter
  9. **SandHog 6x** — Baja Fat-Tire Scrambler
  10. **Apex Dragster Z** — Nitro Drag Bike
- **5 Seamless Open-World Biomes**: Coastal Marina, Aero Stunt Park & Drag Strip, Emerald Highlands, Sunset Dunes, and Sakura Bay
- **Stunts & Activities**: 15 launch ramps, 8 turbo boost pads, 20 collectible star rings, wheelies, drifts, mid-air flips, and AI highway riders
- **Dynamic Atmosphere**: Cycle between **Day**, **Sunset**, and **Night** with glowing skyline windows, neon bike rims, and animated ocean waves
- **5 Camera Modes**: Chase, Close, Low Action, First-Person Cockpit, and Far Vista
- **Zero Dependencies**: Works offline by simply opening `index.html` or hosted directly on GitHub Pages
- **Mobile & Desktop Ready**: Full keyboard + automatic touch controls

## Controls

| Key | Action |
|-----|--------|
| `W` `A` `S` `D` / Arrows | Drive & steer |
| `Shift` | Nitro Boost |
| `Space` | Handbrake / Drift |
| `E` / `F` | Wheelie (Backflip in mid-air) |
| `Q` | Frontflip in mid-air |
| `1` – `0` | Switch between all 10 bikes instantly |
| `G` / `Tab` | Open 3D Garage & Paint Shop |
| `C` | Cycle camera mode |
| `T` | Cycle time of day (`Day` / `Sunset` / `Night`) |
| `M` | Fast Travel Map |
| `R` | Reset bike to nearest road |
| `H` | Horn |
| `V` | Toggle sound effects |

## Project Structure

```
index.html     # Game canvas, HUD, 3D garage & fast-travel UI
styles.css     # Responsive motorsport HUD styling
js/
  math.js      # Mat4, vectors, colors, noise & damping helpers
  audio.js     # Web Audio procedural engine & SFX synthesizer
  engine.js    # Custom WebGL 3D renderer, sky dome & water shaders
  bikes.js     # 10 uniquely sculpted 3D motorcycles & rider postures
  world.js     # Procedural open-world island, biomes, ramps & props
  game.js      # Physics loop, cameras, minimap & localStorage saves
```

## Run Locally

Just clone or download the repository and open `index.html` in any modern WebGL-enabled browser.
