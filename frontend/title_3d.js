/**
 * 《帝国余烬：暗林法则》THE EMPIRE — Blender 3D 资产驱动的 5 秒电影级开场 & 一镜到底 2 秒镜头上移转场
 *
 * - 加载 Blender 导出的 flagship_hero.glb (4 独立材质槽) 与 title_empire_strokes.glb (29 根独立中心轴笔画)
 * - 极深邃黑位 (#010308) + 4K 暗黑银河底图 + 远景冷光行星弧 + 多色温锐利星点 + 高对比 IBL
 * - 0.0-0.6s 暗场剪影 -> 0.6-2.6s 29 笔画独立轴旋转拼接+扫光 -> 2.2-4.2s 画面渐亮+旗舰通电苏醒 -> 4.2-5.0s 极简 FUI
 * - 点击“开始游戏”：2.0s 一镜到底镜头沿弧线上移至 60° 俯角 + 4 护卫舰微跃迁到位 + 无缝切入伪 3D 实战
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const screenEl = document.getElementById('titleScreen');
const webglCanvas = document.getElementById('titleWebglCanvas');
const blackFadeEl = document.getElementById('titleBlackFade');
const fuiRevealEl = document.getElementById('titleFuiReveal');
const btnStart = document.getElementById('btnStartGame');
const btnLore = document.getElementById('btnOpenLore');
const btnReplay = document.getElementById('btnReplayIntro');
const btnAudioToggle = document.getElementById('btnAudioToggle');
const btnCloseLore = document.getElementById('btnCloseLore');
const loreBackdrop = document.getElementById('loreModalBackdrop');
const statusDot = document.getElementById('titleServerDot');
const statusText = document.getElementById('titleServerStatus');

// 可折叠参数调试面板
const tunePanel = document.getElementById('titleTunePanel');
const btnToggleTune = document.getElementById('btnToggleTune');
const btnTuneReplay = document.getElementById('btnTuneReplay');
const inRotY = document.getElementById('tuneRotY');
const inDur = document.getElementById('tuneDuration');
const inSweep = document.getElementById('tuneSweepSpeed');
const inRough = document.getElementById('tuneRoughness');
const inBloom = document.getElementById('tuneBloom');

if (screenEl && webglCanvas) {
  const params = {
    startRotDeg: 115,     // 笔画独立初始旋转强度 (°)
    revealDuration: 2.0,  // 笔画拼接主段时长 (0.6s -> 2.6s)
    sweepSpeed: 1.0,      // 平行扫光速度倍率
    roughness: 0.24,      // 钛金属粗糙度
    bloomStrength: 0.44,  // 克制的选择性辉光
  };

  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  /* ==================== 1. WebGLRenderer + HDR + ACESFilmic ==================== */
  const renderer = new THREE.WebGLRenderer({
    canvas: webglCanvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.42;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010308); // 极深邃黑位，杜绝灰白发雾

  const BASE_FOV = 40;
  const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 220);
  // 初始低机位英雄仰拍构图：平视穿过中心旗舰舰背，正上方悬浮立体标题
  const HERO_CAM_POS = new THREE.Vector3(0.0, 0.08, 7.8);
  const HERO_LOOK_AT = new THREE.Vector3(0.0, 0.32, -0.4);
  camera.position.copy(HERO_CAM_POS);
  camera.lookAt(HERO_LOOK_AT);

  /* ==================== 2. 高对比深空 IBL 环境贴图 (PMREMGenerator) ==================== */
  function buildHighContrastSpaceIBL() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x010205);

    // 顶部锐利冷白高光反射灯带（勾勒标题与舰船 45° 金属倒角）
    const topBar = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 3.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 5.0, 6.2), side: THREE.DoubleSide })
    );
    topBar.position.set(0, 11, 3);
    topBar.rotation.x = Math.PI * 0.5;
    envScene.add(topBar);

    // 左前侧冰蓝轮廓反射板
    const leftBar = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.5, 4.2), side: THREE.DoubleSide })
    );
    leftBar.position.set(-13, 2, 5);
    leftBar.rotation.y = Math.PI * 0.38;
    envScene.add(leftBar);

    // 右侧微弱星云金暖色金属边缘反光
    const rightBar = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.55, 0.95), side: THREE.DoubleSide })
    );
    rightBar.position.set(13, -1, 4);
    rightBar.rotation.y = -Math.PI * 0.4;
    envScene.add(rightBar);

    const rt = pmrem.fromScene(envScene, 0.025);
    pmrem.dispose();
    return rt.texture;
  }
  scene.environment = buildHighContrastSpaceIBL();

  /* ==================== 3. 真正深邃的宇宙背景（4K 银河 + 锐利星点 + 远景行星弧） ==================== */
  const texLoader = new THREE.TextureLoader();
  const milkyTex = texLoader.load('assets/deep_milkyway_4k.jpg?v=10');
  milkyTex.colorSpace = THREE.SRGBColorSpace;

  const bgMat = new THREE.MeshBasicMaterial({
    map: milkyTex,
    color: new THREE.Color(0.14, 0.14, 0.14), // 开场暗场压黑，2.2s-4.2s 缓缓点亮
    depthWrite: false,
  });
  const bgPlane = new THREE.Mesh(new THREE.PlaneGeometry(132, 74), bgMat);
  bgPlane.position.set(0, 1.5, -52);
  scene.add(bgPlane);

  // 多尺度、冷暖色温差异锐利星点
  const STAR_COUNT = 650;
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starCol = new Float32Array(STAR_COUNT * 3);
  const starSize = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i++) {
    starPos[i * 3 + 0] = (Math.random() - 0.5) * 90;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 54;
    starPos[i * 3 + 2] = -46 + Math.random() * 34;
    const roll = Math.random();
    if (roll < 0.35) {
      starCol[i * 3] = 0.72; starCol[i * 3 + 1] = 0.87; starCol[i * 3 + 2] = 1.0; // 冷蓝
    } else if (roll < 0.52) {
      starCol[i * 3] = 1.0;  starCol[i * 3 + 1] = 0.90; starCol[i * 3 + 2] = 0.74; // 微暖金
    } else {
      starCol[i * 3] = 0.92; starCol[i * 3 + 1] = 0.95; starCol[i * 3 + 2] = 1.0; // 冷白
    }
    starSize[i] = 0.7 + Math.pow(Math.random(), 2.8) * 3.0;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uBrightness: { value: 0.2 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.72 + 0.28 * sin(uTime * (1.2 + aSize) + position.x * 3.1 + position.y * 2.7);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((aSize * 28.0 * uPixelRatio) / max(4.0, -mv.z), 1.0, 5.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uBrightness;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float core = exp(-r * r * 28.0);
        gl_FragColor = vec4(vColor * vTwinkle * uBrightness, core);
      }
    `,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  // 远景深处边缘被冷光照亮的暗色行星弧线（EVE / 普罗米修斯经典深空构图）
  const planetMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: { value: new THREE.Vector3(-0.62, 0.55, 0.56).normalize() },
      uReveal: { value: 0.15 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      uniform vec3 uLightDir;
      uniform float uReveal;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndl = max(0.0, dot(N, uLightDir));
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 4.5);
        vec3 body = vec3(0.012, 0.018, 0.032) + vec3(0.04, 0.08, 0.14) * pow(ndl, 1.8);
        vec3 rim = vec3(0.42, 0.74, 1.0) * fresnel * (0.25 + 1.35 * ndl) * 1.45;
        gl_FragColor = vec4((body + rim) * uReveal, 1.0);
      }
    `,
  });
  const distantPlanet = new THREE.Mesh(new THREE.SphereGeometry(14.5, 64, 48), planetMat);
  distantPlanet.position.set(16.5, -13.2, -36);
  scene.add(distantPlanet);

  /* ==================== 4. 电影级动态灯光组 ==================== */
  // 0.0s-0.6s 唯一勾勒旗舰暗黑巨物剪影的微弱冷蓝背光
  const silhouetteRimLight = new THREE.DirectionalLight(0x4ea8ff, 2.2);
  silhouetteRimLight.position.set(-2.5, 3.2, -9.0);
  scene.add(silhouetteRimLight);

  // 主恒星方向光（开场 0 -> 2.2s-4.2s 平滑拉升至 2.4）
  const mainSunLight = new THREE.DirectionalLight(0xdceeff, 0.0);
  mainSunLight.position.set(-6.5, 7.5, 5.5);
  scene.add(mainSunLight);

  // 微弱暖金星云反光补光
  const warmFillLight = new THREE.DirectionalLight(0xcba370, 0.0);
  warmFillLight.position.set(7.0, -3.5, 4.0);
  scene.add(warmFillLight);

  // 扫光专属高亮度冷白光源（0.6s-2.6s 从左向右扫过标题 29 根笔画的金属倒角）
  const sweepLight = new THREE.PointLight(0xe6f4ff, 0.0, 26, 1.45);
  sweepLight.position.set(-12, 2.2, 2.6);
  scene.add(sweepLight);

  // 左前冷钢辅光（确保 "T H E" 左侧字母倒角与右侧同样清晰锐利）
  const leftKeyFill = new THREE.DirectionalLight(0x9ec8f5, 0.0);
  leftKeyFill.position.set(-8.5, 4.5, 7.0);
  scene.add(leftKeyFill);

  /* ==================== 5. 加载 Blender 导出的两大核心 3D 资产 ==================== */
  const gltfLoader = new GLTFLoader();

  // --- 5A. 中心 3D 帝国旗舰 (flagship_hero.glb) ---
  const flagshipRoot = new THREE.Group();
  flagshipRoot.position.set(0.18, -0.78, 0.65);
  flagshipRoot.rotation.set(0.10, -0.62, 0.03);
  scene.add(flagshipRoot);

  // 体积感离子尾焰 Shader（边缘菲涅尔柔化 + 轴向衰减，彻底杜绝硬边几何圆锥）
  function createVolumetricPlumeMat() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.0 },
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
          // 圆柱/圆锥侧面法线与视线点积：边缘完全羽化为 0，中心饱满
          float rimSoft = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.1);
          // 沿尾焰轴向衰减：vUv.y=1 靠近喷口最亮，vUv.y=0 尾部完全消散
          float axial = smoothstep(0.0, 0.85, vUv.y);
          float core = smoothstep(0.55, 1.0, vUv.y);
          float pulse = 0.92 + 0.08 * sin(uTime * 22.0 - vUv.y * 10.0);
          vec3 col = mix(vec3(0.12, 0.56, 1.0), vec3(0.75, 0.94, 1.0), core);
          float alpha = rimSoft * axial * uOpacity * pulse;
          gl_FragColor = vec4(col * (0.85 + 0.65 * core), alpha);
        }
      `,
    });
  }

  let flagshipMats = { hull: null, trim: null, windows: null, engines: null };
  const enginePlumes = [];
  const navStrobes = [];
  const escortShips = [];

  gltfLoader.load(
    'models/flagship_hero.glb?v=10',
    (gltf) => {
      const shipInner = new THREE.Group();
      shipInner.scale.setScalar(0.78);

      const model = gltf.scene;
      // 校正 Blender export_yup=True 带来的 -90° X 轴旋转，恢复 -Z=舰首、+Y=舰桥、+Z=尾部四引擎
      model.rotation.x = Math.PI * 0.5;
      model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const m = child.material;
        m.envMapIntensity = 1.75;
        if (m.name === 'hull_dark_metal') {
          m.metalness = 0.90;
          m.roughness = 0.28;
          flagshipMats.hull = m;
        } else if (m.name === 'hull_trim') {
          m.metalness = 0.88;
          m.roughness = 0.22;
          flagshipMats.trim = m;
        } else if (m.name === 'windows_emissive') {
          m.emissive = new THREE.Color(0x9cd8ff);
          m.emissiveIntensity = 0.0; // 开场全灭，2.2s-4.2s 苏醒点亮
          flagshipMats.windows = m;
        } else if (m.name === 'engine_core') {
          m.emissive = new THREE.Color(0x38bdf8);
          m.emissiveIntensity = 0.0; // 开场全灭，引擎点火时触发 Selective Bloom
          flagshipMats.engines = m;
        }
      });
      shipInner.add(model);
      flagshipRoot.add(shipInner);

      // 尾部四联装离子引擎柔和体积尾焰（挂在已校正的 shipInner 局部坐标中）
      const nozzleCoords = [
        [-0.46,  0.12, 2.24, 0.21],
        [ 0.46,  0.12, 2.24, 0.21],
        [-0.46, -0.16, 2.24, 0.19],
        [ 0.46, -0.16, 2.24, 0.19],
      ];
      nozzleCoords.forEach(([ex, ey, ez, er]) => {
        // 开放式柔和圆台：顶部(喷口)半径 er，尾部收窄至 er*0.18，配合体积 Shader 边缘全羽化
        const plumeGeo = new THREE.CylinderGeometry(er * 0.92, er * 0.14, 1.85, 24, 1, true);
        plumeGeo.rotateX(Math.PI * 0.5); // 原 +Y(vUv.y=1) 转向 +Z，需翻转使 vUv.y=1 在喷口 z=0，vUv.y=0 在尾部 z=+1.85
        plumeGeo.rotateX(Math.PI);       // 现在 vUv.y=1 在 -Z -> 平移 +0.925 使喷口贴合 z=0，尾部延伸至 +Z
        plumeGeo.translate(0, 0, 0.925);
        const plumeMat = createVolumetricPlumeMat();
        const plume = new THREE.Mesh(plumeGeo, plumeMat);
        plume.position.set(ex, ey, ez);
        plume.scale.set(1, 1, 0.1);
        shipInner.add(plume);
        enginePlumes.push(plume);
      });

      // 翼尖航行频闪灯（左红右青）
      [
        { pos: [-1.96, 0.0, 0.95], col: 0xf43f5e },
        { pos: [ 1.96, 0.0, 0.95], col: 0x38bdf8 },
      ].forEach((cfg) => {
        const dotMat = new THREE.MeshBasicMaterial({
          color: cfg.col,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
        });
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), dotMat);
        dot.position.set(...cfg.pos);
        shipInner.add(dot);
        navStrobes.push(dotMat);
      });

      // 4 艘伴飞护卫舰（点击开始游戏镜头到达高俯角前 0.6s 微跃迁到位）
      const escortOffsets = [
        { x: -3.1, y: -0.1, z:  1.1 },
        { x:  3.1, y: -0.1, z:  1.1 },
        { x: -2.2, y:  0.1, z: -1.4 },
        { x:  2.2, y:  0.1, z: -1.4 },
      ];
      escortOffsets.forEach((off) => {
        const clone = shipInner.clone(true);
        clone.scale.setScalar(0.24);
        clone.position.set(off.x, off.y, off.z + 6.0);
        clone.visible = false;
        flagshipRoot.add(clone);
        escortShips.push({ mesh: clone, target: off });
      });
    },
    undefined,
    (err) => console.error('[THE EMPIRE] Failed to load flagship_hero.glb:', err)
  );

  // --- 5B. 分笔画拆分 3D 倒角立体标题 (title_empire_strokes.glb) ---
  const titleRoot = new THREE.Group();
  titleRoot.position.set(0, 1.55, -0.35);
  scene.add(titleRoot);

  const strokeItems = []; // { mesh, mat, targetPos, startOffset, startRot, delay }

  gltfLoader.load(
    'models/title_empire_strokes.glb?v=10',
    (gltf) => {
      const root = gltf.scene;
      // 收集所有独立笔画 Mesh (stroke_01 .. stroke_29)
      const meshes = [];
      root.traverse((child) => {
        if (child.isMesh) meshes.push(child);
      });

      // 按世界 X 坐标排序，便于从中心向两侧对称错峰拼合
      meshes.sort((a, b) => a.position.x - b.position.x);

      let rng = 419201;
      const rand = () => {
        rng = (rng * 1664525 + 1013904223) >>> 0;
        return rng / 4294967296;
      };

      const scaleFit = 0.88;
      root.scale.setScalar(scaleFit);
      titleRoot.add(root);

      meshes.forEach((mesh, idx) => {
        // 每根笔画独立材质实例（以便独立淡入透明度与调参粗糙度）
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(0x526582), // 深银钛金属 PBR（左右倒角均匀清晰）
          metalness: 0.92,
          roughness: params.roughness,
          envMapIntensity: 2.15,
          transparent: true,
          opacity: 0.0,
        });
        mesh.material = mat;

        const targetPos = mesh.position.clone();
        const distNorm = Math.min(1, Math.abs(targetPos.x) / 5.5);
        const side = targetPos.x < 0 ? -1 : 1;

        // 确定性空间散落偏移（Z/Y 不同深度）与自身 X/Y/Z 轴 75°–150° 旋转
        const deg = (lo, hi) => THREE.MathUtils.degToRad((lo + rand() * (hi - lo)) * (rand() < 0.5 ? -1 : 1));
        const startOffset = new THREE.Vector3(
          side * (0.9 + rand() * 1.4),
          (rand() - 0.5) * 2.8,
          (rand() < 0.5 ? 1 : -1) * (2.2 + rand() * 3.4)
        );
        const startRot = new THREE.Euler(
          deg(75, 145),
          deg(80, 150),
          deg(45, 110)
        );

        // 中心先动、两侧错峰跟随 (0.60s ~ 1.18s)
        const delay = 0.60 + distNorm * 0.44 + (idx % 3) * 0.05;

        strokeItems.push({
          mesh,
          mat,
          targetPos,
          startOffset,
          startRot,
          delay,
          side,
        });
      });

      restartTimeline();
    },
    undefined,
    (err) => console.error('[THE EMPIRE] Failed to load title_empire_strokes.glb:', err)
  );

  /* ==================== 6. 后处理管线：Selective Bloom + 宽银幕水平光晕 ==================== */
  const renderTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    params.bloomStrength,
    0.55,
    0.76 // 高阈值选择性辉光：仅金属倒角高光、引擎核心与舷窗泛出高级辉光
  );
  composer.addPass(bloomPass);

  const AnamorphicShader = {
    uniforms: {
      tDiffuse: { value: null },
      uFlareStrength: { value: 0.18 },
      uTime: { value: 0 },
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
      uniform sampler2D tDiffuse;
      uniform float uFlareStrength;
      uniform float uTime;
      varying vec2 vUv;

      float rand(vec2 co) {
        return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
      }

      void main() {
        vec4 base = texture2D(tDiffuse, vUv);
        vec3 streak = vec3(0.0);
        // 高密度连续高斯水平光晕（小步长 0.0022，杜绝离散虚线点阵与舷窗重影）
        for (int i = -8; i <= 8; i++) {
          float fi = float(i);
          float w = exp(-fi * fi * 0.055);
          vec3 s = texture2D(tDiffuse, vUv + vec2(fi * 0.0022, 0.0)).rgb;
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          streak += max(vec3(0.0), s - vec3(0.92)) * smoothstep(0.88, 1.05, lum) * w;
        }
        streak *= vec3(0.68, 0.88, 1.0) * (uFlareStrength * 0.085);

        // 极细微电影颗粒 + 深空暗角
        float grain = (rand(vUv + fract(uTime * 0.17)) - 0.5) * 0.010;
        vec2 p = vUv - 0.5;
        float vig = smoothstep(0.98, 0.25, length(p));
        vec3 finalCol = (base.rgb + streak) * mix(0.66, 1.0, vig) + grain;
        gl_FragColor = vec4(finalCol, base.a);
      }
    `,
  };
  const anamorphicPass = new ShaderPass(AnamorphicShader);
  composer.addPass(anamorphicPass);
  composer.addPass(new OutputPass());

  /* ==================== 7. 5.0s 片头时间轴 & 2.0s 一镜到底镜头上移转场 ==================== */
  let active = true;
  let isLaunching = false;
  let timelineStartMs = performance.now();
  let launchStartMs = 0;
  let fuiShown = false;
  let rafId = 0;
  let soundEnabled = true;
  let onStartCallback = null;
  let playedAwakenSfx = false;

  let targetMx = 0, targetMy = 0;
  let curMx = 0, curMy = 0;

  function restartTimeline() {
    timelineStartMs = performance.now();
    isLaunching = false;
    fuiShown = false;
    playedAwakenSfx = false;
    if (fuiRevealEl) fuiRevealEl.classList.remove('revealed', 'retracting');
    if (blackFadeEl) blackFadeEl.style.opacity = '0.92';
    escortShips.forEach((es) => { es.mesh.visible = false; });
    camera.position.copy(HERO_CAM_POS);
    camera.fov = BASE_FOV;
    camera.updateProjectionMatrix();
    camera.lookAt(HERO_LOOK_AT);
  }

  function triggerLaunch() {
    if (!active || isLaunching) return;
    isLaunching = true;
    launchStartMs = performance.now();

    if (window.GameSFX && soundEnabled) {
      window.GameSFX.play('engine');
    }

    // 1. 0.3s 内 FUI 按钮向两侧收起淡出
    if (fuiRevealEl) fuiRevealEl.classList.add('retracting');
    if (tunePanel) tunePanel.classList.add('collapsed');

    // 2. 1.25s 时提前唤醒底层伪 3D 战场渲染与 HUD，准备最后 0.75s 无缝融合
    setTimeout(() => {
      document.body.classList.remove('in-title');
      if (typeof onStartCallback === 'function') {
        onStartCallback();
      }
    }, 1250);

    // 3. 2.0s 一镜到底镜头上移完成，彻底交接给伪 3D 实时战场
    setTimeout(() => {
      active = false;
      isLaunching = false;
      screenEl.classList.add('hidden');
      screenEl.style.opacity = '';
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }, 2050);
  }

  function openTitle() {
    active = true;
    isLaunching = false;
    document.body.classList.add('in-title');
    screenEl.classList.remove('hidden');
    screenEl.style.opacity = '1';
    restartTimeline();
    if (!rafId) rafId = requestAnimationFrame(animate);
  }

  let lastFrameMs = performance.now();
  function animate(now) {
    if (!active) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
    lastFrameMs = now;
    const elapsed = (now - timelineStartMs) / 1000;
    const uTime = now * 0.001;

    starMat.uniforms.uTime.value = uTime;
    anamorphicPass.uniforms.uTime.value = uTime;

    curMx += (targetMx - curMx) * Math.min(1, dt * 4.5);
    curMy += (targetMy - curMy) * Math.min(1, dt * 4.5);

    if (!isLaunching) {
      /* --- 0.0s - 0.6s：深空沉寂（极暗剪影） --- */
      if (blackFadeEl) {
        const blackOut = 1 - easeOutQuart(clamp01(elapsed / 0.65));
        blackFadeEl.style.opacity = (blackOut * 0.92).toFixed(4);
      }

      /* --- 0.6s - 2.6s：29 根独立笔画绕自身轴线 3D 旋转拼接 --- */
      const rotScale = params.startRotDeg / 115.0;
      const strokeDur = Math.max(0.9, params.revealDuration * 0.72);
      for (let i = 0; i < strokeItems.length; i++) {
        const st = strokeItems[i];
        const t = clamp01((elapsed - st.delay) / strokeDur);
        const e = easeOutQuart(t);

        st.mesh.position.set(
          st.targetPos.x + st.startOffset.x * (1 - e),
          st.targetPos.y + st.startOffset.y * (1 - e),
          st.targetPos.z + st.startOffset.z * (1 - e)
        );
        st.mesh.rotation.set(
          st.startRot.x * rotScale * (1 - e),
          st.startRot.y * rotScale * (1 - e),
          st.startRot.z * rotScale * (1 - e)
        );
        st.mat.opacity = easeOutCubic(clamp01((elapsed - st.delay) / 0.35));
        st.mat.roughness = params.roughness;
      }

      /* --- 同步冷白扫光 (1.05s -> 2.75s 自左向右扫过倒角高光) --- */
      const sweepDur = 1.65 / Math.max(0.4, params.sweepSpeed);
      const sweepT = clamp01((elapsed - 1.05) / sweepDur);
      if (sweepT > 0 && sweepT < 1) {
        const sEase = easeInOutCubic(sweepT);
        sweepLight.position.set(-10.5 + 21.0 * sEase, 2.0, 2.35);
        const bell = Math.sin(sweepT * Math.PI);
        sweepLight.intensity = 68.0 * bell;
        anamorphicPass.uniforms.uFlareStrength.value = 0.22 + Math.pow(bell, 2.2) * 0.95;
      } else {
        // 定格后柔和巡航补光，保持倒角金属质感
        sweepLight.position.set(Math.sin(uTime * 0.35) * 6.5, 2.5, 3.4);
        sweepLight.intensity = elapsed > 2.6 ? 14.0 : 0.0;
        anamorphicPass.uniforms.uFlareStrength.value = 0.22;
      }

      /* --- 2.2s - 4.2s：画面逐渐点亮 & 中心 3D 旗舰通电苏醒 --- */
      const wakeT = easeInOutCubic(clamp01((elapsed - 2.2) / 2.0));
      renderer.toneMappingExposure = 0.42 + 0.72 * wakeT;
      mainSunLight.intensity = 2.45 * wakeT;
      leftKeyFill.intensity = 1.55 * wakeT;
      warmFillLight.intensity = 0.65 * wakeT;
      silhouetteRimLight.intensity = 2.2 + 1.1 * wakeT;

      // 深邃银河底图、锐利星点与远景冷光行星弧线同步浮现（始终压住黑位）
      const bgVal = 0.14 + 0.82 * wakeT;
      bgMat.color.setRGB(bgVal, bgVal, bgVal);
      starMat.uniforms.uBrightness.value = 0.22 + 0.88 * wakeT;
      planetMat.uniforms.uReveal.value = 0.14 + 0.86 * wakeT;

      // 旗舰通电苏醒：先亮起密密麻麻微缩舷窗，再点燃尾部四联装离子引擎
      const winT = easeOutCubic(clamp01((elapsed - 2.35) / 1.15));
      const engT = easeOutQuart(clamp01((elapsed - 2.95) / 1.2));
      if (flagshipMats.windows) flagshipMats.windows.emissiveIntensity = 2.2 * winT;
      if (flagshipMats.engines) flagshipMats.engines.emissiveIntensity = 4.2 * engT;
      for (let i = 0; i < enginePlumes.length; i++) {
        const flick = 0.90 + Math.sin(uTime * 24 + i * 1.7) * 0.10;
        enginePlumes[i].material.uniforms.uOpacity.value = 0.58 * engT * flick;
        enginePlumes[i].material.uniforms.uTime.value = uTime + i * 0.9;
        enginePlumes[i].scale.set(1, 1, Math.max(0.05, engT * flick));
      }
      // 翼尖航行灯规律频闪
      const strobeOn = elapsed > 3.6 && Math.sin(uTime * 5.2) > 0.45 ? 0.95 : 0.08;
      navStrobes.forEach((m) => { m.opacity = elapsed > 3.4 ? strobeOn : 0.0; });

      if (!playedAwakenSfx && elapsed > 3.0 && window.GameSFX && soundEnabled) {
        playedAwakenSfx = true;
        window.GameSFX.play('shield');
      }

      /* --- 4.2s - 5.0s+：极简 FUI 激光展开 + 待机微幅悬浮 & 鼠标视差 --- */
      if (!fuiShown && elapsed >= 4.15) {
        fuiShown = true;
        if (fuiRevealEl) fuiRevealEl.classList.add('revealed');
      }

      const pBlend = easeOutCubic(clamp01((elapsed - 3.6) / 1.0));
      const hoverY = Math.sin(uTime * 0.75) * 0.045;
      const hoverRoll = Math.sin(uTime * 0.45) * 0.015;
      flagshipRoot.position.y = -0.78 + hoverY;
      flagshipRoot.rotation.set(0.10 + hoverRoll, -0.62 + curMx * 0.05 * pBlend, 0.03 + hoverRoll);

      titleRoot.rotation.y = curMx * THREE.MathUtils.degToRad(2.5) * pBlend;
      titleRoot.rotation.x = -curMy * THREE.MathUtils.degToRad(2.0) * pBlend;

      camera.position.set(
        HERO_CAM_POS.x + curMx * 0.35 * pBlend,
        HERO_CAM_POS.y - curMy * 0.18 * pBlend,
        HERO_CAM_POS.z + 0.4 * easeOutCubic(clamp01(elapsed / 4.2))
      );
      camera.lookAt(HERO_LOOK_AT);
    } else {
      /* ==================== 2.0s 一镜到底：镜头沿弧线上移至 60° 俯视角战场 ==================== */
      const lt = clamp01((now - launchStartMs) / 2000);
      const liftEase = easeInOutCubic(lt);
      const outEase = easeOutCubic(lt);

      // 1. 标题各笔画向镜头上方及两侧轻微旋开并淡隐，让出中央视野
      const titleFade = clamp01(lt / 0.55);
      for (let i = 0; i < strokeItems.length; i++) {
        const st = strokeItems[i];
        st.mesh.position.set(
          st.targetPos.x + st.side * outEase * 2.8,
          st.targetPos.y + outEase * 2.2,
          st.targetPos.z - outEase * 1.4
        );
        st.mesh.rotation.set(outEase * 0.5, st.side * outEase * 0.85, st.side * outEase * 0.3);
        st.mat.opacity = Math.max(0, 1 - titleFade);
      }

      // 2. 旗舰引擎全功率喷射并摆正航向
      if (flagshipMats.engines) flagshipMats.engines.emissiveIntensity = 4.2 + 3.8 * Math.sin(lt * Math.PI);
      for (let i = 0; i < enginePlumes.length; i++) {
        enginePlumes[i].material.uniforms.uOpacity.value = 0.82;
        enginePlumes[i].material.uniforms.uTime.value = uTime + i * 0.9;
        enginePlumes[i].scale.set(1.1, 1.1, 1.35 + lt * 1.1);
      }
      flagshipRoot.rotation.y = -0.62 * (1 - liftEase);
      flagshipRoot.rotation.x = 0.10 * (1 - liftEase);

      // 3. 主相机沿平滑弧线大幅抬升 Y 并俯视锁定中心旗舰（低角度平视 -> 60° 高俯角战术视角）
      const startY = HERO_CAM_POS.y;
      const startZ = HERO_CAM_POS.z + 0.4;
      const endY = 11.2;  // 高俯角 Y
      const endZ = 6.2;   // 60° 战术俯角对应 Z
      camera.position.set(
        0,
        startY + (endY - startY) * liftEase,
        startZ + (endZ - startZ) * liftEase + Math.sin(lt * Math.PI) * 1.6
      );
      camera.fov = BASE_FOV + Math.sin(lt * Math.PI) * 8.0;
      camera.updateProjectionMatrix();
      const lookTarget = new THREE.Vector3(
        0,
        HERO_LOOK_AT.y + (flagshipRoot.position.y - HERO_LOOK_AT.y) * liftEase,
        HERO_LOOK_AT.z + (flagshipRoot.position.z - HERO_LOOK_AT.z) * liftEase
      );
      camera.lookAt(lookTarget);

      // 4. 最后 0.6s：4 艘伴飞护卫舰从旗舰两侧微跃迁到位
      if (lt >= 0.62) {
        const wt = easeOutQuart(clamp01((lt - 0.62) / 0.34));
        for (let i = 0; i < escortShips.length; i++) {
          const es = escortShips[i];
          es.mesh.visible = true;
          es.mesh.position.set(
            es.target.x,
            es.target.y,
            es.target.z + (1 - wt) * 7.5
          );
        }
      }

      // 5. 最后 0.45s 平滑融入底层实时伪 3D 战场画布（绝不切黑屏）
      if (lt > 0.72) {
        const cross = clamp01((lt - 0.72) / 0.28);
        screenEl.style.opacity = (1 - easeInOutCubic(cross)).toFixed(4);
      }
    }

    bloomPass.strength = params.bloomStrength;
    composer.render();
    rafId = requestAnimationFrame(animate);
  }

  /* ==================== 8. 交互监听与参数面板绑定 ==================== */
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
    composer.setSize(w, h);
    starMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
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
  if (btnReplay) btnReplay.addEventListener('click', restartTimeline);
  if (btnLore && loreBackdrop) btnLore.addEventListener('click', () => loreBackdrop.classList.remove('hidden'));
  if (btnCloseLore && loreBackdrop) {
    btnCloseLore.addEventListener('click', () => loreBackdrop.classList.add('hidden'));
    loreBackdrop.addEventListener('click', (e) => { if (e.target === loreBackdrop) loreBackdrop.classList.add('hidden'); });
  }
  if (btnAudioToggle) {
    btnAudioToggle.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      if (window.GameSFX) window.GameSFX.setMuted(!soundEnabled);
      btnAudioToggle.textContent = soundEnabled ? 'AUDIO: ON' : 'AUDIO: OFF';
    });
  }

  if (btnToggleTune && tunePanel) {
    btnToggleTune.addEventListener('click', () => tunePanel.classList.toggle('collapsed'));
  }
  const bindRange = (el, valId, fmt, setter) => {
    if (!el) return;
    const out = document.getElementById(valId);
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      setter(v);
      if (out) out.textContent = fmt(v);
    });
  };
  bindRange(inRotY, 'valRotY', (v) => `${v.toFixed(0)}°`, (v) => { params.startRotDeg = v; });
  bindRange(inDur, 'valDuration', (v) => `${v.toFixed(1)}s`, (v) => { params.revealDuration = v; });
  bindRange(inSweep, 'valSweepSpeed', (v) => `${v.toFixed(1)}x`, (v) => { params.sweepSpeed = v; });
  bindRange(inRough, 'valRoughness', (v) => v.toFixed(2), (v) => { params.roughness = v; });
  bindRange(inBloom, 'valBloom', (v) => v.toFixed(2), (v) => { params.bloomStrength = v; });
  if (btnTuneReplay) btnTuneReplay.addEventListener('click', restartTimeline);

  document.body.classList.add('in-title');
  rafId = requestAnimationFrame(animate);

  window.TitleScreen = {
    isActive: () => active,
    isLaunching: () => isLaunching,
    open: openTitle,
    replay: restartTimeline,
    onStart: (fn) => { onStartCallback = fn; },
    setServerStatus: (connected, modeText) => {
      if (statusDot) statusDot.classList.toggle('offline', !connected);
      if (statusText) {
        statusText.textContent = connected
          ? `SYSTEM ONLINE // SECTOR 01 · ${modeText || 'CORE LINKED'}`
          : 'SYSTEM STANDBY // AWAITING CORE LINK (WS:8766)';
      }
    },
  };
  window.dispatchEvent(new CustomEvent('title-screen-ready'));
}
