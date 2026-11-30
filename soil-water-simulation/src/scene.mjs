import * as THREE from '../vendor/three.module.js';
import { CELL_COUNT, SOILS } from './model.mjs';

const random = (() => { let seed = 4287; return () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296); })();
function textSprite(text, color = '#dcefe9') {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, 512, 96); ctx.fillStyle = color; ctx.font = '700 36px Arial'; ctx.fillText(text, 5, 61);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })); sprite.scale.set(2.3, .43, 1); return sprite;
}
export class SoilScene {
  constructor(host) {
    this.host = host; this.mode = 'section'; this.angle = .38; this.elevation = .34; this.distance = 7.2; this.drag = null; this.playing = false; this.time = 0;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#f4e9d8'); this.scene.fog = new THREE.Fog('#f4e9d8', 9, 18);
    this.camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.shadowMap.enabled = true;
    host.appendChild(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight('#dff4ed', '#775d45', 2.2));
    const sun = new THREE.DirectionalLight('#fff2d3', 2.4); sun.position.set(-3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024,1024); this.scene.add(sun);
    this.addEnvironment(); this.makeSpecimen(); this.makePore(); this.makeSlope(); this.makeRain(); this.bindCamera(); this.resize();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host);
    this.renderLoop = this.renderLoop.bind(this); requestAnimationFrame(this.renderLoop);
  }
  addEnvironment() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200,200), new THREE.MeshStandardMaterial({color:'#e8dac6',roughness:1})); floor.rotation.x=-Math.PI/2; floor.position.y=-2.31; floor.receiveShadow=true; this.scene.add(floor);
    const grid = new THREE.GridHelper(14, 28, '#c9b69e', '#dbcbb6'); grid.position.y=-2.3; grid.material.transparent=true; grid.material.opacity=.65; this.scene.add(grid);
  }
  makeSpecimen() {
    this.specimen = new THREE.Group(); this.scene.add(this.specimen); this.layers=[]; this.fronts=[];
    const ground = new THREE.Mesh(new THREE.BoxGeometry(3.65,.12,2.5), new THREE.MeshStandardMaterial({color:'#56614d',roughness:.95})); ground.position.y=1.06; ground.receiveShadow=true; this.specimen.add(ground);
    const grass = new THREE.Mesh(new THREE.BoxGeometry(3.55,.025,2.4), new THREE.MeshStandardMaterial({color:'#728467',roughness:1})); grass.position.y=1.135; this.specimen.add(grass);
    const cellH=3.2/CELL_COUNT;
    for(let i=0;i<CELL_COUNT;i++){
      const y=1-(i+.5)*cellH;
      const layer = new THREE.Mesh(new THREE.BoxGeometry(3.55,cellH+.003,2.35),new THREE.MeshStandardMaterial({color:'#87725d',roughness:1,transparent:true,opacity:.88})); layer.position.y=y; layer.castShadow=true; layer.receiveShadow=true; this.specimen.add(layer); this.layers.push(layer);
      const wet = new THREE.Mesh(new THREE.PlaneGeometry(3.53,cellH+.003),new THREE.MeshBasicMaterial({color:'#45aade',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false})); wet.position.set(0,y,1.18); this.specimen.add(wet);this.fronts.push(wet);
    }
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.56,3.2,2.36)),new THREE.LineBasicMaterial({color:'#c5e0d6',transparent:true,opacity:.45}));edge.position.y=-.6;this.specimen.add(edge);
    const geometry=new THREE.IcosahedronGeometry(.024,0);const material=new THREE.MeshStandardMaterial({color:'#e0c6a7',roughness:1});const particles=new THREE.InstancedMesh(geometry,material,1450);const matrix=new THREE.Matrix4();
    for(let i=0;i<1450;i++){const x=(random()-.5)*3.48,y=-2.18+random()*3.15,z=1.19+(random()-.5)*.07;const size=.55+random()*1.9;matrix.compose(new THREE.Vector3(x,y,z),new THREE.Quaternion(),new THREE.Vector3(size,size,size));particles.setMatrixAt(i,matrix);}particles.instanceMatrix.needsUpdate=true;this.specimen.add(particles);
    for(let i=0;i<5;i++){const y=1-i*.8;const line=new THREE.Mesh(new THREE.BoxGeometry(.17,.009,.02),new THREE.MeshBasicMaterial({color:'#d9e9e4'}));line.position.set(-1.86,y,1.22);this.specimen.add(line);}
    this.soilLabel=textSprite('SOIL PROFILE  ·  1.6 m');this.soilLabel.position.set(0,-2.63,0);this.specimen.add(this.soilLabel);
  }
  makePore(){this.pore=new THREE.Group();this.pore.visible=false;this.scene.add(this.pore);const positions=[[-1.15,.55,0],[1.03,.53,.15],[-.94,-.85,.15],[1.18,-.9,0],[.04,-.15,-.65]];this.poreWater=[];
    positions.forEach(([x,y,z],i)=>{const r=i===4?.58:.73;const sphere=new THREE.Mesh(new THREE.IcosahedronGeometry(r,3),new THREE.MeshStandardMaterial({color:i===4?'#c9a77c':'#a98863',roughness:1}));sphere.position.set(x,y,z);sphere.castShadow=true;this.pore.add(sphere);});
    [[-.2,.53,.1],[.15,-.78,.1],[-1.04,-.12,.22],[1.1,-.15,.15]].forEach(([x,y,z])=>{const bridge=new THREE.Mesh(new THREE.SphereGeometry(.35,24,16),new THREE.MeshPhysicalMaterial({color:'#39a8da',transparent:true,opacity:.4,roughness:.12,metalness:.05,depthWrite:false}));bridge.position.set(x,y,z);bridge.scale.set(.9,.6,.7);this.pore.add(bridge);this.poreWater.push(bridge);});
    const air=textSprite('AIR-FILLED PORE', '#d1e8e2');air.position.set(.05,1.66,.3);this.pore.add(air);const solids=textSprite('SOIL SOLIDS', '#e8c9a4');solids.position.set(0,-2.35,.3);this.pore.add(solids);
  }
  makeSlope(){this.slope=new THREE.Group();this.slope.visible=false;this.scene.add(this.slope);const shape=new THREE.Shape();shape.moveTo(-2,-2.2);shape.lineTo(-2,1.05);shape.lineTo(-.1,1.05);shape.lineTo(2,-1.45);shape.lineTo(2,-2.2);shape.closePath();const geo=new THREE.ExtrudeGeometry(shape,{depth:1.8,bevelEnabled:false,steps:1});geo.translate(0,0,-.9);
    this.slopeMass=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:'#92775b',roughness:1,transparent:true,opacity:.92}));this.slopeMass.castShadow=true;this.slopeMass.receiveShadow=true;this.slope.add(this.slopeMass);
    this.slopeOutline=[[-2,-2.2],[-2,1.05],[-.1,1.05],[2,-1.45],[2,-2.2]];
    this.slopeWet=new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape()),new THREE.MeshBasicMaterial({color:'#47b7e5',transparent:true,opacity:.52,side:THREE.DoubleSide,depthWrite:false}));this.slopeWet.position.z=.92;this.slope.add(this.slopeWet);
    const trace=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.8,-.9,.95),new THREE.Vector3(-.9,-1.2,.95),new THREE.Vector3(.2,-1.55,.95),new THREE.Vector3(1.55,-1.75,.95)]),new THREE.LineDashedMaterial({color:'#eac092',dashSize:.13,gapSize:.09}));trace.computeLineDistances();this.slope.add(trace);
    const note=textSprite('CONCEPTUAL SLOPE VIEW');note.position.set(0,-2.63,0);this.slope.add(note);
  }
  makeRain(){this.rainGroup=new THREE.Group();this.scene.add(this.rainGroup);this.drops=[];const material=new THREE.MeshBasicMaterial({color:'#80c8e7',transparent:true,opacity:.78});const geo=new THREE.CylinderGeometry(.007,.007,.19,4);
    for(let i=0;i<95;i++){const mesh=new THREE.Mesh(geo,material);mesh.position.set((random()-.5)*3.5,1.25+random()*2.6,(random()-.5)*2.2);mesh.rotation.z=.12;this.rainGroup.add(mesh);this.drops.push(mesh);}
  }
  bindCamera(){const el=this.renderer.domElement;el.style.touchAction='none';el.addEventListener('pointerdown',e=>{this.drag={x:e.clientX,y:e.clientY,a:this.angle,h:this.elevation};el.setPointerCapture(e.pointerId);});el.addEventListener('pointermove',e=>{if(!this.drag)return;this.angle=this.drag.a+(e.clientX-this.drag.x)*.006;this.elevation=THREE.MathUtils.clamp(this.drag.h+(e.clientY-this.drag.y)*.004,-.2,1.15);this.updateCamera();});el.addEventListener('pointerup',()=>this.drag=null);el.addEventListener('pointercancel',()=>this.drag=null);el.addEventListener('wheel',e=>{e.preventDefault();this.distance=THREE.MathUtils.clamp(this.distance+e.deltaY*.006,4.1,12);this.updateCamera();},{passive:false});this.updateCamera();}
  updateCamera(){const target=new THREE.Vector3(0,-.55,0);const mobileFactor=this.host.clientWidth<500?1.35:1;const distance=this.distance*mobileFactor;this.camera.position.set(target.x+Math.sin(this.angle)*Math.cos(this.elevation)*distance,target.y+Math.sin(this.elevation)*distance,target.z+Math.cos(this.angle)*Math.cos(this.elevation)*distance);this.camera.lookAt(target);}
  setMode(mode){this.mode=mode;this.specimen.visible=mode==='section'||mode==='overview';this.pore.visible=mode==='pore';this.slope.visible=mode==='slope';this.distance=mode==='pore'?6.2:7.2;this.angle=mode==='section'?.12:mode==='overview'?.7:mode==='slope'?.3:.15;this.elevation=mode==='overview'?.58:.25;this.updateCamera();}
  resetCamera(){this.setMode(this.mode);}
  update(frame,config){this.frame=frame;this.config=config;const base=new THREE.Color(SOILS[config.soil].color);this.layers.forEach((layer,i)=>{const s=frame.saturation[i];layer.material.color.copy(base).lerp(new THREE.Color('#4b6d77'),Math.max(0,(s-config.initialSaturation)*.7));this.fronts[i].material.opacity=.06+s*.35+Math.max(0,(s-config.initialSaturation)*.28);});const s=frame.top;this.poreWater.forEach((m,i)=>{const scale=.25+s*.95;m.scale.set(scale,scale*(i%2?.8:.6),scale*.8);m.material.opacity=.1+s*.5;});this.slopeMass.material.color.copy(base);this.updateSlopeWet(frame.wetDepth);this.rainGroup.visible=frame.rain>0&&this.mode!=='pore';}
  updateSlopeWet(depth){this.slopeWet.visible=depth>0;if(depth<=0)return;const cutoff=1.05-3.2*Math.min(depth/1600,1);const points=[];for(let i=0;i<this.slopeOutline.length;i++){const a=this.slopeOutline[i],b=this.slopeOutline[(i+1)%this.slopeOutline.length];if(a[1]>=cutoff)points.push(a);if((a[1]>=cutoff)!==(b[1]>=cutoff)){const t=(cutoff-a[1])/(b[1]-a[1]);points.push([a[0]+t*(b[0]-a[0]),cutoff]);}}if(points.length<3)return;const shape=new THREE.Shape();shape.moveTo(...points[0]);for(const p of points.slice(1))shape.lineTo(...p);shape.closePath();this.slopeWet.geometry.dispose();this.slopeWet.geometry=new THREE.ShapeGeometry(shape);}
  resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);this.updateCamera();}
  renderLoop(t){this.time=t*.001;if(this.rainGroup.visible&&!matchMedia('(prefers-reduced-motion: reduce)').matches){for(const drop of this.drops){drop.position.y-=.028;if(drop.position.y<1.1)drop.position.y=3.6;}}this.renderer.render(this.scene,this.camera);requestAnimationFrame(this.renderLoop);}
}
