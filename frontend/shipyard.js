import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ROLES = {
  flagship: {
    file: 'flagship_hero.glb',
    alloy: 0x535758, edge: 0x787572, inset: 0x333d43, trim: 0x8a7351,
    window: 0x81b6c2, running: 0xf1c080, registry: '01',
    plumes: [[-.085, .013, .488, .041], [.085, .013, .488, .041],
      [-.085, -.05, .485, .029], [.085, -.05, .485, .029]],
    // Each section defines z, half-width, crown height, and shoulder height.
    crown: [[-.488, .011, .016, .001], [-.40, .045, .038, .01], [-.17, .087, .073, .028],
      [.035, .092, .102, .047], [.137, .098, .149, .095], [.209, .065, .212, .155],
      [.264, .055, .167, .112], [.355, .056, .094, .046], [.46, .055, .062, .025]],
    shoulder: [[-.39, .021, .042, .021, .005], [-.28, .062, .071, .052, .016],
      [-.09, .098, .059, .047, .025], [.063, .134, .091, .067, .029],
      [.163, .162, .139, .087, .06], [.25, .175, .134, .082, .046],
      [.33, .143, .093, .073, .026], [.428, .109, .061, .055, .017]],
  },
  escort: {
    file: 'escort_hero.glb',
    alloy: 0x485860, edge: 0x607179, inset: 0x313d43, trim: 0x648f8e,
    window: 0x8cd6dc, running: 0xdac799, registry: '23',
    plumes: [[-.093, .038, .488, .046], [.093, .038, .488, .046]],
    crown: [[-.493, .019, .025, .003], [-.37, .045, .062, .027], [-.26, .067, .1, .054],
      [-.157, .074, .111, .069], [.046, .061, .109, .068],
      [.108, .073, .111, .053], [.26, .062, .096, .043], [.408, .038, .046, .021]],
    shoulder: [[-.3, .072, .022, .048, .013], [-.201, .212, .045, .073, .009],
      [-.148, .333, .049, .066, .016], [-.023, .425, .039, .061, .012],
      [.084, .431, .039, .06, .004], [.2, .378, .042, .058, .008],
      [.26, .24, .04, .073, .017], [.38, .133, .032, .115, .039],
      [.468, .103, .036, .084, .023]],
  },
  enemy: {
    file: 'enemy_cruiser.glb',
    alloy: 0x51494b, edge: 0x716061, inset: 0x392e35, trim: 0x9c604c,
    window: 0xe79a78, running: 0xed6650, registry: '59',
    plumes: [[-.091, .011, .485, .04], [.091, .011, .485, .04], [0, -.061, .49, .035]],
    crown: [[-.424, .013, .036, -.003], [-.32, .03, .07, .024], [-.215, .046, .087, .041],
      [-.118, .048, .102, .049], [.04, .066, .105, .057], [.17, .08, .131, .074],
      [.263, .085, .175, .101], [.326, .072, .153, .079], [.427, .038, .097, .033]],
    shoulder: [[-.491, .057, .012, .015, -.008], [-.405, .101, .021, .04, .004],
      [-.296, .129, .053, .075, .019], [-.202, .145, .048, .1, .023],
      [-.111, .106, .049, .088, .024], [.095, .136, .033, .064, .011],
      [.219, .181, .067, .124, .026], [.302, .197, .057, .134, .012],
      [.377, .159, .042, .117, .014], [.49, .095, .054, .07, .013]],
  },
};

class Surface {
  position = [];
  colors = [];

  triangle(a, b, c, color) {
    this.position.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(color.r, color.g, color.b);
  }

  quad(a, b, c, d, color) {
    this.triangle(a, b, c, color);
    this.triangle(a, c, d, color);
  }

  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }
}

function section(z, x, w, high, low, base) {
  return [[x - w, base, z], [x - w, low, z], [x - w * .58, high, z],
    [x + w * .58, high, z], [x + w, low, z], [x + w, base, z]];
}

function armoredLoft(surface, rows, palette) {
  const facets = [palette.inset, palette.edge, palette.alloy, palette.edge, palette.inset];
  rows.slice(0, -1).forEach((a, index) => {
    const b = rows[index + 1];
    for (let side = 0; side < facets.length; side++) {
      const color = facets[side].clone().multiplyScalar(index % 2 ? .90 : 1);
      surface.quad(a[side], b[side], b[side + 1], a[side + 1], color);
    }
    surface.quad(a[0], a[5], b[5], b[0], palette.inset);
  });
  const a = rows[0];
  const b = rows.at(-1);
  for (let i = 1; i < 5; i++) {
    surface.triangle(a[0], a[i], a[i + 1], palette.edge);
    surface.triangle(b[0], b[i + 1], b[i], palette.inset);
  }
}

function patch(surface, a, b, side, u0, u1, v0, v1, color) {
  // Match the triangles of the parent facet even when consecutive sections twist.
  const point = (u, v) => {
    const p = a[side].map((value, i) => value * (1 - Math.max(u, v))
      + a[side + 1][i] * Math.max(0, u - v) + b[side][i] * Math.max(0, v - u)
      + b[side + 1][i] * Math.min(u, v));
    p[1] += .0009;
    return p;
  };
  const corners = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
  for (const half of [-1, 1]) {
    const vertices = [];
    for (let i = 0; i < corners.length; i++) {
      const [u, v] = corners[i];
      const [nextU, nextV] = corners[(i + 1) % corners.length];
      const side = half * (u - v);
      const nextSide = half * (nextU - nextV);
      if (side >= 0) vertices.push(point(u, v));
      if (side * nextSide < 0) {
        const intersection = THREE.MathUtils.lerp(u, nextU, side / (side - nextSide));
        vertices.push(point(intersection, intersection));
      }
    }
    for (let i = 1; i < vertices.length - 1; i++) {
      surface.triangle(vertices[0], vertices[i], vertices[i + 1], color);
    }
  }
}

function decorate(armor, lamps, rows, palette, main) {
  for (let row = 1; row < rows.length - 1; row++) {
    const a = rows[row];
    const b = rows[row + 1];
    // Recessed seams, cladding edge breaks and service marks follow the slope of each facet.
    for (let side = 1; side <= 3; side++) {
      patch(armor, a, b, side, .034, .966, .048, .069, palette.inset);
      if (side !== 2) {
        patch(armor, a, b, side, .18, .247, .137, .88, row % 3 ? palette.inset : palette.trim);
        patch(armor, a, b, side, .74, .79, .21, .75, palette.trim);
        for (let light = 0; light < 9; light++) {
          const v = .19 + light * .069;
          const u = side === 1 ? .55 : .45;
          patch(lamps, a, b, side, u, u + .08, v, v + .021,
            light % 5 ? palette.window.clone().multiplyScalar(.57 + (light % 3) * .21) : palette.running);
        }
      }
    }
    if (!main) {
      for (let tick = 0; tick < 3; tick++) {
        patch(armor, a, b, 2, .13 + tick * .17, .20 + tick * .17, .21, .253, palette.trim);
      }
    }
  }
}

const DIGITS = {
  0: [0, 1, 2, 3, 4, 5], 1: [1, 2], 2: [0, 1, 6, 4, 3],
  3: [0, 1, 2, 3, 6], 5: [0, 5, 6, 2, 3], 9: [0, 5, 1, 2, 3, 6],
};
const BARS = [
  [.13, .87, .06, .14], [.78, .89, .14, .48], [.78, .89, .52, .87],
  [.13, .87, .87, .95], [.1, .21, .52, .87], [.1, .21, .14, .48], [.13, .87, .46, .54],
];

function registry(armor, a, b, palette, value) {
  const paint = palette.trim.clone().lerp(palette.edge, .44).multiplyScalar(1.23);
  [...value].forEach((digit, index) => {
    for (const bar of DIGITS[digit]) {
      const [u0, u1, v0, v1] = BARS[bar];
      patch(armor, a, b, 2, .215 + index * .27 + u0 * .22, .215 + index * .27 + u1 * .22,
        .23 + v0 * .48, .23 + v1 * .48, paint);
    }
  });
  patch(armor, a, b, 2, .21, .71, .75, .79, paint);
}

function nozzle(surface, lamps, [x, y, z, radius], palette) {
  const bands = [[-.034, 1.06], [-.022, 1.15], [-.009, 1.15], [.0015, .99],
    [.006, .88], [-.006, .71], [-.025, .61]];
  const rings = bands.map(([depth, width]) => Array.from({ length: 16 }, (_, i) => {
    const angle = (i + .5) * Math.PI / 8;
    return [x + Math.cos(angle) * radius * width, y + Math.sin(angle) * radius * width, z + depth];
  }));
  for (let band = 0; band < bands.length - 1; band++) {
    for (let i = 0; i < 16; i++) {
      const next = (i + 1) % 16;
      const color = [palette.inset, palette.alloy, palette.edge, palette.trim, palette.inset, palette.inset][band];
      surface.quad(rings[band][i], rings[band][next], rings[band + 1][next], rings[band + 1][i],
        i % 4 === 0 ? color : color.clone().multiplyScalar(.8));
    }
  }
  const plasma = new THREE.Color().setRGB(1.8, 3.8, 5.4);
  const core = rings[6].map(([rx, ry]) => [x + (rx - x) * .64, y + (ry - y) * .64, z - .001]);
  const collar = rings[6].map(([rx, ry]) => [rx, ry, z - .003]);
  for (let i = 0; i < 16; i++) {
    const next = (i + 1) % 16;
    lamps.quad(core[i], collar[i], collar[next], core[next], palette.window);
    lamps.triangle([x, y, z + .001], core[i], core[next], plasma);
  }
}

function tube(surface, origin, end, r0, r1, color, faces = 6) {
  const start = new THREE.Vector3(...origin);
  const stop = new THREE.Vector3(...end);
  const axis = stop.clone().sub(start).normalize();
  const tangent = new THREE.Vector3(1, .31, .14).cross(axis).normalize();
  const bitangent = axis.clone().cross(tangent);
  const rim = (p, r, i) => {
    const a = i * Math.PI * 2 / faces;
    return p.clone().addScaledVector(tangent, r * Math.cos(a))
      .addScaledVector(bitangent, r * Math.sin(a)).toArray();
  };
  for (let i = 0; i < faces; i++) {
    surface.quad(rim(start, r0, i), rim(start, r0, i + 1), rim(stop, r1, i + 1), rim(stop, r1, i),
      i % 2 ? color : color.clone().multiplyScalar(.76));
  }
}

function flagshipDetails(armor, lamps, palette, model) {
  const ray = new THREE.Raycaster();
  model?.updateMatrixWorld(true);
  const deck = (x, z, fallback) => {
    if (!model) return fallback;
    ray.set(new THREE.Vector3(x, .45, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(model, true)[0]?.point.y ?? fallback;
  };
  // The shoulder fittings are split into parallel capped rails with open cooling slots.
  for (const sign of [-1, 1]) {
    for (const [z, x, width, length] of [
      [-.33, .04, .012, .10], [-.195, .083, .012, .106], [-.049, .094, .018, .12],
      [.091, .128, .021, .10], [.208, .176, .023, .103], [.327, .113, .014, .102],
    ]) {
      const climb = (u, lateral) => deck(sign * (x + lateral + .017 * u), z + length * u, .022);
      for (const strip of [-1, 1]) {
        const offset = strip * width * .57;
        const rows = [-.49, -.35, .27, .47].map((u, i) => {
          const high = climb(u, offset) + .011 + (i % 3 ? .007 : 0);
          return section(z + length * u, sign * (x + offset + .017 * u),
            width * (i % 3 ? .45 : .19), high, high - .009, high - .021);
        });
        armoredLoft(armor, rows, palette);
        for (let i = 0; i < 6; i++) {
          const v = .07 + i * .148;
          patch(lamps, rows[1], rows[2], sign > 0 ? 3 : 1, .25, .51, v, v + .049, palette.window);
        }
      }
      for (let i = 0; i < 6; i++) {
        const u = -.27 + i * .093;
        const from = sign * (x - width * .67 + .017 * u);
        const to = sign * (x + width * .67 + .017 * u);
        const rz = z + length * u;
        tube(armor, [from, climb(u, -width * .6) + .013, rz],
          [to, climb(u, width * .6) + .013, rz + .002], .0021, .0029, palette.edge);
      }
    }

    // Raised outriggers leave the original side plating visible below the fins.
    const finY = deck(sign * .15, .238, .064);
    for (const [z, reach] of [[.126, .219], [.201, .255], [.272, .228]]) {
      const rows = [
        section(z - .026, sign * .158, .007, finY + .005, finY - .002, finY - .02),
        section(z, sign * (.15 + reach) / 2, (reach - .15) / 2, finY + .007, finY - .008, finY - .025),
        section(z + .019, sign * (reach - .028), .027, finY, finY - .009, finY - .02),
        section(z + .043, sign * .168, .007, finY - .011, finY - .018, finY - .025),
      ];
      armoredLoft(armor, rows, palette);
      patch(armor, rows[1], rows[2], 2, .18, .83, .65, .75, palette.trim);
      patch(lamps, rows[1], rows[2], sign > 0 ? 3 : 1, .25, .63, .46, .57, palette.running);
    }
  }

  // Independent sensor platforms sit between the existing bridge and its engine stacks.
  for (const [x, z, short] of [[-.035, .176, .046], [.028, .158, .041],
    [0, .221, .079], [-.015, .257, .056], [.046, .292, .039]]) {
    const y = deck(x, z, .115);
    const tip = [x + .006, y + short, z - .009];
    tube(armor, [x, y - .006, z], [x, y + .018, z], .009, .0041, palette.alloy, 8);
    tube(armor, [x, y + .014, z], tip, .0035, .0012, palette.edge);
    tube(armor, [x - .014, y + short * .58, z - .005],
      [x + .019, y + short * .58, z - .005], .0015, .0019, palette.trim);
    tube(lamps, tip, [tip[0], tip[1] + .004, tip[2]], .0019, .0013, palette.running);
  }
  const markerY = deck(0, -.275, .035) + .004;
  const plate = [
    section(-.309, 0, .019, markerY - .003, markerY - .005, markerY - .015),
    section(-.297, 0, .029, markerY + .003, markerY - .004, markerY - .014),
    section(-.238, 0, .032, markerY + .017, markerY + .010, markerY - .014),
    section(-.226, 0, .021, markerY + .012, markerY + .005, markerY - .014),
  ];
  armoredLoft(armor, plate, palette);
  registry(armor, plate[1], plate[2], palette, '01');
}

function hullFinish(shader) {
  shader.vertexShader = 'varying vec3 vAlloyPosition;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nvAlloyPosition = position;');
  shader.fragmentShader = 'varying vec3 vAlloyPosition;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    vec3 p = vAlloyPosition;
    float rail = p.x + .29 * p.y;
    vec2 grid = vec2(rail * 26.0, p.z * 16.0);
    grid.y += .5 * mod(floor(grid.x), 2.0);
    vec2 cell = fract(grid);
    vec2 aa = max(fwidth(vec2(rail * 26.0, p.z * 16.0)), vec2(.003));
    vec2 seam = 1.0 - smoothstep(vec2(.009), vec2(.021) + aa, min(cell, 1.0 - cell));
    vec2 lip = 1.0 - smoothstep(vec2(.01), vec2(.025) + aa, abs(cell - vec2(.043)));
    float resolution = 1.0 - smoothstep(.018, .12, max(aa.x, aa.y));
    float lot = fract(sin(dot(floor(grid), vec2(97.73, 79.11))) * 19783.31);
    vec2 anchor = vec2((cell.x - .104) * 3.4, (fract(cell.y * 6.0) - .5) * .36);
    float rivet = (1.0 - smoothstep(.018, .047 + max(aa.x, aa.y), length(anchor)))
      * (resolution * resolution);
    float scratches = sin(dot(p, vec3(73.0, 2231.0, 629.0))) *
      (1.0 - smoothstep(.00014, .00125, fwidth(p.z)));
    float frost = sin(dot(p, vec3(53.0, 39.0, 92.0))) * sin(dot(p, vec3(128.0, -53.0, 84.0)));
    float plates = resolution * (.20 * (lot - .5) - .48 * max(seam.x, seam.y) + .12 * max(lip.x, lip.y));
    diffuseColor.rgb *= 1.25 + plates + .16 * rivet + .026 * scratches + .097 * frost;
    `).replace('#include <opaque_fragment>', `
      float rimFactor=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
      outgoingLight+=vec3(.115,.17,.22)*rimFactor+diffuseColor.rgb*.07;
      #include <opaque_fragment>
    `).replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + .09 * frost + .07 * (lot - .5) * resolution, .43, .91);');
}

function armorKit(config, model) {
  const palette = Object.fromEntries(['alloy', 'edge', 'inset', 'trim', 'window', 'running']
    .map(name => [name, new THREE.Color(config[name])]));
  const armor = new Surface();
  const lamps = new Surface();
  const crown = config.crown.map(([z, w, y, low]) => section(z, 0, w, y, low, low - .027));
  if (config === ROLES.flagship && model) {
    flagshipDetails(armor, lamps, palette, model);
  } else {
    armoredLoft(armor, crown, palette);
    decorate(armor, lamps, crown, palette, true);
    registry(armor, crown[1], crown[2], palette, config.registry);
    for (const side of [-1, 1]) {
      const plates = config.shoulder.map(([z, x, w, high, low]) => section(z, x * side, w, high, low, low - .026));
      armoredLoft(armor, plates, palette);
      decorate(armor, lamps, plates, palette, false);
    }
  }
  config.plumes.forEach(pipe => nozzle(armor, lamps, pipe, palette));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    metalness: .65, roughness: .67,
    envMapIntensity: .63,
  });
  material.onBeforeCompile = hullFinish;
  return {
    armor: armor.mesh(material),
    lamps: lamps.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })),
  };
}

function createExhaust(config) {
  const volume = new THREE.CylinderGeometry(1, 1, 1, 16);
  volume.rotateX(Math.PI / 2);
  volume.translate(0, 0, .5);
  const phaseSource = volume.getAttribute('position');
  const position = [];
  const proxies = [];
  for (const pipe of config.plumes) {
    for (const index of volume.index.array) {
      const [x, y, z, radius] = pipe;
      position.push(x, y, z);
      proxies.push(phaseSource.getX(index), phaseSource.getY(index), phaseSource.getZ(index), radius);
    }
  }
  volume.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aProxy', new THREE.Float32BufferAttribute(proxies, 4));
  // The shader expands each proxy about its socket. CPU-side bounds include maximum boost.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, .99), .59);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uLength: { value: .25 }, uPower: { value: 1 }, uBoost: { value: 0 },
    },
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aProxy;
      uniform float uLength;
      uniform float uTime;
      varying vec3 vExit;
      varying vec3 vEye;
      varying float vPhase;
      void main() {
        vExit = aProxy.xyz;
        vPhase = position.x * 39.0 + position.y * 24.0;
        vec3 scale = vec3(aProxy.w * 1.16, aProxy.w * 1.16,
          uLength * (.90 + aProxy.w * 2.0 + .023 * sin(uTime * 18.0 + vPhase)));
        vEye = (inverse(modelViewMatrix)[3].xyz - position) / scale;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aProxy.xyz * scale, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPower;
      uniform float uTime;
      uniform float uBoost;
      varying vec3 vExit;
      varying vec3 vEye;
      varying float vPhase;
      void main() {
        vec3 eye = vEye - vExit;
        float dist = length(eye);
        vec3 ray = eye / max(dist, .00001);
        float a = max(dot(ray.xy, ray.xy), .000001);
        float b = dot(ray.xy, vExit.xy);
        float c = dot(vExit.xy, vExit.xy) - 1.0;
        float side = (sqrt(max(0.0, b*b - a*c)) - b) / a;
        float cap = (step(0.0, ray.z) - vExit.z) / (ray.z + .0000001);
        float span = max(0.0, min(dist, min(side, cap)));
        vec3 radiance = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          vec3 p = vExit + ray * ((float(i) + .5) * span / 12.0);
          float z = p.z;
          float flow = z * (42.0 - 8.0 * uBoost) - uTime * (12.0 + 11.0 * uBoost) + vPhase;
          vec2 swirl = .042 * z * vec2(sin(flow), cos(flow));
          float r = length(p.xy - swirl);
          float cone = mix(.48, .23, z) + .05 * sin(flow * .5);
          float fades = (1.0 - smoothstep(.37, 1.0, z)) * exp(-2.4 * z);
          float ion = exp(-pow(r / cone, 2.0)) * fades * (.85 + .15 * cos(flow));
          float sheath = (r - .38 - .16 * z) * 5.1;
          float rim = exp(-sheath * sheath) * fades * .20;
          float hot = exp(-r * r * (10.0 + 9.0 * z) - 9.0 * z);
          radiance += vec3(.085, .37, .88) * ion + vec3(.09, .28, .51) * rim
            + vec3(1.22, 1.64, 2.1) * hot;
        }
        vec3 light = radiance * span * uPower / 12.0;
        float coverage = min(1.0, sqrt(2.7 * light.b));
        gl_FragColor = vec4(light / max(coverage, .001), coverage);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Ion exhaust';
  return mesh;
}

function normalizeHull(scene, config) {
  const model = new THREE.Group();
  model.name = 'Hull substrate';
  model.add(scene);
  const bounds = new THREE.Box3().setFromObject(scene, true);
  const center = bounds.getCenter(new THREE.Vector3());
  scene.position.sub(center);
  model.scale.setScalar(1 / bounds.getSize(new THREE.Vector3()).z);
  scene.traverse(child => {
    if (!child.isMesh) return;
    const material = child.material.clone();
    material.color.setHex(config.alloy).lerp(new THREE.Color(0xb5bfbc), .48);
    material.normalScale.multiplyScalar(.6);
    material.roughness = .77;
    material.roughnessMap = null;
    material.metalness = .46;
    material.metalnessMap = null;
    material.envMapIntensity = .81;
    material.onBeforeCompile = hullFinish;
    child.material = material;
  });
  return model;
}

export class Shipyard {
  #templates = new Map();

  constructor(manager) {
    const loader = new GLTFLoader(manager);
    this.ready = Promise.all(Object.entries(ROLES).map(async ([role, config]) => {
      const template = new THREE.Group();
      this.#templates.set(role, template);
      const gltf = await loader.loadAsync(new URL(`./models/${config.file}`, import.meta.url).href).catch(error => {
        console.warn('[Shipyard] Hull substrate unavailable', error);
      });
      const model = gltf ? normalizeHull(gltf.scene, config) : null;
      const { armor, lamps } = armorKit(config, model);
      armor.name = 'Faceted cladding';
      lamps.name = 'Navigation and engine lights';
      template.add(armor, lamps, createExhaust(config));
      if (model) template.add(model);
    }));
  }

  build(role) {
    const modelRole = role === 'ally' ? 'escort' : role;
    const config = ROLES[modelRole];
    if (!config) throw new RangeError(`Unknown ship role: ${role}`);
    const ship = this.#templates.get(modelRole).clone(true);
    ship.name = role;
    ship.traverse(child => {
      if (child.isMesh) {
        const source = child.material;
        child.material = source.clone();
        child.material.onBeforeCompile = source.onBeforeCompile;
      }
    });

    const exhaust = ship.getObjectByName('Ion exhaust');
    const lamps = ship.getObjectByName('Navigation and engine lights');
    const uniforms = exhaust.material.uniforms;
    const standard = [];
    ship.traverse(child => {
      if (child.material?.isMeshStandardMaterial) standard.push(child.material);
    });
    ship.userData.drive = (time, throttle = 0, boost = 0, hit = 0) => {
      uniforms.uTime.value = time;
      uniforms.uBoost.value = boost;
      uniforms.uLength.value = .14 + .32 * throttle + .53 * boost;
      uniforms.uPower.value = 1.17 + .65 * throttle + .75 * boost;
      lamps.material.color.setScalar(.88 + .16 * throttle + .38 * boost);
      for (const material of standard) {
        material.emissive.setRGB(.40 * hit, .105 * hit, .055 * hit);
      }
    };
    ship.userData.drive(0);
    return ship;
  }
}
