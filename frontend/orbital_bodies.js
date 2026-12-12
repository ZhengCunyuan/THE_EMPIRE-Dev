import * as THREE from 'three'

const SUN = new THREE.Vector3(-.75, .43, -.46).normalize()
const RING = new THREE.Vector3(-.26, .93, .25).normalize()
const TACTICAL_RING = new THREE.Vector3(-.065, .995, .058).normalize()
const RING_AXIS = new THREE.Vector3(0, 0, 1)
const ZONES = [5, 2, 3, 1, 0, 4]
const PALETTES = [
  ['#17324f', '#9e9876', '#78b5e7', '#ffc07d', .85, .83],
  ['#74412a', '#dab587', '#d99960', '#ffd0a1', .54, 0, '#dfc8a9'],
  ['#34303d', '#a6a3a7', '#807baf', '#ffb888', .13, 0],
  ['#194e62', '#c9e1d9', '#658eaf', '#85e4fc', .86, .62, '#c3d7ea'],
  ['#302438', '#977960', '#9299c2', '#ffc387', 1.04, .70],
  ['#322023', '#825f57', '#ed8051', '#eb6925', .44, .23],
]

const sphere = new THREE.SphereGeometry(1, 76, 52)
const closeSphere = new THREE.SphereGeometry(1, 112, 72)
const ring = new THREE.RingGeometry(1.28, 2.53, 144)
const asteroid = new THREE.IcosahedronGeometry(1, 1)
const rockPositions = asteroid.attributes.position
for (let i = 0; i < rockPositions.count; i++) {
  const x = rockPositions.getX(i), y = rockPositions.getY(i), z = rockPositions.getZ(i)
  const deformation = .82 + .22 * Math.sin(x * 12 + z * 8) * Math.cos(y * 13 + z * 7)
  rockPositions.setXYZ(i, x * deformation, y * deformation, z * deformation)
}
asteroid.computeVertexNormals()
asteroid.computeBoundingSphere()

const vertex = `
uniform vec3 sun;
varying vec3 local, world, worldNormal, center, localSun;
varying float radius;
void main() {
  local = position;
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  worldNormal = normalize(mat3(modelMatrix) * normal);
  localSun = vec3(dot(sun, normalize(modelMatrix[0].xyz)), dot(sun, normalize(modelMatrix[1].xyz)),
                  dot(sun, normalize(modelMatrix[2].xyz)));
  center = modelMatrix[3].xyz;
  radius = length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
// Shared scalar lattice. Interpolation takes a single trilinear texture fetch
// instead of hashing the eight corners of every octave on every fragment.
const field = new Uint8Array(64 ** 3)
let latticeSeed = 6291
for (let i = 0; i < field.length; i++) {
  latticeSeed = (Math.imul(latticeSeed, 1664525) + 1013904223) >>> 0
  field[i] = latticeSeed >>> 24
}
const weather = new THREE.Data3DTexture(field, 64, 64, 64)
weather.wrapS = weather.wrapT = weather.wrapR = THREE.RepeatWrapping
weather.format = THREE.RedFormat
weather.minFilter = weather.magFilter = THREE.LinearFilter
weather.needsUpdate = true
const noise = `
uniform highp sampler3D lattice;
float hash3(vec3 p) {
  p = fract(p * .3183099 + vec3(.1031,.11369,.13787)) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture(lattice,(i+f+.5)/64.).r;
}
float fb(vec3 p) {
  mat3 m = mat3(.80,.60,0., -.48,.64,.60, .36,-.48,.80);
  float a = .52 * n3(p);
  p = m * p * 2.03 + 9.1;
  a += .255 * n3(p);
  p = m * p * 2.01 + 7.3;
  a += .129 * n3(p);
  p = m * p * 2.02 + 11.9;
  a += .061 * n3(p);
  #ifdef HERO
    a += .034 * n3(m * p * 2.04 + 15.1);
  #endif
  return a;
}
vec3 rotateY(vec3 p, float a) {
  return vec3(cos(a)*p.x + sin(a)*p.z, p.y, cos(a)*p.z - sin(a)*p.x);
}
`
const profile = `
float ringsAt(float r) {
  float main = smoothstep(1.285, 1.33, r) * (1.0 - smoothstep(2.1, 2.24, r));
  main *= smoothstep(.023, .044, abs(r - 1.87));
  float pixel = fwidth(r);
  float bands = .53 + .14*sin(r*127.)*(1.-smoothstep(.4,2.5,pixel*127.))
                    + .10*sin(r*269.)*(1.-smoothstep(.4,2.5,pixel*269.))
                    + .055*sin(r*827.)*(1.-smoothstep(.4,2.5,pixel*827.));
  float outer = (r-2.33)*32.;
  float edge = (r-2.45)*49.;
  return main*bands + .21*exp(-outer*outer) + .075*exp(-edge*edge);
}
`
const surface = `
uniform vec3 sun, lowColor, highColor, air, emission, ringNormal;
uniform float time, fade, seed, haze, cloudAmount, hasRings;
varying vec3 local, world, worldNormal, center, localSun;
varying float radius;
${noise}
${profile}
void main() {
  vec3 dir = normalize(local);
  vec3 q = rotateY(dir, time * .007);
  vec3 p = q + seed;
  vec3 n = normalize(worldNormal);
  vec3 eye = normalize(cameraPosition - world);
  float limb = clamp(dot(n, eye),0.,1.);
  float solar = dot(n,sun);
  float continent = 0., relief, terrain, ocean = 0.;
  vec3 base;
  #if WORLD == 1
    float flow = fb(p*vec3(5.5,2.2,5.5));
    float shear = fb(p*vec3(10.,1.9,10.) + flow);
    float latitude = q.y + (flow-.5)*.20 + (shear-.48)*.055;
    float band = .5 + .5*sin(latitude*31.2 + .61*sin(latitude*17.6));
    float filament = .5 + .5*sin(latitude*183. + 3.8*shear);
    terrain = .64*band + .12*filament + .24*shear;
    base = mix(lowColor,highColor,smoothstep(.04,.95,terrain));
    base = mix(base,vec3(.52,.19,.10),.27*smoothstep(.52,.77,shear));
    relief = .035*shear;
  #else
    float warp = fb(p*2.6);
    continent = fb(p*4.25 + vec3(warp*1.8,-warp,warp*2.3));
    terrain = fb(q*(13.4 + continent*6.7) + warp*3. + seed);
    float strata = n3(p*67. + terrain*1.85);
    relief = terrain*.19 + strata*.04 + continent*.25;
    #if WORLD == 0 || WORLD == 3 || WORLD == 4
      float coast = .492 + .018*sin(q.x*5.5 + seed);
      float land = smoothstep(coast-.025,coast+.012,continent);
      ocean = 1.-land;
      float shallows = smoothstep(coast-.08,coast,continent)*ocean;
      vec3 water = mix(lowColor*(.43 + .36*terrain),lowColor*2.6 + air*.10,shallows);
      float mountain = smoothstep(.55,.85,continent + terrain*.31);
      vec3 earth = highColor*mix(.37,1.10,smoothstep(.35,.72,terrain));
      earth = mix(earth,mix(highColor,vec3(.57,.59,.64),.38),mountain*.56);
      base = mix(water,earth,land);
      float snowLine = .76 - mountain*.14 - .11*(terrain-.4);
      #if WORLD == 3
        snowLine -= .29;
      #endif
      float frost = smoothstep(snowLine-.045,snowLine+.03,abs(q.y) + .13*warp);
      base = mix(base,vec3(.38,.44,.51)*(.5+.58*terrain),frost*(.74+.26*land));
      relief *= max(land,frost*.45);
    #elif WORLD == 2
      float craters = 0., ejecta = 0.;
      for (int i = 0; i < 12; ++i) {
        float a = float(i)*2.39996 + seed;
        float z = (float(i)+.7)/6.0 - 1.0;
        vec3 crater = vec3(cos(a)*sqrt(1.-z*z),z,sin(a)*sqrt(1.-z*z));
        float cr = .056 + .19*hash3(vec3(float(i),seed,2.));
        float d = length(q-crater)/cr + .13*(terrain-.46);
        float lip = (d-1.)*8.;
        craters += .11*exp(-lip*lip) - .32*(1.-smoothstep(.60,.96,d));
        ejecta += .18*exp(-d*d*.3481)*smoothstep(.26,.69,strata);
      }
      relief += craters*.20;
      base = mix(lowColor*.77,highColor,smoothstep(.23,.77,terrain+continent*.22+craters));
      base += vec3(.65,.54,.47)*ejecta;
    #else
      base = mix(lowColor*.36,highColor,smoothstep(.31,.73,terrain));
    #endif
  #endif

  // Reconstruct tangent gradients in screen space to light the terrain relief.
  vec3 dx = dFdx(world)/radius, dy = dFdy(world)/radius;
  vec3 rx = cross(dy,n), ry = cross(n,dx);
  float det = dot(dx,rx);
  vec3 gradient = (dFdx(relief)*rx + dFdy(relief)*ry) * sign(det);
  vec3 bumped = normalize(n - .022*gradient/max(abs(det),.000001));
  float direct = max(dot(bumped,sun),0.) * smoothstep(-.06,.13,solar);
  if (hasRings > .5) {
    float incidence = dot(localSun,ringNormal);
    float ray = -dot(dir,ringNormal)/(incidence + (incidence < 0. ? -.0001 : .0001));
    direct *= 1. - .68*step(0.,ray)*ringsAt(length(dir + max(ray,0.)*localSun));
  }
  vec3 rgb = base*(.016 + .026*limb + 1.04*direct);
  rgb += base*air*.10*smoothstep(-.6,.21,solar);
  float specular = pow(max(0.,dot(reflect(-sun,bumped),eye)),65.);
  rgb += vec3(.72,.85,1.)*ocean*(specular*1.4 + (1.-limb)*max(solar,0.)*.052);
  #if WORLD == 0 || WORLD == 4
    float city = smoothstep(.56,.75,terrain + continent*.21);
    float shore = 1.-smoothstep(.016,.17,abs(continent-.536));
    float grid = n3(p*204. + terrain*24.);
    float density = smoothstep(.62,.88,grid + .12*city);
    rgb += emission*density*density*city*shore*(1.-ocean)*(1.-smoothstep(-.34,.045,solar))*(1.1+1.8*limb);
  #elif WORLD == 5
    float fault = abs(n3(p*8.+terrain*.49)-.47);
    float line = 1.-smoothstep(.003,.026,fault);
    float ash = smoothstep(.46,.62,continent)*smoothstep(.32,.59,terrain);
    rgb += emission*line*ash*(1.65 + 1.6*(1.-max(solar,0.)));
  #endif
  #if WORLD == 0 || WORLD == 3 || WORLD == 4 || WORLD == 5
    vec3 winds = rotateY(dir,time*.013) + seed + 27.;
    float stream = fb(winds*vec3(4.6,7.,4.6));
    vec3 vaporSpace = winds*vec3(9.4,14.,9.4) + vec3(stream*3.6,-stream*4.9,stream*4.8);
    float vapor = fb(vaporSpace)*.61 + stream*.39;
    float wisps = n3(vaporSpace*7.5)*.048;
    float clouds = smoothstep(.50,.672,vapor+wisps)*cloudAmount;
    float shade = max(0.,fb(vaporSpace+localSun*.28)*.61+stream*.39-vapor);
    vec3 lit = vec3(.73,.8,.9)*(.023+max(0.,solar+.046)*(1.08-shade*5.2));
    rgb = mix(rgb,lit + air*.11*smoothstep(-.37,.09,solar),clouds);
  #endif
  rgb += air*pow(1.-limb,3.4)*smoothstep(-.58,.58,solar+.12)*1.08*haze;
  // Keep the night side black, with a thin sunlit scattering layer.
  rgb += vec3(1.,.61,.31)*pow(1.-limb,12.)*smoothstep(-.08,.57,solar)*.57;
  #ifdef HERO
    #if WORLD == 1
      #ifdef DISTANT
        rgb *= .065 + .14*pow(1.-limb,3.);
      #else
        rgb *= .29;
      #endif
    #elif WORLD == 0
      rgb *= .68;
    #endif
  #endif
  gl_FragColor = vec4(max(rgb,0.),fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const atmosphere = `
uniform vec3 sun, air;
uniform float fade, haze;
varying vec3 local, world, worldNormal, center, localSun;
varying float radius;
void main() {
  float solidRadius = radius/1.062;
  vec3 ray = normalize(world-cameraPosition);
  // Use the ray's cross product with the center vector for a stable tangent
  // distance at the long viewing distances used by the battlefield.
  vec3 tangent = cross((cameraPosition-center)/solidRadius, ray);
  float h2 = dot(tangent,tangent);
  float shell = sqrt(max(1.062*1.062-h2,0.));
  float ground = sqrt(max(1.-h2,0.));
  float path = max(shell-ground,0.) * (h2>1. ? 1.85 : 1.);
  float height = max(0.,sqrt(h2)-1.);
  vec3 sampleDir = normalize(world-center+solidRadius*ray*(path*.60));
  float sunrise = dot(sampleDir,sun);
  float scatter = (.12+.88*smoothstep(.62,1.,h2))*exp(-height*128.)*(1.-exp(-path*4.8));
  float phase = .25+.50*pow(.5+.5*dot(ray,-sun),2.);
  float daylight = smoothstep(-.52,.36,sunrise+.09);
  float limb = pow(max(0.,1.-abs(dot(normalize(worldNormal),-ray))),2.2);
  vec3 rgb = air*(1.5+2.7*limb) + vec3(.055,.067,.093)*limb;
  gl_FragColor = vec4(rgb,min(.95,fade*haze*phase*daylight*scatter));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
const ringVertex = `
varying vec2 radial;
varying vec3 offset, ringFacing;
void main() {
  radial = position.xy;
  offset = mat3(modelMatrix)*vec3(position.xy,0.)/length(modelMatrix[0].xyz);
  ringFacing = normalize(modelMatrix[2].xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}
`
const ringFragment = `
uniform vec3 tint, sun;
uniform float fade, density;
varying vec2 radial;
varying vec3 offset, ringFacing;
${profile}
void main() {
  float r = length(radial);
  float occultation = dot(offset,sun);
  float shadow = smoothstep(.955,1.045,length(offset - sun*occultation));
  shadow = mix(.18,1.,mix(shadow,1.,smoothstep(-.06,.06,occultation)));
  float detail = .83+.18*sin(r*35.)+.13*sin(r*121.);
  vec3 color = tint*detail*shadow*(.55+.92*abs(dot(sun,normalize(ringFacing))));
  color += vec3(.19,.25,.39)*.15;
  gl_FragColor = vec4(color,ringsAt(r)*fade*density);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
const rockVertex = `
varying vec3 rockNormal, rockLocal;
void main() {
  vec4 pos = instanceMatrix*vec4(position,1.);
  rockNormal = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
  rockLocal = position + instanceMatrix[3].xyz;
  gl_Position = projectionMatrix*modelViewMatrix*pos;
}
`
const rockFragment = `
uniform vec3 sun, tint;
uniform float fade;
varying vec3 rockNormal, rockLocal;
${noise}
void main() {
  float relief = n3(rockLocal*17.2)*.47+n3(rockLocal*5.7)*.53;
  vec3 rgb = tint*(.58+.76*relief)*(.09+1.36*max(0.,dot(normalize(rockNormal),sun)));
  gl_FragColor = vec4(rgb,fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function addRocks(system, worldIndex, count, fade, tilt) {
  const belt = new THREE.Group()
  belt.quaternion.copy(tilt)
  system.add(belt)
  const mesh = new THREE.InstancedMesh(asteroid, new THREE.ShaderMaterial({
    vertexShader: rockVertex,
    fragmentShader: rockFragment,
    uniforms: { lattice: { value: weather }, sun: { value: SUN }, tint: { value: new THREE.Color(worldIndex === 1 ? '#987e6a' : '#627085') }, fade },
  }), count)
  const transform = new THREE.Object3D()
  let seed = worldIndex * 811 + 349
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2
    const orbit = 1.92 + .51 * random() + .11 * Math.cos(angle * 5)
    transform.position.set(Math.cos(angle) * orbit, Math.sin(angle) * orbit, (random() - .5) * .145)
    transform.rotation.set(random() * 6, random() * 6, random() * 6)
    const size = .002 + .019 * Math.pow(random(), 4)
    transform.scale.set(size * (1 + random() * .7), size * (.7 + random() * .55), size)
    transform.updateMatrix()
    mesh.setMatrixAt(i, transform.matrix)
  }
  mesh.computeBoundingSphere()
  belt.add(mesh)
  return mesh
}

export function makeWorld(index, radius, loadingManager, hero = false, distant = false) {
  const styleIndex = ((Math.trunc(index) % PALETTES.length) + PALETTES.length) % PALETTES.length
  const [low, high, air, emission, haze, clouds, ringTint] = PALETTES[styleIndex]
  const world = new THREE.Group()
  const system = new THREE.Group()
  const ringNormal = hero ? RING : TACTICAL_RING
  const tilt = new THREE.Quaternion().setFromUnitVectors(RING_AXIS, ringNormal)
  system.scale.setScalar(radius)
  world.add(system)
  const uniforms = {
    lattice: { value: weather },
    sun: { value: SUN },
    time: { value: 0 },
    fade: { value: 1 },
    seed: { value: 1.763 + styleIndex * 8.619 },
    lowColor: { value: new THREE.Color(low) },
    highColor: { value: new THREE.Color(high) },
    air: { value: new THREE.Color(air) },
    emission: { value: new THREE.Color(emission) },
    cloudAmount: { value: clouds },
    haze: { value: distant ? haze * .5 : haze },
    ringNormal: { value: ringNormal },
    hasRings: { value: ringTint ? 1 : 0 },
  }
  const geometry = hero ? closeSphere : sphere
  const solid = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: surface,
    defines: { WORLD: styleIndex, HERO: hero, DISTANT: distant },
    uniforms,
  }))
  system.add(solid)

  const shell = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: atmosphere,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }))
  shell.scale.setScalar(1.062)
  shell.renderOrder = 2
  system.add(shell)
  if (ringTint) {
    const bands = new THREE.Mesh(ring, new THREE.ShaderMaterial({
      vertexShader: ringVertex,
      fragmentShader: ringFragment,
      uniforms: { density: { value: distant ? .055 : hero ? .28 : .21 }, sun: uniforms.sun, tint: { value: new THREE.Color(ringTint) }, fade: uniforms.fade },
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
    }))
    bands.quaternion.copy(tilt)
    bands.renderOrder = 1
    system.add(bands)
  }
  const rocks = !distant && (ringTint || styleIndex === 2)
    ? addRocks(system, styleIndex, hero ? 116 : 28, uniforms.fade, tilt)
    : null
  world.userData.tick = (timeSec, opacity = 1) => {
    const fade = THREE.MathUtils.clamp(opacity, 0, 1)
    system.visible = fade > .001
    uniforms.time.value = timeSec
    uniforms.fade.value = fade
    solid.material.transparent = fade < .999
    if (rocks) {
      rocks.material.transparent = solid.material.transparent
      rocks.rotation.z = timeSec * .013
    }
  }
  return world
}

export class OrbitalBodies {
  constructor(scene, loadingManager) {
    this.root = new THREE.Group()
    this.root.name = 'Tactical worlds'
    scene.add(this.root)
    this.loadingManager = loadingManager
    this.worlds = new Map()
  }

  update(state, timeSeconds, dtSeconds, reveal = 1) {
    const present = new Set()
    const perSystem = new Map()
    for (const planet of state?.planets ?? []) {
      if (!(planet.r > 0)) continue
      present.add(planet.id)
      const orbit = perSystem.get(planet.sys) || 0
      perSystem.set(planet.sys, orbit+1)
      const kind = ((ZONES[planet.sys] ?? planet.id) + orbit*5) % 6
      let world = this.worlds.get(planet.id)
      if (world && (world.userData.kind !== kind || world.userData.r !== planet.r)) {
        this.root.remove(world)
        world.traverse(obj => {
          obj.material?.dispose()
          if (obj.isInstancedMesh) obj.dispose()
        })
        world = null
      }
      if (!world) {
        world = makeWorld(kind, planet.r * 1.015, this.loadingManager)
        world.userData.kind = kind
        world.userData.r = planet.r
        world.name = planet.name
        world.rotation.y = planet.id * .94
        this.worlds.set(planet.id, world)
        this.root.add(world)
      }
      world.visible = true
      world.position.set(planet.x, -planet.r * .46, planet.y)
      world.userData.tick(timeSeconds + planet.id * 53, reveal)
    }
    for (const [id, world] of this.worlds) {
      if (!present.has(id)) world.visible = false
    }
  }
}
