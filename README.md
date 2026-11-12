# Foundation Construction Simulation Lab

An interactive civil-engineering training application that teaches construction sequencing through browser-based 3D simulations.

## Available modules

- Shallow Foundation (`index.html` and `script.js`)
- Driven Pile (`driven-pile.html` and `driven-pile.js`)
- Drilled Shaft (`drilled-shaft.html` and `drilled-shaft.js`)
- Cantilever Retaining Wall (`retaining-wall.html` and `retaining-wall.js`)
- Mechanically Stabilized Earth Wall (`mse-wall.html` and `mse-wall.js`)

## Technology

The application uses plain HTML, CSS, and JavaScript. Three.js is stored locally as `three.min.js`; there is no package manager, build step, application framework, or external runtime dependency.

## Run locally

The files must be served over HTTP rather than opened directly from the filesystem.

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/index.html`.

## Repository structure

| Path | Purpose |
| --- | --- |
| `index.html` | Dashboard and Shallow Foundation interface |
| `style.css` | Shared visual styles and responsive layout |
| `script.js` | Shallow Foundation simulation and dashboard behavior |
| `*-pile.*`, `drilled-shaft.*` | Deep-foundation modules |
| `retaining-wall.*`, `mse-wall.*` | Wall-construction modules |
| `three.min.js` | Vendored Three.js browser build |
| `research_evaluation/` | Generated evaluation results and research artifacts; currently not tracked by Git |

Each simulation defines:

1. A `STEPS` array containing learner-facing instructions.
2. A `STEP_META` array containing purpose, tools, quality criteria, mistakes, and learning objectives.
3. A shared `STATE` object for the current run.
4. A `STEP_HANDLERS` array implementing each construction activity.
5. Three.js builder functions that create the scene objects.

## Assessment model

All five modules begin at 1,000 points. Incorrect or premature actions deduct points; correct completion does not raise the result above 1,000. Construction activities contain recoverable error states that explain the defect and required correction.

Inspection values are deterministic. They are calculated from the learner's recorded construction actions rather than generated randomly. Driven Pile results include layout, verticality, refusal, pile-cap concrete, formwork, reinforcement, and curing evidence. Drilled Shaft results include shaft depth, casing and bore stability, cage and tremie integrity, pile-cap concrete, rig setup, reinforcement, and curing evidence. Retaining Wall results include alignment, excavation depth, reinforcement, concrete curing, drainage, backfill compaction, and roadway support evidence. MSE Wall results include panel alignment, strip connections, lift compaction, crest drainage, and roadway support evidence. A result below 80% requires corrective work before the module continues.

## Development conventions

- Preserve the relationship between `STEPS`, `STEP_META`, and `STEP_HANDLERS`; their indexes represent the same activity.
- Use `safeTimeout` and `safeInterval` for step-owned timers so navigation can clean them up.
- Store cross-step assessment evidence in `STATE.performance`; `STATE.stepState` is discarded at every step transition.
- Add scene objects through `addStep` unless they intentionally need to persist into a later step.
- Make incorrect actions recoverable and explain both the problem and the appropriate correction.
- Do not use random values for assessment results.
- Test mouse and touch interactions when adding hold controls.
- Verify dashboard navigation, completion return paths, and simulation layout at both desktop and narrow mobile widths.

## Pre-change safety snapshot

The state before the November 2026 gameplay and UX improvements is preserved as:

- Branch: `backup/pre-feedback-fixes-2026-11-11`
- Tag: `pre-feedback-fixes-2026-11-11`
- Portable Git bundle: `backups/pre-feedback-fixes-2026-11-11.bundle`

## Source and deployment ownership

The configured Git remote is:

`https://github.com/YashPatel2395/shallow-foundation-sim.git`

This repository does not contain a deployment configuration or identify the account that owns the live hosting environment. Before handing the project to another developer or student, record:

- The production URL and hosting provider
- The account or organization that owns the deployment
- Repository administrators and contributor access
- The deployment procedure
- Domain and DNS ownership, if applicable
- The person responsible for reviewing civil-engineering content

Do not place credentials or access tokens in this repository.
