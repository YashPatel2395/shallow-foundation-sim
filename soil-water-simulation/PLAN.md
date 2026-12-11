# Soil–Water–Air Simulation: Build Plan

## Goal

Create an interactive Three.js lesson in which a student can see how rainfall changes an initially unsaturated soil, explain what happens in the pores, and connect those changes to civil engineering decisions. The experience should feel like an experiment: make a prediction, change a condition, run the model, inspect the evidence, and explain the outcome.

This folder is reserved for the new module. The existing foundation simulations are not changed during planning.

## Audience and learning outcomes

Audience: introductory geotechnical engineering students, including learners who know the words *soil*, *water*, and *air* but have not yet studied unsaturated soil mechanics.

After the core lesson, a learner should be able to:

1. Identify solids, water, and air in a soil element; distinguish porosity from degree of saturation.
2. Explain why rainfall can wet one zone while deeper soil remains unsaturated.
3. Describe how soil type, rainfall rate, initial moisture, and drainage change infiltration and runoff.
4. Explain qualitatively how wetting reduces matric suction and can change slope stability before full saturation.
5. Distinguish the wetting front, a perched saturated zone, and the groundwater table.
6. Read the model's water balance and recognize when an output is illustrative rather than an engineering prediction.

## Core experience

The screen has four coordinated areas:

- **3D ground specimen:** a rotatable, cutaway soil block with a slope option, surface rain, a depth ruler, a visible wetting front, and selectable sampling probes. The camera can switch between a broad engineering view and a pore-scale illustration.
- **Experiment controls:** soil preset, initial moisture, rainfall intensity and duration, drainage/boundary condition, and play/pause/reset/speed. Start with a small number of meaningful controls; advanced parameters stay in an expandable panel.
- **Live evidence:** depth profiles for water content and degree of saturation, infiltration and runoff rates, cumulative water balance, and an annotated timeline. Highlight the depth corresponding to the probe selected in 3D.
- **Teaching panel:** short prompts, definitions, explanations tied to the current state, and a prediction question before each preset scenario. Include an accessible text summary of the current result.

The student should be able to scrub time backward and forward, compare two saved runs side by side, and reset to a known starting state. Every visible chart, label, and color must be explained by a legend; color alone must not carry meaning.

## Lesson sequence and visual moments

| Lesson | Student action | Main visual | Check for understanding |
| --- | --- | --- | --- |
| 1. Three phases | Change water content in a small soil sample | Water occupies some pore volume; air occupies the rest; solids remain distinct | Can soil contain water and air at the same time? |
| 2. Rain enters soil | Run a short and a long storm | Wetting front and depth probes update at different times | Does rain saturate the whole block immediately? |
| 3. Soil type and drainage | Compare sand and clay under the same rain | Different infiltration, ponding, runoff, and drainage patterns | Where does the water go in each run? |
| 4. Suction during wetting | Inspect a probe before and after rain | Enlarged pore illustration shows changing water menisci and a linked suction indicator | Can strength change before full saturation? |
| 5. Civil engineering application | Switch to slope view and replay a storm | Wet zone, possible positive pore pressure, and a clearly labeled qualitative stability indicator | Which observations would concern an engineer? |

Later extensions can cover foundations and effective stress, consolidation of saturated clay, capillary rise, layered soil and perched water, and compaction. These belong after the rainfall lesson works and its model has been reviewed.

## Scientific model and honesty rules

The first version should use a **one-dimensional vertical column model** beneath the 3D specimen. Divide depth into cells and update each cell on fixed simulation time steps. Track water stored in each cell, rainfall supplied, infiltration, downward drainage, surface ponding/runoff, and bottom outflow. Enforce a water balance and cap water content at porosity. The 3D renderer reads this state; it does not independently decide where water is.

Use a deliberately simple, documented hydraulic rule for the first playable version. Soil presets should have distinct porosity and infiltration/drainage behavior, but any numerical parameter values require a cited geotechnical source and subject-matter review before they are presented as real-world values. The model should support sensitivity and relative comparisons, not site design. A future model upgrade could use a validated soil-water retention relation and Richards-equation solver if the course needs quantitative behavior.

Key representation rules:

- **Degree of saturation:** water-filled pore volume divided by total pore volume; 100% means no connected air volume remains in that modeled cell.
- **Wetting front:** show a transition zone, not a perfectly sharp universal boundary. Do not fill all pores uniformly at once.
- **Suction:** display as a qualitative or explicitly model-derived quantity. The enlarged particle/meniscus scene is explanatory artwork, not a literal rendering of the numerical cells.
- **Groundwater:** distinguish a chosen initial water table and bottom boundary from rain-created wetting or perched saturation. Saturation by itself does not prove a regional water table has risen.
- **Slope indicator:** label the first version *conceptual*. Do not display a numerical factor of safety or claim to predict failure until a suitable strength/seepage model has been implemented and validated.
- **Water accounting:** rainfall input = change in stored water + runoff + bottom outflow (allowing for explicitly modeled ponded water). Show the remaining numerical error during development.

## Visual and interaction design

Use a single main Three.js scene. The cutaway block should have layered, partly transparent surfaces, a clear ground surface, subtle particle texture, and a readable water-state overlay. Use a restrained palette: brown/gray for solids, blue for water, pale voids for air, and a separate warning color for engineering concerns. Animated rain and flowing water should respond to the model state rather than run as decorative loops.

Provide three camera presets: **overview**, **section**, and **pore view**, with orbit controls and a reset camera action. A cross-section slider reveals the interior. Probe markers remain legible when the camera moves. The pore view should explain a representative soil element and show scale clearly; it must not imply that the displayed handful of particles is an exact sample of the whole block.

Desktop is the primary teaching layout; narrow screens stack the scene, controls, and charts. Support mouse, touch, and keyboard controls. Respect reduced-motion settings and provide a static state view when animation or WebGL is unavailable.

## Proposed implementation structure

Keep the module independent so it can be served alongside the existing no-build lab. Prefer locally available Three.js assets over a network dependency after verifying the existing copy is suitable for this module.

```text
soil-water-simulation/
  PLAN.md
  README.md                 # run instructions and model limitations
  index.html                # semantic UI and canvas host
  styles.css                # responsive layout and visual system
  src/
    main.js                 # app startup and event wiring
    model.js                # deterministic time-step solver and water balance
    presets.js              # soil/rain scenarios and reviewed parameters
    scene.js                # Three.js scene, camera, cutaway, probes
    charts.js               # time and depth plots
    lessons.js              # prompts, explanations, learning checks
    state.js                # experiment state, replay, comparisons
  assets/                   # only assets actually needed
```

Avoid a large single script. Keep simulation time separate from render time so pause, speed change, replay, and tests remain deterministic. The charts and 3D scene should subscribe to the same model state. Put physical units on every quantity; default to SI units.

## Delivery stages and acceptance checks

### Stage 1 — Experience prototype

Build the page, responsive layout, camera controls, cutaway specimen, phase legend, rainfall controls, and pause/reset. Use visibly labeled placeholder data only while establishing the interaction and visual quality.

**Done when:** a student can identify all three phases, orbit the specimen, inspect a section, and operate the controls on desktop and mobile without hidden or overlapping UI.

### Stage 2 — Rainfall model

Implement the deterministic depth-cell water model and connect it to the 3D wetting animation and charts. Add sand/clay presets, runoff, drainage, time scrubbing, and side-by-side comparison.

**Done when:** rain input is accounted for within a documented numerical tolerance; zero rain does not create water; storage never exceeds pore volume; repeat runs with the same inputs match; wetting and drainage behave coherently under the selected boundaries.

### Stage 3 — Teaching and civil context

Add the pore view, suction explanation, five guided lessons, prediction prompts, slope view, contextual feedback, and a final concept check. Link explanations to observable model states.

**Done when:** a learner can answer the six learning outcomes using the simulation, and the slope view never claims a quantitative failure prediction.

### Stage 4 — Review and polish

Have a geotechnical reviewer check terminology, assumptions, parameters, diagrams, and interpretation. Test keyboard/touch access, reduced motion, small screens, WebGL fallback, and performance on a typical student laptop. Integrate a link from the lab dashboard once the module is ready.

**Done when:** review findings are resolved, diagrams do not contradict the model, and the lesson runs from a local HTTP server without a build step or network access.

## Decisions to make during implementation

- Choose the first course level: introductory soil mechanics or a more quantitative geotechnical course. This plan assumes introductory.
- Decide whether instructor-provided soil parameters and textbook references are available. Until then, presets must be described as illustrative.
- Determine whether the eventual dashboard should treat this as a standalone learning module or add it to the existing scoring/navigation flow. Start standalone and integrate after the core lesson is reviewed.

## Initial milestone

The first working milestone should be **one polished interactive rainfall experiment**, not all geotechnical phenomena at once: a cutaway block, rain slider, sand/clay comparison, wetting front, depth probe, water-content chart, and a concise explanation of why reduced suction matters. That provides a complete educational loop and a foundation for later lessons.
