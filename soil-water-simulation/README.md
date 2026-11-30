# Groundwater Lab: Rainfall and Unsaturated Soil

An interactive 3D lesson about soil solids, pore water, pore air, infiltration, runoff, drainage, matric suction, and rainfall effects on slopes. Built with plain HTML, CSS, JavaScript, and a local Three.js copy.

## Run

Double-click `index.html` to open it directly from disk. It also works from an HTTP server. From the repository root:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/soil-water-simulation/`. No package install or internet connection is needed.

## Use

1. Pick a soil type, rainfall intensity and duration, initial degree of saturation, and bottom boundary.
2. Run or scrub the experiment. The 3D specimen, measurements, and charts all use the same model frames.
3. Switch among section, 3D overview, pore, and slope views. Drag to orbit and scroll to zoom; use the camera button to reset.
4. Read the five guided concepts. Pin a run, change its settings, and compare the two experiments at the same time.

## Model scope

The numerical model is a 1.6 m, 24-cell, vertical water balance with one-minute steps. It tracks rainfall, stored water, runoff, and free bottom drainage. Infiltration and drainage use simplified, illustrative rules; the sand, loam, and clay parameters have not been calibrated for a specific site. The suction display is a **relative teaching indicator**, not pressure in kPa. The pore and slope views are schematic. There is no groundwater pressure, shear-strength, or factor-of-safety calculation. Do not use the outputs for engineering design.

The model is deterministic and mass conserving. Run `node --test soil-water-simulation/tests/model.test.mjs` from the repository root to verify its main invariants and scenario behavior.

## Files

- `index.html`, `styles.css`, `light.css`: interface and responsive light theme
- `src/model.mjs`: water-balance model and scenario presets
- `src/scene.mjs`: Three.js specimen and camera views
- `src/main.mjs`: controls, playback, lessons, charts, comparison
- `app.js`: generated classic browser script, enabling direct `file://` use
- `tools/build_browser.py`: regenerates `app.js` from the editable `.mjs` sources
- `vendor/three.min.js`: local Three.js browser build
- `PLAN.md`: full product and scientific review plan

After changing a file in `src/`, run `python3 soil-water-simulation/tools/build_browser.py` from the repository root so direct-file users receive the update.

## Before a quantitative release

Have a geotechnical reviewer approve parameter sources, verify infiltration against benchmark cases or measurements, and add a validated soil-water retention and seepage model if numerical suction or pore pressure is required. Slope stability and foundation predictions also require separate validated mechanics models.
