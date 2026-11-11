/* ============================================================
   SHALLOW FOUNDATION CONSTRUCTION SIMULATION — Three.js 3D
   THREE is loaded globally from three.min.js
   ============================================================ */

/* ══════════════════════════════════════════════════════════════
   INLINE ORBIT CONTROLS
══════════════════════════════════════════════════════════════ */

class OrbitControls {
  constructor(camera, domElement) {
    this.camera         = camera;
    this.domElement     = domElement;
    this.target         = new THREE.Vector3();
    this.enableDamping  = false;
    this.dampingFactor  = 0.05;
    this.rotateSpeed    = 0.5;
    this.onInteractionStart = null;
    this.maxPolarAngle  = Math.PI;
    this.minDistance    = 1;
    this.maxDistance    = Infinity;

    this._sph      = new THREE.Spherical();
    this._dSph     = { theta: 0, phi: 0 };
    this._scale    = 1;
    this._down     = false;
    this._panDown  = false;
    this._px = 0; this._py = 0;
    this._ppx = 0; this._ppy = 0;
    this._panDeltaX = 0; this._panDeltaY = 0;

    const el = domElement;
    el.addEventListener('pointerdown', e => {
      const isRotate = e.button === 0 && !e.shiftKey;
      const isPan    = e.button === 2 || (e.button === 0 && e.shiftKey);
      if (isRotate) {
        if (this.onInteractionStart) this.onInteractionStart();
        this._down = true; this._px = e.clientX; this._py = e.clientY;
        el.setPointerCapture(e.pointerId);
      } else if (isPan) {
        if (this.onInteractionStart) this.onInteractionStart();
        this._panDown = true; this._ppx = e.clientX; this._ppy = e.clientY;
        el.setPointerCapture(e.pointerId);
      }
    });
    el.addEventListener('pointermove', e => {
      if (this._down) {
        const r = el.getBoundingClientRect();
        this._dSph.theta -= 2 * Math.PI * (e.clientX - this._px) / r.width  * this.rotateSpeed;
        this._dSph.phi   -= 2 * Math.PI * (e.clientY - this._py) / r.height * this.rotateSpeed;
        this._px = e.clientX; this._py = e.clientY;
      }
      if (this._panDown) {
        this._panDeltaX += e.clientX - this._ppx;
        this._panDeltaY += e.clientY - this._ppy;
        this._ppx = e.clientX; this._ppy = e.clientY;
      }
    });
    el.addEventListener('pointerup',    () => { this._down = false; this._panDown = false; });
    el.addEventListener('pointerleave', () => { this._down = false; this._panDown = false; });
    el.addEventListener('wheel', e => {
      e.preventDefault();
      if (this.onInteractionStart) this.onInteractionStart();
      this._scale *= e.deltaY > 0 ? 1.1 : (1 / 1.1);
    }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  update() {
    const off = new THREE.Vector3().copy(this.camera.position).sub(this.target);
    this._sph.setFromVector3(off);
    this._sph.theta += this._dSph.theta;
    this._sph.phi   += this._dSph.phi;
    this._sph.phi    = Math.max(0.05, Math.min(this.maxPolarAngle, this._sph.phi));
    this._sph.radius = Math.max(this.minDistance,
                        Math.min(this.maxDistance, this._sph.radius * this._scale));
    this._sph.makeSafe();

    // Apply pan along camera right and up vectors
    if (this._panDeltaX !== 0 || this._panDeltaY !== 0) {
      const panSpeed = this._sph.radius * 0.0012;
      const right = new THREE.Vector3();
      right.crossVectors(
        new THREE.Vector3().copy(this.camera.position).sub(this.target).normalize(),
        this.camera.up
      ).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      this.target.addScaledVector(right, -this._panDeltaX * panSpeed);
      this.target.addScaledVector(up,     this._panDeltaY * panSpeed);
      this._panDeltaX = 0; this._panDeltaY = 0;
    }

    if (this.enableDamping) {
      this._dSph.theta *= (1 - this.dampingFactor);
      this._dSph.phi   *= (1 - this.dampingFactor);
      this._scale      += (1 - this._scale) * this.dampingFactor;
    } else {
      this._dSph.theta = 0; this._dSph.phi = 0; this._scale = 1;
    }
    off.setFromSpherical(this._sph);
    this.camera.position.copy(this.target).add(off);
    this.camera.lookAt(this.target);
  }
}

/* ══════════════════════════════════════════════════════════════
   APP STATE & NAVIGATION
══════════════════════════════════════════════════════════════ */

const appState = {
  currentView: 'dashboard',  // dashboard | shallow | driven-pile | drilled-shaft
  simInitialized: false,
};

function hideAllViews() {
  ['dashboardView', 'shallowSimView', 'comingSoonView'].forEach(id => {
    const v = document.getElementById(id);
    if (v) v.classList.add('hidden');
  });
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
}

function showDashboard() {
  const resultOverlay = document.getElementById('result-overlay');
  if (resultOverlay) resultOverlay.classList.add('hidden');
  hideAllViews();
  const v = document.getElementById('dashboardView');
  if (v) v.classList.remove('hidden');
  const nb = document.getElementById('nav-btn-dashboard');
  if (nb) nb.classList.add('active');
  appState.currentView = 'dashboard';
}

function showShallowFoundationSimulation() {
  hideAllViews();
  const v = document.getElementById('shallowSimView');
  if (v) v.classList.remove('hidden');
  const nb = document.getElementById('nav-btn-shallow');
  if (nb) nb.classList.add('active');
  appState.currentView = 'shallow';

  if (!appState.simInitialized) {
    appState.simInitialized = true;
    // Small delay so the DOM has rendered the view before Three.js reads dimensions
    setTimeout(init, 50);
  } else {
    // Recalc renderer dimensions in case the window was resized while on dashboard
    setTimeout(onResize, 50);
  }
}

function resetSimulation() {
  // If not currently on sim view, navigate there first then reset
  if (appState.currentView !== 'shallow') {
    showShallowFoundationSimulation();
    // After navigation, schedule the reset after init completes
    setTimeout(() => _doReset(), 200);
    return;
  }
  _doReset();
}

function _doReset() {
  // Close result overlay if showing
  const ro = document.getElementById('result-overlay');
  if (ro) ro.classList.add('hidden');

  // Clean up persistent column rebar placed during reinforcement step
  if (typeof OBJ !== 'undefined') {
    if (OBJ.columnRebarMeshes) {
      OBJ.columnRebarMeshes.forEach(m => { if (typeof scene !== 'undefined') scene.remove(m); });
      delete OBJ.columnRebarMeshes;
    }
    if (OBJ.columnStirrupGroup) {
      if (typeof scene !== 'undefined') scene.remove(OBJ.columnStirrupGroup);
      delete OBJ.columnStirrupGroup;
    }
  }

  // Reset score
  if (typeof STATE !== 'undefined') {
    STATE.score = 1000;
    STATE.penalties = 0;
    STATE.performance = createPerformanceState();
  }

  if (typeof startStep === 'function') startStep(0);
}

function showComingSoon(type) {
  hideAllViews();
  const v = document.getElementById('comingSoonView');
  if (v) v.classList.remove('hidden');
  appState.currentView = type;

  const navId = type === 'driven-pile' ? 'nav-btn-driven' : 'nav-btn-drilled';
  const nb = document.getElementById(navId);
  if (nb) nb.classList.add('active');

  populateComingSoon(type);
}

function populateComingSoon(type) {
  const inner = document.getElementById('coming-soon-inner');
  if (!inner) return;

  const data = {
    'driven-pile': {
      icon: '🔨',
      title: 'Driven Pile Foundation',
      desc: 'Learn how prefabricated piles are positioned and driven into the ground using a pile driving hammer until the required depth or resistance is reached.',
      objectives: [
        'Understand pile positioning and alignment',
        'Learn pile driving using hammer impacts',
        'Monitor depth and blow count',
        'Understand pile cap construction',
      ],
      sequence: [
        'Site preparation',
        'Pile layout and positioning',
        'Pile alignment check',
        'Pile driving hammer setup',
        'Driving pile with hammer blows',
        'Monitoring depth and blow count',
        'Reaching design depth or refusal',
        'Cutting pile head',
        'Constructing pile cap',
        'Final inspection',
      ],
    },
    'drilled-shaft': {
      icon: '🕳️',
      title: 'Drilled Shaft Foundation',
      desc: 'Learn how a deep borehole is drilled, inspected, reinforced with a steel cage, and filled with concrete to create a drilled shaft foundation.',
      objectives: [
        'Understand borehole drilling and spoil removal',
        'Learn reinforcement cage placement',
        'Simulate concrete placement in a drilled shaft',
        'Understand final shaft inspection',
      ],
      sequence: [
        'Site preparation',
        'Shaft layout and marking',
        'Drilling borehole',
        'Removing soil and spoil',
        'Borehole inspection',
        'Lowering reinforcement cage',
        'Concrete placement',
        'Curing',
        'Shaft top preparation',
        'Final inspection',
      ],
    },
  };

  const d = data[type];
  if (!d) return;

  inner.innerHTML = `
    <button class="cs-back-btn" onclick="showDashboard()">← Back to Dashboard</button>

    <div class="cs-header">
      <div class="cs-icon">${d.icon}</div>
      <div class="cs-head-text">
        <div class="cs-badge-coming">🔒 Coming Soon</div>
        <h1 class="cs-title">${d.title}</h1>
        <p class="cs-desc">${d.desc}</p>
      </div>
    </div>

    <div class="cs-body">
      <div class="cs-card">
        <div class="cs-card-title">Learning Objectives</div>
        <ul class="cs-obj-list">
          ${d.objectives.map(o => `<li>${o}</li>`).join('')}
        </ul>
      </div>
      <div class="cs-card">
        <div class="cs-card-title">Planned Construction Sequence</div>
        <ol class="cs-seq-list">
          ${d.sequence.map(s => `<li>${s}</li>`).join('')}
        </ol>
      </div>
    </div>

    <div class="cs-notify-banner">
      <div class="cs-notify-text">
        <h3>This module is under development</h3>
        <p>The Shallow Foundation module is complete and ready to use. Check back later for this chapter.</p>
      </div>
      <button class="cs-notify-back" onclick="showDashboard()">← Back to Dashboard</button>
    </div>
  `;
}

/* Navigation is initialized when DOM is ready — see BOOT section below */

/* ══════════════════════════════════════════════════════════════
   CONSTANTS
══════════════════════════════════════════════════════════════ */

const STEPS = [
  {
    title: '1. Site & Soil Assessment',
    desc: 'Test the soil at 5 locations to understand bearing capacity before designing the foundation.',
    subtasks: ['Click each pulsing marker to test', 'Review soil data in popup', 'Submit assessment report'],
    why: 'Soil bearing capacity determines foundation depth and width.',
    warning: 'Never skip soil tests — unstable soil causes foundation failure.'
  },
  {
    title: '2. Site Preparation',
    desc: 'Clear all debris from the construction site and level the ground.',
    subtasks: ['Remove 6 debris items (click each)', 'Click "Level Ground" to grade site'],
    why: 'A clean, level surface ensures accurate layout and excavation.',
    warning: 'Debris left under foundations causes voids and settlement.'
  },
  {
    title: '3. Excavation',
    desc: 'Dig the pit to full design depth using the excavator.',
    subtasks: ['Hold ⛏️ DIG to excavate', 'Reach 100% depth', 'Confirm completion'],
    why: 'Excavation exposes firm bearing soil beneath loose topsoil.',
    warning: 'Insufficient depth = foundation on weak soil.'
  },
  {
    title: '4. Formwork Installation',
    desc: 'Install wooden formwork panels to contain the concrete pour.',
    subtasks: ['Place North wall panel', 'Place South wall panel', 'Place East wall panel', 'Place West wall panel'],
    why: 'Formwork gives the concrete its final shape and dimensions.',
    warning: 'Misaligned formwork produces an off-centre foundation.'
  },
  {
    title: '5. Reinforcement Placement',
    desc: 'Lay the base rebar mat first, then place the column rebar cage ready for the column.',
    subtasks: ['Place lower mat (8 longitudinal bars)', 'Place cross mat (8 cross bars)', 'Place column rebar (4 corner bars)', 'Reinforcement complete'],
    why: 'Rebar provides tensile strength — base mat resists footing loads, column cage transfers structural loads upward.',
    warning: 'Column rebar must be placed before concrete is poured — it cannot be added afterwards.'
  },
  {
    title: '6. Concrete Placement',
    desc: 'Pour concrete from the ready-mix truck. Hit the 88–98% target zone.',
    subtasks: ['Hold pour button to fill', 'Release in the green zone (88–98%)', 'Avoid overfill'],
    why: 'Correct fill level ensures structural integrity and cover depth.',
    warning: 'Overfill causes honeycombing; underfill reduces load capacity.'
  },
  {
    title: '7. Inspection',
    desc: 'The site inspector checks all critical construction elements.',
    subtasks: ['Click each inspection point', 'Review PASS results', 'Sign off inspection'],
    why: 'Third-party inspection ensures compliance with structural codes.',
    warning: 'Uninspected work cannot proceed legally.'
  },
  {
    title: '8. Curing',
    desc: 'Keep the concrete moist for 7 days to reach full strength.',
    subtasks: ['Water concrete each day', 'Monitor strength gain bar', 'Complete 7-day cycle'],
    why: 'Curing prevents shrinkage cracks and reaches design strength.',
    warning: 'Missing watering days reduces final strength by up to 40%.'
  },
  {
    title: '9. Final Inspection',
    desc: 'Verify 5 quality checkpoints on the completed foundation.',
    subtasks: ['Check all 5 quality points', 'Average score ≥ 80%', 'Proceed to pillar construction'],
    why: 'Final QA confirms the foundation meets design specifications.',
    warning: 'Defective foundation cannot support the structure above.'
  },
  {
    title: '10. Pillar Construction',
    desc: 'Install formwork around the pre-placed column rebar, pour concrete, water and cure it, then strip the formwork.',
    subtasks: ['Install column formwork', 'Pour column concrete', 'Water & cure column concrete', 'Strip formwork'],
    why: 'The column transfers structural loads to the foundation below.',
    warning: 'Column must be centred and plumb for load transfer. Water the concrete immediately after pouring.'
  },
  {
    title: '11. Backfilling',
    desc: 'Refill soil around the finished pillar and compact it — only the column top remains above ground.',
    subtasks: ['Add soil 5 times around pillar', 'Compact 3 times (after 60% fill)', 'Reach 100% fill — pillar base buried'],
    why: 'Backfilling after the pillar protects the underground foundation and sets the finished ground level.',
    warning: 'Never backfill before the pillar concrete has fully cured — movement will misalign the column.'
  }
];

const SOIL_RESULTS = [
  { soil: 'Sandy Loam',   bearing: '120 kN/m²', moisture: '18%', note: 'Moderate bearing capacity' },
  { soil: 'Stiff Clay',   bearing: '200 kN/m²', moisture: '22%', note: 'Good for shallow foundations' },
  { soil: 'Dense Gravel', bearing: '300 kN/m²', moisture: '8%',  note: 'Excellent bearing capacity' },
  { soil: 'Silty Sand',   bearing: '90 kN/m²',  moisture: '25%', note: 'Requires deeper footing' },
  { soil: 'Firm Sand',    bearing: '150 kN/m²', moisture: '14%', note: 'Suitable for shallow found.' }
];

const DEBRIS_ITEMS = [
  { type: 'rock',  label: 'Rock'  },
  { type: 'rock',  label: 'Rock'  },
  { type: 'stump', label: 'Stump' },
  { type: 'stump', label: 'Stump' },
  { type: 'weed',  label: 'Weeds' },
  { type: 'weed',  label: 'Weeds' }
];

const INSPECTION_POINTS = [
  { label: 'Pit Depth',      note: 'Depth matches design specification.' },
  { label: 'Rebar Spacing',  note: 'Bar spacing within tolerance.' },
  { label: 'Concrete Level', note: 'Fill level in acceptable range.' },
  { label: 'Alignment',      note: 'Foundation centred on layout.' }
];

const FINAL_CHECKS = [
  { label: 'Foundation Level',   note: 'Surface within ±2mm tolerance.' },
  { label: 'Concrete Finish',    note: 'Smooth, void-free surface.' },
  { label: 'Drainage Clearance', note: 'Adequate fall for drainage.' },
  { label: 'Dimensions',         note: 'Width and length match drawings.' },
  { label: 'Bearing Surface',    note: 'Even contact with soil below.' }
];

/* Detailed educational metadata for every step — displayed in left panel */
const STEP_META = [
  {
    purpose: 'Check whether the ground near the surface can safely support the foundation load.',
    userAction: 'Click all soil test points and review the soil result.',
    tools: ['Soil probes', 'Test markers', 'Soil report'],
    qualityCheck: 'All test points must show acceptable bearing condition before construction starts.',
    commonMistake: 'Skipping soil assessment can cause settlement or foundation failure.',
    learningObjective: 'Foundation construction starts with checking the soil, not digging.'
  },
  {
    purpose: 'Clear and level the work area so excavation and layout can be done safely and accurately.',
    userAction: 'Remove debris, rocks, and vegetation; then level the marked area.',
    tools: ['Hand tools', 'Clearing tools', 'Level tool', 'Site marking'],
    qualityCheck: 'The construction area must be clean, level, and free from obstacles.',
    commonMistake: 'Excavating before clearing the site creates unsafe and inaccurate work.',
    learningObjective: 'A clean and level site is required before excavation begins.'
  },
  {
    purpose: 'Remove soil to reach the required foundation depth below ground level.',
    userAction: 'Excavate the marked area until the target depth is reached.',
    tools: ['Excavator', 'Depth marker', 'Excavation boundary'],
    qualityCheck: 'Excavation must reach the design depth without excessive over-digging.',
    commonMistake: 'Too shallow leaves the foundation on weak topsoil; too deep wastes material.',
    learningObjective: 'Foundation depth controls where the structural load is transferred into the soil.'
  },
  {
    purpose: 'Create a temporary mold that holds the concrete footing in the correct shape and position.',
    userAction: 'Place and align the footing formwork inside the excavation.',
    tools: ['Wooden formwork boards', 'Alignment markers', 'Footing layout'],
    qualityCheck: 'Formwork must be centered, level, and aligned with the planned foundation location.',
    commonMistake: 'Misaligned formwork causes the foundation to be built in the wrong position.',
    learningObjective: 'Formwork controls the shape and accuracy of concrete placement.'
  },
  {
    purpose: 'Create a full-coverage steel mat so the footing can resist tension and cracking across its entire area.',
    userAction: 'Place the lower longitudinal mat first, then lay the cross mat on top to form the full grid.',
    tools: ['Steel rebars', 'Rebar mat', 'Spacers/chairs', 'Tie wire'],
    qualityCheck: 'All bars must form a regular grid with even spacing; no bars touching the formwork directly.',
    commonMistake: 'Placing cross bars before longitudinal bars gives an unstable grid that shifts during pour.',
    learningObjective: 'A proper two-layer rebar mat covers the full footing area and resists loads in both directions.'
  },
  {
    purpose: 'Pour concrete into the footing formwork to create the structural foundation underground.',
    userAction: 'Pour concrete until the target fill level is reached without underfilling or overfilling.',
    tools: ['Concrete truck', 'Discharge chute', 'Concrete mix', 'Formwork'],
    qualityCheck: 'Concrete should fill the formwork evenly to the required level (88–98%).',
    commonMistake: 'Pouring before reinforcement is complete, or overfilling the formwork.',
    learningObjective: 'Concrete placement must follow reinforcement and formwork preparation.'
  },
  {
    purpose: 'Verify that critical construction elements are correct before the foundation is covered.',
    userAction: 'Inspect excavation depth, formwork alignment, rebar placement, and concrete level.',
    tools: ['Inspector checklist', 'Inspection markers', 'Measuring tools'],
    qualityCheck: 'All inspection items must pass before curing and backfilling proceed.',
    commonMistake: 'Skipping inspection can hide errors that become impossible to fix later.',
    learningObjective: 'Third-party inspection prevents hidden construction defects.'
  },
  {
    purpose: 'Allow concrete to gain strength through proper moisture and time control.',
    userAction: 'Maintain curing by watering the concrete for 7 days to reach required strength.',
    tools: ['Water curing tool', 'Curing timer', 'Strength indicator'],
    qualityCheck: 'Concrete strength must reach the required percentage before backfilling.',
    commonMistake: 'Backfilling or loading concrete too early can damage weak concrete.',
    learningObjective: 'Concrete needs time to develop strength — curing is not optional.'
  },
  {
    purpose: 'Confirm the shallow foundation is complete and ready for above-ground structural work.',
    userAction: 'Review the final foundation condition and approve the completed underground work.',
    tools: ['Final checklist', 'Inspection report', 'Visual foundation review'],
    qualityCheck: 'Foundation must be positioned, cured, and ready for column construction.',
    commonMistake: 'Starting the column before confirming foundation quality risks structural failure.',
    learningObjective: 'Final inspection connects underground foundation work to above-ground construction.'
  },
  {
    purpose: 'Build the reinforced concrete column that transfers building load down to the footing.',
    userAction: 'Place column rebar, install formwork, pour concrete, then strip the formwork.',
    tools: ['Column rebars', 'Stirrups', 'Column formwork', 'Concrete', 'Finishing tools'],
    qualityCheck: 'Column must be vertical, centered on footing, and connected to starter bars.',
    commonMistake: 'A misaligned column transfers load incorrectly and creates structural problems.',
    learningObjective: 'The column connects the above-ground structure to the buried foundation below.'
  },
  {
    purpose: 'Refill soil around the finished pillar and compact to restore ground level, leaving only the column visible.',
    userAction: 'Add soil in layers around the pillar base and compact until ground level is fully restored.',
    tools: ['Backfill soil', 'Plate compactor', 'Soil layer indicator', 'Ground level marker'],
    qualityCheck: 'Soil must be level with surrounding ground; pillar protrudes above at correct height.',
    commonMistake: 'Backfilling before pillar concrete has cured causes column misalignment.',
    learningObjective: 'Backfilling is the final step — it buries the foundation and sets the finished ground level.'
  }
];

/* ══════════════════════════════════════════════════════════════
   STATE
══════════════════════════════════════════════════════════════ */

const STATE = {
  currentStep: 0,
  score: 1000,
  penalties: 0,
  stepState: {},
  intervals: [],
  timeouts: [],
  eventRefs: [],
  performance: createPerformanceState()
};

function createPerformanceState() {
  return {
    sitePrepFailedInspections: 0,
    excavationFailedInspections: 0,
    excavationDepth: 100,
    formworkFailedInspections: 0,
    reinforcementFailedInspections: 0,
    concreteFill: 93,
    concreteOutcome: 'target',
    curingMissedDays: 0,
    backfillSequencingErrors: 0,
    correctiveWorkCompleted: false
  };
}

/* ══════════════════════════════════════════════════════════════
   DOM REFS
══════════════════════════════════════════════════════════════ */

const $ = id => document.getElementById(id);

const DOM = {
  scoreVal:      () => $('score-val'),
  stepCur:       () => $('step-cur'),
  taskTitle:     () => $('task-title'),
  taskDesc:      () => $('task-desc'),
  taskSubs:      () => $('task-subtasks'),
  taskWhy:       () => $('task-why'),
  taskWarn:      () => $('task-warning'),
  checklist:     () => $('checklist'),
  scene:         () => $('scene'),
  actionBar:     () => $('action-bar'),
  feedbackBar:   () => $('feedback-bar'),
  resultOverlay: () => $('result-overlay'),
  resultScore:   () => $('result-score'),
  resultGrade:   () => $('result-grade')
};

/* ══════════════════════════════════════════════════════════════
   THREE.JS SETUP
══════════════════════════════════════════════════════════════ */

const clock = new THREE.Clock();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 30, 80);

const sceneEl = DOM.scene();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
sceneEl.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
camera.position.set(10, 8, 14);

const controls = new OrbitControls(camera, renderer.domElement);
// Direct manipulation is intentional here: post-release inertia made the
// camera feel as if it were fighting the learner during precision tasks.
controls.enableDamping = false;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.72;  // allow looking slightly below ground
controls.minDistance   = 3;
controls.maxDistance   = 60;
controls.target.set(0, 0, 0);

// Lights
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.0);
sunLight.position.set(15, 25, 10);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width  = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far  = 80;
sunLight.shadow.camera.left   = -20;
sunLight.shadow.camera.right  =  20;
sunLight.shadow.camera.top    =  20;
sunLight.shadow.camera.bottom = -20;
sunLight.shadow.bias = -0.001;
scene.add(sunLight);

const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x5a6e3a, 0.4);
scene.add(hemiLight);

const fillLight = new THREE.DirectionalLight(0xffd0a0, 0.45);
fillLight.position.set(-12, 8, -6);
scene.add(fillLight);

// Resize
function onResize() {
  const w = sceneEl.clientWidth  || 480;
  const h = sceneEl.clientHeight || 400;
  renderer.setSize(w, h);        // true by default — Three.js sets canvas CSS too
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

/* ══════════════════════════════════════════════════════════════
   PROCEDURAL TEXTURES
══════════════════════════════════════════════════════════════ */

function makeCanvasTexture(drawFn, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const TEX = {
  grass: makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#4a8c2a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      const r = 4 + Math.random() * 14;
      ctx.fillStyle = `hsl(${110 + Math.random() * 20},${50 + Math.random() * 20}%,${20 + Math.random() * 15}%)`;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, Math.random() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
  }),
  dirt: makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#8B6340';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 80; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      const r = 3 + Math.random() * 10;
      ctx.fillStyle = `hsl(30,${35 + Math.random() * 20}%,${22 + Math.random() * 18}%)`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }),
  concrete: makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      const r = 1 + Math.random() * 3;
      const g = Math.floor(120 + Math.random() * 60);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }),
  wood: makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#c8902a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 4 + Math.random() * 5) {
      ctx.strokeStyle = `rgba(80,40,0,${0.15 + Math.random() * 0.25})`;
      ctx.lineWidth = 1 + Math.random();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i + (Math.random() - 0.5) * 6); ctx.stroke();
    }
  }),
  steel: makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#607d8b';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      const r = 2 + Math.random() * 6;
      const b = Math.floor(80 + Math.random() * 60);
      ctx.fillStyle = `rgb(${b},${b + 10},${b + 20})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  })
};

// Set texture repeat
TEX.grass.repeat.set(4, 4);
TEX.dirt.repeat.set(2, 2);
TEX.concrete.repeat.set(2, 2);
TEX.wood.repeat.set(1, 3);
TEX.steel.repeat.set(2, 4);

/* ══════════════════════════════════════════════════════════════
   MATERIALS
══════════════════════════════════════════════════════════════ */

const MAT = {
  grass:    new THREE.MeshLambertMaterial({ map: TEX.grass }),
  dirt:     new THREE.MeshLambertMaterial({ map: TEX.dirt }),
  concrete: new THREE.MeshLambertMaterial({ map: TEX.concrete }),
  concreteCured: new THREE.MeshLambertMaterial({ color: 0x757575, map: TEX.concrete }),
  wood:     new THREE.MeshLambertMaterial({ map: TEX.wood }),
  steel:    new THREE.MeshLambertMaterial({ map: TEX.steel }),
  yellow:   new THREE.MeshLambertMaterial({ color: 0xf5a623 }),
  darkGray: new THREE.MeshLambertMaterial({ color: 0x37474f }),
  black:    new THREE.MeshLambertMaterial({ color: 0x111111 }),
  orange:   new THREE.MeshLambertMaterial({ color: 0xd84315 }),
  skin:     new THREE.MeshLambertMaterial({ color: 0xffcc99 }),
  blue:     new THREE.MeshLambertMaterial({ color: 0x1565c0 }),
  green:    new THREE.MeshLambertMaterial({ color: 0x2e7d32 }),
  markerOrange: new THREE.MeshStandardMaterial({ color: 0xff6600, emissive: 0xff3300, emissiveIntensity: 0.4 }),
  markerGreen:  new THREE.MeshStandardMaterial({ color: 0x00cc44, emissive: 0x00aa22, emissiveIntensity: 0.3 }),
  inspOrange:   new THREE.MeshStandardMaterial({ color: 0xf39c12, emissive: 0xd4880a, emissiveIntensity: 0.3, transparent: true, opacity: 0.9 }),
  inspGreen:    new THREE.MeshStandardMaterial({ color: 0x27ae60, emissive: 0x1e8449, emissiveIntensity: 0.3 }),
  diamondBlue:  new THREE.MeshStandardMaterial({ color: 0x2196f3, emissive: 0x1565c0, emissiveIntensity: 0.4 }),
  diamondGreen: new THREE.MeshStandardMaterial({ color: 0x4caf50, emissive: 0x2e7d32, emissiveIntensity: 0.3 }),
  waterBlue:    new THREE.MeshLambertMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.7 }),
  steelBright:  new THREE.MeshLambertMaterial({ color: 0xb0bec5 }),
  trackDark:    new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
  cabOrange:    new THREE.MeshLambertMaterial({ color: 0xe65100 }),
  concreteWet:  new THREE.MeshLambertMaterial({ color: 0x9e9e9e, transparent: true, opacity: 0.92 }),
  rulerWhite:   new THREE.MeshLambertMaterial({ color: 0xeeeeee }),
  rulerRed:     new THREE.MeshLambertMaterial({ color: 0xf44336 })
};

/* ══════════════════════════════════════════════════════════════
   SCENE OBJECT MANAGEMENT
══════════════════════════════════════════════════════════════ */

let stepObjects   = [];   // cleared on step change
let persistObjs   = [];   // permanent
let clickables3D  = [];   // { mesh, onHit, pulse, phase }

// OBJ holds named references for animation loop
const OBJ = {};

function addStep(obj) {
  scene.add(obj);
  stepObjects.push(obj);
  return obj;
}

function clearScene3D() {
  stepObjects.forEach(o => scene.remove(o));
  stepObjects = [];
  clickables3D = [];
  clearActiveLabels();
  // Clear named step refs
  delete OBJ.excavatorArm;
  delete OBJ.excavatorBucket;
  delete OBJ.excavatorStick;
  delete OBJ.excavatorUpper;
  delete OBJ.truckDrum;
  delete OBJ.truckChuteGroup;
  delete OBJ.inspector;
  delete OBJ.pitFloor;
  delete OBJ.concreteFill;
  delete OBJ.backfillMesh;
  delete OBJ.curingBlanket;
  delete OBJ.columnConcrete;
  delete OBJ.columnFW;
  delete OBJ.particles;
  delete OBJ.soilPile;
  delete OBJ.depthRuler;
  delete OBJ.pourStream;
  delete OBJ.compactor;
}

/* ══════════════════════════════════════════════════════════════
   CAMERA PRESETS
══════════════════════════════════════════════════════════════ */

const CAM_PRESETS = [
  { pos: new THREE.Vector3(10,  8, 14), look: new THREE.Vector3(0, 0,  0) }, // 0 soil
  { pos: new THREE.Vector3(12,  7, 16), look: new THREE.Vector3(0, 0,  0) }, // 1 prep
  { pos: new THREE.Vector3( 8,  5, 10), look: new THREE.Vector3(0,-1,  0) }, // 2 excav
  { pos: new THREE.Vector3( 5,  6,  7), look: new THREE.Vector3(0,-1.5,0) }, // 3 formwork
  { pos: new THREE.Vector3( 3,  7,  5), look: new THREE.Vector3(0,-1.5,0) }, // 4 rebar
  { pos: new THREE.Vector3( 9,  4, 12), look: new THREE.Vector3(0,-1.5,0) }, // 5 concrete
  { pos: new THREE.Vector3( 8,  7, 11), look: new THREE.Vector3(0, 0,  0) }, // 6 inspection
  { pos: new THREE.Vector3( 4,  4,  6), look: new THREE.Vector3(0,-1,  0) }, // 7 curing
  { pos: new THREE.Vector3(10, 10, 13), look: new THREE.Vector3(0, 0,  0) }, // 8 final insp
  { pos: new THREE.Vector3( 8,  2, 11), look: new THREE.Vector3(0,-2,  0) }, // 9 pillar
  { pos: new THREE.Vector3( 7,  5,  9), look: new THREE.Vector3(0,-1,  0) }  // 10 backfill
];

let camTarget = null;
controls.onInteractionStart = () => { camTarget = null; };

function setCamPreset(n) {
  const p = CAM_PRESETS[Math.min(n, CAM_PRESETS.length - 1)];
  camTarget = { pos: p.pos.clone(), look: p.look.clone() };
}

/* Named view presets for the camera-control overlay buttons */
const VIEW_PRESETS = {
  iso:   { pos: new THREE.Vector3(10,  8, 10),  look: new THREE.Vector3(0, 0, 0) },
  top:   { pos: new THREE.Vector3(0,  20, 0.1), look: new THREE.Vector3(0, 0, 0) },
  front: { pos: new THREE.Vector3(0,   3, 15),  look: new THREE.Vector3(0, 0, 0) },
  side:  { pos: new THREE.Vector3(15,  3,  0),  look: new THREE.Vector3(0, 0, 0) }
};

window.setCameraView = function(name) {
  const p = VIEW_PRESETS[name];
  if (p) camTarget = { pos: p.pos.clone(), look: p.look.clone() };
};

window.resetCamera = function() {
  setCamPreset(STATE.currentStep);
  controls.target.set(0, 0, 0);
};

/* ══════════════════════════════════════════════════════════════
   PERSISTENT SCENE OBJECTS
══════════════════════════════════════════════════════════════ */

// Flat ground (steps 0-1), replaced with hole version for step 2+
let groundGroup = new THREE.Group();
scene.add(groundGroup);

function buildFlatGround() {
  while (groundGroup.children.length) groundGroup.remove(groundGroup.children[0]);
  const geo = new THREE.PlaneGeometry(30, 30);
  const mesh = new THREE.Mesh(geo, MAT.grass);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  groundGroup.add(mesh);
}

function buildGroundWithHole() {
  while (groundGroup.children.length) groundGroup.remove(groundGroup.children[0]);

  const grassMat = MAT.grass;
  const dirtMat  = MAT.dirt;

  // 4 grass pieces around a 5×5 pit hole (pit spans ±2.5 in X and Z)
  // North: z ∈ [-15, -2.5] → width 30, depth 12.5, centre z = -8.75
  // South: z ∈ [ 2.5, 15]  → width 30, depth 12.5, centre z =  8.75
  // West:  x ∈ [-15, -2.5], z ∈ [-2.5, 2.5] → width 12.5, depth 5, centre x = -8.75
  // East:  x ∈ [ 2.5, 15],  z ∈ [-2.5, 2.5] → width 12.5, depth 5, centre x =  8.75
  const pieces = [
    { w: 30,   d: 12.5, x:     0, z: -8.75 },
    { w: 30,   d: 12.5, x:     0, z:  8.75 },
    { w: 12.5, d: 5,    x: -8.75, z:  0    },
    { w: 12.5, d: 5,    x:  8.75, z:  0    }
  ];
  pieces.forEach(p => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), grassMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, 0, p.z);
    m.receiveShadow = true;
    groundGroup.add(m);
  });

  // Pit walls — 5×5 opening, 5 units deep
  const half = 2.5;
  const wallThick = 0.2;
  const wallDefs = [
    { w: 5,         h: 5, d: wallThick, x:  0,                      y: -2.5, z: -(half + wallThick / 2) }, // N
    { w: 5,         h: 5, d: wallThick, x:  0,                      y: -2.5, z:  (half + wallThick / 2) }, // S
    { w: wallThick, h: 5, d: 5,         x: -(half + wallThick / 2), y: -2.5, z:  0                      }, // W
    { w: wallThick, h: 5, d: 5,         x:  (half + wallThick / 2), y: -2.5, z:  0                      }  // E
  ];
  wallDefs.forEach(w => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), dirtMat);
    m.position.set(w.x, w.y, w.z);
    m.receiveShadow = true; m.castShadow = true;
    groundGroup.add(m);
  });

  // Pit floor
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.12, 4.9), dirtMat);
  floorMesh.position.set(0, -5.06, 0);
  floorMesh.receiveShadow = true;
  groundGroup.add(floorMesh);
  OBJ.pitFloor = floorMesh;
}

// Trees
function buildTrees() {
  const positions = [
    [-12, 0, -12], [12, 0, -12], [-12, 0, 12], [12, 0, 12], [0, 0, -13], [-13, 0, 0]
  ];
  positions.forEach(([x, y, z]) => {
    const g = new THREE.Group();

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.4, 1, 8),
      new THREE.MeshLambertMaterial({ color: 0x5d3a1a })
    );
    trunk.position.y = 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 3, 8),
      new THREE.MeshLambertMaterial({ color: 0x2d6a0a })
    );
    leaves.position.y = 3;
    leaves.castShadow = true;
    g.add(leaves);

    g.position.set(x, y, z);
    scene.add(g);
    persistObjs.push(g);
  });
}

/* ══════════════════════════════════════════════════════════════
   RAYCASTING
══════════════════════════════════════════════════════════════ */

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function getClickable(hitObj) {
  return clickables3D.find(c => {
    if (c.mesh === hitObj) return true;
    let p = hitObj.parent;
    while (p) { if (p === c.mesh) return true; p = p.parent; }
    return false;
  });
}

renderer.domElement.addEventListener('click', evt => {
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x =  ((evt.clientX - rect.left) / rect.width)  * 2 - 1;
  mouse.y = -((evt.clientY - rect.top)  / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(clickables3D.map(c => c.mesh), true);
  if (hits.length > 0) {
    const found = getClickable(hits[0].object);
    if (found) found.onHit();
  }
});

// Hover cursor
renderer.domElement.addEventListener('pointermove', evt => {
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x =  ((evt.clientX - rect.left) / rect.width)  * 2 - 1;
  mouse.y = -((evt.clientY - rect.top)  / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(clickables3D.map(c => c.mesh), true);
  renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
});

/* ══════════════════════════════════════════════════════════════
   3D HTML LABELS
══════════════════════════════════════════════════════════════ */

const labelsContainer = document.getElementById('labels-3d');
let activeLabels = [];

function create3DLabel(mesh, text, cls) {
  const div = document.createElement('div');
  div.className = 'label-3d' + (cls ? ' ' + cls : '');
  div.textContent = text;
  labelsContainer.appendChild(div);
  activeLabels.push({ mesh, element: div });
  return div;
}

function clearActiveLabels() {
  activeLabels.forEach(l => l.element.remove());
  activeLabels = [];
}

function update3DLabels() {
  const canvas = renderer.domElement;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const _v = new THREE.Vector3();
  activeLabels.forEach(l => {
    l.mesh.getWorldPosition(_v);
    _v.project(camera);
    const x = (_v.x *  0.5 + 0.5) * w;
    const y = (_v.y * -0.5 + 0.5) * h;
    if (_v.z < 1) {
      l.element.style.left    = x + 'px';
      l.element.style.top     = (y - 34) + 'px';
      l.element.style.display = '';
    } else {
      l.element.style.display = 'none';
    }
  });
}

/* ══════════════════════════════════════════════════════════════
   3D POPUP
══════════════════════════════════════════════════════════════ */

let activePopupTimer = null;

function show3DPopup(mesh, html, duration) {
  const dock = document.getElementById('info-popup-dock');
  if (!dock) return;

  if (activePopupTimer) clearTimeout(activePopupTimer);
  dock.innerHTML = '';

  const popup = document.createElement('div');
  popup.className = 'info-popup-card';
  popup.innerHTML = html;
  dock.appendChild(popup);
  requestAnimationFrame(() => popup.classList.add('show'));

  activePopupTimer = setTimeout(() => {
    popup.classList.remove('show');
    setTimeout(() => { if (popup.parentNode) popup.remove(); }, 200);
    activePopupTimer = null;
  }, duration || 2200);
}

/* ══════════════════════════════════════════════════════════════
   GAME ENGINE
══════════════════════════════════════════════════════════════ */

function init() {
  onResize();           // set correct renderer dimensions before first render
  buildChecklist();
  buildFlatGround();
  buildTrees();

  // Persistent construction site grid
  const gridHelper = new THREE.GridHelper(24, 24, 0x444444, 0x2a2a2a);
  gridHelper.position.y = 0.02;
  scene.add(gridHelper);
  persistObjs.push(gridHelper);

  startStep(0);
  animate();
}

function buildChecklist() {
  const ol = DOM.checklist();
  ol.innerHTML = '';
  STEPS.forEach((s, i) => {
    const li = document.createElement('li');
    li.id = `cl-${i}`;
    li.textContent = s.title.replace(/^\d+\.\s*/, '');
    ol.appendChild(li);
  });
}

function startStep(n) {
  if (n >= STEPS.length) { showResult(); return; }
  STATE.currentStep = n;
  STATE.stepState = {};
  clearAllTimers();
  clearScene3D();

  // Switch ground
  if (n < 2) buildFlatGround();
  else       buildGroundWithHole();

  updateHUD();
  renderChecklist();
  renderTaskPanel(n);
  DOM.actionBar().innerHTML = '';
  setCamPreset(n);
  STEP_HANDLERS[n].enter();
}

function completeStep() {
  const n = STATE.currentStep;
  showFeedback('correct', `Step ${n + 1} complete.`);
  const li = $(`cl-${n}`);
  if (li) { li.classList.remove('step-active'); li.classList.add('step-done'); }
  clearAllTimers();
  if (STEP_HANDLERS[n].cleanup) STEP_HANDLERS[n].cleanup();
  setTimeout(() => startStep(n + 1), 600);
}

function penalize(msg) {
  STATE.score = Math.max(0, STATE.score - 15);
  STATE.penalties += 15;
  updateHUD();
  shakeScene();
  showFeedback('wrong', `⚠️ ${msg} (−15 pts)`);
}

function shakeScene() {
  const s = DOM.scene();
  s.classList.remove('shake');
  void s.offsetWidth;
  s.classList.add('shake');
}

function updateHUD() {
  DOM.scoreVal().textContent = STATE.score;
  DOM.stepCur().textContent  = STATE.currentStep + 1;
}

function renderChecklist() {
  STEPS.forEach((_, i) => {
    const li = $(`cl-${i}`);
    if (!li) return;
    li.className = '';
    if (i < STATE.currentStep)  li.classList.add('step-done');
    if (i === STATE.currentStep) li.classList.add('step-active');
  });
}

function renderTaskPanel(n) {
  const s = STEPS[n];
  const m = STEP_META[n];

  DOM.taskTitle().textContent = s.title;
  DOM.taskDesc().textContent  = s.desc;

  const ul = DOM.taskSubs();
  ul.innerHTML = '';
  s.subtasks.forEach(t => {
    const li = document.createElement('li');
    li.textContent = t;
    ul.appendChild(li);
  });

  DOM.taskWhy().textContent  = s.why     ? '💡 ' + s.why     : '';
  DOM.taskWarn().textContent = s.warning ? '⚠️ ' + s.warning : '';

  const metaEl = $('task-metadata');
  if (metaEl && m) {
    const toolChips = m.tools.map(t =>
      `<span class="meta-tool-chip">${t}</span>`
    ).join('');

    metaEl.innerHTML = `
      <div class="meta-section">
        <div class="meta-label">🎯 Purpose</div>
        <div class="meta-val">${m.purpose}</div>
      </div>
      <div class="meta-section">
        <div class="meta-label">🛠️ Materials / Tools</div>
        <div class="meta-tools">${toolChips}</div>
      </div>
      <div class="meta-section quality">
        <div class="meta-label">✅ Quality Check</div>
        <div class="meta-val">${m.qualityCheck}</div>
      </div>
      <div class="meta-section mistake">
        <div class="meta-label">⛔ Common Mistake</div>
        <div class="meta-val">${m.commonMistake}</div>
      </div>
      <div class="meta-section learning">
        <div class="meta-label">📚 Learning Objective</div>
        <div class="meta-val">${m.learningObjective}</div>
      </div>
    `;

    const detailsToggle = $('task-details-toggle');
    if (detailsToggle) {
      metaEl.classList.add('details-collapsed');
      detailsToggle.setAttribute('aria-expanded', 'false');
      detailsToggle.textContent = 'More lesson details ⌄';
      if (!detailsToggle.dataset.bound) {
        detailsToggle.dataset.bound = 'true';
        detailsToggle.addEventListener('click', () => {
          const collapsed = metaEl.classList.toggle('details-collapsed');
          detailsToggle.setAttribute('aria-expanded', String(!collapsed));
          detailsToggle.textContent = collapsed ? 'More lesson details ⌄' : 'Less lesson details ⌃';
        });
      }
    }
  }
}

function markSubtask(index) {
  const li = DOM.taskSubs().querySelectorAll('li')[index];
  if (li) li.classList.add('done');
}

/* ══════════════════════════════════════════════════════════════
   FEEDBACK / TIMERS / RESULT
══════════════════════════════════════════════════════════════ */

let feedbackTimer = null;

function showFeedback(type, msg) {
  const bar = DOM.feedbackBar();
  bar.className = type;
  bar.textContent = msg;
  bar.classList.remove('hidden');
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => bar.classList.add('hidden'), 2800);
}

function safeInterval(fn, ms) {
  const id = setInterval(fn, ms);
  STATE.intervals.push(id);
  return id;
}

function safeTimeout(fn, ms) {
  const id = setTimeout(fn, ms);
  STATE.timeouts.push(id);
  return id;
}

function clearAllTimers() {
  STATE.intervals.forEach(clearInterval);
  STATE.timeouts.forEach(clearTimeout);
  STATE.intervals = [];
  STATE.timeouts  = [];
}

function showResult() {
  DOM.resultScore().textContent = STATE.score;
  let grade = '';
  if (STATE.score >= 900)      grade = '⭐⭐⭐ Master Builder!';
  else if (STATE.score >= 700) grade = '⭐⭐ Skilled Engineer';
  else if (STATE.score >= 500) grade = '⭐ Apprentice Builder';
  else                          grade = 'Foundation Trainee — try again!';
  DOM.resultGrade().textContent = grade;
  DOM.resultOverlay().classList.remove('hidden');
}

/* ══════════════════════════════════════════════════════════════
   UTILITY
══════════════════════════════════════════════════════════════ */

function makeBtn(label, cls, onClick) {
  const b = document.createElement('button');
  b.className = 'btn ' + cls;
  b.innerHTML = label;
  b.addEventListener('click', onClick);
  return b;
}

function el(tag, cls, html) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (html !== undefined) d.innerHTML = html;
  return d;
}

/* ══════════════════════════════════════════════════════════════
   3D SCENE BUILDERS (shared helpers)
══════════════════════════════════════════════════════════════ */

function buildPitStructure() {
  // Reuses existing groundGroup hole. Just provides semantic label.
}

/* Soil pile that grows as excavation progresses (0–1) */
function buildSoilPile(progress) {
  if (OBJ.soilPile) {
    scene.remove(OBJ.soilPile);
    const si = stepObjects.indexOf(OBJ.soilPile);
    if (si > -1) stepObjects.splice(si, 1);
    OBJ.soilPile = null;
  }
  if (progress <= 0.05) return;

  const sg = new THREE.Group();
  const p = Math.min(progress, 1);

  // Main mound
  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(1.6 * p + 0.25, 9, 6),
    MAT.dirt.clone()
  );
  mound.scale.y = 0.45;
  mound.castShadow = true;
  sg.add(mound);

  // Smaller secondary mound
  const mound2 = new THREE.Mesh(
    new THREE.SphereGeometry((0.9 * p + 0.15), 7, 5),
    MAT.dirt.clone()
  );
  mound2.scale.y = 0.4;
  mound2.position.set(1.2 * p, 0, 0.4 * p);
  mound2.castShadow = true;
  sg.add(mound2);

  // Scattered rocks on pile
  for (let i = 0; i < 4; i++) {
    const rock = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.1 + Math.random() * 0.09, 0),
      new THREE.MeshLambertMaterial({ color: 0x78909c })
    );
    const angle = (i / 4) * Math.PI * 2;
    const r = 0.5 * p;
    rock.position.set(Math.cos(angle) * r, 0.3 * p, Math.sin(angle) * r);
    rock.rotation.set(Math.random(), Math.random(), Math.random());
    sg.add(rock);
  }

  sg.position.set(-4.2, 0, 0.5);
  addStep(sg);
  OBJ.soilPile = sg;
}

/* Depth ruler beside the pit */
function buildDepthRuler() {
  const rg = new THREE.Group();
  rg.position.set(3.4, 0, -2.8);

  // Vertical pole
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 5.5, 6),
    MAT.rulerWhite
  );
  pole.position.y = -2.75;
  rg.add(pole);

  // Tick marks at 0m, 0.5m … 5m
  for (let d = 0; d <= 5; d += 0.5) {
    const isMajor = d % 1 === 0;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(isMajor ? 0.36 : 0.22, 0.05, 0.05),
      d === 5 ? MAT.rulerRed : MAT.rulerWhite
    );
    tick.position.y = -d;
    rg.add(tick);
  }

  addStep(rg);
  OBJ.depthRuler = rg;
  return rg;
}

/* Concrete pour stream visual */
function buildPourStream() {
  const streamMat = new THREE.MeshLambertMaterial({
    color: 0xbdbdbd, transparent: true, opacity: 0.75
  });
  // Main stream cylinder
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.16, 2.8, 6),
    streamMat
  );
  stream.position.set(-4.0, -0.3, -2.2);
  stream.rotation.z = 0.28;
  stream.visible = false;
  addStep(stream);
  OBJ.pourStream = stream;
  return stream;
}

/* Plate compactor for backfill step */
function buildCompactor3D(x, z) {
  const cg = new THREE.Group();
  const RED = new THREE.MeshLambertMaterial({ color: 0xc62828 });
  const GRY = MAT.darkGray;

  // Engine block
  const eng = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.58, 0.65), RED);
  eng.position.y = 0.55;
  eng.castShadow = true;
  cg.add(eng);

  // Engine hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), GRY);
  hood.position.y = 0.88;
  cg.add(hood);

  // Base plate (vibrating plate)
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 1.1), GRY);
  plate.position.y = 0.06;
  plate.castShadow = true;
  cg.add(plate);

  // Handle bar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), GRY);
  bar.rotation.x = -Math.PI / 4;
  bar.position.set(0, 0.9, -0.6);
  cg.add(bar);
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), GRY);
  crossBar.rotation.z = Math.PI / 2;
  crossBar.position.set(0, 1.62, -1.0);
  cg.add(crossBar);

  cg.position.set(x, 0, z);
  addStep(cg);
  OBJ.compactor = cg;
  return cg;
}

// Formwork: full-height panels lining the 5-unit deep pit
function buildFormwork3D() {
  const panels = [
    { w: 5,    h: 5, d: 0.14, x:  0,     y: -2.5, z: -2.43 }, // N
    { w: 5,    h: 5, d: 0.14, x:  0,     y: -2.5, z:  2.43 }, // S
    { w: 0.14, h: 5, d: 4.72, x: -2.43,  y: -2.5, z:  0    }, // W
    { w: 0.14, h: 5, d: 4.72, x:  2.43,  y: -2.5, z:  0    }  // E
  ];
  panels.forEach(p => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), MAT.wood);
    m.position.set(p.x, p.y, p.z);
    m.castShadow = true; m.receiveShadow = true;
    addStep(m);
  });
}

function buildRebar3D() {
  createFootingRebarGrid();
}

/* Column rebar cage: 4 vertical bars + stirrups */
function createColumnRebarCage(baseY, height) {
  const corners = [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]];
  // Vertical bars
  corners.forEach(([x, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, height, 6), MAT.steel);
    m.position.set(x, baseY + height / 2, z);
    m.castShadow = true;
    addStep(m);
  });
  // Horizontal stirrups every 0.8 units
  const stirrupMat = MAT.steel;
  const stirrupY = [];
  for (let y = baseY + 0.3; y < baseY + height - 0.1; y += 0.8) stirrupY.push(y);
  stirrupY.forEach(y => {
    // 4 sides of the square stirrup
    [
      { len: 1.1, axis: 'x', x: 0,    z: -0.55 },
      { len: 1.1, axis: 'x', x: 0,    z:  0.55 },
      { len: 1.1, axis: 'z', x: -0.55, z: 0 },
      { len: 1.1, axis: 'z', x:  0.55, z: 0 }
    ].forEach(s => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, s.len, 5), stirrupMat);
      if (s.axis === 'x') m.rotation.z = Math.PI / 2;
      else                 m.rotation.x = Math.PI / 2;
      m.position.set(s.x, y, s.z);
      addStep(m);
    });
  });
}

/* Footing reinforcement — dense 11×11 rebar mat with concrete spacer chairs (matches real construction) */
function createFootingRebarGrid() {
  // 11 bars per direction at 0.4 unit spacing — tight square-cell grid like real shallow foundation
  const barPositions = [-2.0, -1.6, -1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6, 2.0];
  const barLen = 4.5;
  const yLow  = -4.90;   // lower mat
  const yHigh = -4.83;   // upper mat crossing on top

  // Concrete spacer chairs — small blocks that lift the lower mat off the pit floor
  // Placed at a 3×3 grid of positions across the mat
  const chairXZ = [-1.5, 0, 1.5];
  const chairMat = new THREE.MeshLambertMaterial({ color: 0x9e9e9e });
  chairXZ.forEach(cx => {
    chairXZ.forEach(cz => {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.13), chairMat);
      c.position.set(cx, -4.95, cz);
      addStep(c);
    });
  });

  // Lower mat: bars running along X axis (spaced in Z)
  barPositions.forEach(z => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, barLen, 8), MAT.steel);
    m.rotation.z = Math.PI / 2;
    m.position.set(0, yLow, z);
    m.castShadow = true;
    addStep(m);
  });

  // Upper mat: bars running along Z axis (spaced in X) — rotation.x = PI/2 so they lie flat
  barPositions.forEach(x => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, barLen, 8), MAT.steel);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, yHigh, 0);
    m.castShadow = true;
    addStep(m);
  });
}

// Foundation slab — original 4.8×0.35×4.8, default sits at pit floor (y = -4.85)
function buildConcreteSlab3D(yPos, alpha) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 4.8), MAT.concreteCured);
  m.position.set(0, yPos !== undefined ? yPos : -4.85, 0);
  m.castShadow = true; m.receiveShadow = true;
  if (alpha !== undefined) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = alpha; }
  addStep(m);
  return m;
}

function buildExcavator3D() {
  const g = new THREE.Group();

  // ── John Deere colour palette ─────────────────────────────
  const JDyellow  = new THREE.MeshStandardMaterial({ color: 0xf0d000, roughness: 0.55, metalness: 0.10 });
  const JDyellowD = new THREE.MeshStandardMaterial({ color: 0xc8ac00, roughness: 0.60, metalness: 0.12 });
  const JDblack   = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.55, metalness: 0.40 });
  const JDdkGray  = new THREE.MeshStandardMaterial({ color: 0x2e2e2e, roughness: 0.50, metalness: 0.55 });
  const chrome    = new THREE.MeshStandardMaterial({ color: 0xb8c4c8, roughness: 0.18, metalness: 0.90 });
  const glass     = new THREE.MeshStandardMaterial({ color: 0x9dd4e8, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.50 });
  const rubber    = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.94, metalness: 0.00 });
  const steelMid  = new THREE.MeshStandardMaterial({ color: 0x404040, roughness: 0.52, metalness: 0.62 });

  /* ── UNDERCARRIAGE ──────────────────────────────────────── */

  // Centre X-frame
  const xBeam = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.38, 3.80), JDblack);
  xBeam.position.y = 0.54;
  xBeam.castShadow = true;
  g.add(xBeam);
  [-1.15, 1.15].forEach(z => {
    const br = new THREE.Mesh(new THREE.BoxGeometry(3.10, 0.22, 0.46), JDblack);
    br.position.set(0, 0.54, z);
    g.add(br);
  });

  const makeTrack = zOff => {
    const tg = new THREE.Group();
    tg.position.z = zOff;

    // Main rubber belt
    const belt = new THREE.Mesh(new THREE.BoxGeometry(4.50, 0.30, 0.72), rubber);
    belt.position.y = 0.24;
    belt.castShadow = true;
    tg.add(belt);

    // Track shoes (segmented links on belt surface)
    for (let i = -7; i <= 7; i++) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.76), JDblack);
      shoe.position.set(i * 0.30, 0.40, 0);
      tg.add(shoe);
    }
    // Track grouser ridges on each shoe
    for (let i = -7; i <= 7; i++) {
      const gr = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 0.78), JDdkGray);
      gr.position.set(i * 0.30, 0.47, 0);
      tg.add(gr);
    }

    // Drive sprocket (rear) — large toothed wheel
    const sprR = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.66, 12), JDblack);
    sprR.rotation.x = Math.PI / 2;
    sprR.position.set(1.90, 0.36, 0);
    sprR.castShadow = true;
    tg.add(sprR);
    for (let t = 0; t < 10; t++) {
      const a = (t / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 0.62), JDdkGray);
      tooth.position.set(1.90 + Math.cos(a) * 0.43, 0.36 + Math.sin(a) * 0.43, 0);
      tooth.rotation.z = a;
      tg.add(tooth);
    }
    const sprHub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.70, 8), chrome);
    sprHub.rotation.x = Math.PI / 2;
    sprHub.position.set(1.90, 0.36, 0);
    tg.add(sprHub);

    // Front idler wheel
    const idler = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.62, 14), JDdkGray);
    idler.rotation.x = Math.PI / 2;
    idler.position.set(-1.90, 0.32, 0);
    idler.castShadow = true;
    tg.add(idler);
    const idlerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.66, 8), chrome);
    idlerHub.rotation.x = Math.PI / 2;
    idlerHub.position.set(-1.90, 0.32, 0);
    tg.add(idlerHub);

    // Bottom rollers (6 — more than before for realism)
    [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].forEach(x => {
      const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.160, 0.160, 0.56, 12), JDblack);
      rl.rotation.x = Math.PI / 2;
      rl.position.set(x, 0.160, 0);
      tg.add(rl);
    });

    // Top carrier rollers (2)
    [-0.55, 0.65].forEach(x => {
      const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.52, 10), JDdkGray);
      cr.rotation.x = Math.PI / 2;
      cr.position.set(x, 0.66, 0);
      tg.add(cr);
    });

    // Track guard plate
    const guard = new THREE.Mesh(new THREE.BoxGeometry(4.30, 0.10, 0.80), JDblack);
    guard.position.y = 0.78;
    tg.add(guard);
    // Front & rear guard lips
    [-2.15, 2.15].forEach(x => {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.80), JDblack);
      lip.position.set(x, 0.67, 0);
      tg.add(lip);
    });

    return tg;
  };
  g.add(makeTrack(-1.65));
  g.add(makeTrack( 1.65));

  /* ── UPPER STRUCTURE ────────────────────────────────────── */
  const upper = new THREE.Group();
  upper.position.y = 0.82;
  g.add(upper);

  // Slewing ring
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.16, 18), JDdkGray);
  ring.position.y = -0.08;
  upper.add(ring);

  // Main deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.80, 0.14, 2.30), JDyellowD);
  deck.position.set(-0.10, 0.07, 0);
  deck.castShadow = true;
  upper.add(deck);

  // Engine/body compartment — longer and taller (JD body is substantial)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.88, 1.80), JDyellow);
  body.position.set(-0.42, 0.58, 0);
  body.castShadow = true;
  upper.add(body);
  // Body top hood (slightly darker panel)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 1.74), JDyellowD);
  hood.position.set(-0.42, 1.09, 0);
  upper.add(hood);
  // Side louvers (engine cooling vents)
  for (let i = 0; i < 7; i++) {
    const lv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 1.40), JDblack);
    lv.position.set(-1.33, 0.22 + i * 0.11, 0);
    upper.add(lv);
  }
  // Rear grille bars
  for (let r = 0; r < 5; r++) {
    const gb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 1.70), JDblack);
    gb.position.set(-0.44, 0.26 + r * 0.13, 0.92);
    upper.add(gb);
  }

  // Exhaust stack with heat-shield
  const exStack = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.15, 10), JDdkGray);
  exStack.position.set(-1.0, 1.60, -0.62);
  upper.add(exStack);
  const exCap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.12, 10), JDdkGray);
  exCap.position.set(-1.0, 2.22, -0.62);
  upper.add(exCap);
  const exShield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.90, 0.22), JDblack);
  exShield.position.set(-1.0, 1.55, -0.62);
  upper.add(exShield);

  // Hydraulic tank (right side, yellow)
  const htank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.90, 0.68), JDyellow);
  htank.position.set(-0.90, 0.58, 0.95);
  upper.add(htank);
  const htCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 8), chrome);
  htCap.position.set(-0.90, 1.07, 0.95);
  upper.add(htCap);

  // Counterweight — large curved black block at rear (JD counterweights are very prominent)
  const cwt = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.78, 2.40), JDblack);
  cwt.position.set(-1.50, 0.46, 0);
  cwt.castShadow = true;
  upper.add(cwt);
  // Counterweight face (rounded front edge suggestion)
  const cwtFront = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 2.36), JDdkGray);
  cwtFront.position.set(-0.97, 0.44, 0);
  upper.add(cwtFront);
  // Yellow warning stripe on counterweight
  const cwtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 2.34), JDyellow);
  cwtStripe.position.set(-2.04, 0.72, 0);
  upper.add(cwtStripe);

  // Access steps
  [0.25, 0.55].forEach(y => {
    const stp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.30), chrome);
    stp.position.set(0.62, y + 0.14, 1.08);
    upper.add(stp);
  });
  // Grab handle
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 0.04), chrome);
  handle.position.set(0.80, 0.70, 1.08);
  upper.add(handle);

  /* ── CAB (JD style: large rectangular cab, black roof, big glass) ── */
  const cab = new THREE.Group();
  cab.position.set(0.45, 0.14, -0.28);
  upper.add(cab);

  // Cab lower body (yellow)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.50, 1.18), JDyellow);
  cabBody.position.y = 0.25;
  cab.add(cabBody);

  // ROPS pillars — 4 corner posts (black)
  [[-0.55, -0.55], [-0.55, 0.55], [0.55, -0.55], [0.55, 0.55]].forEach(([x, z]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.45, 0.10), JDblack);
    post.position.set(x, 0.93, z);
    post.castShadow = true;
    cab.add(post);
  });

  // Cab roof (black, flat with slight overhang)
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.12, 1.30), JDblack);
  cabRoof.position.y = 1.72;
  cabRoof.castShadow = true;
  cab.add(cabRoof);

  // Work lights on roof corners
  [[-0.30, -0.30], [-0.30, 0.30], [0.30, -0.30], [0.30, 0.30]].forEach(([x, z]) => {
    const lt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffffdd, emissive: 0xffff88, emissiveIntensity: 0.6, roughness: 0.1 }));
    lt.position.set(x, 1.78, z);
    cab.add(lt);
  });

  // Large front glass (full-height windshield)
  const fGlass = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.10, 1.04), glass);
  fGlass.position.set(0.57, 0.80, 0);
  cab.add(fGlass);
  // Front glass frame (black border)
  const fFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.16, 1.10), JDblack);
  fFrame.position.set(0.60, 0.80, 0);
  cab.add(fFrame);
  // (glass sits in front of frame visually)
  fGlass.position.x = 0.58;

  // Side glass panels
  const sGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.07), glass);
  sGlassL.position.set(0.02, 0.80, -0.60);
  cab.add(sGlassL);
  const sGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.07), glass);
  sGlassR.position.set(0.02, 0.80, 0.60);
  cab.add(sGlassR);

  // Rear glass (smaller)
  const rGlass = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.95), glass);
  rGlass.position.set(-0.58, 0.92, 0);
  cab.add(rGlass);

  // Wiper
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.78), JDdkGray);
  wiper.position.set(0.60, 0.55, -0.08);
  wiper.rotation.z = 0.25;
  cab.add(wiper);

  /* ── ARM ASSEMBLY ───────────────────────────────────────── */
  const armBase = new THREE.Group();
  armBase.position.set(1.00, 0.80, 0);
  upper.add(armBase);

  // Boom foot bracket (wider than before)
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.50, 1.00), JDblack);
  bracket.position.y = 0.25;
  armBase.add(bracket);

  // Boom pivot — steeper angle for active-digging look
  const boomPivot = new THREE.Group();
  boomPivot.position.y = 0.50;
  boomPivot.rotation.z = -0.55;   // boom angled up ~55°
  armBase.add(boomPivot);

  // Boom body — wider, two-section, proper yellow JD arm
  const boomSect1 = new THREE.Mesh(new THREE.BoxGeometry(0.40, 1.80, 0.34), JDyellow);
  boomSect1.position.y = 0.90;
  boomSect1.castShadow = true;
  boomPivot.add(boomSect1);
  const boomSect2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.60, 0.28), JDyellow);
  boomSect2.position.set(0, 2.55, 0);
  boomPivot.add(boomSect2);

  // Boom hydraulic cylinder (thick, prominent)
  const hcBh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.70, 10), steelMid);
  hcBh.position.set(0.28, 0.82, 0);
  hcBh.rotation.z = 0.20;
  boomPivot.add(hcBh);
  const hcBr = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.90, 8), chrome);
  hcBr.position.set(0.33, 1.62, 0);
  hcBr.rotation.z = 0.20;
  boomPivot.add(hcBr);

  // Stick pivot — angle forward/down for digging pose
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0.04, 3.50, 0);
  stickPivot.rotation.z = 0.55;   // stick angled forward
  boomPivot.add(stickPivot);

  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.10, 0.24), JDyellow);
  stick.position.y = 1.05;
  stick.castShadow = true;
  stickPivot.add(stick);

  // Stick cylinder
  const hcSh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.25, 10), steelMid);
  hcSh.position.set(0.22, 0.60, 0);
  hcSh.rotation.z = 0.14;
  stickPivot.add(hcSh);
  const hcSr = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.70, 8), chrome);
  hcSr.position.set(0.25, 1.18, 0);
  hcSr.rotation.z = 0.14;
  stickPivot.add(hcSr);

  // Bucket pivot — curled down for active-scooping pose
  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(0, 2.10, 0);
  bucketPivot.rotation.z = -0.60;   // bucket curled into digging position
  stickPivot.add(bucketPivot);

  // Bucket — wider, deeper, more realistic JD bucket shape
  // Side cheek plates (yellow)
  [-0.52, 0.52].forEach(z => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 0.09), JDyellow);
    side.position.set(-0.02, 0.06, z);
    side.castShadow = true;
    bucketPivot.add(side);
  });
  // Back plate (black/steel)
  const bkBack = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.70, 1.04), JDblack);
  bkBack.position.set(-0.52, 0.06, 0);
  bucketPivot.add(bkBack);
  // Bottom floor
  const bkFloor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 1.04), JDblack);
  bkFloor.rotation.z = 0.30;
  bkFloor.position.set(0.06, -0.22, 0);
  bucketPivot.add(bkFloor);
  // Second floor section (curved profile)
  const bkFloor2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 1.04), JDdkGray);
  bkFloor2.rotation.z = -0.25;
  bkFloor2.position.set(0.42, -0.28, 0);
  bucketPivot.add(bkFloor2);
  // Cutting edge (heavy steel lip)
  const cutEdge = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 1.06), steelMid);
  cutEdge.position.set(0.56, -0.26, 0);
  bucketPivot.add(cutEdge);
  // Bucket teeth (5 — wider spacing)
  for (let t = -2; t <= 2; t++) {
    const adp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.15), JDblack);
    adp.position.set(0.62, -0.24, t * 0.20);
    bucketPivot.add(adp);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 4), steelMid);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(0.82, -0.24, t * 0.20);
    bucketPivot.add(tip);
  }

  // Bucket cylinder
  const hcKh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.65, 8), steelMid);
  hcKh.position.set(0.22, 0.55, 0);
  hcKh.rotation.z = 0.55;
  bucketPivot.add(hcKh);
  const hcKr = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.35, 7), chrome);
  hcKr.position.set(0.34, 0.28, 0);
  hcKr.rotation.z = 0.55;
  bucketPivot.add(hcKr);

  g.position.set(-5.5, 0, -3.0);
  g.rotation.y = 0.35;

  addStep(g);
  OBJ.excavatorArm    = boomPivot;
  OBJ.excavatorStick  = stickPivot;
  OBJ.excavatorBucket = bucketPivot;
  OBJ.excavatorUpper  = upper;
  return g;
}

function buildConcreteTruck3D() {
  const g = new THREE.Group();

  // ── PBR materials ──────────────────────────────────────────
  const cabPaint  = new THREE.MeshStandardMaterial({ color: 0xe65100, roughness: 0.68, metalness: 0.06 });
  const drumPaint = new THREE.MeshStandardMaterial({ color: 0x78909c, roughness: 0.60, metalness: 0.18 });
  const chassisM  = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.55, metalness: 0.50 });
  const chrome    = new THREE.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 0.16, metalness: 0.90 });
  const rubber    = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.92, metalness: 0.00 });
  const glass2    = new THREE.MeshStandardMaterial({ color: 0x90caf9, roughness: 0.05, metalness: 0.10, transparent: true, opacity: 0.58 });
  const bladeMat  = new THREE.MeshStandardMaterial({ color: 0x546e7a, roughness: 0.55, metalness: 0.30 });
  const GRAY = chassisM;

  /* ── CHASSIS FRAME ──────────────────────────────────────── */
  // Longitudinal frame rails
  [-0.74, 0.74].forEach(z => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.24, 0.24), chassisM);
    rail.position.set(0.1, 0.68, z);
    rail.castShadow = true;
    g.add(rail);
  });
  // Cross members
  [-2.2, -0.5, 0.9, 2.4].forEach(x => {
    const cm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 1.48), chassisM);
    cm.position.set(x, 0.68, 0);
    g.add(cm);
  });
  const belly = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.12, 1.52), chassisM);
  belly.position.set(0.1, 0.60, 0);
  g.add(belly);

  /* ── WHEELS (steer + 2 drive axles with dual rears) ─────── */
  const makeAxleWheel = (x, z, isDual) => {
    const wg = new THREE.Group();
    wg.position.set(x, 0.5, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.32, 16), rubber);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.34, 12), chrome);
    rim.rotation.x = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 8), chrome);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 6), chrome);
      lug.rotation.x = Math.PI / 2;
      lug.position.set(Math.cos(a) * 0.21, 0, Math.sin(a) * 0.21);
      wg.add(lug);
    }
    if (isDual) {
      const zOff = z < 0 ? -0.33 : 0.33;
      const t2 = tire.clone(); t2.position.z = zOff; wg.add(t2);
      const r2 = rim.clone();  r2.position.z = zOff; wg.add(r2);
    }
    return wg;
  };
  // Steer axle
  const stAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.1, 8), chassisM);
  stAxle.rotation.x = Math.PI / 2;
  stAxle.position.set(-2.4, 0.52, 0);
  g.add(stAxle);
  g.add(makeAxleWheel(-2.4, -1.08, false));
  g.add(makeAxleWheel(-2.4,  1.08, false));
  // Drive axles
  [0.9, 1.85].forEach(x => {
    const dAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.4, 8), chassisM);
    dAxle.rotation.x = Math.PI / 2;
    dAxle.position.set(x, 0.52, 0);
    g.add(dAxle);
    g.add(makeAxleWheel(x, -1.22, true));
    g.add(makeAxleWheel(x,  1.22, true));
  });

  /* ── ENGINE HOOD (conventional truck) ───────────────────── */
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.75, 2.0), cabPaint);
  hood.position.set(-3.15, 1.28, 0);
  hood.castShadow = true;
  g.add(hood);
  // Hood top slope
  const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 2.0), cabPaint);
  hoodSlope.position.set(-2.23, 1.72, 0);
  hoodSlope.rotation.z = 0.18;
  g.add(hoodSlope);
  // Grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.65, 1.78), chassisM);
  grille.position.set(-4.05, 1.25, 0);
  g.add(grille);
  for (let r = 0; r < 5; r++) {
    const gbar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.75), chrome);
    gbar.position.set(-4.05, 1.02 + r * 0.12, 0);
    g.add(gbar);
  }
  // Chrome bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 2.1), chrome);
  bumper.position.set(-4.12, 0.82, 0);
  g.add(bumper);
  // Headlights
  [-0.78, 0.78].forEach(z => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xfffff0, emissive: 0xffff88, emissiveIntensity: 0.45, roughness: 0.1 }));
    hl.position.set(-4.1, 1.42, z);
    g.add(hl);
    // Turn indicator
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xff8800, emissive: 0xff4400, emissiveIntensity: 0.3 }));
    ind.position.set(-4.1, 1.18, z);
    g.add(ind);
  });

  /* ── CAB BOX ─────────────────────────────────────────────── */
  const cabBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.58, 2.0), cabPaint);
  cabBox.position.set(-2.05, 1.79, 0);
  cabBox.castShadow = true;
  g.add(cabBox);
  // Cab roof
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 2.06), chassisM);
  cabRoof.position.set(-2.05, 2.64, 0);
  g.add(cabRoof);
  // Windscreen (angled forward)
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 1.62), glass2);
  windscreen.position.set(-1.11, 2.0, 0);
  g.add(windscreen);
  // Side windows
  [-1.02, 1.02].forEach(z => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.055), glass2);
    sw.position.set(-2.05, 2.04, z);
    g.add(sw);
  });
  // Rear cab window
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 1.45), glass2);
  rearWin.position.set(-2.98, 2.04, 0);
  g.add(rearWin);
  // Door seam lines
  [-0.82, 0.82].forEach(z => {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.5, 0.035), chassisM);
    seam.position.set(-1.12, 1.82, z);
    g.add(seam);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.28), chrome);
    handle.position.set(-1.12, 1.68, z);
    g.add(handle);
  });
  // Side mirror
  const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), chassisM);
  mirrorArm.position.set(-1.14, 2.4, -1.12);
  g.add(mirrorArm);
  const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.28), chassisM);
  mirrorHead.position.set(-1.27, 2.4, -1.12);
  g.add(mirrorHead);
  // Cab air horns
  const hornPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 7), chrome);
  hornPipe.position.set(-1.8, 2.77, -0.55);
  g.add(hornPipe);
  const hornBell = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.14, 9), chrome);
  hornBell.position.set(-1.8, 3.03, -0.55);
  g.add(hornBell);
  // Exhaust stack
  const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.3, 10), chrome);
  exPipe.position.set(-1.78, 2.1, 0.8);
  g.add(exPipe);
  const exCap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.1, 10), chassisM);
  exCap.position.set(-1.78, 2.78, 0.8);
  g.add(exCap);
  // Warning beacon on roof
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff8800, emissiveIntensity: 0.55 }));
  beacon.position.set(-2.05, 2.8, 0);
  g.add(beacon);
  // Steps on cab
  [0.34, 0.65].forEach(y => {
    const stp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 0.28), chrome);
    stp.position.set(-1.12, y + 0.66, -0.92);
    g.add(stp);
  });

  /* ── WATER TANK ──────────────────────────────────────────── */
  const wTankBody = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.55, 14), chassisM);
  wTankBody.rotation.z = Math.PI / 2;
  wTankBody.position.set(-0.85, 1.3, 0);
  wTankBody.castShadow = true;
  g.add(wTankBody);
  const wTankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 8), chrome);
  wTankCap.position.set(-0.85, 1.7, 0);
  g.add(wTankCap);

  /* ── MIXER DRUM ─────────────────────────────────────────── */
  const DRUM = new THREE.Group();
  DRUM.position.set(0.85, 2.0, 0);
  DRUM.rotation.z = -0.20;   // tilted: front high, rear low
  g.add(DRUM);

  // Main drum body (tapered cylinder)
  const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.60, 3.6, 20), drumPaint);
  drumBody.castShadow = true;
  DRUM.add(drumBody);

  // Front discharge cone + ring
  const fCone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.92, 0.65, 18), drumPaint);
  fCone.position.y = 2.12;
  DRUM.add(fCone);
  const disRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.065, 8, 18), chrome);
  disRing.position.y = 2.46;
  disRing.rotation.x = Math.PI / 2;
  DRUM.add(disRing);

  // Rear end cap
  const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.22, 16), drumPaint);
  rearCap.position.y = -1.91;
  DRUM.add(rearCap);

  // Drum support rolling rings (2 bands)
  [0.6, -0.8].forEach(y => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.075, 8, 22), chassisM);
    band.position.y = y;
    band.rotation.x = Math.PI / 2;
    DRUM.add(band);
  });

  // Helical mixing blades (3 starts, continuous helix)
  for (let blade = 0; blade < 3; blade++) {
    const phaseOffset = (blade / 3) * Math.PI * 2;
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const y = -1.7 + t * 3.4;
      const r = 0.61 + (1 - t) * 0.29;   // taper
      const angle = phaseOffset + t * Math.PI * 3.5;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.09), bladeMat);
      fin.position.set(Math.cos(angle) * (r + 0.04), y, Math.sin(angle) * (r + 0.04));
      fin.lookAt(new THREE.Vector3(0, y, 0));
      DRUM.add(fin);
    }
  }

  // Drum longitudinal stiffener ribs
  for (let r = 0; r < 5; r++) {
    const a = (r / 5) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.4, 0.07), chassisM);
    rib.position.set(Math.cos(a) * 0.94, 0, Math.sin(a) * 0.94);
    DRUM.add(rib);
  }

  OBJ.truckDrum = DRUM;

  /* ── DISCHARGE CHUTE SYSTEM ─────────────────────────────── */
  const CHUTE = new THREE.Group();
  CHUTE.position.set(2.85, 1.2, 0);
  g.add(CHUTE);

  // Pivot bracket
  const pivBrk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.14), chassisM);
  pivBrk.position.y = 0.28;
  CHUTE.add(pivBrk);

  // Upper chute segment
  const uChute = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 2.1), chassisM);
  uChute.rotation.x = 0.52;
  uChute.position.set(0, 0.12, 0.7);
  CHUTE.add(uChute);
  [-0.15, 0.15].forEach(x => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 2.1), chassisM);
    w.rotation.x = 0.52;
    w.position.set(x, 0.12, 0.7);
    CHUTE.add(w);
  });

  // Lower chute segment (folded further down)
  const lChute = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 1.3), chassisM);
  lChute.rotation.x = 0.95;
  lChute.position.set(0, -0.42, 1.68);
  CHUTE.add(lChute);

  // Chute handle (operator grabs this)
  const cHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 7), chrome);
  cHandle.rotation.z = Math.PI / 2;
  cHandle.position.set(0, 0.36, 0.3);
  CHUTE.add(cHandle);

  OBJ.truckChuteGroup = CHUTE;

  /* ── DRUM SUPPORT A-FRAME STRUTS ────────────────────────── */
  [[-1.1, 1.08], [-1.1, -1.08], [1.5, 1.08], [1.5, -1.08]].forEach(([x, z]) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 1.45, 8), chassisM);
    strut.position.set(x, 1.32, z);
    strut.lookAt(new THREE.Vector3(x * 0.2, 2.6, 0));
    g.add(strut);
  });

  // Top cross beam connecting A-frames
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.22), chassisM);
  topBeam.position.set(0.2, 2.55, 0);
  g.add(topBeam);

  g.position.set(-6.2, 0, -4.8);
  g.rotation.y = 0.42;
  addStep(g);
  return g;
}

function buildInspector3D(x, z) {
  const g = new THREE.Group();

  const vestMat = new THREE.MeshLambertMaterial({ color: 0xf5a623 }); // hi-vis vest
  const vestSt  = new THREE.MeshLambertMaterial({ color: 0xe65100 }); // safety stripes
  const helmMat = new THREE.MeshLambertMaterial({ color: 0xffeb3b }); // yellow hard hat
  const pantMat = new THREE.MeshLambertMaterial({ color: 0x2c3e50 }); // dark pants
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a }); // boots
  const clipMat = new THREE.MeshLambertMaterial({ color: 0x9e9e9e }); // clipboard

  // Legs
  [-0.15, 0.15].forEach(xOff => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.22), pantMat);
    leg.position.set(xOff, 0.29, 0);
    leg.castShadow = true;
    g.add(leg);
    // Boot
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.3), bootMat);
    boot.position.set(xOff, 0.06, 0.05);
    g.add(boot);
  });

  // Torso (hi-vis vest)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.38), vestMat);
  torso.position.y = 0.94;
  torso.castShadow = true;
  g.add(torso);

  // Hi-vis stripe on vest
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.1), vestSt);
  stripe.position.set(0, 0.88, 0.2);
  g.add(stripe);

  // Arms
  [-0.4, 0.4].forEach((xOff, side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), vestMat);
    arm.position.set(xOff, 0.84, 0);
    arm.castShadow = true;
    g.add(arm);
    // Hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), MAT.skin);
    hand.position.set(xOff, 0.56, 0);
    g.add(hand);
  });

  // Clipboard in right hand
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.24), clipMat);
  board.position.set(0.42, 0.72, 0.12);
  board.rotation.x = 0.3;
  g.add(board);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.2),
    new THREE.MeshLambertMaterial({ color: 0xfafafa }));
  paper.position.set(0.44, 0.72, 0.12);
  paper.rotation.x = 0.3;
  g.add(paper);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 6), MAT.skin);
  neck.position.y = 1.35;
  g.add(neck);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), MAT.skin);
  head.position.y = 1.62;
  head.castShadow = true;
  g.add(head);

  // Hard hat — dome + brim
  const hatDome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), helmMat);
  hatDome.position.y = 1.78;
  g.add(hatDome);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.06, 10), helmMat);
  hatBrim.position.y = 1.76;
  g.add(hatBrim);

  g.position.set(x, 0, z);
  g.rotation.y = -Math.PI * 0.25; // face toward pit
  addStep(g);
  OBJ.inspector = g;
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ANIMATION LOOP
══════════════════════════════════════════════════════════════ */

// Particle pool for concrete pour
const particlePool = [];

function spawnParticles(originVec, mat, count) {
  const geo = new THREE.SphereGeometry(0.06, 4, 4);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(originVec);
    m.userData.vel = new THREE.Vector3(
      (Math.random() - 0.5) * 0.2,
      -0.1 - Math.random() * 0.2,
      (Math.random() - 0.5) * 0.2
    );
    m.userData.life = 1.0;
    scene.add(m);
    stepObjects.push(m);
    particlePool.push(m);
  }
}

function updateParticles(dt) {
  for (let i = particlePool.length - 1; i >= 0; i--) {
    const p = particlePool[i];
    p.userData.life -= dt * 1.5;
    if (p.userData.life <= 0) {
      scene.remove(p);
      particlePool.splice(i, 1);
      const si = stepObjects.indexOf(p);
      if (si > -1) stepObjects.splice(si, 1);
    } else {
      p.position.addScaledVector(p.userData.vel, dt * 60 * dt);
      if (p.material.transparent) p.material.opacity = p.userData.life;
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt      = clock.getDelta();
  const elapsed = clock.getElapsedTime();

  // Camera lerp
  if (camTarget) {
    camera.position.lerp(camTarget.pos, 0.03);
    controls.target.lerp(camTarget.look, 0.03);
    if (camera.position.distanceTo(camTarget.pos) < 0.015 &&
        controls.target.distanceTo(camTarget.look) < 0.015) {
      camera.position.copy(camTarget.pos);
      controls.target.copy(camTarget.look);
      camTarget = null;
    }
  }

  // Pulse clickable markers
  clickables3D.forEach(c => {
    if (c.pulse && c.mesh) {
      const s = 1 + 0.18 * Math.sin(elapsed * 3 + (c.phase || 0));
      c.mesh.scale.setScalar(s);
    }
  });

  // Excavator arm dig animation
  if (OBJ.excavatorArm && STATE.currentStep === 2) {
    if (STATE.stepState.digging) {
      OBJ.excavatorArm.rotation.z   = -0.62 + 0.38 * Math.sin(elapsed * 3.2);
      if (OBJ.excavatorStick)  OBJ.excavatorStick.rotation.z  = 0.48 + 0.22 * Math.sin(elapsed * 3.2 + 0.5);
      if (OBJ.excavatorBucket) OBJ.excavatorBucket.rotation.z = -0.42 - 0.3 * Math.sin(elapsed * 3.2 + 1.1);
    }
    if (OBJ.excavatorUpper) OBJ.excavatorUpper.rotation.y = 0.18 * Math.sin(elapsed * 0.45);
  }

  // Truck drum rotation (around its tilted axis)
  if (OBJ.truckDrum) {
    OBJ.truckDrum.rotation.y += 0.018;
  }

  // Inspector bob
  if (OBJ.inspector) {
    OBJ.inspector.position.y = 0 + 0.05 * Math.sin(elapsed * 1.5);
  }

  // Particle update
  updateParticles(dt);

  update3DLabels();
  controls.update();
  renderer.render(scene, camera);
}

/* ══════════════════════════════════════════════════════════════
   STEP HANDLERS
══════════════════════════════════════════════════════════════ */

const STEP_HANDLERS = [

  /* ─────────────────── 0: Soil Assessment ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.tested = 0;
      ss.total  = 5;

      const markerPositions = [
        new THREE.Vector3(-5,  0.01, -4),
        new THREE.Vector3( 3,  0.01, -6),
        new THREE.Vector3(-2,  0.01,  5),
        new THREE.Vector3( 6,  0.01,  3),
        new THREE.Vector3( 0,  0.01,  7)
      ];

      const markerGeo   = new THREE.BoxGeometry(1.0, 0.06, 1.0);
      const markerEdges = new THREE.EdgesGeometry(markerGeo);
      const markers = [];

      markerPositions.forEach((pos, i) => {
        const g = new THREE.Group();

        const plate = new THREE.Mesh(markerGeo, MAT.markerOrange.clone());
        plate.position.y = 0.03;
        plate.castShadow = true;
        plate.receiveShadow = true;
        g.add(plate);

        const outline = new THREE.LineSegments(
          markerEdges,
          new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })
        );
        outline.position.y = 0.03;
        g.add(outline);

        g.position.copy(pos);
        g.position.y = 0;
        addStep(g);

        create3DLabel(g, `${i + 1}`, '');
        markers.push({ g, plate });

        const entry = {
          mesh: g,
          pulse: true,
          phase: i * 1.2,
          onHit() { testPoint(i); }
        };
        clickables3D.push(entry);
      });

      // Reliable checklist buttons -- the primary way to run each soil
      // test. Clicking the pulsing 3D marker still works too, but nothing
      // requires precisely hitting a moving target.
      const ab = DOM.actionBar();
      ab.innerHTML = '<div class="step-instruction">Click each test point to sample the soil (1-5)</div>';

      const items = [];
      markerPositions.forEach((pos, i) => {
        const item = el('div', 'panel-item');
        item.innerHTML = `<div class="item-icon">🪨</div><div class="item-label">Test point ${i + 1}</div>`;
        item.addEventListener('click', () => testPoint(i));
        items.push(item);
        ab.appendChild(item);
      });

      function testPoint(i) {
        const { g, plate } = markers[i];
        if (g.userData.tested) return;
        g.userData.tested = true;
        plate.material = MAT.markerGreen.clone();
        const entry = clickables3D.find(c => c.mesh === g);
        if (entry) entry.pulse = false;
        g.scale.setScalar(1);

        const item = items[i];
        item.classList.add('placed');
        item.innerHTML += '<div style="color:var(--green-ok);font-size:.85rem;margin-top:2px;">✓ Tested</div>';

        ss.tested++;
        markSubtask(0);

        const data = SOIL_RESULTS[i];
        const html = `<strong>Point ${i + 1}</strong><span class="info-chip">${data.soil}</span>` +
          `<span class="info-chip">Bearing <b>${data.bearing}</b></span>` +
          `<span class="info-chip">Moisture <b>${data.moisture}</b></span>` +
          `<span style="opacity:.75;font-size:.7rem;">${data.note}</span>`;
        show3DPopup(g, html, 2500);

        showFeedback('info', `Soil sample ${i + 1}: ${data.soil}`);

        if (ss.tested === ss.total) {
          markSubtask(1);
          ab.innerHTML = '';
          ab.appendChild(
            makeBtn('📋 Submit Assessment Report', 'btn btn-primary', () => {
              markSubtask(2);
              completeStep();
            })
          );
          showFeedback('correct', 'All soil tests complete! Submit your report.');
        }
      }
    },
    cleanup() {}
  },

  /* ─────────────────── 1: Site Preparation ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.removed = 0;
      ss.total   = 6;
      ss.leveled = false;

      const debrisPositions = [
        new THREE.Vector3(-5, 0,  4),
        new THREE.Vector3( 6, 0, -5),
        new THREE.Vector3(-3, 0, -7),
        new THREE.Vector3( 5, 0,  6),
        new THREE.Vector3( 2, 0,  8),
        new THREE.Vector3(-7, 0,  2)
      ];

      // Give the grading action a visible before/after state instead of
      // sweeping over ground that already appears perfectly flat.
      const unevenMounds = [
        [-4.2, 0.13, -1.5, 1.8, 0.32, 1.5],
        [ 1.8, 0.10,  3.8, 2.2, 0.25, 1.4],
        [ 4.7, 0.12, -2.7, 1.5, 0.30, 1.9],
        [-1.0, 0.09,  6.2, 2.0, 0.22, 1.3]
      ].map(([x, y, z, sx, sy, sz]) => {
        const mound = new THREE.Mesh(
          new THREE.SphereGeometry(1, 16, 8),
          new THREE.MeshLambertMaterial({ color: 0x5f8f36 })
        );
        mound.position.set(x, y, z);
        mound.scale.set(sx, sy, sz);
        mound.receiveShadow = true;
        addStep(mound);
        return mound;
      });

      DEBRIS_ITEMS.forEach((item, i) => {
        const pos = debrisPositions[i];
        let mesh;

        if (item.type === 'rock') {
          const geo = new THREE.IcosahedronGeometry(0.4, 0);
          mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x78909c }));
          mesh.scale.set(1 + Math.random() * 0.4, 0.7 + Math.random() * 0.3, 1 + Math.random() * 0.4);
          mesh.position.copy(pos);
          mesh.position.y = 0.3;
        } else if (item.type === 'stump') {
          mesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.3, 0.35, 0.6, 8),
            new THREE.MeshLambertMaterial({ color: 0x5d3a1a })
          );
          mesh.position.copy(pos);
          mesh.position.y = 0.3;
        } else {
          // weed cluster
          const g = new THREE.Group();
          const weedMat = new THREE.MeshLambertMaterial({ color: 0x558b2f });
          for (let w = 0; w < 3; w++) {
            const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), weedMat);
            sphere.scale.set(1, 1.4, 1);
            sphere.position.set((Math.random() - 0.5) * 0.4, 0.25, (Math.random() - 0.5) * 0.4);
            g.add(sphere);
          }
          g.position.copy(pos);
          mesh = g;
        }

        mesh.castShadow = true;
        addStep(mesh);

        clickables3D.push({
          mesh,
          onHit() {
            const idx = clickables3D.findIndex(c => c.mesh === mesh);
            if (idx > -1) clickables3D.splice(idx, 1);
            ss.removed++;
            showFeedback('info', `Removed ${item.label}!`);

            // Animate scale to 0
            let t = 0;
            const iv = setInterval(() => {
              t += 0.08;
              const s = Math.max(0, 1 - t);
              mesh.scale.setScalar(s);
              mesh.position.y += 0.05;
              if (s <= 0) {
                clearInterval(iv);
                scene.remove(mesh);
                const si = stepObjects.indexOf(mesh);
                if (si > -1) stepObjects.splice(si, 1);
              }
            }, 16);

            if (ss.removed === ss.total) {
              markSubtask(0);
              safeTimeout(renderSiteActions, 300);
            }
          }
        });
      });

      function renderSiteActions() {
        const ab = DOM.actionBar();
        ab.innerHTML = '';
        const remaining = ss.total - ss.removed;
        ab.appendChild(el('div', 'step-instruction', remaining > 0
          ? `Clear the site before grading. ${remaining} debris item${remaining === 1 ? '' : 's'} remain.`
          : (ss.leveled ? 'Site is clear and graded. Request the readiness inspection.' : 'Site is clear. Grade the ground before inspection.')));
        ab.appendChild(makeBtn('🚜 Level Ground', 'btn btn-primary', doLevelGround));
        ab.appendChild(makeBtn('📋 Request Site Inspection', 'btn btn-secondary', inspectSite));
      }

      function doLevelGround() {
        if (ss.leveled) return;
        if (ss.removed < ss.total) {
          STATE.performance.sitePrepFailedInspections++;
          penalize(`Cannot level safely — remove all ${ss.total - ss.removed} remaining debris items first.`);
          return;
        }
        ss.leveled = true;
        markSubtask(1);

        // Animate a sweeping plane across the ground
        const sweepMat = new THREE.MeshLambertMaterial({
          color: 0x5a9e3a, transparent: true, opacity: 0.5
        });
        const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 30), sweepMat);
        sweep.position.set(-16, 0.03, 0);
        addStep(sweep);

        let x = -16;
        const iv = setInterval(() => {
          x += 0.5;
          sweep.position.x = x;
          const flatten = Math.min(1, (x + 16) / 32);
          unevenMounds.forEach(mound => {
            mound.scale.y = Math.max(0.015, mound.userData.startY * (1 - flatten));
            mound.position.y = 0.02 + 0.1 * (1 - flatten);
          });
          if (x > 16) {
            clearInterval(iv);
            scene.remove(sweep);
            showFeedback('correct', 'Ground leveled and graded!');
            safeTimeout(renderSiteActions, 300);
          }
        }, 16);
      }

      unevenMounds.forEach(mound => { mound.userData.startY = mound.scale.y; });

      function inspectSite() {
        if (ss.removed < ss.total || !ss.leveled) {
          STATE.performance.sitePrepFailedInspections++;
          const reason = ss.removed < ss.total
            ? `${ss.total - ss.removed} debris item(s) still create unsafe obstructions.`
            : 'The work area has not been graded level.';
          penalize(`Site inspection failed: ${reason}`);
          return;
        }
        showFeedback('correct', 'Site inspection passed: area is clear, stable, and level.');
        completeStep();
      }

      renderSiteActions();
    },
    cleanup() {}
  },

  /* ─────────────────── 2: Excavation ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.depth   = 0;
      ss.digging = false;
      ss.complete = false;

      buildExcavator3D();
      buildDepthRuler();

      // Excavation zone marker — yellow dashed frame on ground
      const frameMat = new THREE.MeshLambertMaterial({ color: 0xf5a623 });
      const thickness = 0.07;
      const size = 5.2;
      [
        [size, thickness, thickness,  0,      0.02,  size / 2],
        [size, thickness, thickness,  0,      0.02, -size / 2],
        [thickness, thickness, size,  size/2, 0.02,  0],
        [thickness, thickness, size, -size/2, 0.02,  0]
      ].forEach(([w, h, d, x, y, z]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
        m.position.set(x, y, z);
        addStep(m);
      });

      // Pit progress display
      const pitDepthMat = new THREE.MeshLambertMaterial({ color: 0x3a1f08 });
      const pitViz = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.05, 4.8), pitDepthMat);
      pitViz.position.set(0, -0.02, 0);
      addStep(pitViz);
      OBJ.excavPitViz = pitViz;

      // Action bar
      const actionBar = DOM.actionBar();
      actionBar.innerHTML = '';

      const depthWrap = el('div', 'fill-meter-wrap');
      depthWrap.appendChild(el('div', '', '<span style="color:#fff;font-size:.78rem;font-weight:700;">Excavation Depth</span>'));
      const track = el('div', 'fill-meter-track');
      const bar   = el('div', 'fill-meter-bar');
      bar.id = 'exc-depth-bar';
      track.appendChild(bar);
      const pctLbl = el('div', '', '0%');
      pctLbl.id = 'exc-depth-pct';
      pctLbl.style.color = '#fff';
      depthWrap.appendChild(track);
      depthWrap.appendChild(pctLbl);
      actionBar.appendChild(depthWrap);

      const digBtn = makeBtn('⛏️ DIG', 'btn btn-primary', null);
      digBtn.style.fontSize = '1.1rem';
      digBtn.style.padding  = '12px 24px';
      actionBar.appendChild(digBtn);
      actionBar.appendChild(el('span', '', '<span style="color:#aaa;font-size:.8rem;">Hold the DIG button to excavate</span>'));
      const confirmExcavationBtn = makeBtn('✅ Submit Depth for Inspection', 'btn btn-secondary', confirmExcavation);
      actionBar.appendChild(confirmExcavationBtn);

      function doDigTick() {
        if (ss.depth >= 100 || ss.complete) return;
        ss.depth = Math.min(100, ss.depth + 1.8);
        const d = $('exc-depth-bar');
        const p = $('exc-depth-pct');
        if (d) d.style.width = ss.depth + '%';
        if (p) p.textContent = Math.round(ss.depth) + '%';

        // Move pit floor down — 5-unit deep pit
        const depthFrac = ss.depth / 100;
        if (OBJ.pitFloor) {
          OBJ.pitFloor.position.y = -0.1 - depthFrac * 4.95;
        }
        if (OBJ.excavPitViz) {
          OBJ.excavPitViz.position.y = -0.02 - depthFrac * 4.95;
        }

        // Grow soil pile at milestone steps
        if (ss.depth % 15 < 1.9) buildSoilPile(depthFrac);

        if (ss.depth >= 50 && !ss.done50) {
          ss.done50 = true;
          markSubtask(0);
        }
        if (ss.depth >= 100) stopDig();
      }

      function startDig() {
        if (ss.depth >= 100) return;
        ss.digging = true;
        digBtn.style.background = '#d4880a';
        ss.digIv = setInterval(doDigTick, 60);
      }
      function stopDig() {
        ss.digging = false;
        if (ss.digIv) { clearInterval(ss.digIv); ss.digIv = null; }
        digBtn.style.background = '';
        if (ss.depth >= 100 && !ss.complete) {
          ss.complete = true;
          markSubtask(1);
          showFeedback('correct', 'Excavation complete! 100% depth reached.');
          confirmExcavationBtn.textContent = '✅ Confirm Excavation';
          confirmExcavationBtn.className = 'btn btn-green';
        }
      }

      function confirmExcavation() {
        STATE.performance.excavationDepth = Math.round(ss.depth);
        if (ss.depth < 100) {
          STATE.performance.excavationFailedInspections++;
          penalize(`Excavation inspection failed at ${Math.round(ss.depth)}% depth. Continue to the design elevation.`);
          return;
        }
        markSubtask(2);
        showFeedback('correct', 'Excavation depth verified against the design elevation.');
        completeStep();
      }

      digBtn.addEventListener('mousedown', startDig);
      digBtn.addEventListener('mouseup',   stopDig);
      digBtn.addEventListener('mouseleave', stopDig);
      digBtn.addEventListener('touchstart', e => { e.preventDefault(); startDig(); }, { passive: false });
      digBtn.addEventListener('touchend',   stopDig);
    },
    cleanup() {
      if (STATE.stepState.digIv) clearInterval(STATE.stepState.digIv);
    }
  },

  /* ─────────────────── 3: Formwork ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.placed = { north: false, south: false, east: false, west: false };
      ss.count  = 0;

      const panels3D = {
        north: { w: 5,    h: 5, d: 0.14, x:  0,    y: -2.5, z: -2.43, startY: 4 },
        south: { w: 5,    h: 5, d: 0.14, x:  0,    y: -2.5, z:  2.43, startY: 4 },
        west:  { w: 0.14, h: 5, d: 4.72, x: -2.43, y: -2.5, z:  0,    startY: 4 },
        east:  { w: 0.14, h: 5, d: 4.72, x:  2.43, y: -2.5, z:  0,    startY: 4 }
      };

      const panelMeshes = {};
      Object.entries(panels3D).forEach(([key, p]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), MAT.wood);
        m.position.set(p.x, p.startY, p.z);
        m.castShadow = true; m.receiveShadow = true;
        addStep(m);
        panelMeshes[key] = m;
      });

      const panelDefs = [
        { key: 'north', icon: '🪵', label: 'North Wall' },
        { key: 'south', icon: '🪵', label: 'South Wall' },
        { key: 'east',  icon: '🪵', label: 'East Wall'  },
        { key: 'west',  icon: '🪵', label: 'West Wall'  }
      ];

      const actionBar = DOM.actionBar();
      actionBar.innerHTML = '<span style="color:#e0c87a;font-size:.78rem;width:100%;text-align:center;display:block;margin-bottom:4px;">Click a panel to install it in the pit</span>';
      actionBar.appendChild(makeBtn('📐 Inspect Formwork', 'btn btn-secondary', inspectFormwork));

      function inspectFormwork() {
        if (ss.count < panelDefs.length) {
          STATE.performance.formworkFailedInspections++;
          penalize(`Formwork inspection failed: ${panelDefs.length - ss.count} panel(s) are missing.`);
          return;
        }
        showFeedback('correct', 'Formwork inspection passed: all four sides are closed and aligned.');
        completeStep();
      }

      panelDefs.forEach((p, idx) => {
        const item = el('div', 'panel-item');
        item.innerHTML = `<div class="item-icon">${p.icon}</div><div class="item-label">${p.label}</div>`;

        item.addEventListener('click', () => {
          if (ss.placed[p.key]) return;
          ss.placed[p.key] = true;
          ss.count++;
          item.classList.add('placed');
          item.innerHTML += '<div style="color:var(--green-ok);font-size:.85rem;margin-top:2px;">✓ Placed</div>';

          // Animate panel flying down into pit
          const mesh = panelMeshes[p.key];
          const target = panels3D[p.key];
          let t = 0;
          const startY = mesh.position.y;
          const iv = setInterval(() => {
            t = Math.min(1, t + 0.05);
            mesh.position.y = startY + (target.y - startY) * t;
            if (t >= 1) clearInterval(iv);
          }, 16);

          markSubtask(idx);
          showFeedback('correct', `${p.label} panel installed!`);

          if (ss.count === 4) {
            showFeedback('correct', 'All formwork installed. Request inspection before concrete work.');
          }
        });

        actionBar.appendChild(item);
      });
    },
    cleanup() {}
  },

  /* ─────────────────── 4: Reinforcement ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.lowerDone = false;
      ss.upperDone = false;

      buildFormwork3D();

      /*
       * Dense 11×11 rebar mat — tight 0.4-unit square cells with concrete spacer chairs.
       * Lower mat: 11 bars running along X (spaced in Z), land at y=-4.90
       * Upper mat: 11 bars running along Z (spaced in X), land at y=-4.83
       * Spacer chairs drop first, then lower mat cascades, then upper mat cascades.
       */
      const matPositions = [-2.0, -1.6, -1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6, 2.0];
      const barLen = 4.5;

      // Spacer chairs (9 blocks — placed before lower mat)
      const chairXZ = [-1.5, 0, 1.5];
      const chairMat = new THREE.MeshLambertMaterial({ color: 0x9e9e9e });
      const chairs = [];
      chairXZ.forEach(cx => {
        chairXZ.forEach(cz => {
          const c = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.13), chairMat);
          c.position.set(cx, 6, cz);
          addStep(c);
          chairs.push(c);
        });
      });

      // Lower mat meshes (bars along X, spaced in Z)
      const lowerBars = matPositions.map((z, i) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, barLen, 8), MAT.steel);
        m.rotation.z = Math.PI / 2;
        m.position.set(0, 6 + i * 0.25, z);
        m.castShadow = true;
        addStep(m);
        return m;
      });

      // Upper mat meshes (bars along Z, spaced in X) — rotation.x = PI/2 so they lie flat
      const upperBars = matPositions.map((x, i) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, barLen, 8), MAT.steel);
        m.rotation.x = Math.PI / 2;
        m.position.set(x, 6 + i * 0.25, 0);
        m.castShadow = true;
        addStep(m);
        return m;
      });

      function dropBars(bars, targetY, onDone) {
        bars.forEach((m, i) => {
          safeTimeout(() => {
            const startY = m.position.y;
            let t = 0;
            const iv = setInterval(() => {
              t = Math.min(1, t + 0.05);
              // ease-out: fast start, slow landing
              const ease = 1 - Math.pow(1 - t, 3);
              m.position.y = startY + (targetY - startY) * ease;
              if (t >= 1) {
                m.position.y = targetY;
                clearInterval(iv);
                if (i === bars.length - 1) onDone();
              }
            }, 16);
          }, i * 80);  // 80ms stagger per bar
        });
      }

      const actionBar = DOM.actionBar();
      actionBar.innerHTML = '<span style="color:#e0c87a;font-size:.78rem;width:100%;text-align:center;display:block;margin-bottom:4px;">Place lower mat first, then cross mat on top</span>';

      // Lower mat button
      const lowerItem = el('div', 'panel-item');
      lowerItem.innerHTML = `
        <div class="item-icon" style="font-family:monospace;font-size:1.1rem;color:#78909c;">═══</div>
        <div class="item-label">Lower Mat<br><span style="font-size:.68rem;color:#aaa;">8 longitudinal bars (base layer)</span></div>
      `;
      lowerItem.addEventListener('click', () => {
        if (ss.lowerDone) return;
        ss.lowerDone = true;
        lowerItem.classList.add('placed');
        lowerItem.innerHTML += '<div style="color:var(--green-ok);font-size:.8rem;margin-top:2px;">✓ Placed</div>';
        markSubtask(0);
        showFeedback('info', 'Placing spacer chairs, then lower mat…');
        // Drop chairs first, then cascade bars after a short delay
        dropBars(chairs, -4.95, () => {
          dropBars(lowerBars, -4.90, () => {
            showFeedback('correct', 'Lower mat in place! Now place the cross mat.');
            upperItem.style.opacity = '1';
            upperItem.style.pointerEvents = 'auto';
          });
        });
      });

      // The cross mat remains selectable so an out-of-sequence attempt becomes
      // a recoverable learning event instead of an impossible action.
      const upperItem = el('div', 'panel-item');
      upperItem.innerHTML = `
        <div class="item-icon" style="font-family:monospace;font-size:1.1rem;color:#78909c;">⊞⊞⊞</div>
        <div class="item-label">Cross Mat<br><span style="font-size:.68rem;color:#aaa;">8 cross bars (top layer)</span></div>
      `;
      upperItem.addEventListener('click', () => {
        if (ss.upperDone) return;
        if (!ss.lowerDone) {
          STATE.performance.reinforcementFailedInspections++;
          penalize('Incorrect sequence: spacer chairs and the lower mat must be installed before the cross mat.');
          return;
        }
        ss.upperDone = true;
        upperItem.classList.add('placed');
        upperItem.innerHTML += '<div style="color:var(--green-ok);font-size:.8rem;margin-top:2px;">✓ Placed</div>';
        markSubtask(1);
        showFeedback('info', 'Cross mat dropping into pit…');
        dropBars(upperBars, -4.83, () => {
          showFeedback('correct', '✅ Base rebar grid complete! Now place column rebar.');
          safeTimeout(phase_columnRebar, 600);
        });
      });

      function phase_columnRebar() {
        ss.colRebarPlaced = 0;
        const COL_H  = 6;
        const COL_CY = -1.2;
        const COL_BOT = COL_CY - COL_H / 2;  // -4.2
        const colXZ  = [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]];

        // Column rebar bars (hidden until clicked) — added directly to scene so they
        // persist across step changes (not via addStep which gets cleared each step).
        const colRebarMeshes = colXZ.map(([x, z]) => {
          const m = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, COL_H, 6),
            MAT.steel
          );
          m.position.set(x, COL_CY, z);
          m.visible = false;
          m.castShadow = true;
          scene.add(m);
          return m;
        });
        OBJ.columnRebarMeshes = colRebarMeshes;

        // Stirrups (shown after all 4 bars placed) — also persistent
        const stirrupGroup = new THREE.Group();
        stirrupGroup.visible = false;
        scene.add(stirrupGroup);
        OBJ.columnStirrupGroup = stirrupGroup;
        [-3.9, -3.1, -2.3, -1.5, -0.7, 0.1].forEach(y => {
          [
            { len: 1.1, axis: 'x', x:  0,     z: -0.55 },
            { len: 1.1, axis: 'x', x:  0,     z:  0.55 },
            { len: 1.1, axis: 'z', x: -0.55,  z:  0    },
            { len: 1.1, axis: 'z', x:  0.55,  z:  0    }
          ].forEach(s => {
            const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, s.len, 5), MAT.steel);
            if (s.axis === 'x') sm.rotation.z = Math.PI / 2;
            else                 sm.rotation.x = Math.PI / 2;
            sm.position.set(s.x, y, s.z);
            stirrupGroup.add(sm);
          });
        });

        // Click targets on footing level
        const targetGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 8);
        const targetMat = new THREE.MeshStandardMaterial({ color: 0xf39c12, emissive: 0xd4880a, emissiveIntensity: 0.5 });
        const colTargets = colXZ.map(([x, z]) => {
          const m = new THREE.Mesh(targetGeo, targetMat.clone());
          m.position.set(x, COL_BOT + 0.4, z);
          addStep(m);
          return m;
        });

        const actionBar = DOM.actionBar();
        actionBar.innerHTML = '<span style="color:#e0c87a;font-size:.82rem;width:100%;text-align:center;display:block;">Click 4 corner spots to insert column rebar</span>';
        actionBar.appendChild(makeBtn('🔍 Request Rebar Inspection', 'btn btn-secondary', inspectReinforcement));

        clickables3D.push(...colTargets.map((m, i) => ({
          mesh: m,
          pulse: true,
          phase: i * 0.9,
          onHit() {
            if (m.userData.done) return;
            m.userData.done = true;
            m.material.color.set(0x27ae60);
            m.material.emissive.set(0x1e8449);
            ss.colRebarPlaced++;

            // Grow rebar upward
            const rb = colRebarMeshes[i];
            rb.visible = true;
            rb.scale.y = 0.001;
            let t = 0;
            const iv = setInterval(() => {
              t = Math.min(1, t + 0.04);
              rb.scale.y = t;
              if (t >= 1) clearInterval(iv);
            }, 16);

            showFeedback('info', `Column rebar ${ss.colRebarPlaced}/4 inserted.`);
            if (ss.colRebarPlaced === 4) {
              stirrupGroup.visible = true;
              colTargets.forEach(tgt => scene.remove(tgt));
              clickables3D = clickables3D.filter(c => !colTargets.includes(c.mesh));
              markSubtask(2);
              showFeedback('correct', '✅ All column rebar placed. Request reinforcement inspection.');
              safeTimeout(() => {
                markSubtask(3);
                DOM.actionBar().innerHTML = '';
                DOM.actionBar().appendChild(el('div', 'step-instruction', 'Verify bar order, support, spacing, and the four column starters.'));
                DOM.actionBar().appendChild(makeBtn('🔍 Request Rebar Inspection', 'btn btn-green', inspectReinforcement));
              }, 800);
            }
          }
        })));
      }

      actionBar.appendChild(lowerItem);
      actionBar.appendChild(upperItem);
      actionBar.appendChild(makeBtn('🔍 Request Rebar Inspection', 'btn btn-secondary', inspectReinforcement));

      function inspectReinforcement() {
        const columnCount = ss.colRebarPlaced || 0;
        if (!ss.lowerDone || !ss.upperDone || columnCount < 4) {
          STATE.performance.reinforcementFailedInspections++;
          const missing = [];
          if (!ss.lowerDone) missing.push('lower mat');
          if (!ss.upperDone) missing.push('cross mat');
          if (columnCount < 4) missing.push(`${4 - columnCount} column starter bar(s)`);
          penalize(`Reinforcement inspection failed: missing ${missing.join(', ')}.`);
          return;
        }
        showFeedback('correct', 'Reinforcement inspection passed: supported mats and column starters are complete.');
        completeStep();
      }
    },
    cleanup() {}
  },

  /* ─────────────────── 5: Concrete Placement ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.fillPct  = 0;
      ss.pouring  = false;
      ss.complete = false;
      ss.pourIv   = null;

      buildFormwork3D();
      buildRebar3D();
      buildConcreteTruck3D();
      buildPourStream();

      // Concrete fill mesh (grows upward from pit floor)
      const fillMat = MAT.concrete.clone();
      const fillMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.01, 4.6), fillMat);
      fillMesh.position.set(0, -4.99, 0);
      addStep(fillMesh);
      OBJ.concreteFill = fillMesh;

      const actionBar = DOM.actionBar();
      actionBar.innerHTML = '';

      const meterWrap = el('div', 'fill-meter-wrap');
      meterWrap.appendChild(el('div', '', '<span style="color:#fff;">Concrete Fill Level</span>'));
      const track = el('div', 'fill-meter-track');
      const bar   = el('div', 'fill-meter-bar');
      bar.id = 'conc-meter-bar';
      const tZone = el('div', 'fill-target-zone');
      tZone.style.left = '88%'; tZone.style.width = '10%';
      track.appendChild(bar); track.appendChild(tZone);
      const pctLbl = el('div', '', '0%');
      pctLbl.id = 'conc-pct-label';
      pctLbl.style.color = '#fff';
      meterWrap.appendChild(track); meterWrap.appendChild(pctLbl);
      actionBar.appendChild(meterWrap);

      const pourBtn = makeBtn('🚛 POUR CONCRETE', 'btn btn-primary', null);
      pourBtn.id = 'pour-btn';
      actionBar.appendChild(pourBtn);
      actionBar.appendChild(el('span', '', '<span style="color:#aaa;font-size:.76rem;">Hold button • Target: 88–98%</span>'));

      function updateFillVisual() {
        const pct = ss.fillPct;
        const b = $('conc-meter-bar');
        const p = $('conc-pct-label');
        if (b) b.style.width = pct + '%';
        if (p) p.textContent = Math.round(pct) + '%';
        // Scale fill mesh height: max 0.35 at 100% (fills footing slab only, not the whole pit)
        if (OBJ.concreteFill) {
          const h = Math.max(0.01, 0.35 * pct / 100);
          OBJ.concreteFill.scale.y = h / 0.01;
          OBJ.concreteFill.position.y = -5 + h / 2;
        }
      }

      function startPour() {
        if (ss.complete || ss.fillPct >= 100) return;
        ss.pouring = true;
        pourBtn.style.background = '#d4880a';
        if (OBJ.pourStream) OBJ.pourStream.visible = true;
        ss.pourIv = setInterval(() => {
          ss.fillPct = Math.min(100, ss.fillPct + 1.5);
          updateFillVisual();
          if (Math.random() < 0.35) {
            spawnParticles(new THREE.Vector3(-3.8, 0.3, -2.0), MAT.concreteWet.clone(), 1);
          }
          if (ss.fillPct >= 100) stopPour();
        }, 80);
      }

      function stopPour() {
        ss.pouring = false;
        if (ss.pourIv) { clearInterval(ss.pourIv); ss.pourIv = null; }
        if (OBJ.pourStream) OBJ.pourStream.visible = false;
        pourBtn.style.background = '';
        if (ss.complete) return;
        const pct = ss.fillPct;
        if (pct < 88) {
          penalize('Underfill — pour more concrete!');
        } else if (pct > 98) {
          STATE.performance.concreteFill = Math.round(pct);
          STATE.performance.concreteOutcome = 'overfill';
          STATE.score = Math.max(0, STATE.score - 20);
          STATE.penalties += 20;
          updateHUD(); shakeScene();
          showFeedback('wrong', '⚠️ Overfill! (−20 pts)');
          ss.complete = true;
          pourBtn.disabled = true;
          safeTimeout(() => {
            DOM.actionBar().innerHTML = '';
            DOM.actionBar().appendChild(makeBtn('⬇️ Proceed (Overfill Noted)', 'btn btn-secondary', () => completeStep()));
          }, 1200);
        } else {
          STATE.performance.concreteFill = Math.round(pct);
          STATE.performance.concreteOutcome = 'target';
          ss.complete = true;
          pourBtn.disabled = true;
          markSubtask(0); markSubtask(1);
          showFeedback('correct', `🎉 Concrete placement accepted at ${Math.round(pct)}%.`);
          safeTimeout(() => {
            DOM.actionBar().innerHTML = '';
            DOM.actionBar().appendChild(makeBtn('✅ Confirm Pour', 'btn btn-green', () => completeStep()));
          }, 1000);
        }
      }

      pourBtn.addEventListener('mousedown', startPour);
      pourBtn.addEventListener('mouseup',   stopPour);
      pourBtn.addEventListener('mouseleave', stopPour);
      pourBtn.addEventListener('touchstart', e => { e.preventDefault(); startPour(); }, { passive: false });
      pourBtn.addEventListener('touchend',   stopPour);
    },
    cleanup() {
      if (STATE.stepState.pourIv) clearInterval(STATE.stepState.pourIv);
    }
  },

  /* ─────────────────── 6: Inspection ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.checked   = 0;
      ss.checkedSet = new Set();

      buildFormwork3D();
      buildRebar3D();
      buildConcreteSlab3D();   // footing at pit floor y=-4.85
      buildInspector3D(4.5, 4.5);

      /* ── Inspection definitions ─────────────────────────── */
      const perf = STATE.performance;
      const scored = (base, mistakes) => Math.max(60, base - mistakes * 10);
      const inspDefs = [
        {
          pos:   new THREE.Vector3(0, -4.2, 0),
          label: 'Pit Depth',
          icon:  '📏',
          score: scored(100, perf.excavationFailedInspections),
          note:  `${perf.excavationDepth}% design depth; ${perf.excavationFailedInspections} premature inspection attempt(s)`,
          camPos:  new THREE.Vector3(-6, 0.5, 6.5),
          camLook: new THREE.Vector3(0, -2.5, 0)
        },
        {
          pos:   new THREE.Vector3(2.0, -2.0, 2.0),
          label: 'Formwork Alignment',
          icon:  '📐',
          score: scored(100, perf.formworkFailedInspections),
          note:  `All four panels installed; ${perf.formworkFailedInspections} incomplete inspection attempt(s)`,
          camPos:  new THREE.Vector3(6, 1.5, 8),
          camLook: new THREE.Vector3(0, -2.5, 0)
        },
        {
          pos:   new THREE.Vector3(-1.2, -4.35, -1.2),
          label: 'Rebar Cover & Spacing',
          icon:  '⚙️',
          score: scored(100, perf.reinforcementFailedInspections),
          note:  `Supported two-mat system; ${perf.reinforcementFailedInspections} sequencing/inspection error(s)`,
          camPos:  new THREE.Vector3(1, 1, 8),
          camLook: new THREE.Vector3(0, -4.2, 0)
        },
        {
          pos:   new THREE.Vector3(0, -0.5, 0),
          label: 'Concrete Fill Level',
          icon:  '🔲',
          score: perf.concreteOutcome === 'target' ? 100 : 72,
          note:  `${perf.concreteFill}% fill; target range is 88–98%`,
          camPos:  new THREE.Vector3(6, 5, 9),
          camLook: new THREE.Vector3(0, -0.5, 0)
        }
      ];

      /* ── 3D markers (large OctahedronGeometry, easy to click) ── */
      const markerMeshes = [];
      const labelEls     = [];
      inspDefs.forEach((def, i) => {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xf39c12, emissive: 0xe07000, emissiveIntensity: 0.55,
          transparent: true, opacity: 0.88
        });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.46), mat);
        marker.position.copy(def.pos);
        marker.position.y += 0.55;  // float above reference point
        addStep(marker);
        markerMeshes.push(marker);

        const lbl = create3DLabel(marker, def.label, 'insp-label');
        labelEls.push(lbl);

        clickables3D.push({
          mesh:  marker,
          pulse: true,
          phase: i * 0.75,
          onHit() { runInspection(i); }
        });
      });

      /* ── HTML inspection cards in action bar ─────────────── */
      const ab = DOM.actionBar();
      ab.innerHTML = '';
      ab.appendChild(el('div', 'step-instruction',
        '🔍 Click an inspection point in the scene <strong>or</strong> press Inspect below'));

      const cardsWrap = el('div', '');
      cardsWrap.style.cssText = 'display:flex;flex-direction:column;gap:5px;width:100%;margin-top:4px;';

      const cardEls = inspDefs.map((def, i) => {
        const card = el('div', '');
        card.style.cssText = [
          'background:rgba(255,255,255,0.07)',
          'border:1px solid rgba(245,166,35,0.45)',
          'border-radius:6px',
          'padding:7px 10px',
          'cursor:pointer',
          'display:flex',
          'align-items:center',
          'gap:8px',
          'transition:background .15s'
        ].join(';');
        card.innerHTML = `
          <span style="font-size:1.1rem;flex-shrink:0">${def.icon}</span>
          <div style="flex:1;min-width:0">
            <div style="color:#f5a623;font-weight:700;font-size:.78rem">${def.label}</div>
            <div style="color:#888;font-size:.7rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${def.note}</div>
          </div>
          <button class="btn btn-secondary" style="padding:3px 10px;font-size:.73rem;white-space:nowrap;flex-shrink:0">Inspect</button>
        `;
        card.addEventListener('click', () => runInspection(i));
        card.addEventListener('mouseenter', () => { if (!ss.checkedSet.has(i)) card.style.background = 'rgba(245,166,35,0.12)'; });
        card.addEventListener('mouseleave', () => { if (!ss.checkedSet.has(i)) card.style.background = 'rgba(255,255,255,0.07)'; });
        cardsWrap.appendChild(card);
        return card;
      });
      ab.appendChild(cardsWrap);

      /* ── Shared inspection function ──────────────────────── */
      function runInspection(i) {
        if (ss.checkedSet.has(i)) return;
        ss.checkedSet.add(i);
        ss.checked++;

        const def = inspDefs[i];
        const passed = def.score >= 80;

        // Update 3D marker with the measured result.
        const marker = markerMeshes[i];
        marker.material.color.set(passed ? 0x27ae60 : 0xc0392b);
        marker.material.emissive.set(passed ? 0x1e8449 : 0x7b241c);
        marker.material.emissiveIntensity = 0.3;
        labelEls[i].classList.add(passed ? 'passed' : 'failed');

        // Update HTML card
        const card = cardEls[i];
        card.style.background  = passed ? 'rgba(39,174,96,0.12)' : 'rgba(192,57,43,0.14)';
        card.style.borderColor = passed ? 'rgba(39,174,96,0.5)' : 'rgba(231,76,60,0.65)';
        const btn = card.querySelector('button');
        if (btn) {
          btn.textContent = `${def.score}% ${passed ? 'PASS' : 'REVIEW'}`;
          btn.style.cssText += `;background:${passed ? '#27ae60' : '#c0392b'};color:#fff;cursor:default`;
          btn.disabled = true;
        }

        // Fly camera to inspect area
        camTarget = { pos: def.camPos.clone(), look: def.camLook.clone() };

        show3DPopup(marker,
          `<strong>${def.label}</strong><span class="info-chip">Score <b>${def.score}%</b></span><span style="opacity:.8;font-size:.7rem;">${def.note}</span>`,
          3000
        );
        showFeedback(passed ? 'correct' : 'wrong', `${def.label}: ${def.score}% — ${passed ? 'PASS' : 'corrective work required'}`);
        markSubtask(i < 4 ? i : 3);

        if (ss.checked === inspDefs.length) {
          markSubtask(3);
          safeTimeout(() => {
            ab.innerHTML = '';
            const failed = inspDefs.filter(item => item.score < 80);
            if (failed.length) {
              ab.appendChild(el('div', 'step-instruction', `${failed.length} checkpoint(s) require correction: ${failed.map(item => item.label).join(', ')}.`));
              ab.appendChild(makeBtn('🛠️ Complete Corrective Work', 'btn btn-danger', () => {
                STATE.performance.correctiveWorkCompleted = true;
                if (STATE.performance.concreteOutcome === 'overfill') STATE.performance.concreteOutcome = 'corrected';
                showFeedback('correct', 'Corrective work documented and completed. Inspection may now be signed off.');
                safeTimeout(completeStep, 700);
              }));
            } else {
              ab.appendChild(makeBtn('📝 Sign Off Inspection', 'btn btn-green', () => completeStep()));
              showFeedback('correct', 'All 4 measured checkpoints passed. Sign off to proceed.');
            }
          }, 700);
        }
      }
    },
    cleanup() {}
  },

  /* ─────────────────── 7: Curing ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.day          = 1;
      ss.totalDays    = 7;
      ss.strength     = 0;
      ss.wateredToday = false;
      ss.missedDays   = 0;
      ss.complete     = false;
      ss.transitioning = false;

      const timeOverlay = $('time-lapse-overlay');
      const timeIcon = $('time-lapse-icon');
      const timeLabel = $('time-lapse-label');
      if (timeOverlay) timeOverlay.classList.remove('hidden', 'night', 'transitioning');

      function setTimeVisual(phase, label) {
        const night = phase === 'night';
        if (timeOverlay) {
          timeOverlay.classList.toggle('night', night);
          timeOverlay.classList.toggle('transitioning', ss.transitioning);
        }
        if (timeIcon) timeIcon.textContent = night ? '🌙' : '☀️';
        if (timeLabel) timeLabel.textContent = label;
        scene.background.setHex(night ? 0x17264d : 0x87ceeb);
        scene.fog.color.setHex(night ? 0x17264d : 0x87ceeb);
        sunLight.intensity = night ? 0.25 : 2.0;
      }

      setTimeVisual('day', 'Curing Day 1 of 7');

      buildFormwork3D();
      buildRebar3D();

      // Concrete slab filling the pit (grows darker as it cures)
      const concMat = MAT.concrete.clone();
      const concMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.8, 4.6), concMat);
      concMesh.position.set(0, -2.6, 0);   // center of 4.8-unit tall fill starting at y=-5
      addStep(concMesh);
      OBJ.curingConcrete = concMesh;

      // Curing blanket draped over the pit opening at ground level
      const blanketTex = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#1565c0';
        ctx.fillRect(0, 0, s, s);
        for (let x = 0; x < s; x += 12) {
          ctx.fillStyle = 'rgba(100,160,220,0.5)';
          ctx.fillRect(x, 0, 6, s);
        }
      });
      blanketTex.repeat.set(1, 1);

      const blanketMat = new THREE.MeshLambertMaterial({ map: blanketTex, transparent: true, opacity: 0.8 });
      const blanket = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), blanketMat);
      blanket.rotation.x = -Math.PI / 2;
      blanket.position.set(0, 0.01, 0);
      addStep(blanket);
      OBJ.curingBlanket = blanket;

      function renderActionBar() {
        setTimeVisual('day', `Curing Day ${ss.day} of ${ss.totalDays}`);
        const ab = DOM.actionBar();
        ab.innerHTML = '';
        const dayCounter = el('div', 'day-counter', `Day ${ss.day} / ${ss.totalDays}`);
        dayCounter.id = 'day-counter';
        ab.appendChild(dayCounter);

        const strengthWrap = el('div', 'fill-meter-wrap');
        strengthWrap.appendChild(el('div', '', '<span style="color:#fff;font-size:.75rem;">Concrete Strength</span>'));
        const sTrack = el('div', 'fill-meter-track');
        const sBar   = el('div', 'fill-meter-bar');
        sBar.id = 'strength-bar';
        sBar.style.background = 'linear-gradient(to right,#1e8449,#27ae60,#58d68d)';
        sBar.style.width = ss.strength + '%';
        sTrack.appendChild(sBar);
        const sPct = el('div', '', Math.round(ss.strength) + '%');
        sPct.id = 'strength-pct';
        sPct.style.color = '#aef';
        strengthWrap.appendChild(sTrack);
        strengthWrap.appendChild(sPct);
        ab.appendChild(strengthWrap);

        const waterBtn = makeBtn('💧 Water Concrete', 'btn btn-primary', () => {
          if (ss.wateredToday) { showFeedback('info', 'Already watered today.'); return; }
          ss.wateredToday = true;
          waterBtn.disabled = true;
          showFeedback('correct', `Day ${ss.day} watered!`);
          updateStrength(true);
          // Water particle effect
          for (let i = 0; i < 20; i++) {
            spawnParticles(
              new THREE.Vector3((Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * 3),
              MAT.waterBlue.clone(), 1
            );
          }
        });
        waterBtn.id = 'water-btn';
        ab.appendChild(waterBtn);

        ab.appendChild(makeBtn(ss.day < ss.totalDays ? '⏭️ Advance to Next Day' : '✅ Complete Day 7', 'btn btn-secondary', advanceDay));
      }

      function updateStrength(watered) {
        const gain = watered ? (100 / ss.totalDays) : (100 / ss.totalDays / 2);
        ss.strength = Math.min(100, ss.strength + gain);
        const b = $('strength-bar'); const p = $('strength-pct');
        if (b) b.style.width = ss.strength + '%';
        if (p) p.textContent = Math.round(ss.strength) + '%';
        markSubtask(0);
        // Darken concrete
        if (OBJ.curingConcrete) {
          const darkness = 0.4 + (ss.strength / 100) * 0.3;
          OBJ.curingConcrete.material.color.setScalar(darkness);
        }
      }

      function advanceDay() {
        if (ss.transitioning) return;
        if (!ss.wateredToday) {
          ss.missedDays++;
          STATE.score = Math.max(0, STATE.score - 10);
          STATE.penalties += 10;
          updateHUD();
          showFeedback('wrong', `Missed watering Day ${ss.day}! (−10 pts)`);
          updateStrength(false);
        }
        ss.transitioning = true;
        setTimeVisual('night', `Night ${ss.day} — concrete continues gaining strength`);
        DOM.actionBar().querySelectorAll('button').forEach(btn => { btn.disabled = true; });
        safeTimeout(() => {
          ss.day++;
          ss.wateredToday = false;
          ss.transitioning = false;
          if (ss.day > ss.totalDays) { finishCuring(); return; }
          renderActionBar();
        }, 900);
      }

      function finishCuring() {
        ss.complete = true;
        STATE.performance.curingMissedDays = ss.missedDays;
        setTimeVisual('day', `Curing complete — ${Math.round(ss.strength)}% strength`);
        markSubtask(1); markSubtask(2);
        showFeedback('correct', `Curing complete! ${Math.round(ss.strength)}% strength.`);
        DOM.actionBar().innerHTML = '';
        DOM.actionBar().appendChild(makeBtn('✅ Curing Complete', 'btn btn-green', () => completeStep()));
      }

      renderActionBar();
    },
    cleanup() {
      const timeOverlay = $('time-lapse-overlay');
      if (timeOverlay) timeOverlay.classList.add('hidden');
      scene.background.setHex(0x87ceeb);
      scene.fog.color.setHex(0x87ceeb);
      sunLight.intensity = 2.0;
    }
  },

  /* ─────────────────── 8: Final Inspection ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.checked = 0;
      ss.scores  = [];

      const perf = STATE.performance;
      const clampQuality = value => Math.max(55, Math.min(100, Math.round(value)));
      const concreteBase = perf.concreteOutcome === 'target' ? 100 :
        (perf.concreteOutcome === 'corrected' ? 85 : 68);
      const checkScores = [
        clampQuality(100 - perf.excavationFailedInspections * 8),
        clampQuality(concreteBase - perf.curingMissedDays * 5),
        clampQuality(100 - perf.sitePrepFailedInspections * 8),
        clampQuality(100 - perf.formworkFailedInspections * 8),
        clampQuality(100 - perf.reinforcementFailedInspections * 8)
      ];
      const checkEvidence = [
        `Derived from excavation depth verification (${perf.excavationFailedInspections} failed attempt(s)).`,
        `Derived from ${perf.concreteFill}% placement and ${perf.curingMissedDays} missed curing day(s).`,
        `Derived from clearing and grading inspections (${perf.sitePrepFailedInspections} failed attempt(s)).`,
        `Derived from four-panel formwork inspection (${perf.formworkFailedInspections} failed attempt(s)).`,
        `Derived from rebar sequencing and support checks (${perf.reinforcementFailedInspections} error(s)).`
      ];

      buildConcreteSlab3D();   // footing visible at pit floor
      buildInspector3D(4, 3);

      const checkPositions = [
        new THREE.Vector3(-1.5, 0.2, -1.5),
        new THREE.Vector3( 1.5, 0.2,  1.5),
        new THREE.Vector3(-1.5, 0.2,  1.5),
        new THREE.Vector3( 1.5, 0.2, -1.5),
        new THREE.Vector3( 0,   0.2,  0)
      ];

      const diamondGeo = new THREE.OctahedronGeometry(0.28);

      checkPositions.forEach((pos, i) => {
        const mat = MAT.diamondBlue.clone();
        const m = new THREE.Mesh(diamondGeo, mat);
        m.position.copy(pos);
        m.castShadow = true;
        addStep(m);

        clickables3D.push({
          mesh: m,
          pulse: true,
          phase: i * 1.1,
          onHit() {
            if (m.userData.passed) return;
            m.userData.passed = true;
            m.material.color.set(0x4caf50);
            m.material.emissive.set(0x2e7d32);
            ss.checked++;

            const score = checkScores[i];
            ss.scores.push(score);
            const chk = FINAL_CHECKS[i];

            show3DPopup(m,
              `<strong>${chk.label}</strong><span style="color:#f5a623;font-weight:700;">${score}%</span><span style="font-size:.7rem;opacity:.8;">${checkEvidence[i]}</span>`,
              3000
            );
            markSubtask(i < 4 ? i : 4);
            showFeedback('correct', `${chk.label}: ${score}%`);

            if (ss.checked === FINAL_CHECKS.length) {
              const avg = Math.round(ss.scores.reduce((a, b) => a + b, 0) / ss.scores.length);
              safeTimeout(() => {
                DOM.actionBar().innerHTML = '';
                if (avg >= 80) {
                  DOM.actionBar().appendChild(
                    makeBtn(`🏗️ Proceed to Pillar (Avg: ${avg}%)`, 'btn btn-green', () => completeStep())
                  );
                  showFeedback('correct', `Average score: ${avg}% — excellent!`);
                } else {
                  showFeedback('wrong', `Average: ${avg}% — below threshold.`);
                  penalize('Quality below 80%.');
                  DOM.actionBar().appendChild(
                    makeBtn('🛠️ Complete Final Remediation', 'btn btn-danger', () => {
                      STATE.performance.correctiveWorkCompleted = true;
                      showFeedback('correct', 'Deficiencies remediated and documented. Proceeding to column construction.');
                      safeTimeout(completeStep, 700);
                    })
                  );
                }
              }, 600);
            }
          }
        });
      });

      DOM.actionBar().innerHTML = '<span style="color:#e0c87a;font-size:.85rem;">Click each glowing blue diamond checkpoint to verify</span>';
    },
    cleanup() {}
  },

  /* ─────────────────── 9: Pillar Construction ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.fwPlaced      = 0;
      ss.concPct       = 0;
      ss.concreteComplete = false;
      ss.fwStripped    = 0;
      ss.waterClicks   = 0;
      ss.phase         = 'formwork';

      /*
       * Ground level = y 0.  Pit is 5 units deep.
       * Column height = 6.  Center at y = -1.2  →  spans y = -4.2 to y = +1.8
       * Underground : 4.2 units  (70 %)
       * Above ground: 1.8 units  (30 %)
       */
      const COL_H   = 6;
      const COL_CY  = -1.2;          // centre y
      const COL_BOT = COL_CY - COL_H / 2;   // -4.2  (pour start)
      const COL_TOP = COL_CY + COL_H / 2;   //  1.8  (cap sits here)
      const COL_R   = 0.85;

      // Foundation slab visible at pit floor
      buildConcreteSlab3D();

      // Make ground, pit walls and grass 80% transparent so the underground
      // column construction is clearly visible through the surrounding geometry
      groundGroup.children.forEach(child => {
        child.traverse(obj => {
          if (!obj.isMesh) return;
          obj.material = obj.material.clone();
          obj.material.transparent = true;
          obj.material.opacity     = 0.2;
          obj.material.depthWrite  = false;
        });
      });

      // Column rebar cage — persistent objects placed during the Reinforcement step,
      // still in the scene. Reference them from OBJ to hide after formwork strip.
      const colRebarMeshes = OBJ.columnRebarMeshes || [];
      const stirrupGroup   = OBJ.columnStirrupGroup || null;

      // Column formwork (2 half-shells), full height, centered at COL_CY
      const fwHalves = [];
      [-1, 1].forEach(side => {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, COL_H, 1.6),
          MAT.wood
        );
        m.position.set(side * 0.85, COL_CY, 0);
        m.visible = false;
        m.castShadow = true;
        addStep(m);
        fwHalves.push(m);
      });

      // Column concrete mesh (grows upward from COL_BOT)
      const colMat = MAT.concrete.clone();
      const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(COL_R, COL_R, 0.01, 12), colMat);
      colMesh.position.set(0, COL_BOT, 0);
      colMesh.visible = false;
      addStep(colMesh);
      OBJ.columnConcrete = colMesh;

      // Final pillar mesh
      const pillarMat = new THREE.MeshLambertMaterial({ color: 0x616161, map: TEX.concrete });
      const pillarMesh = new THREE.Mesh(new THREE.CylinderGeometry(COL_R, COL_R, COL_H, 12), pillarMat);
      pillarMesh.position.set(0, COL_CY, 0);
      pillarMesh.visible = false;
      pillarMesh.castShadow = true;
      addStep(pillarMesh);

      // Pillar cap — sits at top of above-ground portion
      const capMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 0.2, 12),
        new THREE.MeshLambertMaterial({ color: 0x555555 })
      );
      capMesh.position.set(0, COL_TOP + 0.1, 0);
      capMesh.visible = false;
      capMesh.castShadow = true;
      addStep(capMesh);

      // Start directly at formwork phase (rebar already placed in Step 5)
      showFeedback('info', 'Column rebar is in place from the Reinforcement step. Install formwork now.');
      safeTimeout(phase_formwork, 600);

      function phase_formwork() {
        ss.phase = 'formwork';
        DOM.actionBar().innerHTML = '';
        DOM.actionBar().innerHTML = '<span style="color:#e0c87a;font-size:.82rem;">Click both formwork halves to clamp around the rebar</span>';

        const halves = [
          { label: 'Left Half', idx: 0 },
          { label: 'Right Half', idx: 1 }
        ];
        halves.forEach(h => {
          const item = el('div', 'panel-item');
          item.innerHTML = `<div class="item-icon">🪵</div><div class="item-label">${h.label}</div>`;
          item.addEventListener('click', () => {
            if (item.classList.contains('placed')) return;
            item.classList.add('placed');
            item.innerHTML += '<div style="color:var(--green-ok);font-size:.8rem;margin-top:2px;">✓</div>';
            ss.fwPlaced++;
            markSubtask(0);
            fwHalves[h.idx].visible = true;
            showFeedback('info', `${h.label} installed.`);
            if (ss.fwPlaced === 2) {
              showFeedback('correct', 'Formwork installed! Pour column concrete.');
              safeTimeout(phase_pour, 600);
            }
          });
          DOM.actionBar().appendChild(item);
        });
      }

      function phase_pour() {
        ss.phase = 'pour';
        DOM.actionBar().innerHTML = '';

        const mWrap = el('div', 'fill-meter-wrap');
        mWrap.appendChild(el('div', '', '<span style="color:#fff;">Column Fill Level</span>'));
        const mTr = el('div', 'fill-meter-track');
        const mBr = el('div', 'fill-meter-bar'); mBr.id = 'col-bar';
        const tz  = el('div', 'fill-target-zone'); tz.style.left = '88%'; tz.style.width = '10%';
        mTr.appendChild(mBr); mTr.appendChild(tz);
        const mPct = el('div', '', '0%'); mPct.id = 'col-pct'; mPct.style.color = '#fff';
        mWrap.appendChild(mTr); mWrap.appendChild(mPct);
        DOM.actionBar().appendChild(mWrap);

        colMesh.visible = true;

        const pourBtn = makeBtn('🚛 POUR COLUMN', 'btn btn-primary', null);
        DOM.actionBar().appendChild(pourBtn);
        DOM.actionBar().appendChild(el('span', '', '<span style="color:#aaa;font-size:.76rem;">Hold • Target 88–98%</span>'));

        let pourIv = null;

        function startPour() {
          if (ss.concreteComplete) return;
          pourBtn.style.background = '#d4880a';
          pourIv = setInterval(() => {
            ss.concPct = Math.min(100, ss.concPct + 1.5);
            const b = $('col-bar'); const p = $('col-pct');
            if (b) b.style.width = ss.concPct + '%';
            if (p) p.textContent = Math.round(ss.concPct) + '%';
            // Grow upward from COL_BOT
            const h = Math.max(0.01, COL_H * ss.concPct / 100);
            if (colMesh) {
              colMesh.scale.y = h / 0.01;
              colMesh.position.y = COL_BOT + h / 2;
            }
            if (ss.concPct >= 100) stopPour();
          }, 80);
          STATE.intervals.push(pourIv);
        }

        function stopPour() {
          if (pourIv) { clearInterval(pourIv); pourIv = null; }
          pourBtn.style.background = '';
          if (ss.concreteComplete) return;
          const pct = ss.concPct;
          if (pct < 88) {
            penalize('Column underfilled!');
          } else if (pct > 98) {
            STATE.score = Math.max(0, STATE.score - 20); STATE.penalties += 20; updateHUD(); shakeScene();
            showFeedback('wrong', '⚠️ Column overfilled! (−20 pts)');
            ss.concreteComplete = true;
            pourBtn.disabled = true;
            safeTimeout(phase_water, 1200);
          } else {
            ss.concreteComplete = true;
            pourBtn.disabled = true;
            markSubtask(1);
            showFeedback('correct', `Column poured at ${Math.round(pct)}%. Now water the concrete.`);
            safeTimeout(phase_water, 1000);
          }
        }

        pourBtn.addEventListener('mousedown', startPour);
        pourBtn.addEventListener('mouseup',   stopPour);
        pourBtn.addEventListener('mouseleave', stopPour);
        pourBtn.addEventListener('touchstart', e => { e.preventDefault(); startPour(); }, { passive: false });
        pourBtn.addEventListener('touchend',   stopPour);
      }

      function phase_water() {
        ss.phase = 'water';
        const WATER_DAYS = 3;
        ss.waterClicks = 0;

        function renderWaterUI() {
          const ab = DOM.actionBar();
          ab.innerHTML = '';

          const dayLbl = el('div', 'day-counter', `Curing Day ${ss.waterClicks + 1} / ${WATER_DAYS}`);
          ab.appendChild(dayLbl);

          const wrap = el('div', 'fill-meter-wrap');
          wrap.appendChild(el('div', '', '<span style="color:#fff;font-size:.75rem;">Column Concrete Strength</span>'));
          const tr = el('div', 'fill-meter-track');
          const br = el('div', 'fill-meter-bar');
          br.id = 'col-strength-bar';
          br.style.background = 'linear-gradient(to right,#1565c0,#42a5f5)';
          br.style.width = (ss.waterClicks / WATER_DAYS * 100) + '%';
          tr.appendChild(br);
          const pct = el('div', '', Math.round(ss.waterClicks / WATER_DAYS * 100) + '%');
          pct.id = 'col-strength-pct'; pct.style.color = '#aef';
          wrap.appendChild(tr); wrap.appendChild(pct);
          ab.appendChild(wrap);

          const waterBtn = makeBtn('💧 Water Column Concrete', 'btn btn-primary', () => {
            ss.waterClicks++;
            const b = $('col-strength-bar'); const p = $('col-strength-pct');
            if (b) b.style.width = (ss.waterClicks / WATER_DAYS * 100) + '%';
            if (p) p.textContent = Math.round(ss.waterClicks / WATER_DAYS * 100) + '%';
            // Water particle effect on column top
            for (let i = 0; i < 15; i++) {
              spawnParticles(
                new THREE.Vector3((Math.random() - 0.5) * 1.2, COL_TOP + 0.2, (Math.random() - 0.5) * 1.2),
                MAT.waterBlue.clone(), 1
              );
            }
            showFeedback('correct', `Column watered — Day ${ss.waterClicks}/${WATER_DAYS}.`);
            if (ss.waterClicks >= WATER_DAYS) {
              markSubtask(2);
              waterBtn.disabled = true;
              showFeedback('correct', '✅ Column concrete cured! Strip the formwork.');
              safeTimeout(phase_strip, 900);
            } else {
              renderWaterUI();
            }
          });
          ab.appendChild(waterBtn);
        }

        renderWaterUI();
      }

      function phase_strip() {
        ss.phase = 'strip';
        DOM.actionBar().innerHTML = '';
        DOM.actionBar().innerHTML = '<span style="color:#e0c87a;font-size:.82rem;">Click the formwork panels to strip them</span>';

        fwHalves.forEach((half, i) => {
          half.userData.stripped = false;
          clickables3D.push({
            mesh: half,
            pulse: true,
            phase: i * 1.5,
            onHit() {
              if (half.userData.stripped) return;
              half.userData.stripped = true;
              ss.fwStripped++;
              showFeedback('info', 'Formwork panel removed.');
              // Animate fade out
              let t = 1;
              const iv = setInterval(() => {
                t -= 0.05;
                half.material.transparent = true;
                half.material.opacity = Math.max(0, t);
                if (t <= 0) { half.visible = false; clearInterval(iv); }
              }, 16);

              if (ss.fwStripped === 2) {
                markSubtask(3);
                // Hide temp concrete mesh, show final pillar
                if (colMesh) colMesh.visible = false;
                colRebarMeshes.forEach(r => r.visible = false);
                pillarMesh.visible = true;
                capMesh.visible    = true;

                // Animate pillar scale from 0
                pillarMesh.scale.y = 0.001;
                capMesh.scale.y    = 0.001;
                let t2 = 0;
                const iv2 = setInterval(() => {
                  t2 = Math.min(1, t2 + 0.04);
                  pillarMesh.scale.y = t2;
                  capMesh.scale.y    = t2;
                  if (t2 >= 1) clearInterval(iv2);
                }, 16);

                showFeedback('correct', '🎉 Pillar complete! Now backfill around it.');
                safeTimeout(() => {
                  DOM.actionBar().innerHTML = '';
                  DOM.actionBar().appendChild(
                    makeBtn('🪣 Proceed to Backfilling', 'btn btn-green', () => completeStep())
                  );
                }, 1200);
              }
            }
          });
        });
      }

      safeTimeout(() => {}, 200);
    },
    cleanup() {
      // Restore ground opacity — ground is rebuilt on next startStep() anyway,
      // but this keeps things clean if the step is re-entered
      groundGroup.children.forEach(child => {
        child.traverse(obj => {
          if (!obj.isMesh) return;
          obj.material.transparent = false;
          obj.material.opacity     = 1.0;
          obj.material.depthWrite  = true;
        });
      });
      // Remove the persistent column rebar (placed in Reinforcement step, kept alive until now)
      if (OBJ.columnRebarMeshes) {
        OBJ.columnRebarMeshes.forEach(m => scene.remove(m));
        delete OBJ.columnRebarMeshes;
      }
      if (OBJ.columnStirrupGroup) {
        scene.remove(OBJ.columnStirrupGroup);
        delete OBJ.columnStirrupGroup;
      }
    }
  },

  /* ─────────────────── 10: Backfilling ─── */
  {
    enter() {
      const ss = STATE.stepState;
      ss.fillClicks    = 0;
      ss.compactClicks = 0;
      ss.fillPct       = 0;
      ss.compactPct    = 0;
      ss.maxFill       = 5;
      ss.maxCompact    = 3;

      /*
       * Show the completed pillar standing in the open pit, then fill soil
       * around it until only the above-ground portion (y=0 to y=+1.8) is visible.
       */
      const COL_H  = 6;
      const COL_CY = -1.2;
      const COL_TOP = COL_CY + COL_H / 2;  // +1.8
      const COL_R  = 0.85;

      buildConcreteSlab3D();   // footing at pit floor
      buildCompactor3D(4.5, 1.5);

      // Completed pillar (visual only — result of step 10)
      const pillarMat = new THREE.MeshLambertMaterial({ color: 0x616161, map: TEX.concrete });
      const pillarMesh = new THREE.Mesh(new THREE.CylinderGeometry(COL_R, COL_R, COL_H, 12), pillarMat);
      pillarMesh.position.set(0, COL_CY, 0);
      pillarMesh.castShadow = true;
      addStep(pillarMesh);

      const capMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 0.2, 12),
        new THREE.MeshLambertMaterial({ color: 0x555555 })
      );
      capMesh.position.set(0, COL_TOP + 0.1, 0);
      capMesh.castShadow = true;
      addStep(capMesh);

      // Backfill slab — rises from pit bottom (y=-5) up to ground (y=0) around the pillar
      const bfMesh = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.01, 4.9), MAT.dirt.clone());
      bfMesh.position.set(0, -5, 0);
      bfMesh.receiveShadow = true;
      addStep(bfMesh);
      OBJ.backfillMeshes = [bfMesh];

      const ab = DOM.actionBar();
      ab.innerHTML = '';

      function makeMeter(label, id, bg) {
        const w = el('div', 'fill-meter-wrap');
        w.appendChild(el('div', '', `<span style="color:#fff;font-size:.75rem;">${label}</span>`));
        const tr = el('div', 'fill-meter-track');
        const br = el('div', 'fill-meter-bar');
        br.id = id + '-bar'; br.style.background = bg; br.style.width = '0%';
        tr.appendChild(br);
        const pl = el('div', '', '0%');
        pl.id = id + '-pct'; pl.style.color = '#fff';
        w.appendChild(tr); w.appendChild(pl);
        return w;
      }

      const fillWrap = makeMeter('Backfill', 'bf-fill', 'linear-gradient(to right,#2980b9,#27ae60)');
      const compWrap = makeMeter('Compaction', 'bf-comp', 'linear-gradient(to right,#8e44ad,#c0392b)');
      ab.appendChild(fillWrap);
      ab.appendChild(compWrap);

      const btnRow = el('div', '');
      btnRow.style.cssText = 'display:flex;gap:8px;';

      const soilBtn = makeBtn('🪣 Add Soil', 'btn btn-primary', () => {
        if (ss.fillClicks >= ss.maxFill) return;
        ss.fillClicks++;
        ss.fillPct = Math.round((ss.fillClicks / ss.maxFill) * 100);
        const b = $('bf-fill-bar'); const p = $('bf-fill-pct');
        if (b) b.style.width = ss.fillPct + '%';
        if (p) p.textContent = ss.fillPct + '%';

        // Grow backfill from pit bottom (y=-5) to ground level (y=0), rising around pillar
        const h = Math.max(0.01, 5 * ss.fillPct / 100);
        bfMesh.scale.y = h / 0.01;
        bfMesh.position.y = -5 + h / 2;

        showFeedback('info', `Backfill: ${ss.fillPct}%`);
        markSubtask(0);
        if (ss.fillPct >= 60) compactBtn.disabled = false;
        checkComplete();
      });

      const compactBtn = makeBtn('🔨 Compact', 'btn btn-secondary', () => {
        if (ss.fillPct < 60) {
          STATE.performance.backfillSequencingErrors++;
          penalize('Compaction attempted too early. Place sufficient soil in controlled lifts first.');
          return;
        }
        if (ss.compactClicks >= ss.maxCompact) return;
        ss.compactClicks++;
        ss.compactPct = Math.round((ss.compactClicks / ss.maxCompact) * 100);
        const b = $('bf-comp-bar'); const p = $('bf-comp-pct');
        if (b) b.style.width = ss.compactPct + '%';
        if (p) p.textContent = ss.compactPct + '%';
        shakeScene();
        if (OBJ.compactor) {
          let t = 0;
          const iv = setInterval(() => {
            t++;
            OBJ.compactor.position.y = Math.sin(t * 1.2) * 0.06;
            if (t > 20) { clearInterval(iv); if (OBJ.compactor) OBJ.compactor.position.y = 0; }
          }, 30);
        }
        showFeedback('info', `Compaction: ${ss.compactPct}%`);
        markSubtask(1);
        checkComplete();
      });
      btnRow.appendChild(soilBtn);
      btnRow.appendChild(compactBtn);
      ab.appendChild(btnRow);

      function checkComplete() {
        if (ss.fillPct >= 100 && ss.compactPct >= 100) {
          markSubtask(2);
          showFeedback('correct', '🎉 Backfilling complete! Only the pillar top stands above ground.');
          ab.innerHTML = '';
          ab.appendChild(makeBtn('🏆 Construction Complete!', 'btn btn-green', () => completeStep()));
        }
      }
    },
    cleanup() {}
  }

]; // end STEP_HANDLERS

/* ══════════════════════════════════════════════════════════════
   BOOT
══════════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', showDashboard);
