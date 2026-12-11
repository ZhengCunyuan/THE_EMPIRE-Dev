/**
 * 《帝国余烬：暗林法则》THE EMPIRE
 * 精修初始界面 + 真 3D 实机 4 舰编队 + 3.0s 一镜到底「点火 → 驶过星门 → 透明显露真实广阔宇宙 → 镜头持续上移直入实战（零切屏）」
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const screenEl = document.getElementById('titleScreen');
const webglCanvas = document.getElementById('titleWebglCanvas');
const darkVeilEl = document.getElementById('titleDarkVeil');
const monolithRow = document.getElementById('empireMonolithRow');
const orbitRig = document.getElementById('titleOrbitRig');
const btnStart = document.getElementById('btnStartGame');
const btnLore = document.getElementById('btnOpenLore');
const btnReplay = document.getElementById('btnReplayIntro');
const btnCloseLore = document.getElementById('btnCloseLore');
const loreBackdrop = document.getElementById('loreModalBackdrop');
const btnAudioToggle = document.getElementById('btnAudioToggle');
const statusDot = document.getElementById('titleServerDot');
const statusText = document.getElementById('titleServerStatus');

if (screenEl && webglCanvas) {
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
  const easeInCubic = (t) => t * t * t;
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  /* ==================== 1. 分笔画 3D 旋转 "THE EMPIRE" 标题 ==================== */
  const TITLE_TEXT = 'THE EMPIRE';
  const LETTER_STROKES = {
    T: [
      { clip: 'polygon(30% 12%, 70% 12%, 70% 125%, 30% 125%)', sx: 0, sy: 95, sz: 200, srx: 125, sry: -290, srz: -60, dt: 0.00 },
      { clip: 'polygon(-25% -25%, 125% -25%, 125% 24%, -25% 24%)', sx: -44, sy: -95, sz: -190, srx: -210, sry: 220, srz: 75, dt: 0.14 },
    ],
    H: [
      { clip: 'polygon(-25% -25%, 38% -25%, 38% 125%, -25% 125%)', sx: -100, sy: -30, sz: 220, srx: 100, sry: -310, srz: -65, dt: 0.00 },
      { clip: 'polygon(62% -25%, 125% -25%, 125% 125%, 62% 125%)', sx: 100, sy: 30, sz: -200, srx: -100, sry: 310, srz: 65, dt: 0.10 },
      { clip: 'polygon(24% 38%, 76% 38%, 76% 62%, 24% 62%)', sx: 0, sy: 0, sz: 250, srx: 230, sry: -195, srz: 105, dt: 0.20 },
    ],
    E: [
      { clip: 'polygon(-25% -25%, 36% -25%, 36% 125%, -25% 125%)', sx: -88, sy: 22, sz: 210, srx: 90, sry: -300, srz: -55, dt: 0.00 },
      { clip: 'polygon(26% -25%, 125% -25%, 125% 25%, 26% 25%)', sx: 82, sy: -86, sz: -185, srx: -210, sry: 240, srz: 80, dt: 0.09 },
      { clip: 'polygon(26% 37%, 110% 37%, 110% 62%, 26% 62%)', sx: 108, sy: 0, sz: 225, srx: 195, sry: -260, srz: -85, dt: 0.17 },
      { clip: 'polygon(26% 74%, 125% 74%, 125% 125%, 26% 125%)', sx: 82, sy: 88, sz: -180, srx: 210, sry: 260, srz: -75, dt: 0.24 },
    ],
    M: [
      { clip: 'polygon(-25% -25%, 25% -25%, 25% 125%, -25% 125%)', sx: -110, sy: 28, sz: 200, srx: 90, sry: -320, srz: -60, dt: 0.00 },
      { clip: 'polygon(75% -25%, 125% -25%, 125% 125%, 75% 125%)', sx: 110, sy: 28, sz: 200, srx: 90, sry: 320, srz: 60, dt: 0.05 },
      { clip: 'polygon(12% -25%, 34% -25%, 54% 96%, 45% 118%, 16% 30%)', sx: -50, sy: -105, sz: -215, srx: -175, sry: -250, srz: -115, dt: 0.14 },
      { clip: 'polygon(66% -25%, 88% -25%, 84% 30%, 55% 118%, 46% 96%)', sx: 50, sy: -105, sz: -215, srx: -175, sry: 250, srz: 115, dt: 0.19 },
    ],
    P: [
      { clip: 'polygon(-25% -25%, 42% -25%, 42% 125%, -25% 125%)', sx: -86, sy: 50, sz: 210, srx: 110, sry: -300, srz: -60, dt: 0.00 },
      { clip: 'polygon(32% -25%, 125% -25%, 125% 63%, 32% 63%)', sx: 98, sy: -72, sz: -200, srx: -180, sry: 280, srz: 100, dt: 0.14 },
    ],
    I: [
      { clip: 'polygon(-25% -25%, 125% -25%, 125% 21%, -25% 21%)', sx: 0, sy: -90, sz: -175, srx: -220, sry: 230, srz: 75, dt: 0.10 },
      { clip: 'polygon(-25% 16%, 125% 16%, 125% 84%, -25% 84%)', sx: 0, sy: 0, sz: 235, srx: 85, sry: -320, srz: -45, dt: 0.00 },
      { clip: 'polygon(-25% 79%, 125% 79%, 125% 125%, -25% 125%)', sx: 0, sy: 90, sz: -175, srx: 220, sry: -230, srz: -75, dt: 0.18 },
    ],
    R: [
      { clip: 'polygon(-25% -25%, 38% -25%, 38% 125%, -25% 125%)', sx: -92, sy: 24, sz: 210, srx: 100, sry: -305, srz: -55, dt: 0.00 },
      { clip: 'polygon(28% -25%, 125% -25%, 125% 58%, 28% 58%)', sx: 92, sy: -78, sz: -200, srx: -175, sry: 275, srz: 95, dt: 0.10 },
      { clip: 'polygon(34% 48%, 74% 48%, 125% 125%, 48% 125%)', sx: 105, sy: 95, sz: 230, srx: 175, sry: -265, srz: -120, dt: 0.20 },
    ],
  };

  function buildMonolithTitle() {
    if (!monolithRow) return;
    monolithRow.innerHTML = '';
    const chars = Array.from(TITLE_TEXT);
    const centerIdx = (chars.length - 1) * 0.5;

    chars.forEach((ch, idx) => {
      if (ch === ' ') {
        const sp = document.createElement('span');
        sp.className = 'monolith-space';
        sp.setAttribute('aria-hidden', 'true');
        monolithRow.appendChild(sp);
        return;
      }
      const distFromCenter = Math.abs(idx - centerIdx);
      const strokes = LETTER_STROKES[ch] || [{ clip: 'none', sx: 0, sy: 0, sz: 180, srx: 110, sry: 270, srz: 0, dt: 0 }];

      const wrap = document.createElement('span');
      wrap.className = 'monolith-char';

      const placeholder = document.createElement('span');
      placeholder.className = 'char-layer char-placeholder';
      placeholder.textContent = ch;
      wrap.appendChild(placeholder);

      const baseDelay = 0.25 + distFromCenter * 0.085;
      let maxStrokeDelay = baseDelay;

      strokes.forEach((st) => {
        const shard = document.createElement('span');
        shard.className = 'char-shard';
        shard.setAttribute('aria-hidden', 'true');
        const delay = baseDelay + st.dt;
        if (delay > maxStrokeDelay) maxStrokeDelay = delay;

        shard.style.setProperty('--stroke-clip', st.clip);
        shard.style.setProperty('--shard-delay', `${delay.toFixed(3)}s`);
        shard.style.setProperty('--sx', `${st.sx.toFixed(1)}px`);
        shard.style.setProperty('--sy', `${st.sy.toFixed(1)}px`);
        shard.style.setProperty('--sz', `${st.sz.toFixed(1)}px`);
        shard.style.setProperty('--srx', `${st.srx.toFixed(1)}deg`);
        shard.style.setProperty('--sry', `${st.sry.toFixed(1)}deg`);
        shard.style.setProperty('--srz', `${st.srz.toFixed(1)}deg`);

        const back = document.createElement('span');
        back.className = 'char-layer depth';
        back.textContent = ch;
        back.style.setProperty('--dz', '-4px');
        back.style.setProperty('--dy', '2.2px');
        back.style.setProperty('--dc', '#3c4b61');
        shard.appendChild(back);

        const shardFace = document.createElement('span');
        shardFace.className = 'char-layer face';
        shardFace.textContent = ch;
        shard.appendChild(shardFace);
        wrap.appendChild(shard);
      });

      const seal = document.createElement('span');
      seal.className = 'char-solid-seal';
      seal.style.setProperty('--seal-delay', `${(maxStrokeDelay + 2.58).toFixed(3)}s`);

      [
        { dz: '-9px', dy: '5.2px', dc: '#0b1019', shadow: true },
        { dz: '-6px', dy: '3.4px', dc: '#232e3f', shadow: false },
        { dz: '-3px', dy: '1.7px', dc: '#526278', shadow: false },
      ].forEach((sd) => {
        const sl = document.createElement('span');
        sl.className = sd.shadow ? 'char-layer depth back-shadow' : 'char-layer depth';
        sl.setAttribute('aria-hidden', 'true');
        sl.textContent = ch;
        sl.style.setProperty('--dz', sd.dz);
        sl.style.setProperty('--dy', sd.dy);
        sl.style.setProperty('--dc', sd.dc);
        seal.appendChild(sl);
      });

      const solidFace = document.createElement('span');
      solidFace.className = 'char-layer face';
      solidFace.textContent = ch;
      seal.appendChild(solidFace);

      const sheen = document.createElement('span');
      sheen.className = 'char-layer sheen';
      sheen.setAttribute('aria-hidden', 'true');
      sheen.textContent = ch;
      sheen.style.setProperty('--sheen-delay', `${(3.1 + idx * 0.07).toFixed(2)}s`);
      seal.appendChild(sheen);

      wrap.appendChild(seal);
      monolithRow.appendChild(wrap);
    });
  }

  /* ==================== 2. 真透明通道 Three.js 场景（驶过星门直接露出底层真实广阔宇宙） ==================== */
  const renderer = new THREE.WebGLRenderer({
    canvas: webglCanvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: true,
    premultipliedAlpha: false,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const BASE_FOV = 42;
  const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 220);
  const HERO_CAM_POS = new THREE.Vector3(0.0, 0.48, 6.6);
  const HERO_LOOK_AT = new THREE.Vector3(0.0, 0.15, -6.5);
  camera.position.copy(HERO_CAM_POS);
  camera.lookAt(HERO_LOOK_AT);

  // 高对比深空 IBL 环境反射
  function buildDeepSpaceIBL() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x02040a);

    const gateCore = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 5.8, 8.0), side: THREE.DoubleSide })
    );
    gateCore.position.set(0, 2, -12);
    envScene.add(gateCore);

    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.9, 4.0), side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 12, 2);
    topStrip.rotation.x = Math.PI * 0.5;
    envScene.add(topStrip);

    const rt = pmrem.fromScene(envScene, 0.03);
    pmrem.dispose();
    return rt.texture;
  }
  scene.environment = buildDeepSpaceIBL();

  // --- 2A. 可控透明黑底幕（待机时压实黑位；舰队穿过星门瞬间淡为透明，直接露出下方真实广阔宇宙！） ---
  const voidBgMat = new THREE.MeshBasicMaterial({
    color: 0x010308,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
  });
  const voidBgPlane = new THREE.Mesh(new THREE.PlaneGeometry(180, 110), voidBgMat);
  voidBgPlane.position.set(0, 0, -56);
  scene.add(voidBgPlane);

  // --- 2B. 纯净星门远景层（带四周柔和羽化 Shader，穿过星门时加速迎面掠过，绝无硬直裁切边） ---
  const texLoader = new THREE.TextureLoader();
  const stargateTex = texLoader.load('assets/stargate_clean_bg.jpg?v=17');
  stargateTex.colorSpace = THREE.SRGBColorSpace;
  stargateTex.anisotropy = 8;

  const stargateMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMap: { value: stargateTex },
      uOpacity: { value: 1.0 },
      uHoleOpen: { value: 0.0 }, // 驶过星门时中心跃迁孔洞向四周撑开，露出后方广阔宇宙
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uHoleOpen;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(uMap, vUv).rgb * vec3(0.88, 0.90, 0.96);
        // 四周柔和羽化，镜头抬升或掠过时绝不露硬直边缘
        float edgeX = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float edgeY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float alpha = edgeX * edgeY * uOpacity;

        // 驶过星门瞬间：从星门正中心 (0.5, 0.5) 撑开能量传送门孔洞，透出真实宇宙
        if (uHoleOpen > 0.001) {
          vec2 p = (vUv - 0.5) * vec2(1.77, 1.0);
          float d = length(p);
          float holeR = uHoleOpen * 1.15;
          float mask = smoothstep(holeR - 0.12, holeR + 0.08, d);
          float ringGlow = exp(-pow((d - holeR) * 14.0, 2.0)) * (1.0 - uHoleOpen * 0.65);
          col += vec3(0.45, 0.85, 1.0) * ringGlow * 1.65;
          alpha *= mask;
          alpha = clamp(alpha + ringGlow * 0.65 * uOpacity, 0.0, 1.0);
        }
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const STARGATE_BASE_Z = -38;
  const stargatePlane = new THREE.Mesh(new THREE.PlaneGeometry(66, 37.125), stargateMat);
  stargatePlane.position.set(0, 0.35, STARGATE_BASE_Z);
  scene.add(stargatePlane);

  // --- 2C. 星门穿越高速流光粒子（驶过星门时沿 +Z 迎面飞掠，强化穿梭速度感） ---
  const DUST_COUNT = 340;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustCol = new Float32Array(DUST_COUNT * 3);
  const dustSize = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i++) {
    dustPos[i * 3 + 0] = (Math.random() - 0.5) * 44;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
    dustPos[i * 3 + 2] = -36 + Math.random() * 42;
    const r = Math.random();
    if (r < 0.45) { dustCol[i * 3] = 0.70; dustCol[i * 3 + 1] = 0.90; dustCol[i * 3 + 2] = 1.0; }
    else if (r < 0.68) { dustCol[i * 3] = 0.82; dustCol[i * 3 + 1] = 0.76; dustCol[i * 3 + 2] = 0.98; }
    else { dustCol[i * 3] = 0.95; dustCol[i * 3 + 1] = 0.97; dustCol[i * 3 + 2] = 1.0; }
    dustSize[i] = 0.7 + Math.pow(Math.random(), 2.4) * 2.4;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uAlpha: { value: 0.78 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        vColor = color;
        vTw = 0.65 + 0.35 * sin(uTime * (1.1 + aSize) + position.x * 2.3 + position.z);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((aSize * 20.0 * uPixelRatio) / max(3.5, -mv.z), 1.0, 4.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vColor;
      varying float vTw;
      uniform float uAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float core = exp(-r * r * 24.0);
        gl_FragColor = vec4(vColor * vTw * uAlpha, core * uAlpha);
      }
    `,
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  // --- 2D. 统一星门光影组 ---
  const stargateDirLight = new THREE.DirectionalLight(0xd4ebff, 1.75);
  stargateDirLight.position.set(0.0, 2.4, -18.0);
  scene.add(stargateDirLight);

  const stargatePointLight = new THREE.PointLight(0x7cc8ff, 11.0, 44.0, 1.65);
  stargatePointLight.position.set(0.0, 0.4, -9.5);
  scene.add(stargatePointLight);

  const dorsalRimLight = new THREE.DirectionalLight(0x6e98c8, 0.92);
  dorsalRimLight.position.set(-4.5, 7.5, 6.5);
  scene.add(dorsalRimLight);

  const ambientFill = new THREE.HemisphereLight(0x324a6e, 0x090d18, 0.48);
  scene.add(ambientFill);

  // --- 2E. 体积感离子引擎尾焰 Shader & 3D 粒子 ---
  function createVolumetricPlumeMat() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.72 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        uniform float uOpacity;
        uniform float uTime;
        void main() {
          float rimSoft = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.0);
          float axial = smoothstep(0.0, 0.88, vUv.y);
          float core = smoothstep(0.52, 1.0, vUv.y);
          float pulse = 0.90 + 0.10 * sin(uTime * 24.0 - vUv.y * 11.0);
          vec3 col = mix(vec3(0.14, 0.58, 1.0), vec3(0.84, 0.96, 1.0), core);
          gl_FragColor = vec4(col * (0.95 + 0.8 * core), rimSoft * axial * uOpacity * pulse);
        }
      `,
    });
  }

  const SPARK_COUNT = 160;
  const sparkPos = new Float32Array(SPARK_COUNT * 3);
  const sparkVel = new Float32Array(SPARK_COUNT * 3);
  const sparkLife = new Float32Array(SPARK_COUNT);
  const sparkMaxLife = new Float32Array(SPARK_COUNT);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(sparkLife, 1));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uGlobalAlpha: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aLife;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vAlpha = clamp(aLife, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((2.8 * uPixelRatio * (0.5 + vAlpha)) / max(1.0, -mv.z * 0.28), 1.5, 6.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying float vAlpha;
      uniform float uGlobalAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float glow = exp(-r * r * 18.0);
        vec3 col = mix(vec3(0.22, 0.68, 1.0), vec3(0.92, 0.98, 1.0), vAlpha);
        gl_FragColor = vec4(col, glow * vAlpha * 0.85 * uGlobalAlpha);
      }
    `,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);

  // --- 2F. 加载真实 Tripo3D 旗舰与 3 艘护卫舰（玩家旗舰居中对齐实战屏幕中心！） ---
  const fleetGroup = new THREE.Group();
  scene.add(fleetGroup);

  const FLEET_SLOTS = [
    // 0: 玩家主力旗舰 —— 严格居中 X=0，镜头上移至俯视角时正对实战画布正中心！
    { role: 'flagship', pos: new THREE.Vector3( 0.00, -1.10,  1.55), scale: 0.52, yaw:  0.00, pitch: 0.06, roll:  0.00, phase: 0.0 },
    // 1: 左翼前掠护卫舰
    { role: 'escort',   pos: new THREE.Vector3(-2.35, -0.96,  1.05), scale: 0.30, yaw: -0.22, pitch: 0.06, roll:  0.07, phase: 1.4 },
    // 2: 右翼前掠护卫舰
    { role: 'escort',   pos: new THREE.Vector3( 2.35, -0.96,  1.05), scale: 0.30, yaw:  0.22, pitch: 0.06, roll: -0.07, phase: 2.7 },
    // 3: 前出侦察护卫舰（靠近星门纵深）
    { role: 'escort',   pos: new THREE.Vector3(-0.78, -0.82, -0.65), scale: 0.23, yaw: -0.08, pitch: 0.05, roll:  0.03, phase: 4.1 },
  ];

  const fleetEntities = [];
  const nozzleLocalCoords = [
    [-0.44,  0.10, 2.05, 0.20],
    [ 0.44,  0.10, 2.05, 0.20],
    [-0.44, -0.14, 2.05, 0.18],
    [ 0.44, -0.14, 2.05, 0.18],
  ];

  const gltfLoader = new GLTFLoader();

  function mountFleetFromTemplates(flagshipTpl, escortTpl) {
    FLEET_SLOTS.forEach((cfg) => {
      const shipRoot = new THREE.Group();
      shipRoot.position.copy(cfg.pos);
      shipRoot.rotation.set(cfg.pitch, cfg.yaw, cfg.roll);

      const inner = new THREE.Group();
      inner.scale.setScalar(cfg.scale);

      const tpl = (cfg.role === 'escort' && escortTpl) ? escortTpl : flagshipTpl;
      const model = tpl.clone(true);
      const isOptimizedAiShip = !!model.getObjectByName('THE_EMPIRE_SHIP_ROOT');
      model.rotation.x = isOptimizedAiShip ? 0.0 : Math.PI * 0.5;

      let engineMat = null;
      const shipMats = [];
      model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const m = child.material.clone();
        m.envMapIntensity = 1.2;
        if (!isOptimizedAiShip) {
          if (m.name === 'hull_dark_metal') {
            m.color.setHex(cfg.role === 'flagship' ? 0x1e2a3b : 0x1a2433);
            m.metalness = 0.88;
            m.roughness = 0.32;
          } else if (m.name === 'hull_trim') {
            m.color.setHex(0x4a5e78);
            m.metalness = 0.86;
            m.roughness = 0.27;
          } else if (m.name === 'windows_emissive') {
            m.emissive = new THREE.Color(0x9ed8ff);
            m.emissiveIntensity = 1.45;
          } else if (m.name === 'engine_core') {
            m.emissive = new THREE.Color(0x38bdf8);
            m.emissiveIntensity = 3.2;
            engineMat = m;
          }
        }
        child.material = m;
        shipMats.push(m);
      });
      inner.add(model);

      const plumes = [];
      const nozzleAnchors = [];
      nozzleLocalCoords.forEach(([ex, ey, ez, er]) => {
        const plumeGeo = new THREE.CylinderGeometry(er * 0.92, er * 0.14, 1.95, 22, 1, true);
        plumeGeo.rotateX(Math.PI * 0.5);
        plumeGeo.rotateX(Math.PI);
        plumeGeo.translate(0, 0, 0.975);
        const plumeMat = createVolumetricPlumeMat();
        const plume = new THREE.Mesh(plumeGeo, plumeMat);
        plume.position.set(ex, ey, ez);
        inner.add(plume);
        plumes.push(plume);

        const anchor = new THREE.Object3D();
        anchor.position.set(ex, ey, ez + 0.15);
        inner.add(anchor);
        nozzleAnchors.push(anchor);
      });

      shipRoot.add(inner);
      fleetGroup.add(shipRoot);
      fleetEntities.push({ root: shipRoot, cfg, plumes, engineMat, shipMats, nozzleAnchors });
    });

    for (let i = 0; i < SPARK_COUNT; i++) {
      respawnSpark(i, Math.random());
    }
  }

  gltfLoader.load(
    'models/flagship_hero.glb?v=17',
    (flagGltf) => {
      gltfLoader.load(
        'models/escort_hero.glb?v=17',
        (escGltf) => mountFleetFromTemplates(flagGltf.scene, escGltf.scene),
        undefined,
        () => mountFleetFromTemplates(flagGltf.scene, null)
      );
    },
    undefined,
    (err) => console.error('[THE EMPIRE] Failed to load flagship_hero.glb:', err)
  );

  const tmpVec = new THREE.Vector3();
  const tmpBack = new THREE.Vector3();
  function respawnSpark(i, preAge = 0) {
    if (fleetEntities.length === 0) return;
    const ent = fleetEntities[i % fleetEntities.length];
    const anchor = ent.nozzleAnchors[Math.floor(Math.random() * ent.nozzleAnchors.length)];
    anchor.getWorldPosition(tmpVec);
    tmpBack.set(0, 0, 1).applyQuaternion(ent.root.quaternion).normalize();
    const spd = (2.2 + Math.random() * 2.8) * (isLaunching ? 2.8 : 1.0);
    sparkPos[i * 3 + 0] = tmpVec.x + (Math.random() - 0.5) * 0.08 + tmpBack.x * preAge * spd * 0.4;
    sparkPos[i * 3 + 1] = tmpVec.y + (Math.random() - 0.5) * 0.08 + tmpBack.y * preAge * spd * 0.4;
    sparkPos[i * 3 + 2] = tmpVec.z + (Math.random() - 0.5) * 0.08 + tmpBack.z * preAge * spd * 0.4;
    sparkVel[i * 3 + 0] = tmpBack.x * spd + (Math.random() - 0.5) * 0.25;
    sparkVel[i * 3 + 1] = tmpBack.y * spd + (Math.random() - 0.5) * 0.25;
    sparkVel[i * 3 + 2] = tmpBack.z * spd + (Math.random() - 0.5) * 0.25;
    sparkMaxLife[i] = 0.35 + Math.random() * 0.45;
    sparkLife[i] = Math.max(0.05, 1.0 - preAge);
  }

  // --- 2G. 战争迷雾传感器扫描展开环 ---
  const sensorRingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec2 vUv;
      uniform float uOpacity;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float outerRing = smoothstep(0.92, 0.985, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float innerScan = smoothstep(0.65, 0.96, r) * 0.22;
        vec3 col = vec3(0.28, 0.80, 1.0);
        gl_FragColor = vec4(col, (outerRing * 1.15 + innerScan) * uOpacity);
      }
    `,
  });
  const sensorRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sensorRingMat);
  sensorRing.rotation.x = -Math.PI * 0.5;
  sensorRing.visible = false;
  scene.add(sensorRing);

  /* ==================== 3. 主循环 & 3.0s 一镜到底「驶过星门 → 透明融合广阔宇宙 → 镜头上移直入实战」 ==================== */
  let active = true;
  let isLaunching = false;
  let launchStartMs = 0;
  let rafId = 0;
  let soundEnabled = true;
  let onPreLaunchCallback = null;
  let onStartCallback = null;
  let hudWoken = false;

  let targetMx = 0, targetMy = 0;
  let curMx = 0, curMy = 0;

  function resetSceneState() {
    isLaunching = false;
    launchStartMs = 0;
    hudWoken = false;
    screenEl.classList.remove('launching');
    screenEl.style.opacity = '1';
    voidBgMat.opacity = 1.0;
    voidBgPlane.visible = true;
    stargatePlane.visible = true;
    stargatePlane.position.set(0, 0.35, STARGATE_BASE_Z);
    stargatePlane.scale.set(1, 1, 1);
    stargateMat.uniforms.uOpacity.value = 1.0;
    stargateMat.uniforms.uHoleOpen.value = 0.0;
    dustMat.uniforms.uAlpha.value = 0.78;
    sparkMat.uniforms.uGlobalAlpha.value = 1.0;
    sensorRing.visible = false;
    sensorRingMat.uniforms.uOpacity.value = 0.0;
    camera.position.copy(HERO_CAM_POS);
    camera.fov = BASE_FOV;
    camera.updateProjectionMatrix();
    camera.lookAt(HERO_LOOK_AT);
    fleetEntities.forEach((ent) => {
      ent.root.visible = true;
      ent.root.position.copy(ent.cfg.pos);
      ent.root.rotation.set(ent.cfg.pitch, ent.cfg.yaw, ent.cfg.roll);
    });
  }

  function replayIntroAnimation() {
    resetSceneState();
    const animTargets = [
      darkVeilEl,
      orbitRig && orbitRig.querySelector('.title-optical-slash'),
      screenEl.querySelector('.title-subtitle-cn'),
      screenEl.querySelector('.title-tagline'),
      screenEl.querySelector('.title-cta-group'),
    ].filter(Boolean);
    animTargets.forEach((el) => { el.style.animation = 'none'; });
    buildMonolithTitle();
    if (orbitRig) void orbitRig.offsetWidth;
    animTargets.forEach((el) => { el.style.animation = ''; });
  }

  function triggerLaunch() {
    if (!active || isLaunching) return;
    isLaunching = true;
    hudWoken = false;
    launchStartMs = performance.now();

    if (window.GameSFX && soundEnabled) {
      window.GameSFX.play('engine');
    }

    // 立即预热底层真实广阔宇宙画布（让 #gameCanvas 提前就位并锁定玩家旗舰中心坐标，但仍保持暂停）
    if (typeof onPreLaunchCallback === 'function') {
      onPreLaunchCallback();
    }

    // 0.0s - 0.45s: 收起标题与 FUI 按钮
    screenEl.classList.add('launching');
  }

  function finishLaunch() {
    active = false;
    isLaunching = false;
    screenEl.classList.add('hidden');
    screenEl.classList.remove('launching');
    screenEl.style.opacity = '';
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function openTitle() {
    active = true;
    document.body.classList.add('in-title');
    screenEl.classList.remove('hidden');
    replayIntroAnimation();
    lastTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(animate);
  }

  let lastTs = performance.now();
  const camLookTarget = new THREE.Vector3();

  function animate(now) {
    if (!active) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const uTime = now * 0.001;

    dustMat.uniforms.uTime.value = uTime;

    const dx = targetMx - curMx;
    const dy = targetMy - curMy;
    if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
      curMx += dx * Math.min(1, dt * 5.0);
      curMy += dy * Math.min(1, dt * 5.0);
      screenEl.style.setProperty('--emp-mx', curMx.toFixed(4));
      screenEl.style.setProperty('--emp-my', curMy.toFixed(4));
    }

    // 尾焰粒子更新
    if (fleetEntities.length > 0) {
      for (let i = 0; i < SPARK_COUNT; i++) {
        sparkLife[i] -= dt / Math.max(0.1, sparkMaxLife[i]);
        if (sparkLife[i] <= 0) {
          respawnSpark(i, 0);
        } else {
          sparkPos[i * 3 + 0] += sparkVel[i * 3 + 0] * dt;
          sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
          sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
        }
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.aLife.needsUpdate = true;
    }

    if (!isLaunching) {
      // 待机态：1 艘居中重型旗舰 + 3 艘前掠翼护卫舰悬停待命
      for (let i = 0; i < fleetEntities.length; i++) {
        const ent = fleetEntities[i];
        const bob = Math.sin(uTime * 0.95 + ent.cfg.phase) * 0.032;
        const rollWave = Math.sin(uTime * 0.6 + ent.cfg.phase) * 0.014;
        ent.root.position.set(ent.cfg.pos.x, ent.cfg.pos.y + bob, ent.cfg.pos.z);
        ent.root.rotation.set(ent.cfg.pitch, ent.cfg.yaw + curMx * 0.025, ent.cfg.roll + rollWave);
        for (let p = 0; p < ent.plumes.length; p++) {
          const flick = 0.90 + Math.sin(uTime * 20 + i * 2.1 + p) * 0.10;
          ent.plumes[p].material.uniforms.uOpacity.value = 0.68 * flick;
          ent.plumes[p].material.uniforms.uTime.value = uTime + i * 0.7 + p * 0.3;
          ent.plumes[p].scale.set(1, 1, 0.92 * flick);
        }
      }
      camera.position.set(
        HERO_CAM_POS.x + curMx * 0.25,
        HERO_CAM_POS.y - curMy * 0.14,
        HERO_CAM_POS.z
      );
      camera.lookAt(HERO_LOOK_AT);
    } else {
      /* ==================== 3.0s 一镜到底：点火 → 驶过星门 → 显露真实宇宙 → 镜头上移成实战 ==================== */
      const elapsed = (now - launchStartMs) / 1000;

      // 阶段 A (0.20s - 1.55s)：飞船点火高速驶过星门，星门迎面掠过并从正中心撑开传送孔洞露出真实广阔宇宙！
      const gatePassT = clamp01((elapsed - 0.20) / 1.35);
      const gateSpeed = easeInCubic(gatePassT);
      stargatePlane.position.set(0, 0.35 - gatePassT * 3.5, STARGATE_BASE_Z + gateSpeed * 44.0);
      stargatePlane.scale.setScalar(1.0 + gateSpeed * 1.45);
      stargateMat.uniforms.uHoleOpen.value = easeOutCubic(clamp01((elapsed - 0.55) / 0.95));
      stargateMat.uniforms.uOpacity.value = Math.max(0.0, 1.0 - easeInOutCubic(clamp01((elapsed - 0.95) / 0.70)));
      if (stargateMat.uniforms.uOpacity.value <= 0.01) stargatePlane.visible = false;

      // 0.75s - 1.45s: 不透明黑底幕平滑透明化 -> 底层 #gameCanvas 真实星系/星球宇宙直接透出！
      const voidFade = 1.0 - easeInOutCubic(clamp01((elapsed - 0.75) / 0.70));
      voidBgMat.opacity = Math.max(0.0, voidFade);
      if (voidFade <= 0.01) voidBgPlane.visible = false;

      // 穿越星门时星尘粒子沿 +Z 高速迎面掠过
      const warpSpeed = Math.sin(clamp01(elapsed / 1.8) * Math.PI) * 28.0;
      if (warpSpeed > 0.1) {
        for (let i = 0; i < DUST_COUNT; i++) {
          dustPos[i * 3 + 2] += warpSpeed * dt;
          if (dustPos[i * 3 + 2] > 12) dustPos[i * 3 + 2] -= 48;
        }
        dustGeo.attributes.position.needsUpdate = true;
      }
      dustMat.uniforms.uAlpha.value = 0.78 * (1.0 - clamp01((elapsed - 1.55) / 0.9));

      // 阶段 B (0.25s - 2.85s)：镜头持续平滑上移至近垂直俯视角，始终死锁居中玩家旗舰
      const craneT = easeInOutCubic(clamp01((elapsed - 0.25) / 2.55));
      const lookT = easeOutCubic(clamp01((elapsed - 0.18) / 1.35));
      const boostT = Math.sin(clamp01(elapsed / 2.0) * Math.PI);

      const flagshipEnt = fleetEntities[0];
      const forwardPush = easeOutCubic(clamp01((elapsed - 0.15) / 2.4)) * 4.8;
      const escortPeel = easeInCubic(clamp01((elapsed - 1.35) / 1.15));

      for (let i = 0; i < fleetEntities.length; i++) {
        const ent = fleetEntities[i];
        if (i === 0) {
          // 玩家主力旗舰保持在 X=0 中轴线稳定前推，准备与屏幕中心实战旗舰完美重合
          ent.root.position.set(0, ent.cfg.pos.y, ent.cfg.pos.z - forwardPush);
          ent.root.rotation.set(ent.cfg.pitch * (1 - craneT), 0, 0);
        } else {
          // 3 艘护卫舰穿越星门后向两侧优雅散开脱离画面
          const sideSign = ent.cfg.pos.x < 0 ? -1 : 1;
          ent.root.position.set(
            ent.cfg.pos.x + sideSign * escortPeel * 12.0,
            ent.cfg.pos.y,
            ent.cfg.pos.z - forwardPush - escortPeel * 6.0
          );
          ent.root.rotation.set(ent.cfg.pitch * (1 - craneT), ent.cfg.yaw + sideSign * escortPeel * 0.45, -sideSign * escortPeel * 0.5);
          if (escortPeel >= 0.98) ent.root.visible = false;
        }
        if (ent.engineMat) {
          ent.engineMat.emissiveIntensity = 3.2 + 4.2 * boostT;
        }
        for (let p = 0; p < ent.plumes.length; p++) {
          ent.plumes[p].material.uniforms.uOpacity.value = 0.88 * (1 - clamp01((elapsed - 2.35) / 0.5));
          ent.plumes[p].material.uniforms.uTime.value = uTime * 1.5 + p;
          ent.plumes[p].scale.set(1.1, 1.1, 1.1 + boostT * 1.15);
        }
      }

      const fx = flagshipEnt ? flagshipEnt.root.position.x : 0.0;
      const fy = flagshipEnt ? flagshipEnt.root.position.y : -1.10;
      const fz = flagshipEnt ? flagshipEnt.root.position.z : -3.0;

      // 相机持续抬升至近垂直 82° 俯视角（高 Y=21.5，使旗舰缩放到与实战画布中心舰体一致的视觉尺寸）
      const endCamX = fx;
      const endCamY = fy + 21.5;
      const endCamZ = fz + 2.8;

      camera.position.set(
        HERO_CAM_POS.x + (endCamX - HERO_CAM_POS.x) * craneT,
        HERO_CAM_POS.y + (endCamY - HERO_CAM_POS.y) * craneT,
        HERO_CAM_POS.z + (endCamZ - HERO_CAM_POS.z) * craneT + Math.sin(craneT * Math.PI) * 1.5
      );
      camera.fov = BASE_FOV + Math.sin(clamp01(elapsed / 1.7) * Math.PI) * 10.0;
      camera.updateProjectionMatrix();

      camLookTarget.set(
        HERO_LOOK_AT.x + (fx - HERO_LOOK_AT.x) * lookT,
        HERO_LOOK_AT.y + (fy - HERO_LOOK_AT.y) * lookT,
        HERO_LOOK_AT.z + (fz - HERO_LOOK_AT.z) * lookT
      );
      camera.lookAt(camLookTarget);

      // 阶段 C (1.85s - 2.70s)：战争迷雾传感器圆环从旗舰下方扫描展开 + 唤醒 HUD 与操控权
      if (elapsed >= 1.85 && flagshipEnt) {
        const ringT = easeOutQuart(clamp01((elapsed - 1.85) / 0.85));
        const rad = 0.8 + ringT * 13.5;
        sensorRing.visible = true;
        sensorRing.position.set(fx, fy - 0.15, fz);
        sensorRing.scale.set(rad, rad, 1);
        sensorRingMat.uniforms.uOpacity.value = Math.sin(ringT * Math.PI) * 0.92;
      }

      if (!hudWoken && elapsed >= 2.25) {
        hudWoken = true;
        document.body.classList.remove('in-title');
        if (typeof onStartCallback === 'function') {
          onStartCallback();
        }
      }

      // 2.55s - 3.05s: 3D 旗舰与底层中心实战旗舰无缝重合后平滑交接（零闪切、零黑屏）
      if (elapsed >= 2.55) {
        const handoff = clamp01((elapsed - 2.55) / 0.50);
        const fadeOut = 1.0 - easeInOutCubic(handoff);
        screenEl.style.opacity = fadeOut.toFixed(4);
        sparkMat.uniforms.uGlobalAlpha.value = fadeOut;
      }

      if (elapsed >= 3.08) {
        finishLaunch();
        return;
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  /* ==================== 4. 交互绑定 ==================== */
  window.addEventListener('mousemove', (e) => {
    if (!active) return;
    targetMx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    targetMy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    dustMat.uniforms.uPixelRatio.value = pr;
    sparkMat.uniforms.uPixelRatio.value = pr;
  });

  window.addEventListener('keydown', (e) => {
    if (!active || isLaunching) return;
    if (e.key === 'Enter' && loreBackdrop && loreBackdrop.classList.contains('hidden')) {
      triggerLaunch();
    } else if (e.key === 'Escape' && loreBackdrop && !loreBackdrop.classList.contains('hidden')) {
      loreBackdrop.classList.add('hidden');
    }
  });

  if (btnStart) btnStart.addEventListener('click', triggerLaunch);
  if (btnReplay) btnReplay.addEventListener('click', replayIntroAnimation);
  if (btnLore && loreBackdrop) btnLore.addEventListener('click', () => loreBackdrop.classList.remove('hidden'));
  if (btnCloseLore && loreBackdrop) {
    btnCloseLore.addEventListener('click', () => loreBackdrop.classList.add('hidden'));
    loreBackdrop.addEventListener('click', (e) => { if (e.target === loreBackdrop) loreBackdrop.classList.add('hidden'); });
  }
  if (btnAudioToggle) {
    btnAudioToggle.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      if (window.GameSFX) window.GameSFX.setMuted(!soundEnabled);
      btnAudioToggle.textContent = soundEnabled ? '音效：开启' : '音效：静音';
    });
  }

  document.body.classList.add('in-title');
  buildMonolithTitle();
  rafId = requestAnimationFrame(animate);

  window.TitleScreen = {
    isActive: () => active,
    isLaunching: () => isLaunching,
    open: openTitle,
    replay: replayIntroAnimation,
    onPreLaunch: (fn) => { onPreLaunchCallback = fn; },
    onStart: (fn) => { onStartCallback = fn; },
    setServerStatus: (connected, modeText) => {
      if (statusDot) statusDot.classList.toggle('offline', !connected);
      if (statusText) {
        statusText.textContent = connected
          ? `CORE LINK ONLINE // ${modeText || 'STANDARD 4-MODULE CORE'}`
          : 'AWAITING CORE LINK (WS:8766)...';
      }
    },
  };
  window.dispatchEvent(new CustomEvent('title-screen-ready'));
}
