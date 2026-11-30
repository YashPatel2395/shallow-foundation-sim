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
2. Run or scrub the experiment. The natural ground, moisture reveal, pore lens, runoff, measurements, and charts all use the same model frames. Choose **Natural**, **Reveal**, or **Both** above the specimen. Both views share the camera and time state.
3. Drag the pore lens to move it. Switch among section, 3D overview, pore, and slope views. Drag the specimen to orbit and scroll to zoom; use the camera button to reset. On narrow screens, use Natural and Reveal one at a time.
4. Read the five guided concepts. Pin a run, change its settings, and compare the two experiments at the same time.

## Model scope

The numerical model is a 1.6 m, 24-cell, vertical water balance with one-minute steps. It tracks rainfall, stored water, runoff, and free bottom drainage. Infiltration and drainage use simplified, illustrative rules; the sand, loam, and clay parameters have not been calibrated for a specific site. The suction display is a **relative teaching indicator**, not pressure in kPa. The reveal view is a softened 3D illustration of the model's depth-wise moisture state; it is not a pore-resolved fluid simulation. The pore lens shows representative dry/wet reference imagery driven by modeled surface saturation, not the exact spot beneath the lens. The slope view is conceptual. There is no groundwater pressure, shear-strength, or factor-of-safety calculation. Do not use the outputs for engineering design.

The model is deterministic and mass conserving. Run `node --test soil-water-simulation/tests/model.test.mjs` from the repository root to verify its main invariants and scenario behavior.

## Files

- `index.html`, `styles.css`, `light.css`: interface and responsive light theme
- `src/model.mjs`: water-balance model and scenario presets
- `src/scene.mjs`: Three.js specimen and camera views
- `src/main.mjs`: controls, playback, lessons, charts, comparison
- `app.js`, `assets.js`: generated browser scripts, enabling direct `file://` use
- `assets/`: local soil profile, topsoil, pore-view, and storm imagery used only for visual rendering
- `tools/build_browser.py`: regenerates both browser scripts from the editable sources and images
- `vendor/three.min.js`: local Three.js browser build
- `PLAN.md`: full product and scientific review plan

After changing a file in `src/` or `assets/`, run `python3 soil-water-simulation/tools/build_browser.py` from the repository root so direct-file users receive the update. The realistic soil, pore, and storm images are illustrative visual assets; they are not site photographs or model data. The pore view blends dry and wet reference images according to modeled surface saturation.

## Before a quantitative release

Have a geotechnical reviewer approve parameter sources, verify infiltration against benchmark cases or measurements, and add a validated soil-water retention and seepage model if numerical suction or pore pressure is required. Slope stability and foundation predictions also require separate validated mechanics models.
