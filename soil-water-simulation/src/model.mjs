// Educational vertical water-balance model. Lengths are millimetres; time is hours.
export const DEPTH_MM = 1600;
export const CELL_COUNT = 24;
export const CELL_MM = DEPTH_MM / CELL_COUNT;
export const STEP_HOURS = 1 / 60;
export const SOILS = Object.freeze({
  sand: { name: 'Sand', porosity: 0.38, residual: 0.045, conductivity: 95, color: '#b89462', note: 'Large connected pores; rapid infiltration and drainage.' },
  loam: { name: 'Loam', porosity: 0.45, residual: 0.075, conductivity: 24, color: '#9a7658', note: 'Intermediate pore sizes and drainage.' },
  clay: { name: 'Clay', porosity: 0.50, residual: 0.12, conductivity: 5, color: '#76645c', note: 'Small pores; slow drainage and earlier surface runoff.' }
});

export function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }

export function createModel({ soil = 'loam', initialSaturation = 0.32, rainRate = 36, rainHours = 2, drainage = 'open' } = {}) {
  const config = { soil, initialSaturation: clamp(+initialSaturation, 0.12, 0.9), rainRate: clamp(+rainRate, 0, 150), rainHours: clamp(+rainHours, 0, 8), drainage };
  const preset = SOILS[soil] || SOILS.loam;
  const minWater = preset.residual * CELL_MM;
  const maxWater = preset.porosity * CELL_MM;
  const initial = clamp(config.initialSaturation * maxWater, minWater, maxWater);
  const water = Array(CELL_COUNT).fill(initial);
  return { config, preset, water, time: 0, input: 0, runoff: 0, outflow: 0, initialStorage: water.reduce((a, b) => a + b, 0), lastRain: 0, lastInfiltration: 0, lastRunoff: 0, lastOutflow: 0 };
}

export function step(model, dt = STEP_HOURS) {
  const { preset, config, water } = model;
  const max = preset.porosity * CELL_MM;
  const min = preset.residual * CELL_MM;
  const rain = model.time < config.rainHours - 1e-9 ? config.rainRate * dt : 0;
  const sTop = water[0] / max;
  // Limited surface acceptance; deliberately simple, not a Richards solver.
  const surfaceCapacity = preset.conductivity * (1 + 1.8 * (1 - sTop)) * dt;
  const infiltration = Math.min(rain, surfaceCapacity, Math.max(0, max - water[0]));
  water[0] += infiltration;
  model.input += rain;
  model.runoff += rain - infiltration;
  model.lastRain = rain / dt;
  model.lastInfiltration = infiltration / dt;
  model.lastRunoff = (rain - infiltration) / dt;
  let out = 0;
  for (let i = 0; i < water.length; i++) {
    const saturation = clamp(water[i] / max, 0, 1);
    const belowSaturation = i === water.length - 1 ? saturation : clamp(water[i + 1] / max, 0, 1);
    const conductivity = preset.conductivity * (Math.pow(saturation, 3.5) + 1.2 * Math.max(0, saturation - belowSaturation));
    const available = Math.max(0, water[i] - min);
    const receiverRoom = i === water.length - 1 ? (config.drainage === 'open' ? Infinity : 0) : Math.max(0, max - water[i + 1]);
    const flow = Math.min(available, conductivity * dt, receiverRoom);
    water[i] -= flow;
    if (i < water.length - 1) water[i + 1] += flow;
    else out = flow;
  }
  model.outflow += out;
  model.lastOutflow = out / dt;
  model.time += dt;
  return model;
}

export function snapshot(model) {
  const { preset, water } = model;
  const saturation = water.map(w => clamp(w / (preset.porosity * CELL_MM), 0, 1));
  const storage = water.reduce((a, b) => a + b, 0);
  const error = model.input - model.runoff - model.outflow - (storage - model.initialStorage);
  const top = saturation[0];
  const suctionIndex = Math.round(100 * Math.pow(1 - top, 1.6));
  const wetDepth = saturation.reduce((deepest, s, i) => s >= model.config.initialSaturation + 0.055 ? (i + 1) * CELL_MM : deepest, 0);
  return { time: model.time, saturation, waterContent: saturation.map(s => s * preset.porosity), storage, input: model.input, runoff: model.runoff, outflow: model.outflow, error, rain: model.lastRain, infiltration: model.lastInfiltration, runoffRate: model.lastRunoff, drainageRate: model.lastOutflow, top, suctionIndex, wetDepth };
}

export function run(config, totalHours = 4, sampleMinutes = 4) {
  const model = createModel(config);
  const frames = [snapshot(model)];
  const steps = Math.round(totalHours / STEP_HOURS);
  const every = Math.max(1, Math.round(sampleMinutes / (STEP_HOURS * 60)));
  for (let i = 1; i <= steps; i++) {
    step(model);
    if (i % every === 0 || i === steps) frames.push(snapshot(model));
  }
  return { config: model.config, preset: model.preset, frames };
}
