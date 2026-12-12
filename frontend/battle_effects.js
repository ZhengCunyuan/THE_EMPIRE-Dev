import * as THREE from "three";

// Authoritative enum values and radii from game_types.h and skill_defs.h.
const EFFECT = { BURST: 1, DOME: 2, LANCE: 3, BLINK: 4, INVASION: 5 };
const UNIT = { DRONE: 1, BEACON: 2, PHANTOM: 3, TURRET: 4 };
const EVENT = { DEATH: 1, PICKUP: 2, CAST: 3, ALLY: 4, SHARE: 5, DISBAND: 6, AMBUSH: 7, INVADED: 8 };
const SKILL = { LEGION: 4, JAMMING: 7, SEARCHLIGHT: 9, PHANTOM: 11, RADAR: 12, TURRET: 13, HEAL: 20 };
const JAMMING_RADIUS = 280;
const RADAR_RADIUS = 700;
const DOME_HP = 350;
const PARTICLE_LIMIT = 1300;
const TRANSIENT_LIMIT = 115;
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const PALETTE = Object.fromEntries(Object.entries({
  player: "#39aeff", ally: "#65cbd4", hostile: "#fa8864",
  heavy: "#ff9b39", turret: "#ed71ba", plasma: "#ffad66", embers: "#ea5023",
  shield: "#52adf4", blink: "#73daff", recon: "#eaca7f",
  radar: "#8ecac4", jamming: "#b18cf6", invasion: "#d772f0",
  loot: "#e6c077", heal: "#76dfae", white: "#fff4e8",
}).map(([key, value]) => [key, new THREE.Color(value)]));

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BILLBOARD_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec2 dimensions = vec2(length(modelViewMatrix[0].xyz), length(modelViewMatrix[1].xyz));
    center.xy += position.xy * dimensions;
    gl_Position = projectionMatrix * center;
  }
`;

const VISUAL_HEADER = `
  uniform vec3 c;
  uniform float a;
  uniform float now;
  uniform float seed;
  uniform float phase;
  uniform float mode;
  varying vec2 vUv;
`;

const VISUAL_FOOTER = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// Extrude one ribbon in view space. A crossed pair doubles the radiance
// at certain angles and produces a flickering seam as the beam rotates.
const BEAM_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 center = modelViewMatrix * vec4(position.x,0.,0.,1.);
    vec3 axis = modelViewMatrix[0].xyz;
    vec2 tangent = axis.xy * -center.z + center.xy * axis.z;
    vec2 side = vec2(-tangent.y,tangent.x) / max(length(tangent),.00001);
    center.xy += side * position.y * length(modelViewMatrix[1].xyz);
    gl_Position = projectionMatrix * center;
  }
`;

const BEAM_FRAGMENT = `
  ${VISUAL_HEADER}
  void main() {
    float u = vUv.x;
    float y = vUv.y*2.-1.;
    float pixel = max(.001,length(vec2(dFdx(y),dFdy(y))));
    float r = abs(y);
    float heavy = step(1.5,mode);
    float link = step(.5,mode)*(1.-heavy);
    float wave = fract(now*1.68 + seed*.17)-u;
    float surge = exp(-wave*wave*160.);
    float power = .94+.06*sin(now*15.+seed)+.28*surge;
    float width = mix(.038,.056,heavy) * (1.-.28*u);
    // Analytic coverage keeps a distant subpixel beam continuous.
    float edge = max(width,.50*pixel);
    float core = 1.-smoothstep(max(0.,edge-.65*pixel),edge+.65*pixel,r);
    float corona = exp(-r*13.);
    float scatter = exp(-r*r*8.)*(1.-smoothstep(.63,1.,r));
    float source = exp(-u*14.);
    float gate = smoothstep(0.,.006,u)*(1.-smoothstep(.91,1.,u));
    float packets = .24+.76*smoothstep(-.48,.68,sin(u*76.-now*13.));
    vec3 hot = mix(vec3(.79,.93,1.),vec3(1.,.92,.69),heavy);
    vec3 rgb = hot * core * (2.5+heavy+source);
    rgb += c * (corona*1.46 + scatter*(.115+.27*source+.057*surge));
    // Close-spaced refractive fringes collapse toward the far end of the lance.
    float rim = (r-.18*(1.-.52*u)) / max(.017,pixel*.66);
    rgb += c * heavy * exp(-rim*rim) * (.25+surge*.62+source);
    gl_FragColor = vec4(rgb, a*gate*power*mix(1.,packets,link));
    ${VISUAL_FOOTER}
  }
`;

const FLASH_FRAGMENT = `
  ${VISUAL_HEADER}
  void main() {
    vec2 p = 2.0 * vUv - 1.0;
    float r = length(p);
    float halo = exp(-r * r * 5.4) * (1.0 - smoothstep(.64, 1.0, r));
    float kern = exp(-r * r * 42.0);
    float rays = exp(-abs(p.y) * 78.0 - abs(p.x) * 3.9);
    rays += exp(-abs(p.x) * 93.0 - abs(p.y) * 5.0) * .39;
    rays *= 1.0 - smoothstep(.72, 1.0, r);
    float modulation = .94 + .06 * sin(now * 24.0 + seed);
    vec3 rgb = c * (halo * .88 + rays * mode + kern * .64) + vec3(1.0, .91, .76) * kern * 2.2;
    if (mode > 1.9) {
      // Narrow diffraction streak with a compact hot spot, not a full-screen bloom.
      float streak = exp(-abs(p.y)*135.-abs(p.x)*3.8);
      float lens = exp(-r*r*19.);
      rgb = c*(.18*lens + 1.45*streak + .72*exp(-r*r*72.))
          + vec3(1.,.94,.80)*3.7*exp(-r*r*490.);
      rgb *= 1.-smoothstep(.72,1.,r);
    }
    gl_FragColor = vec4(rgb, a * modulation);
    ${VISUAL_FOOTER}
  }
`;

const FIELD_FRAGMENT = `
  ${VISUAL_HEADER}
  void main() {
    vec2 p = 2.0 * vUv - 1.0;
    float r = length(p);
    float theta = atan(p.y, p.x);
    float w = max(fwidth(r), .002);
    float edge = 1.0 - smoothstep(.002, .004 + w, abs(r - .935));
    float echo = 1.0 - smoothstep(.003, .008 + w, abs(r - .903));
    float diffusion = exp(-pow((r - .919) * 48.0, 2.0));
    float envelope = (1.0 - smoothstep(.92, .998, r)) * smoothstep(.82, .92, r);
    float turbulence = .59 + .23 * sin(theta * 17.0 - now * 5.0 + seed)
                            + .18 * sin(theta * 43.0 + now * 8.0 + seed);
    float ticks = smoothstep(.86, .98, cos(theta * 48.0));
    float ring = .66 * edge + .14 * echo + .1 * diffusion + .13 * envelope * turbulence;
    if (mode > .5 && mode < 1.5) {
      // Low-duty rotating interference fringe around the active jammer.
      ring *= (.22 + .78 * smoothstep(-.27, .41, sin(theta * 9.0 - now * 2.3 + seed)));
      ring += .1 * envelope * ticks;
    } else if (mode > 1.5) {
      // A single soft scan sector, with a narrow brighter leading edge.
      float sweep = mod(theta - phase + 6.283185, 6.283185);
      float scan = (1.0 - smoothstep(0.0, .42, sweep)) * (1.0 - pow(min(r, 1.0), 3.0));
      float scanLine = exp(-sweep * 65.0);
      ring = ring * .21 + (scan * .48 + scanLine * .68) * smoothstep(0.0, .09, r) * (1.0 - smoothstep(.85, 1.0, r));
    }
    gl_FragColor = vec4(c * (ring * 1.5), a);
    ${VISUAL_FOOTER}
  }
`;

const SHIELD_VERTEX = `
  varying vec3 vN;
  varying vec3 vEye;
  varying vec3 vLocal;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vEye = -mv.xyz;
    vLocal = position;
    gl_Position = projectionMatrix * mv;
  }
`;

const SHIELD_FRAGMENT = `
  uniform vec3 c;
  uniform float a;
  uniform float now;
  uniform float phase;
  uniform float mode;
  uniform vec3 shockDir;
  uniform float shockAge;
  varying vec3 vN;
  varying vec3 vEye;
  varying vec3 vLocal;

  float grid(vec2 p) {
    vec2 s = vec2(1.0, 1.73205);
    vec2 h = s * .5;
    vec2 aCell = mod(p, s) - h;
    vec2 bCell = mod(p - h, s) - h;
    vec2 cell = dot(aCell, aCell) < dot(bCell, bCell) ? aCell : bCell;
    vec2 k = abs(cell);
    return max(k.x, dot(k, vec2(.5, .8660254)));
  }

  void main() {
    vec3 p = normalize(vLocal);
    float rim = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vEye))), 3.7);
    float angle = atan(p.z, p.x);
    float latitude = asin(clamp(p.y, 0.0, 1.0));
    float base = exp(-p.y * 31.0);
    float q = grid(vec2(angle * 5.72958 + .5, latitude * 6.9));
    float seams = smoothstep(.46, .49, q) * (1.0 - smoothstep(.87, .99, p.y));
    float eventDistance = acos(clamp(dot(p, shockDir), -1.0, 1.0));
    float impact = exp(-pow((eventDistance - shockAge * 3.7) * 10.0, 2.0))
                   * exp(-shockAge * 4.8) * (1.0 - smoothstep(.52, .82, shockAge));
    float flow = exp(-pow((p.y - fract(now * .41)) * 21.0, 2.0));
    float noise = .72 + .28 * sin(angle * 10.0 + latitude * 13.0 - now * 5.5);
    float skin = .008 + rim * (.36 + phase * .11) + base * .16;
    skin += seams * (.03 + rim * .22 + impact * .52 + flow * .025) * noise;
    skin += impact * .61 + flow * rim * .055;
    skin *= mix(.76, 1.0, mode);
    gl_FragColor = vec4(c * skin * 1.85 + impact * .19, a);
    ${VISUAL_FOOTER}
  }
`;

const PARTICLE_VERTEX = `
  attribute vec3 tint;
  attribute vec3 travel;
  attribute vec3 shape;
  uniform float pixels;
  varying vec3 vTint;
  varying vec2 vHeading;
  varying vec3 vShape;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 v = mat3(modelViewMatrix) * travel;
    vec2 projected = (v.xy * -mv.z + mv.xy * v.z) * vec2(1.0, -1.0);
    float n = length(projected);
    vHeading = n > .001 ? projected / n : vec2(1.0, 0.0);
    vTint = tint;
    vShape = shape;
    float worldPixels = pixels * projectionMatrix[1][1] / max(1.0, -mv.z);
    vec4 clip = projectionMatrix * mv;
    gl_Position = clip;
    gl_PointSize = clamp(worldPixels * shape.x, 1.5, 76.0);
  }
`;

const PARTICLE_FRAGMENT = `
  uniform float opacity;
  varying vec3 vTint;
  varying vec2 vHeading;
  varying vec3 vShape;

  void main() {
    vec2 p = 2.0 * gl_PointCoord - 1.0;
    vec2 aligned = vec2(dot(p, vHeading), dot(p, vec2(-vHeading.y, vHeading.x)));
    float streak = mix(9., 39., vShape.z);
    float gauss = exp(-aligned.x * aligned.x * 3.5 - aligned.y * aligned.y * streak);
    float head = exp(-dot(p, p) * 17.0);
    float mask = 1.0 - smoothstep(.78, 1.0, length(p));
    gl_FragColor = vec4((gauss * vTint * 1.55 + head * vec3(.61, .47, .32)) * mask, vShape.y * opacity);
    ${VISUAL_FOOTER}
  }
`;

function additiveMaterial(parameters) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    ...parameters,
  });
}

function visualMaterial(vertexShader, fragmentShader) {
  return additiveMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      c: { value: new THREE.Color() },
      a: { value: 0 },
      now: { value: 0 },
      seed: { value: 0 },
      phase: { value: 0 },
      mode: { value: 0 },
      shockDir: { value: new THREE.Vector3(1, 0, 0) },
      shockAge: { value: 9 },
    },
  });
}

export function tailOverlap(previous, current) {
  for (let count = Math.min(previous.length, current.length); count > 0; count--) {
    if (current.slice(0, count).every((entry, i) => entry === previous[previous.length - count + i])) {
      return count;
    }
  }
  return 0;
}

function effectKey(fx) {
  const coordinates = fx.type === EFFECT.INVASION ? "" : `:${fx.x}:${fx.y}:${fx.ex}:${fx.ey}`;
  return `${fx.type}:${fx.owner}${coordinates}`;
}

function xyDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class BattleEffects {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = "Battle effects";
    scene.add(this.root);

    // Pools reuse materials, GPU geometry and sprite batches between frames and matches.
    const beamV = new THREE.PlaneGeometry(1, 2);
    const ground = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const hemisphere = new THREE.SphereGeometry(1, 48, 22, 0, TAU, 0, Math.PI / 2);
    this.pools = {
      beam: { geometry: beamV, vertex: BEAM_VERTEX, fragment: BEAM_FRAGMENT, limit: 210 },
      field: { geometry: ground, vertex: VERTEX, fragment: FIELD_FRAGMENT, limit: 155 },
      flash: { geometry: new THREE.PlaneGeometry(2, 2), vertex: BILLBOARD_VERTEX, fragment: FLASH_FRAGMENT, limit: 145 },
      shield: { geometry: hemisphere, vertex: SHIELD_VERTEX, fragment: SHIELD_FRAGMENT, limit: 40 },
    };
    for (const pool of Object.values(this.pools)) {
      pool.items = [];
      pool.used = 0;
    }

    this.xAxis = new THREE.Vector3(1, 0, 0);
    this.axis = new THREE.Vector3();
    this.viewSize = new THREE.Vector4();
    this.flashes = [];
    this.particles = [];
    this.particlePool = [];
    this.particleGeometry = new THREE.BufferGeometry();
    for (const name of ["position", "tint", "travel", "shape"]) {
      this.particleGeometry.setAttribute(name,
        new THREE.BufferAttribute(new Float32Array(PARTICLE_LIMIT * 3), 3).setUsage(THREE.DynamicDrawUsage));
    }
    this.particleGeometry.setDrawRange(0, 0);
    this.particleMaterial = additiveMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      uniforms: { pixels: { value: 360 }, opacity: { value: 1 } },
    });
    this.points = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.points.frustumCulled = false;
    this.points.renderOrder = 21;
    this.points.onBeforeRender = (renderer) => {
      this.particleMaterial.uniforms.pixels.value = renderer.getCurrentViewport(this.viewSize).w * .5;
    };
    this.root.add(this.points);
    this.reset();
  }

  reset() {
    this.frame = null;
    this.godView = false;
    this.fleets = new Map();
    this.units = new Map();
    this.resources = new Map();
    this.effects = new Map();
    this.deaths = new Set();
    this.eventTail = [];
    this.vision = [];
    this.hitClock = new Map();
    this.shocks = new Map();
    this.flashes.length = 0;
    while (this.particles.length) this.particlePool.push(this.particles.pop());
    this.particleGeometry.setDrawRange(0, 0);
    this.root.visible = false;
    for (const pool of Object.values(this.pools)) {
      for (const node of pool.items) node.visible = false;
      pool.used = 0;
    }
  }

  dispose() {
    this.reset();
    this.root.removeFromParent();
    for (const pool of Object.values(this.pools)) {
      for (const item of pool.items) item.userData.material.dispose();
      pool.geometry.dispose();
    }
    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
    this.root.clear();
  }

  prime() {
    this.now = this.opacity = 0;
    for (const key of Object.keys(this.pools)) {
      this._node(key, new THREE.Color(0), 0);
    }
    this.reset();
  }

  _node(name, color, alpha, phase = 0, mode = 0, seed = 0) {
    const pool = this.pools[name];
    if (pool.used >= pool.limit) return null;
    let node = pool.items[pool.used++];
    if (!node) {
      const material = visualMaterial(pool.vertex, pool.fragment);
      node = new THREE.Mesh(pool.geometry, material);
      if (name !== "shield") {
        material.side = THREE.DoubleSide;
        material.forceSinglePass = true;
      }
      if (name === "flash") node.frustumCulled = false;
      node.traverse((child) => { child.renderOrder = name === "field" ? 18 : 20; });
      node.userData.material = material;
      pool.items.push(node);
      this.root.add(node);
    }
    node.visible = true;
    const u = node.userData.material.uniforms;
    u.c.value.copy(color);
    u.a.value = alpha * this.opacity;
    u.now.value = this.now;
    u.phase.value = phase;
    u.mode.value = mode;
    u.seed.value = seed;
    return node;
  }

  _beam(ax, az, bx, bz, height, width, color, alpha, mode = 0, seed = 0, endHeight = height) {
    this.axis.set(bx - ax, endHeight - height, bz - az);
    const length = this.axis.length();
    if (length < .5 || alpha < .01) return;
    const n = this._node("beam", color, alpha, 0, mode, seed);
    if (!n) return;
    n.position.set((ax + bx) * .5, (height + endHeight) * .5, (az + bz) * .5);
    n.scale.set(length, width * 1.95, width);
    n.quaternion.setFromUnitVectors(this.xAxis, this.axis.divideScalar(length));
  }

  _ring(x, z, radius, color, alpha, mode = 0, phase = 0, seed = 0, height = .8) {
    if (radius < .5 || alpha < .004) return;
    const node = this._node("field", color, alpha, phase, mode, seed);
    if (!node) return;
    node.position.set(x, height, z);
    node.scale.setScalar(radius / (mode === 2 ? 1 : .935));
  }

  _light(x, z, y, size, color, alpha, flare = 0, seed = 0) {
    if (alpha < .009) return;
    const node = this._node("flash", color, alpha, 0, flare, seed);
    if (!node) return;
    node.position.set(x, y, z);
    node.scale.set(flare > 1.9 ? size*1.8 : size, size, size);
  }

  _shield(x, z, radius, alpha, health, large, shock) {
    const node = this._node("shield", PALETTE.shield, alpha, health, large ? 0 : 1);
    if (!node) return;
    node.position.set(x, .7, z);
    node.scale.set(radius, large ? radius * .46 : radius * .88, radius);
    const u = node.userData.material.uniforms;
    u.shockAge.value = shock ? Math.max(0, this.now - shock.time) : 9;
    u.shockDir.value.set(shock?.x ?? 1, .22, shock?.z ?? 0).normalize();
  }

  _spark(x, z, y, color, { count = 12, speed = 100, size = 7, life = .55, direction, spread = TAU, lift = .7 } = {}) {
    for (let i = 0; i < count && this.particles.length < PARTICLE_LIMIT; i++) {
      const angle = (direction ?? 0) + (Math.random() - .5) * spread;
      const velocity = speed * (.12 + Math.random() * .88);
      const particle = this.particlePool.pop() || {};
      particle.x = x + (Math.random() - .5) * size * .4;
      particle.y = y + Math.random() * 3;
      particle.z = z + (Math.random() - .5) * size * .4;
      particle.dx = Math.cos(angle) * velocity;
      particle.dz = Math.sin(angle) * velocity;
      particle.dy = (Math.random() - .25) * velocity * lift;
      particle.size = size * (.34 + Math.random() * .76);
      particle.life = life * (.38 + Math.random() * .72);
      particle.age = 0;
      particle.color = color;
      particle.stretch = .36 + Math.random() * .64;
      this.particles.push(particle);
    }
  }

  _pulse(x, z, color, size, radius, lifetime, flare = .28, energy = 1) {
    if (this.flashes.length >= TRANSIENT_LIMIT) this.flashes.shift();
    this.flashes.push({ x, z, color, size, radius, lifetime, flare, energy, time: this.now });
  }

  _explode(entity) {
    if (this.deaths.has(entity.id)) return;
    this.deaths.add(entity.id);
    this._pulse(entity.x, entity.y, PALETTE.plasma, 51, 175, 1.32, 1.3, 1.65);
    this._pulse(entity.x, entity.y, PALETTE.embers, 27, 112, .86, .57, .72);
    this._spark(entity.x, entity.y, 9, PALETTE.white, { count: 36, speed: 215, size: 12, life: .78 });
    this._spark(entity.x, entity.y, 7, PALETTE.plasma, { count: 76, speed: 137, size: 13, life: 1.62 });
    this._spark(entity.x, entity.y, 5, PALETTE.embers, { count: 40, speed: 73, size: 8, life: 2.1 });
  }

  _drawTransient(dt) {
    const { position, tint, travel, shape } = this.particleGeometry.attributes;
    let count = 0;
    const drag = Math.exp(-dt * 1.35);
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.life) {
        this.particlePool.push(p);
        continue;
      }
      const decay = 1 - p.age / p.life;
      p.x += p.dx * dt;
      p.y += p.dy * dt;
      p.z += p.dz * dt;
      p.dx *= drag;
      p.dy *= drag;
      p.dz *= drag;
      position.setXYZ(count, p.x, p.y, p.z);
      tint.setXYZ(count, p.color.r, p.color.g, p.color.b);
      travel.setXYZ(count, p.dx, p.dy, p.dz);
      shape.setXYZ(count, p.size * (.74 + .26 * decay), decay * decay, p.stretch);
      this.particles[count++] = p;
    }
    this.particles.length = count;
    for (const attribute of [position, tint, travel, shape]) {
      attribute.clearUpdateRanges();
      if (count) attribute.addUpdateRange(0, count * 3);
      attribute.needsUpdate = count > 0;
    }
    this.particleGeometry.setDrawRange(0, count);
    this.particleMaterial.uniforms.opacity.value = this.opacity;

    let active = 0;
    for (const f of this.flashes) {
      const p = clamp01((this.now - f.time) / f.lifetime);
      if (p >= 1) continue;
      const bloom = Math.exp(-p * 8) * f.energy;
      this._light(f.x, f.z, 8 + p * 3, f.size * (.7 + Math.sqrt(p) * .85), f.color, bloom, f.flare);
      if (f.radius > 0) {
        const r = f.radius * (.08 + .92 * (1 - (1 - p) ** 2.8));
        this._ring(f.x, f.z, r, f.color, (1 - p) ** 1.9 * .83 * f.energy, 0, 0, 0, 6);
      }
      this.flashes[active++] = f;
    }
    this.flashes.length = active;
  }

  _refreshVision(state, player) {
    this.vision.length = 0;
    if (!player?.alive || this.godView) return;
    for (const fleet of state.fleets || []) {
      if (fleet.alive && this._friendly(fleet.id)) this.vision.push([fleet.x, fleet.y, fleet.vision]);
    }
    for (const unit of state.units || []) {
      if ((unit.type === UNIT.BEACON || unit.type === UNIT.PHANTOM) && this._friendly(unit.owner)) {
        this.vision.push([unit.x, unit.y, unit.vr]);
      }
    }
  }

  _friendly(id) {
    return id === this.player?.id || (this.player?.ally >= 0 && this.fleets.get(id)?.ally === this.player.ally);
  }

  _visible(x, z) {
    return this.godView || this.vision.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 <= r * r);
  }

  _visibleIntervals(ax, az, bx, bz, min = 0, max = 1) {
    if (this.godView) return [[min, max]];
    const dx = bx - ax;
    const dz = bz - az;
    const squared = dx * dx + dz * dz;
    if (squared < 1) return [];
    const intervals = [];
    for (const [x, z, radius] of this.vision) {
      const cx = x - ax;
      const cz = z - az;
      const center = (cx * dx + cz * dz) / squared;
      const chordSquared = radius * radius - (cx * cx + cz * cz - center * center * squared);
      if (chordSquared <= 0) continue;
      const half = Math.sqrt(chordSquared / squared);
      const start = Math.max(min, center - half);
      const end = Math.min(max, center + half);
      if (end > start + .001) intervals.push([start, end]);
    }
    intervals.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const interval of intervals) {
      const last = merged[merged.length - 1];
      if (last && last[1] >= interval[0]) last[1] = Math.max(last[1], interval[1]);
      else merged.push(interval);
    }
    return merged;
  }

  _clippedBeam(ax, az, bx, bz, height, width, color, alpha, mode, seed, minimum = 0) {
    for (const [start, end] of this._visibleIntervals(ax, az, bx, bz, minimum)) {
      this._beam(
        ax + (bx - ax) * start, az + (bz - az) * start,
        ax + (bx - ax) * end, az + (bz - az) * end,
        height, width, color, alpha, mode, seed,
      );
    }
  }

  _faction(id) {
    if (id === this.player?.id) return PALETTE.player;
    return this._friendly(id) ? PALETTE.ally : PALETTE.hostile;
  }

  _contact(source, x, z, angle, unitShot, color, height, key) {
    const candidates = [...this.fleets.values(), ...this.units.values()];
    let target = null;
    let best = Infinity;
    for (const candidate of candidates) {
      if (candidate === source || candidate.alive === 0 || candidate.stealthed) continue;
      if (candidate.id === source.id && candidate.type === source.type) continue;
      const dx = candidate.x - x;
      const dz = candidate.y - z;
      const error = dx * dx + dz * dz;
      const radius = unitShot ? 4 : candidate.type === UNIT.DRONE ? 18 : 27;
      if (error > radius ** 2 || error >= best) continue;
      // Main lasers stop on the projection of a target onto the firing axis.
      if (!unitShot && Math.abs(dx * Math.cos(angle) + dz * Math.sin(angle)) > 7) continue;
      target = candidate;
      best = error;
    }
    if (!target) return false;
    const shield = target.shield > 0;
    // The simulation reports the hit along the beam axis. Show the impact
    // where the visible field intersects the incoming light, not at its center.
    if (shield) {
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const lateral = dx*(target.y-z) - dz*(target.x-x);
      const along = dx*(x-target.x) + dz*(z-target.y);
      const lift = (height-.7)/.88;
      const chord = Math.sqrt(Math.max(0,32*32-lateral*lateral-lift*lift));
      const offset = Math.min(Math.hypot(x-source.x,z-source.y),Math.max(0,along+chord));
      x -= dx*offset;
      z -= dz*offset;
    }
    this._light(x, z, height, unitShot ? 12 : 23, shield ? PALETTE.shield : PALETTE.plasma, 1.06, 2, source.id);
    if ((this.hitClock.get(key) ?? -1) > this.now) return { x, z };
    this.hitClock.set(key, this.now + .059);
    if (shield) {
      const shieldKey = `fleet:${target.id}`;
      if (this.now - (this.shocks.get(shieldKey)?.time ?? -10) > .26) {
        this.shocks.set(shieldKey, { time: this.now, x: (x-target.x)/32, z: (z-target.y)/32 });
      }
    }
    this._spark(x, z, height, shield ? PALETTE.shield : color, {
      count: unitShot ? 3 : 9, speed: unitShot ? 75 : 122, size: unitShot ? 4 : 6, life: .35,
      direction: angle + Math.PI, spread: 2.35,
    });
    return { x, z };
  }

  _drawFleet(f) {
    if (!f.alive) return;
    const color = this._faction(f.id);
    const seed = f.id * 3.1;
    if (f.firing && f.laserLen > .5) {
      const x = f.x + Math.cos(f.laserAngle) * f.laserLen;
      const z = f.y + Math.sin(f.laserAngle) * f.laserLen;
      const shortened = f.laserLen < f.range - .2;
      const hit = shortened && this._contact(f, x, z, f.laserAngle, false, PALETTE.plasma, 7, `f:${f.id}`);
      if (!shortened || hit || this._visible(x, z)) {
        this._beam(f.x, f.y, hit?.x ?? x, hit?.z ?? z, 7, 5.4, color, .82, 0, seed);
      } else {
        this._clippedBeam(f.x, f.y, x, z, 7, 5.4, color, .82, 0, seed);
      }
      this._light(f.x, f.y, 7, 15, color, .89, 2, seed);
    }
    if (f.shield > 0) {
      this._shield(f.x, f.y, 32, .81 * clamp01(3.8 * f.shield), 1, false, this.shocks.get(`fleet:${f.id}`));
    }
    if (f.jamming > 0) {
      const strength = clamp01(f.jamming * 2);
      this._ring(f.x, f.y, JAMMING_RADIUS, PALETTE.jamming, .21 * strength, 1, 0, seed);
      this._ring(f.x, f.y, 70 + ((this.now * 108 + 47 * f.id) % 210), PALETTE.jamming, .13 * strength, 1, 0, seed + 11);
      this._light(f.x, f.y, 11, 17, PALETTE.jamming, .36 * strength, .31, seed);
    }
    if (f.radar > 0 && f.id === this.player?.id) {
      const progress = ((8 - f.radar) % 2.25) / 2.25;
      this._ring(f.x, f.y, 13 + (RADAR_RADIUS - 13) * progress, PALETTE.radar, .43 * (1 - progress), 0, 0, seed, 2);
    }
    if (f.invaded > 0) {
      const strength = clamp01(f.invaded * 2);
      this._ring(f.x, f.y, 28 + 7 * Math.sin(this.now * 9), PALETTE.invasion, strength * .56, 1, 0, seed, 9);
      this._light(f.x, f.y, 13, 25, PALETTE.invasion, strength * (.29 + .13 * Math.sin(this.now * 17)), .35, seed);
    }
    if (f.chanInv) {
      this._light(f.x, f.y, 11, 13 + 6 * clamp01(f.chanT / 1.5), PALETTE.invasion, .59, .75, seed);
    }
    if (f.overheated) {
      this._light(f.x, f.y, 8, 11, PALETTE.embers, .36 + .14 * Math.sin(this.now * 19 + seed), .1, seed);
    }
  }

  _drawUnit(u) {
    const seed = u.id * 2.4;
    if (u.type === UNIT.BEACON) {
      this._light(u.x, u.y, 11, 13, PALETTE.recon, .69 + .13 * Math.sin(this.now * 4 + seed), .51, seed);
      this._ring(u.x, u.y, u.vr, PALETTE.recon, .16, 2, (this.now * 1.3 + seed) % TAU, seed);
    } else if (u.type === UNIT.TURRET && u.stealthed && this._friendly(u.owner)) {
      this._ring(u.x, u.y, 16, PALETTE.turret, .17, 1, 0, seed, 5);
    } else if (u.type === UNIT.PHANTOM && this._friendly(u.owner)) {
      this._light(u.x, u.y, 7, 12, PALETTE.blink, .21 + .09 * Math.sin(this.now * 11 + seed), .2, seed);
    }
    if (!u.firing) return;
    const turret = u.type === UNIT.TURRET;
    const phantom = u.type === UNIT.PHANTOM;
    const color = turret ? PALETTE.turret : this._faction(u.owner);
    const height = turret ? 10 : phantom ? 7 : 4;
    const angle = Math.atan2(u.ey - u.y, u.ex - u.x);
    const width = turret ? 7.6 : phantom ? 5.4 : 2.75;
    const hit = this._contact(u, u.ex, u.ey, angle, true, turret ? PALETTE.turret : PALETTE.plasma, height, `u:${u.id}`);
    if (hit || this._visible(u.ex, u.ey)) {
      this._beam(u.x, u.y, hit?.x ?? u.ex, hit?.z ?? u.ey, height, width, color, .82, 0, seed);
    } else {
      this._clippedBeam(u.x, u.y, u.ex, u.ey, height, width, color, .78, 0, seed);
    }
    this._light(u.x, u.y, height, turret ? 16 : phantom ? 12 : 6, color, .77, .5, seed);
  }

  _drawEffect(fx, key) {
    const progress = clamp01(fx.t / Math.max(.001, fx.dur));
    const seed = fx.owner * 3.7;
    if (fx.type === EFFECT.BURST) {
      const alpha = progress ** .7;
      this._ring(fx.x, fx.y, fx.r, PALETTE.plasma, 1.15 * alpha, 0, 0, seed, 5);
      this._ring(fx.x, fx.y, fx.r * .88, PALETTE.embers, .76 * alpha, 0, 0, seed + 11, 3);
      this._light(fx.x, fx.y, 8, 36, PALETTE.plasma, .74 * progress ** 3, .54, seed);
    } else if (fx.type === EFFECT.DOME) {
      const health = clamp01(fx.shp / DOME_HP);
      const alpha = (.32 + health * .44) * clamp01(fx.t * 3);
      this._shield(fx.x, fx.y, fx.r, alpha, health, true, this.shocks.get(key));
      this._ring(fx.x, fx.y, fx.r, PALETTE.shield, alpha * .52, 1, 0, seed, 3);
    } else if (fx.type === EFFECT.LANCE) {
      const width = fx.r * (.24 + .66 * progress ** 1.35);
      const alpha = Math.min(1.2, 1.5 * progress ** 1.15);
      const owner = this.fleets.get(fx.owner);
      if (owner || this.godView) {
        this._beam(fx.x, fx.y, fx.ex, fx.ey, 10, width, PALETTE.heavy, alpha, 2, seed);
        this._light(fx.x, fx.y, 10, 35, PALETTE.heavy, 1.42 * progress ** 2.5, 2, seed);
      } else {
        // The export still contains the hidden origin. Render only visible intervals and no muzzle.
        const conceal = Math.min(.45, 40 / Math.max(1, Math.hypot(fx.ex - fx.x, fx.ey - fx.y)));
        this._clippedBeam(fx.x, fx.y, fx.ex, fx.ey, 10, width, PALETTE.heavy, alpha, 2, seed, conceal);
      }
    } else if (fx.type === EFFECT.BLINK) {
      const alpha = progress ** 1.4;
      if (this._friendly(fx.owner) || this.godView) {
        this._beam(fx.x, fx.y, fx.ex, fx.ey, 8, 8, PALETTE.blink, alpha * .79, .71, seed);
      } else {
        this._clippedBeam(fx.x, fx.y, fx.ex, fx.ey, 8, 8, PALETTE.blink, alpha * .73, .71, seed);
      }
      for (const [x, z] of [[fx.x, fx.y], [fx.ex, fx.ey]]) {
        if (!this._friendly(fx.owner) && !this._visible(x, z)) continue;
        this._light(x, z, 10, 25, PALETTE.blink, alpha * 1.24, 1.22, seed);
        this._ring(x, z, 24 + 39 * (1 - progress), PALETTE.blink, alpha * .65, 0, 0, seed, 7);
      }
    } else if (fx.type === EFFECT.INVASION) {
      const owner = this.fleets.get(fx.owner);
      const targetVisible = [...this.fleets.values()].some((fleet) => fleet.alive && Math.hypot(fleet.x - fx.ex, fleet.y - fx.ey) < 8);
      const alpha = .55 + .18 * Math.sin(this.now * 18 + seed);
      if (owner && (targetVisible || this.godView)) {
        this._beam(fx.x, fx.y, fx.ex, fx.ey, 11, 4.3, PALETTE.invasion, alpha, 1, seed);
      } else {
        this._clippedBeam(fx.x, fx.y, fx.ex, fx.ey, 11, 4.3, PALETTE.invasion, alpha, 1, seed);
      }
      if (targetVisible || this._visible(fx.ex, fx.ey)) {
        this._light(fx.ex, fx.ey, 11, 16, PALETTE.invasion, alpha, .71, seed);
      }
    }
  }

  _startEffect(fx, key, before) {
    const progress = clamp01(fx.t / Math.max(.001, fx.dur));
    const fresh = progress > .58 && (!before || fx.t - before.t > .045);
    const { x, y } = fx;
    if (fx.type === EFFECT.BURST && fresh) {
      this._spark(x, y, 7, PALETTE.plasma, { count: 29, speed: 265, size: 11, life: .63, lift: .2 });
      this._spark(x, y, 7, PALETTE.white, { count: 14, speed: 138, size: 10, life: .35, lift: .34 });
    } else if (fx.type === EFFECT.DOME) {
      if (fresh) this._pulse(x, y, PALETTE.shield, 29, fx.r, .7, .67, .87);
      if (before && before.shp > fx.shp + .1) {
        const visitor = [...this.fleets.values()].find((f) => f.firing && f.laserLen < f.range - .2 &&
          Math.hypot(f.x + Math.cos(f.laserAngle) * f.laserLen - x, f.y + Math.sin(f.laserAngle) * f.laserLen - y) < fx.r);
        const angle = visitor ? Math.atan2(visitor.y - y, visitor.x - x) : this.now * 1.9;
        if (this.now - (this.shocks.get(key)?.time ?? -10) > .31) {
          this.shocks.set(key, { time: this.now, x: Math.cos(angle), z: Math.sin(angle) });
        }
      }
    } else if (fx.type === EFFECT.BLINK && fresh) {
      const angle = Math.atan2(fx.ey - fx.y, fx.ex - fx.x);
      for (const [px, pz, direction] of [[x, y, angle], [fx.ex, fx.ey, angle + Math.PI]]) {
        if (this._friendly(fx.owner) || this._visible(px, pz)) {
          this._spark(px, pz, 8, PALETTE.blink, { count: 20, speed: 151, size: 12, life: .74, direction, spread: 1.6 });
        }
      }
    } else if (fx.type === EFFECT.LANCE && fresh && (this.fleets.has(fx.owner) || this.godView)) {
      const angle = Math.atan2(fx.ey - y, fx.ex - x);
      this._spark(x, y, 10, PALETTE.heavy, { count: 18, speed: 216, size: 7, life: .34, direction: angle, spread: .44 });
    }
  }

  _dispatchEvent(event, previous, newUnits) {
    const actor = this.fleets.get(event.actor);
    const target = this.fleets.get(event.target);
    switch (event.type) {
      case EVENT.DEATH: {
        const victim = target || previous.fleets.get(event.target);
        if (victim && (target || this._visible(victim.x, victim.y) || victim.isPlayer)) this._explode(victim);
        break;
      }
      case EVENT.PICKUP: {
        if (!actor?.alive) break;
        const resource = previous.resources.get(event.target);
        const at = resource && xyDistance(resource, actor) < 94 ? resource : actor;
        const color = event.skill === SKILL.HEAL ? PALETTE.heal : PALETTE.loot;
        this._pulse(at.x, at.y, color, 23, 39, .64, .75, .9);
        this._spark(at.x, at.y, 7, color, { count: 21, speed: 68, size: 8, life: .66, lift: 1.27 });
        break;
      }
      case EVENT.CAST: {
        const unitType = {
          [SKILL.LEGION]: UNIT.DRONE, [SKILL.SEARCHLIGHT]: UNIT.BEACON,
          [SKILL.PHANTOM]: UNIT.PHANTOM, [SKILL.TURRET]: UNIT.TURRET,
        }[event.skill];
        if (unitType) {
          for (const u of newUnits) {
            if (u.owner !== event.actor || u.type !== unitType) continue;
            // Enemy phantom deployment cannot be distinguished from real ships by a visual tell.
            if ((u.stealthed || u.type === UNIT.PHANTOM) && !this._friendly(u.owner) && !this.godView) continue;
            const c = u.type === UNIT.BEACON ? PALETTE.recon : u.type === UNIT.TURRET ? PALETTE.turret : PALETTE.blink;
            this._pulse(u.x, u.y, c, 18, 29, .59);
            this._spark(u.x, u.y, 8, c, { count: 13, speed: 77, size: 8, life: .6 });
          }
        } else if (actor?.alive && (event.skill === SKILL.RADAR || event.skill === SKILL.JAMMING)) {
          if (event.skill === SKILL.RADAR && actor.id !== this.player?.id) break;
          const c = event.skill === SKILL.RADAR ? PALETTE.radar : PALETTE.jamming;
          this._pulse(actor.x, actor.y, c, 22, 106, .68, .65);
          this._spark(actor.x, actor.y, 8, c, { count: 19, speed: 127, size: 7, life: .56 });
        }
        break;
      }
      case EVENT.AMBUSH: {
        const cannon = [...this.units.values()].find((u) => u.type === UNIT.TURRET && u.owner === event.actor &&
          u.firing && !u.stealthed && target && Math.hypot(u.ex - target.x, u.ey - target.y) < 22);
        if (cannon) {
          this._pulse(cannon.x, cannon.y, PALETTE.turret, 31, 34, .56, .92);
          this._spark(cannon.x, cannon.y, 11, PALETTE.turret, {
            count: 24, speed: 155, size: 9, life: .58, direction: cannon.angle, spread: 1.37,
          });
        }
        break;
      }
      case EVENT.INVADED:
        if (target?.alive) {
          this._pulse(target.x, target.y, PALETTE.invasion, 33, 67, .81, .9);
          this._spark(target.x, target.y, 8, PALETTE.invasion, { count: 26, speed: 101, size: 10, life: .72 });
        }
        break;
      case EVENT.ALLY:
      case EVENT.SHARE:
        if (actor?.alive && this._friendly(actor.id)) {
          this._pulse(actor.x, actor.y, PALETTE.ally, 17, 43, .64, .43, .62);
        }
        break;
      case EVENT.DISBAND:
        if (this.player?.alive) {
          this._pulse(this.player.x, this.player.y, PALETTE.loot, 29, 105, .96, .76, .68);
        }
        break;
      default:
        break;
    }
  }

  _updateSnapshot(state, freshStart) {
    const previous = { fleets: this.fleets, units: this.units, resources: this.resources, effects: this.effects };
    this.fleets = new Map((state.fleets || []).map((fleet) => [fleet.id, fleet]));
    this.units = new Map((state.units || []).map((unit) => [unit.id, unit]));
    this.resources = new Map((state.resources || []).map((resource) => [resource.id, resource]));
    this.effects = new Map((state.effects || []).map((fx) => [effectKey(fx), fx]));
    this.player = this.fleets.get(0) ?? [...this.fleets.values()].find((fleet) => fleet.isPlayer);
    this._refreshVision(state, this.player);

    const events = state.events || [];
    const tail = events.map((e) => `${e.type}:${e.actor}:${e.target}:${e.skill}`);
    if (!freshStart) {
      const newUnits = [...this.units.values()].filter((u) => {
        const old = previous.units.get(u.id);
        return !old || old.type !== u.type || old.owner !== u.owner;
      });
      const from = tailOverlap(this.eventTail, tail);
      for (let i = from; i < events.length; i++) this._dispatchEvent(events[i], previous, newUnits);
    }
    this.eventTail = tail;

    for (const f of this.fleets.values()) {
      const before = previous.fleets.get(f.id);
      if (before?.alive && !f.alive) this._explode(f);
      if (freshStart || !before || !f.alive || f.hp >= before.hp - .5) continue;
      const shield = f.shield > 0;
      if (shield && !this.shocks.has(`fleet:${f.id}`)) {
        this.shocks.set(`fleet:${f.id}`, {
          time: this.now, x: Math.cos(f.heading), z: Math.sin(f.heading),
        });
      }
      if ((this.hitClock.get(`h:${f.id}`) ?? -1) > this.now) continue;
      this.hitClock.set(`h:${f.id}`, this.now + .18);
      this._pulse(f.x, f.y, shield ? PALETTE.shield : PALETTE.plasma, 13, 0, .25, .3, .62);
      this._spark(f.x, f.y, 7, shield ? PALETTE.shield : PALETTE.plasma, {
        count: Math.min(19, 4 + Math.floor((before.hp - f.hp) * .23)), speed: 71, size: 7, life: .47,
      });
    }

    if (!freshStart) {
      for (const [key, fx] of this.effects) this._startEffect(fx, key, previous.effects.get(key));
      for (const unit of this.units.values()) {
        const before = previous.units.get(unit.id);
        if (before && before.owner === unit.owner && before.type === unit.type && unit.hp < before.hp - 1) {
          this._spark(unit.x, unit.y, 6, PALETTE.plasma, { count: 5, speed: 75, size: 6, life: .4 });
        }
      }
    }
    for (const [key, shock] of this.shocks) if (this.now - shock.time > .85) this.shocks.delete(key);
    for (const [key, last] of this.hitClock) if (this.now - last > .5) this.hitClock.delete(key);
  }

  update(state, timeSeconds, dtSeconds, opacity = 1, godView = false) {
    if (!state) {
      this.root.visible = false;
      return;
    }
    const exactGodView = Boolean(godView);
    if ((this.frame !== null && state.frame < this.frame) || this.godView !== exactGodView) this.reset();
    this.godView = exactGodView;
    this.now = timeSeconds;
    this.opacity = clamp01(opacity);
    this.root.visible = this.opacity > .002;
    const dt = Math.max(0, Math.min(.075, dtSeconds));
    if (state.frame !== this.frame) {
      this._updateSnapshot(state, this.frame === null);
      this.frame = state.frame;
    }

    for (const pool of Object.values(this.pools)) pool.used = 0;
    for (const f of state.fleets || []) this._drawFleet(f);
    for (const u of state.units || []) this._drawUnit(u);
    for (const fx of state.effects || []) this._drawEffect(fx, effectKey(fx));
    for (const { x, y } of state.radarBlips || []) {
      // Deliberately uniform and anonymous, with no lookup against the fleet or unit maps.
      const phase = (this.now * 1.8 + .13) % 1;
      this._light(x, y, 6, 8, PALETTE.radar, .55, .18);
      this._ring(x, y, 7 + phase * 7, PALETTE.radar, .27 * (1 - phase), 0, 0, 0, 6);
    }
    this._drawTransient(dt);
    for (const pool of Object.values(this.pools)) {
      for (let i = pool.used; i < pool.items.length; i++) pool.items[i].visible = false;
    }
  }
}
