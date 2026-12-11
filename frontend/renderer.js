/**
 * 《帝国余烬：暗林法则》伪 3D (2.5D 轨道纵深) 精细建模渲染引擎
 * - 2D 精确战术平面 (screenToWorld 零偏差)
 * - 3D 光照法线预烘焙行星球体 + 3D 倾斜星环前后遮挡 + 2.5D 高度视差
 * - 多甲板 3D 立体战舰（动态受光斜面装甲、2.5D 抬升舰桥、独立旋转激光炮塔、多喷口尾焰、悬空阴影）
 * - 4 层纵深视差星空 + 离屏暗紫/深蓝体积星云
 */
class SpaceRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.miniCanvas = minimapCanvas;
    this.miniCtx = minimapCanvas.getContext("2d");

    // 战争迷雾离屏遮罩层
    this.fogCanvas = document.createElement("canvas");
    this.fogCtx = this.fogCanvas.getContext("2d");

    this.camX = 1600;
    this.camY = 1200;
    this.zoom = 0.88;
    this.targetZoom = 0.88;

    // 镜头上移进入伪 3D 战场的入场插值状态
    this.arrivalStartMs = 0;
    this.arrivalActive = false;

    // 统一宇宙主光源方向（左上高空冷白星光）
    this.sunAngle = -Math.PI * 0.72;

    // 离屏缓存：3D 烘焙行星贴图 & 深空体积星云底图 & EVE 风格六边形星域星图
    this.planetSprites = new Map();
    this.nebulaCanvas = this._buildNebulaLayer();
    this.hexMapCanvas = null;
    this.hexBeacons = [];

    // 高精 3D 建模战舰贴图、实拍级深空星云底图 & 6 大 EVE 电影级高精度星球贴图
    this.sprites = {};
    const loadImg = (key, src, clearPlanets = false) => {
      const img = new Image();
      img.onload = () => {
        this.sprites[key] = img;
        if (clearPlanets) this.planetSprites.clear();
      };
      img.src = src;
    };
    loadImg("shipPlayer", "assets/ship_player.png?v=17");
    loadImg("shipAlly",   "assets/ship_ally.png?v=17");
    loadImg("shipEnemy",  "assets/ship_enemy.png?v=17");
    loadImg("nebulaBg",   "assets/arena_nebula.jpg?v=16");
    loadImg("planet0", "assets/planets/planet_volcanic.jpg?v=16", true);
    loadImg("planet1", "assets/planets/planet_barren_moon.jpg?v=16", true);
    loadImg("planet2", "assets/planets/planet_ice_giant.jpg?v=16", true);
    loadImg("planet3", "assets/planets/planet_gas_amber.jpg?v=16", true);
    loadImg("planet4", "assets/planets/planet_emerald_toxic.jpg?v=16", true);
    loadImg("planet5", "assets/planets/planet_violet_citadel.jpg?v=16", true);

    // 实时粒子系统（推进尾迹 / 激光命中火花 / 旗舰爆裂冲击波）、微震屏、受击闪烁与转向倾角
    this.particles = [];
    this.shockwaves = [];
    this.knownDeadIds = new Set();
    this.prevHpMap = new Map();
    this.hitFlashMap = new Map();
    this.prevHeadingMap = new Map();
    this.bankRollMap = new Map();
    this.shakeAmp = 0;
    this.lastRenderMs = performance.now();

    // 4 层纵深视差星辰
    this.stars = [];
    for (let i = 0; i < 360; i++) {
      const layer = (i % 4) + 1;
      const roll = Math.random();
      this.stars.push({
        x: Math.random() * 3200,
        y: Math.random() * 2400,
        r: (0.45 + Math.random() * 1.15) * (0.65 + layer * 0.16),
        a: 0.22 + Math.random() * 0.68,
        phase: Math.random() * Math.PI * 2,
        layer,
        color: roll < 0.22 ? "186,230,253" : (roll < 0.34 ? "216,180,254" : (roll < 0.42 ? "253,230,138" : "241,245,249"))
      });
    }
  }

  startCameraArrival() {
    this.arrivalStartMs = performance.now();
    this.arrivalActive = true;
    this.targetZoom = this.zoom;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.fogCanvas.width = this.canvas.width;
    this.fogCanvas.height = this.canvas.height;
    this.dpr = dpr;
  }

  screenToWorld(sx, sy) {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    return {
      x: this.camX + (sx - cx) / this.zoom,
      y: this.camY + (sy - cy) / this.zoom
    };
  }

  /* -------------------- 离屏深空体积星云（含克制暗紫星云） -------------------- */
  _buildNebulaLayer() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 768;
    const g = c.getContext("2d");

    const clouds = [
      { x: 240, y: 210, r: 340, col: "rgba(56, 189, 248, 0.085)" },
      { x: 540, y: 390, r: 380, col: "rgba(109, 40, 217, 0.11)" },
      { x: 780, y: 260, r: 300, col: "rgba(79, 70, 229, 0.085)" },
      { x: 350, y: 590, r: 320, col: "rgba(126, 34, 206, 0.075)" },
      { x: 820, y: 610, r: 290, col: "rgba(14, 116, 144, 0.08)" },
      { x: 500, y: 360, r: 210, col: "rgba(167, 139, 250, 0.06)" }
    ];
    for (const cl of clouds) {
      const rg = g.createRadialGradient(cl.x, cl.y, 10, cl.x, cl.y, cl.r);
      rg.addColorStop(0, cl.col);
      rg.addColorStop(0.55, cl.col.replace(/[\d.]+\)$/, "0.025)"));
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }

  /* -------------------- EVE 风格六边形疆域星图离屏预烘焙 -------------------- */
  _ensureHexStarMap(state) {
    if (this.hexMapCanvas || !state.systems || state.systems.length === 0) return;

    const scale = 0.625; // 3200x2400 -> 2000x1500，清晰且仅占极少显存，每帧单次 drawImage
    const W = Math.round(state.mapW * scale);
    const H = Math.round(state.mapH * scale);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    g.scale(scale, scale);

    // 确定性伪随机（保证每次开局星域蜂窝轮廓美观稳定）
    let rng = 20261211;
    const rand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    // 平顶六边形网格参数 (world space)
    const R = 56;
    const dx = R * 1.5;
    const dy = R * Math.sqrt(3);
    const hexCenter = (q, r) => ({
      x: q * dx,
      y: r * dy + (q & 1 ? dy * 0.5 : 0)
    });

    // 平顶六边形 6 个顶点与对应邻接格偏移（按偶列/奇列）
    const hexVerts = (cx, cy, rad) => {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
      }
      return pts;
    };
    // 边 i 连接顶点 i -> (i+1)%6，其外法线方向对应的邻居 (dq, dr)
    const EVEN_DIRS = [
      [1, 0], [0, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]
    ];
    const ODD_DIRS = [
      [1, 1], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, 0]
    ];

    const keyOf = (q, r) => `${q},${r}`;
    const hexOwner = new Map(); // "q,r" -> systemIndex
    const sysClusters = state.systems.map(() => []);

    // 1. 为每个星系生成有机的多臂蜂窝六边形疆域（模仿 EVE 主权星图的不规则星系疆界）
    const cols = Math.ceil(state.mapW / dx) + 2;
    const rows = Math.ceil(state.mapH / dy) + 2;
    for (let q = -1; q <= cols; q++) {
      for (let r = -1; r <= rows; r++) {
        const p = hexCenter(q, r);
        if (p.x < 45 || p.x > state.mapW - 45 || p.y < 45 || p.y > state.mapH - 45) continue;

        let bestIdx = -1;
        let bestScore = 1e9;
        for (let sIdx = 0; sIdx < state.systems.length; sIdx++) {
          const sys = state.systems[sIdx];
          const d = Math.hypot(p.x - sys.x, p.y - sys.y);
          const ang = Math.atan2(p.y - sys.y, p.x - sys.x);
          // 3 瓣有机触角扰动，使疆域边界呈星系触手状而非正圆
          const organic = 1.0
            + 0.24 * Math.sin(ang * 3 + sIdx * 1.9)
            + 0.14 * Math.cos(ang * 5 - sIdx * 2.7);
          const maxR = sys.r * 0.88 * organic;
          if (d < maxR && d < bestScore) {
            bestScore = d;
            bestIdx = sIdx;
          }
        }
        if (bestIdx >= 0) {
          const k = keyOf(q, r);
          hexOwner.set(k, bestIdx);
          sysClusters[bestIdx].push({ q, r, x: p.x, y: p.y });
        }
      }
    }

    // 2. 先绘制星系间极细跃迁航道网（连接星系核心与边界星点）
    g.save();
    g.strokeStyle = "rgba(186, 230, 253, 0.085)";
    g.lineWidth = 1.1;
    for (let i = 0; i < state.systems.length; i++) {
      for (let j = i + 1; j < state.systems.length; j++) {
        const a = state.systems[i], b = state.systems[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 1350) {
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
        }
      }
    }
    g.restore();

    // EVE 风格深沉冷峻主权色盘（青蓝 / 暗紫 / 玫瑰红 / 靛紫 / 冰灰蓝 / 玫紫）
    const SOV_COLORS = [
      { rgb: "96, 165, 250",  glow: "56, 189, 248" },
      { rgb: "125, 211, 252", glow: "34, 211, 238" },
      { rgb: "244, 114, 182", glow: "236, 72, 153" },
      { rgb: "167, 139, 250", glow: "139, 92, 246" },
      { rgb: "192, 132, 252", glow: "168, 85, 247" },
      { rgb: "251, 113, 133", glow: "244, 63, 94"  }
    ];

    this.hexBeacons = [];

    // 3. 逐个星系绘制：暗色半透蜂窝底面 -> 微弱内部六边网格 -> 致密星团微点与连线 -> 霓虹外边界轮廓
    for (let sIdx = 0; sIdx < state.systems.length; sIdx++) {
      const sys = state.systems[sIdx];
      const cells = sysClusters[sIdx];
      if (!cells.length) continue;
      const col = SOV_COLORS[sIdx % SOV_COLORS.length];

      // 3a. 星系中心柔和深色星云光晕
      const ng = g.createRadialGradient(sys.x, sys.y, 18, sys.x, sys.y, sys.r * 1.05);
      ng.addColorStop(0, `rgba(${col.glow}, 0.16)`);
      ng.addColorStop(0.55, `rgba(${col.rgb}, 0.055)`);
      ng.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = ng;
      g.beginPath();
      g.arc(sys.x, sys.y, sys.r * 1.05, 0, Math.PI * 2);
      g.fill();

      // 3b. 蜂窝填充 + 内部极细六边形网格线
      g.fillStyle = `rgba(${col.rgb}, 0.075)`;
      g.strokeStyle = `rgba(${col.rgb}, 0.11)`;
      g.lineWidth = 0.9;
      for (const cell of cells) {
        const pts = hexVerts(cell.x, cell.y, R - 1.2);
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y);
        g.closePath();
        g.fill();
        g.stroke();
      }

      // 3c. 随机挑选 1~2 个边缘高亮信标六边形（模仿 EVE 星图上的发光粉色/冰蓝高亮格）
      const beaconCell = cells[Math.floor(cells.length * 0.28 + sIdx * 3) % cells.length];
      this.hexBeacons.push({
        x: beaconCell.x,
        y: beaconCell.y,
        r: R - 2,
        rgb: col.glow,
        phase: sIdx * 1.35
      });

      // 3d. 疆域内部致密微星团与极细星座连线
      const microStars = [];
      for (const cell of cells) {
        const count = 4 + Math.floor(rand() * 5);
        for (let k = 0; k < count; k++) {
          const a = rand() * Math.PI * 2;
          const dist = rand() * R * 0.85;
          microStars.push({
            x: cell.x + Math.cos(a) * dist,
            y: cell.y + Math.sin(a) * dist,
            r: 0.65 + rand() * 1.25,
            a: 0.35 + rand() * 0.65
          });
        }
      }
      g.strokeStyle = `rgba(226, 232, 240, 0.09)`;
      g.lineWidth = 0.7;
      g.beginPath();
      for (let i = 0; i < microStars.length; i += 2) {
        const a = microStars[i];
        const b = microStars[(i + 1) % microStars.length];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 120) {
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
        }
      }
      g.stroke();

      for (const ms of microStars) {
        g.fillStyle = `rgba(241, 245, 249, ${ms.a.toFixed(2)})`;
        g.beginPath();
        g.arc(ms.x, ms.y, ms.r, 0, Math.PI * 2);
        g.fill();
      }

      // 3e. 仅绘制真正的外围疆域边界边（双层霓虹外轮廓：外辉光 + 锐利亮边）
      const outerEdges = [];
      for (const cell of cells) {
        const dirs = (cell.q & 1) ? ODD_DIRS : EVEN_DIRS;
        const pts = hexVerts(cell.x, cell.y, R);
        for (let e = 0; e < 6; e++) {
          const nq = cell.q + dirs[e][0];
          const nr = cell.r + dirs[e][1];
          if (hexOwner.get(keyOf(nq, nr)) !== sIdx) {
            outerEdges.push([pts[e], pts[(e + 1) % 6]]);
          }
        }
      }

      g.save();
      g.lineCap = "round";
      // 外层柔光霓虹辉光
      g.strokeStyle = `rgba(${col.glow}, 0.28)`;
      g.lineWidth = 7.5;
      g.beginPath();
      for (const [p1, p2] of outerEdges) {
        g.moveTo(p1.x, p1.y);
        g.lineTo(p2.x, p2.y);
      }
      g.stroke();

      // 内层锐利高亮疆界线
      g.strokeStyle = `rgba(${col.rgb}, 0.82)`;
      g.lineWidth = 2.1;
      g.stroke();
      g.restore();

      // 3f. EVE 风格冷白高对比星域铭牌
      g.save();
      g.font = "700 15px 'Syncopate', 'Segoe UI', sans-serif";
      g.textAlign = "center";
      g.shadowColor = "rgba(0, 0, 0, 0.95)";
      g.shadowBlur = 10;
      g.fillStyle = "rgba(241, 245, 249, 0.9)";
      g.fillText(sys.name, sys.x, sys.y - sys.r * 0.42);
      g.restore();
    }

    this.hexMapCanvas = c;
  }

  /* -------------------- 3D 光照法线预烘焙行星球体贴图 -------------------- */
  _getPlanetSprite(pl) {
    const key = `${pl.id}_${Math.round(pl.r)}`;
    if (this.planetSprites.has(key)) return this.planetSprites.get(key);

    const R = Math.max(24, Math.round(pl.r));
    const pad = 18;
    const size = (R + pad) * 2;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;

    // 6 种 EVE 电影级行星地貌配色（与 6 张 AI 实拍级星球贴图一一对应）
    const BIOMES = [
      { base: [132, 72, 48],  band: [235, 118, 52],  dark: [18, 8, 6],   atmo: "251, 113, 48",  type: "forge" }, // 0: 熔岩火山星
      { base: [108, 108, 118],band: [175, 172, 182], dark: [16, 16, 22], atmo: "203, 213, 225", type: "rock" },  // 1: 陨石荒芜月
      { base: [64, 132, 168], band: [165, 228, 250], dark: [10, 24, 38], atmo: "56, 189, 248",  type: "ice" },   // 2: 极寒冰巨星
      { base: [138, 102, 62], band: [218, 168, 98],  dark: [24, 16, 10], atmo: "245, 158, 11",  type: "gas" },   // 3: 琥珀气态巨星
      { base: [48, 118, 104], band: [98, 206, 178],  dark: [8, 24, 22],  atmo: "52, 211, 153",  type: "bio" },   // 4: 暗翡翠毒雾星
      { base: [92, 72, 138],  band: [168, 134, 225], dark: [16, 10, 30], atmo: "167, 139, 250", type: "rock" }   // 5: 暗紫轨道都市星
    ];
    const biomeIdx = pl.id % BIOMES.length;
    const biome = BIOMES[biomeIdx];

    // 1. 外部大气层散射光晕
    const atmoGrad = ctx.createRadialGradient(cx, cy, R * 0.84, cx, cy, R + pad - 2);
    atmoGrad.addColorStop(0, `rgba(${biome.atmo}, 0.46)`);
    atmoGrad.addColorStop(0.48, `rgba(${biome.atmo}, 0.16)`);
    atmoGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = atmoGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R + pad - 2, 0, Math.PI * 2);
    ctx.fill();

    // 2. 优先使用 AI 生成的高精度 EVE 电影级星球贴图（未加载完成前才回退程序化烘焙）
    const aiTex = this.sprites[`planet${biomeIdx}`];
    if (aiTex && aiTex.complete && aiTex.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();

      // 贴图球体占画幅约 79%，放大 2.54*R 精确铺满圆形边界并赋予轻微个体倾角差异
      const drawD = R * 2.54;
      const tilt = ((pl.id * 0.31) % 0.7) - 0.35;
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.drawImage(aiTex, -drawD * 0.5, -drawD * 0.5, drawD, drawD);
      ctx.rotate(-tilt);

      // 叠加细微外缘大气菲涅尔辉光与暗面层次，使星球自然融入深空
      const rimGrad = ctx.createRadialGradient(-R * 0.28, -R * 0.28, R * 0.45, 0, 0, R);
      rimGrad.addColorStop(0, "rgba(255,255,255,0.06)");
      rimGrad.addColorStop(0.76, "rgba(0,0,0,0.04)");
      rimGrad.addColorStop(0.94, `rgba(${biome.atmo}, 0.32)`);
      rimGrad.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const result = {
        canvas: c,
        size,
        atmo: biome.atmo,
        hasRing: (pl.id % 3 === 0),
        ringTilt: -0.32 + (pl.id % 4) * 0.16
      };
      this.planetSprites.set(key, result);
      return result;
    }

    // 2. 逐像素 3D 球面法线 + 漫反射 + 晨昏线 + 高光 + Fresnel 大气边缘光
    const img = ctx.createImageData(R * 2, R * 2);
    const data = img.data;
    const lx = -0.56, ly = -0.58, lz = 0.59; // 归一化主光方向
    const seed = (pl.id + 1) * 13.37;

    for (let py = 0; py < R * 2; py++) {
      const ny = (py - R) / R;
      for (let px = 0; px < R * 2; px++) {
        const nx = (px - R) / R;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1.0) continue;

        const nz = Math.sqrt(1.0 - r2);
        const ndl = nx * lx + ny * ly + nz * lz;
        const diff = Math.max(0.06, ndl * 0.92 + 0.12);

        // 球面经纬纹理噪声（气态条纹 / 陨石岩层 / 冰裂）
        const lon = Math.atan2(nx, nz);
        const lat = Math.asin(Math.max(-1, Math.min(1, ny)));
        let tex = 0.5;
        if (biome.type === "gas") {
          tex = 0.5 + 0.34 * Math.sin(lat * 11.0 + Math.sin(lon * 3.0 + seed) * 0.7)
                    + 0.16 * Math.cos(lat * 23.0 + seed);
        } else if (biome.type === "forge") {
          const ridge = Math.sin(lon * 6.0 + lat * 5.0 + seed) * Math.cos(lat * 9.0 - lon * 4.0);
          tex = ridge > 0.38 ? 0.98 : 0.35 + 0.25 * ridge;
        } else {
          tex = 0.5 + 0.28 * Math.sin(lon * 5.0 + seed) * Math.cos(lat * 6.0 + seed)
                    + 0.22 * Math.sin(lon * 11.0 - lat * 9.0 + seed * 2.0);
        }
        tex = Math.max(0, Math.min(1, tex));

        // 镜面高光 (Blinn-Phong)
        const hx = lx, hy = ly, hz = lz + 1.0;
        const hLen = Math.hypot(hx, hy, hz);
        const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen);
        const spec = Math.pow(ndh, biome.type === "ice" ? 24 : 14) * (biome.type === "ice" ? 0.45 : 0.22);

        // Fresnel 大气边缘辉光
        const fresnel = Math.pow(1.0 - nz, 3.2) * Math.max(0.18, ndl + 0.45);
        const atmoParts = biome.atmo.split(",").map(Number);

        let cr = (biome.base[0] * (1 - tex) + biome.band[0] * tex) * diff + biome.dark[0] * (1 - diff);
        let cg = (biome.base[1] * (1 - tex) + biome.band[1] * tex) * diff + biome.dark[1] * (1 - diff);
        let cb = (biome.base[2] * (1 - tex) + biome.band[2] * tex) * diff + biome.dark[2] * (1 - diff);

        // 熔岩星球暗面微弱岩浆自发光
        if (biome.type === "forge" && tex > 0.85) {
          cr += 130; cg += 48; cb += 10;
        }

        cr = cr + spec * 240 + fresnel * atmoParts[0] * 0.85;
        cg = cg + spec * 245 + fresnel * atmoParts[1] * 0.85;
        cb = cb + spec * 255 + fresnel * atmoParts[2] * 0.95;

        // 边缘 1px 柔和抗锯齿
        const edgeAlpha = r2 > 0.94 ? Math.max(0, (1.0 - r2) / 0.06) : 1.0;

        const idx = (py * R * 2 + px) * 4;
        data[idx]     = Math.min(255, Math.max(0, cr));
        data[idx + 1] = Math.min(255, Math.max(0, cg));
        data[idx + 2] = Math.min(255, Math.max(0, cb));
        data[idx + 3] = Math.round(edgeAlpha * 255);
      }
    }

    const tmp = document.createElement("canvas");
    tmp.width = R * 2;
    tmp.height = R * 2;
    tmp.getContext("2d").putImageData(img, 0, 0);
    ctx.drawImage(tmp, pad, pad);

    const sprite = {
      canvas: c,
      size,
      hasRing: (pl.id % 3 === 0 || pl.id === 13),
      ringTilt: -0.34 + (pl.id % 4) * 0.16,
      atmo: biome.atmo
    };
    this.planetSprites.set(key, sprite);
    return sprite;
  }

  /* -------------------- 3D 倾斜行星环（前/后半环分离遮挡） -------------------- */
  _drawPlanetRingHalf(ctx, x, y, r, tilt, atmoRgb, isFront) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(1, 0.34);

    const startA = isFront ? 0 : Math.PI;
    const endA = isFront ? Math.PI : Math.PI * 2;

    ctx.strokeStyle = isFront ? `rgba(${atmoRgb}, 0.42)` : `rgba(${atmoRgb}, 0.2)`;
    ctx.lineWidth = r * 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.56, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = isFront ? "rgba(226, 232, 240, 0.48)" : "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.44, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = isFront ? "rgba(226, 232, 240, 0.28)" : "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.72, startA, endA);
    ctx.stroke();

    ctx.restore();
  }

  /* -------------------- 精细多甲板 3D 立体战舰绘制 -------------------- */
  drawShip3D(ctx, x, y, angle, scale, palette, alpha = 1.0, opts = {}) {
    const now = performance.now();
    const px = opts.parallaxX || 0;
    const py = opts.parallaxY || 0;

    // 随舰船航向实时计算左右舷装甲受光差，营造真实 3D 金属斜面质感
    const sunRel = Math.sin(angle - this.sunAngle);
    const portLight = 0.5 + 0.5 * sunRel;
    const stbdLight = 1.0 - portLight;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Layer 0: 轨道平面悬空投影（确立 3D 立体高度感）
    if (!opts.noShadow) {
      ctx.save();
      ctx.translate(x + 9 * scale, y + 11 * scale);
      ctx.rotate(angle);
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.moveTo(22 * scale, 0);
      ctx.lineTo(5 * scale, -11 * scale);
      ctx.lineTo(-14 * scale, -16 * scale);
      ctx.lineTo(-18 * scale, 0);
      ctx.lineTo(-14 * scale, 16 * scale);
      ctx.lineTo(5 * scale, 11 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Layer 1: 高精 3D 建模战舰贴图（含转向倾角压扁与受击高亮闪烁）
    const spriteImg = opts.spriteKey ? this.sprites[opts.spriteKey] : null;
    const bankCompress = 1.0 - Math.min(0.24, Math.abs(opts.bankRoll || 0) * 0.22);
    ctx.save();
    ctx.translate(x + px * 0.35, y + py * 0.35);
    ctx.rotate(angle);
    ctx.scale(1, bankCompress);

    const flamePulse = 1 + Math.sin(now * 0.028 + x * 0.05) * 0.18;
    const nozzles = spriteImg
      ? [
          { ox: -25.5, oy:  0,    len: 18 * flamePulse, w: 4.0 },
          { ox: -23.5, oy: -8.5,  len: 13 * flamePulse, w: 2.7 },
          { ox: -23.5, oy:  8.5,  len: 13 * flamePulse, w: 2.7 }
        ]
      : [
          { ox: -15.5, oy: 0,    len: 16 * flamePulse, w: 3.6 },
          { ox: -13.5, oy: -7.5, len: 11 * flamePulse, w: 2.4 },
          { ox: -13.5, oy:  7.5, len: 11 * flamePulse, w: 2.4 }
        ];
    for (const nz of nozzles) {
      const fg = ctx.createLinearGradient(nz.ox * scale, nz.oy * scale, (nz.ox - nz.len) * scale, nz.oy * scale);
      fg.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      fg.addColorStop(0.28, palette.thruster);
      fg.addColorStop(0.68, "rgba(249, 115, 22, 0.35)");
      fg.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(nz.ox * scale, (nz.oy - nz.w) * scale);
      ctx.lineTo((nz.ox - nz.len) * scale, nz.oy * scale);
      ctx.lineTo(nz.ox * scale, (nz.oy + nz.w) * scale);
      ctx.closePath();
      ctx.fill();
    }

    if (spriteImg) {
      const drawSize = 62 * scale;
      ctx.drawImage(spriteImg, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
      // 受击闪烁装甲高亮脉冲
      if (opts.hitFlash && opts.hitFlash > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const hg = ctx.createRadialGradient(0, 0, 2, 0, 0, drawSize * 0.44);
        hg.addColorStop(0, `rgba(255, 255, 255, ${(opts.hitFlash * 0.85).toFixed(2)})`);
        hg.addColorStop(0.55, `rgba(251, 113, 133, ${(opts.hitFlash * 0.55).toFixed(2)})`);
        hg.addColorStop(1, "rgba(251, 113, 133, 0)");
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, 0, drawSize * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else {
    // 下层暗钢主翼与引擎吊舱
    ctx.fillStyle = palette.hullDark;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(22 * scale, 0);
    ctx.lineTo(10 * scale, -6 * scale);
    ctx.lineTo(-4 * scale, -15 * scale);
    ctx.lineTo(-14 * scale, -14 * scale);
    ctx.lineTo(-16 * scale, -6 * scale);
    ctx.lineTo(-14 * scale, 0);
    ctx.lineTo(-16 * scale, 6 * scale);
    ctx.lineTo(-14 * scale, 14 * scale);
    ctx.lineTo(-4 * scale, 15 * scale);
    ctx.lineTo(10 * scale, 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layer 2: 左右斜面受光装甲板（左舷/右舷不同亮度，立体棱线清晰）
    // 左舷斜面
    ctx.fillStyle = portLight > 0.5 ? palette.hullLight : palette.hullMid;
    ctx.beginPath();
    ctx.moveTo(21 * scale, 0);
    ctx.lineTo(4 * scale, -8.5 * scale);
    ctx.lineTo(-11 * scale, -11.5 * scale);
    ctx.lineTo(-13 * scale, -4 * scale);
    ctx.lineTo(-12 * scale, 0);
    ctx.closePath();
    ctx.fill();

    // 右舷斜面
    ctx.fillStyle = stbdLight > 0.5 ? palette.hullLight : palette.hullMid;
    ctx.beginPath();
    ctx.moveTo(21 * scale, 0);
    ctx.lineTo(4 * scale, 8.5 * scale);
    ctx.lineTo(-11 * scale, 11.5 * scale);
    ctx.lineTo(-13 * scale, 4 * scale);
    ctx.lineTo(-12 * scale, 0);
    ctx.closePath();
    ctx.fill();

    // 装甲刻线 & 阵营能量灯条
    ctx.strokeStyle = palette.trim;
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.beginPath();
    ctx.moveTo(18 * scale, 0);
    ctx.lineTo(-10 * scale, 0);
    ctx.moveTo(3 * scale, -8 * scale);
    ctx.lineTo(-7 * scale, -11 * scale);
    ctx.moveTo(3 * scale, 8 * scale);
    ctx.lineTo(-7 * scale, 11 * scale);
    ctx.stroke();

    // 外廓高光边
    ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(22 * scale, 0);
    ctx.lineTo(4 * scale, -9 * scale);
    ctx.lineTo(-11 * scale, -12 * scale);
    ctx.moveTo(22 * scale, 0);
    ctx.lineTo(4 * scale, 9 * scale);
    ctx.lineTo(-11 * scale, 12 * scale);
    ctx.stroke();

    ctx.restore();

    // Layer 3: 2.5D 抬升舰桥上层建筑（随屏幕位置产生真实立体视差偏移）
    ctx.save();
    ctx.translate(x + px * 0.55, y + py * 0.55);
    ctx.rotate(angle);

    ctx.fillStyle = palette.bridge;
    ctx.strokeStyle = palette.trim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(10 * scale, 0);
    ctx.lineTo(1 * scale, -4.5 * scale);
    ctx.lineTo(-8 * scale, -5.2 * scale);
    ctx.lineTo(-10 * scale, 0);
    ctx.lineTo(-8 * scale, 5.2 * scale);
    ctx.lineTo(1 * scale, 4.5 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 舰桥发光观察窗
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(3.5 * scale, 0, 1.9 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    } // end procedural fallback

    // Layer 4: 独立旋转的 3D 顶部激光炮塔（仅主旗舰显示）
    if (opts.turretAngle !== undefined) {
      ctx.save();
      ctx.translate(x + px * 0.85, y + py * 0.85);
      ctx.rotate(opts.turretAngle);

      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = palette.trim;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 双管激光炮管
      ctx.fillStyle = opts.firing ? "#ffffff" : palette.trim;
      ctx.fillRect(2 * scale, -1.6 * scale, 8.5 * scale, 1.1 * scale);
      ctx.fillRect(2 * scale,  0.5 * scale, 8.5 * scale, 1.1 * scale);
      ctx.restore();
    }

    ctx.restore();
  }

  /* -------------------- 3D 八面体悬浮遗迹资源晶体 -------------------- */
  _drawResourceCrystal3D(ctx, res, tNow, px, py) {
    const bob = Math.sin(tNow * 2.2 + res.id) * 3.2;
    const isHeal = res.skill === 20;
    const isEnergy = res.skill === 19;
    const isPassive = !!res.passive;
    const mainCol = isHeal ? "#34d399" : isEnergy ? "#a78bfa" : (isPassive ? "#fbbf24" : "#38bdf8");
    const lightCol = isHeal ? "#d1fae5" : isEnergy ? "#ede9fe" : (isPassive ? "#fef3c7" : "#e0f2fe");
    const darkCol = isHeal ? "#047857" : isEnergy ? "#6d28d9" : (isPassive ? "#b45309" : "#0369a1");
    const glowRgba = isHeal ? "rgba(52,211,153,0.44)" : isEnergy ? "rgba(167,139,250,0.46)" : (isPassive ? "rgba(251,191,36,0.36)" : "rgba(56,189,248,0.42)");

    ctx.save();
    // 底部轨道阴影环
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.beginPath();
    ctx.ellipse(res.x + 4, res.y + 8, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 能量光晕
    const rg = ctx.createRadialGradient(res.x, res.y + bob, 1, res.x, res.y + bob, 20);
    rg.addColorStop(0, glowRgba);
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(res.x, res.y + bob, 20, 0, Math.PI * 2);
    ctx.fill();

    // 3D 旋转八面体棱柱（左亮面 / 右暗面分色）
    ctx.translate(res.x + px * 0.25, res.y + py * 0.25 + bob);
    const spin = Math.cos(tNow * 1.4 + res.id) * 3.5;

    // 左切面（受光）
    ctx.fillStyle = lightCol;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(spin, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();

    // 右切面（背光）
    ctx.fillStyle = darkCol;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(spin, 0);
    ctx.closePath();
    ctx.fill();

    // 晶棱高光
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.moveTo(0, -12);
    ctx.lineTo(spin, 0);
    ctx.lineTo(0, 12);
    ctx.stroke();

    ctx.restore();

    ctx.fillStyle = isPassive ? "#fde68a" : "#bae6fd";
    ctx.font = "600 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(res.name, res.x, res.y - 16);
  }

  /* -------------------- 3D 六边形力场波纹半球护盾 -------------------- */
  _drawShieldDome3D(ctx, x, y, r, colorRgb, tNow) {
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.28, y - r * 0.28, r * 0.08, x, y, r);
    g.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    g.addColorStop(0.55, `rgba(${colorRgb}, 0.05)`);
    g.addColorStop(0.84, `rgba(${colorRgb}, 0.24)`);
    g.addColorStop(1, `rgba(${colorRgb}, 0.72)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // 裁剪在护盾球体内的动态六边形蜂窝力场波纹
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 1, 0, Math.PI * 2);
    ctx.clip();
    const hexR = Math.max(9, Math.min(20, r * 0.24));
    const dx = hexR * 1.5;
    const dy = hexR * 1.732;
    const waveR = ((tNow * 45) % (r * 1.35));
    const cols = Math.ceil(r / dx) + 1;
    const rows = Math.ceil(r / dy) + 1;
    for (let q = -cols; q <= cols; q++) {
      for (let rr = -rows; rr <= rows; rr++) {
        const hx = x + q * dx;
        const hy = y + rr * dy + (q & 1 ? dy * 0.5 : 0);
        const dist = Math.hypot(hx - x, hy - y);
        if (dist > r + hexR) continue;
        const waveBoost = Math.max(0, 1 - Math.abs(dist - waveR) / (hexR * 2.2));
        const a = 0.12 + waveBoost * 0.45;
        ctx.strokeStyle = `rgba(${colorRgb}, ${a.toFixed(2)})`;
        ctx.lineWidth = 0.9 + waveBoost * 0.9;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const vx = hx + Math.cos(ang) * (hexR - 1);
          const vy = hy + Math.sin(ang) * (hexR - 1);
          if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3D 赤道能量纬线环
    ctx.strokeStyle = `rgba(${colorRgb}, 0.55)`;
    ctx.lineWidth = 1.2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tNow * 0.45);
    ctx.scale(1, 0.36);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 外圈护盾边界
    ctx.strokeStyle = `rgba(${colorRgb}, 0.88)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== 主渲染管线 ==================== */
  render(state, mouseWorld, godView) {
    const ctx = this.ctx;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = this.dpr || 1;
    const now = performance.now();
    const tNow = now * 0.002;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastRenderMs) / 1000));
    this.lastRenderMs = now;

    const player = state.fleets.find((f) => f.id === 0) || state.fleets[0];

    // 处理驶过星门镜头上移后的无缝缩放落位（中心始终锁定玩家旗舰，绝不跳变）
    if (this.arrivalActive) {
      const p = Math.min(1, (now - this.arrivalStartMs) / 1400);
      const ease = 1 - Math.pow(1 - p, 3);
      this.zoom = 0.72 + (this.targetZoom - 0.72) * ease;
      if (player) {
        this.camX = player.x;
        this.camY = player.y;
      }
      if (p >= 1) this.arrivalActive = false;
    } else if (player) {
      const camLerp = 1 - Math.exp(-dt * 9.0);
      this.camX += (player.x - this.camX) * camLerp;
      this.camY += (player.y - this.camY) * camLerp;
      this.targetZoom = this.zoom;
    }

    const PALETTES = {
      player: { hullDark: "#162436", hullMid: "#2b425d", hullLight: "#4c6d92", bridge: "#1e3a5f", trim: "#38bdf8", thruster: "rgba(56,189,248,0.92)" },
      ally:   { hullDark: "#122b26", hullMid: "#1e4b40", hullLight: "#347866", bridge: "#14532d", trim: "#34d399", thruster: "rgba(52,211,153,0.9)" },
      enemy:  { hullDark: "#2a1622", hullMid: "#4a2335", hullLight: "#763850", bridge: "#4c1d2c", trim: "#fb7185", thruster: "rgba(251,113,133,0.9)" },
      phantom:{ hullDark: "rgba(20,40,64,0.65)", hullMid: "rgba(34,85,112,0.7)", hullLight: "rgba(56,189,248,0.65)", bridge: "rgba(14,116,144,0.75)", trim: "#67e8f9", thruster: "rgba(103,232,249,0.8)" }
    };

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. 深邃黑曜石宇宙底色
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 60, W * 0.5, H * 0.5, Math.max(W, H) * 0.88);
    bgGrad.addColorStop(0, state.phase === 1 ? "#1d0914" : "#0b1120");
    bgGrad.addColorStop(0.55, "#05070e");
    bgGrad.addColorStop(1, "#020307");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 检测舰队阵亡触发电影级爆裂冲击波 + 微震屏
    for (const f of state.fleets || []) {
      if (!f.alive && !this.knownDeadIds.has(f.id)) {
        this.knownDeadIds.add(f.id);
        this.shockwaves.push({ x: f.x, y: f.y, r: 8, maxR: 115, life: 0, maxLife: 0.75 });
        this.shakeAmp = Math.min(12, this.shakeAmp + 7.5);
        for (let k = 0; k < 28; k++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 195;
          this.particles.push({
            x: f.x, y: f.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
            r: 1.4 + Math.random() * 2.8, life: 0, maxLife: 0.45 + Math.random() * 0.5,
            col: k % 3 === 0 ? "255,255,255" : (k % 2 === 0 ? "251,146,60" : "56,189,248")
          });
        }
      } else if (f.alive && this.knownDeadIds.has(f.id)) {
        this.knownDeadIds.delete(f.id);
      }
    }
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 18);

    // 1.5 实拍级深空星云底图 + 体积星云深层视差滚动
    const nebW = W * 1.35;
    const nebH = H * 1.35;
    const nebOx = -((this.camX * 0.08) % (nebW * 0.25));
    const nebOy = -((this.camY * 0.08) % (nebH * 0.25));
    if (this.sprites.nebulaBg) {
      ctx.save();
      ctx.globalAlpha = state.phase === 1 ? 0.55 : 0.78;
      ctx.drawImage(this.sprites.nebulaBg, nebOx - 80, nebOy - 60, nebW, nebH);
      ctx.restore();
    }
    ctx.drawImage(this.nebulaCanvas, nebOx - 80, nebOy - 60, nebW, nebH);

    // 4 层纵深视差星辰
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const depthSpd = 0.08 + st.layer * 0.12;
      const px = (st.x - this.camX * depthSpd) % W;
      const py = (st.y - this.camY * depthSpd) % H;
      const sx = px < 0 ? px + W : px;
      const sy = py < 0 ? py + H : py;
      const tw = 0.65 + 0.35 * Math.sin(tNow * 1.4 + st.phase);
      ctx.fillStyle = `rgba(${st.color}, ${(st.a * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 进入 2D 世界坐标系（结合 2.5D 高度视差与爆炸微震屏）
    const shX = this.shakeAmp > 0.1 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    const shY = this.shakeAmp > 0.1 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    ctx.save();
    ctx.translate(W * 0.5 + shX, H * 0.5 + shY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    // 辅助函数：根据物体离视口中心的距离计算 2.5D 立体高度视差向量
    const parallaxOf = (wx, wy, heightFactor) => ({
      px: (wx - this.camX) * heightFactor,
      py: (wy - this.camY) * heightFactor
    });

    // 2. 地图边界与科幻星图坐标网格
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(0, 0, state.mapW, state.mapH);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.055)";
    ctx.lineWidth = 1;
    const gridStep = 160;
    ctx.beginPath();
    for (let x = gridStep; x < state.mapW; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.mapH);
    }
    for (let y = gridStep; y < state.mapH; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(state.mapW, y);
    }
    ctx.stroke();

    // 3. EVE 风格六边形星域疆界、致密微星团与动态呼吸高亮信标格
    this._ensureHexStarMap(state);
    if (this.hexMapCanvas) {
      ctx.drawImage(this.hexMapCanvas, 0, 0, state.mapW, state.mapH);
    }
    for (const bc of this.hexBeacons) {
      const pulse = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(tNow * 1.4 + bc.phase));
      ctx.save();
      ctx.translate(bc.x, bc.y);
      ctx.fillStyle = `rgba(${bc.rgb}, ${(0.28 * pulse).toFixed(3)})`;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.55 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const vx = Math.cos(a) * bc.r, vy = Math.sin(a) * bc.r;
        if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 4. 3D 烘焙星球 + 3D 倾斜星环（后环 -> 3D 球体 -> 前环）+ 2.5D 高度视差
    for (const pl of state.planets || []) {
      const sp = this._getPlanetSprite(pl);
      const { px, py } = parallaxOf(pl.x, pl.y, 0.036);
      const gx = pl.x + px;
      const gy = pl.y + py;

      // 平面底座轨道圈（锚定真实 2D 碰撞边界）
      ctx.strokeStyle = `rgba(${sp.atmo}, 0.22)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.r + 2, 0, Math.PI * 2);
      ctx.stroke();

      // 后半星环
      if (sp.hasRing) {
        this._drawPlanetRingHalf(ctx, gx, gy, pl.r, sp.ringTilt, sp.atmo, false);
      }

      // 3D 光照法线烘焙球体
      ctx.drawImage(sp.canvas, gx - sp.size * 0.5, gy - sp.size * 0.5);

      // 前半星环（遮挡球体正面）
      if (sp.hasRing) {
        this._drawPlanetRingHalf(ctx, gx, gy, pl.r, sp.ringTilt, sp.atmo, true);
      }
    }

    // 5. 3D 悬浮八面体遗迹资源晶体
    for (const res of state.resources || []) {
      const { px, py } = parallaxOf(res.x, res.y, 0.025);
      this._drawResourceCrystal3D(ctx, res, tNow, px, py);
    }

    // 6. 战场区域特效（3D 半球大护盾、冲击波、强力激光、闪烁残影、入侵光束）
    for (const fx of state.effects || []) {
      if (fx.type === 2) { // FX_DOME_SHIELD
        this._drawShieldDome3D(ctx, fx.x, fx.y, fx.r, "56, 189, 248", tNow);
      } else if (fx.type === 1) { // FX_RING_BURST
        const alpha = Math.max(0, fx.t / Math.max(0.01, fx.dur));
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${alpha})`;
        ctx.lineWidth = 6 * alpha + 1.5;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 243, 199, ${alpha * 0.8})`;
        ctx.lineWidth = 2 * alpha;
        ctx.stroke();
        ctx.restore();
      } else if (fx.type === 3) { // FX_HEAVY_LASER
        const alpha = Math.max(0, fx.t / Math.max(0.01, fx.dur));
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(244, 63, 94, ${alpha * 0.38})`;
        ctx.lineWidth = 26 * alpha;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.ex, fx.ey);
        ctx.stroke();
        ctx.strokeStyle = `rgba(251, 113, 133, ${alpha * 0.92})`;
        ctx.lineWidth = 11 * alpha;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 3.5 * alpha;
        ctx.stroke();
        ctx.restore();
      } else if (fx.type === 4) { // FX_BLINK_TRAIL (相位闪烁全息残影)
        const alpha = Math.max(0, fx.t / Math.max(0.01, fx.dur));
        const blinkAng = Math.atan2(fx.ey - fx.y, fx.ex - fx.x);
        ctx.save();
        ctx.strokeStyle = `rgba(103, 232, 249, ${alpha * 0.85})`;
        ctx.lineWidth = 3.2;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.ex, fx.ey);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let gIdx = 0; gIdx < 3; gIdx++) {
          const frac = gIdx * 0.34;
          const gx = fx.x + (fx.ex - fx.x) * frac;
          const gy = fx.y + (fx.ey - fx.y) * frac;
          this.drawShip3D(ctx, gx, gy, blinkAng, 0.95, PALETTES.phantom, alpha * (0.22 + frac * 0.42), {
            noShadow: true,
            spriteKey: "shipPlayer"
          });
        }
        ctx.restore();
      } else if (fx.type === 5) { // FX_INVASION_BEAM
        ctx.strokeStyle = "rgba(192, 132, 252, 0.92)";
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.ex, fx.ey);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 7. 同盟量子连线
    if (player && player.ally >= 0) {
      for (const f of state.fleets) {
        if (f.id !== player.id && f.alive && f.ally === player.ally) {
          ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(player.x, player.y);
          ctx.lineTo(f.x, f.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // 8. 部署单位（3D 军团护卫舰 / 3D 探照信标 / 3D 幻影 / 3D 星球炮台）
    for (const u of state.units || []) {
      const isOwn = (u.owner === 0) || (player && player.ally >= 0 && state.fleets.some((f) => f.id === u.owner && f.ally === player.ally));
      const { px, py } = parallaxOf(u.x, u.y, 0.02);

      if (u.type === 1) { // UNIT_LEGION_DRONE
        this.drawShip3D(ctx, u.x, u.y, u.angle, 0.56, isOwn ? PALETTES.player : PALETTES.enemy, 1.0, { parallaxX: px, parallaxY: py });
      } else if (u.type === 2) { // UNIT_SEARCHLIGHT
        ctx.save();
        ctx.strokeStyle = "rgba(250, 204, 21, 0.34)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(u.x, u.y, u.vr, 0, Math.PI * 2);
        ctx.stroke();

        // 旋转扫描光锥
        const beamA = tNow * 1.1 + u.id;
        const bg = ctx.createRadialGradient(u.x, u.y, 4, u.x, u.y, u.vr);
        bg.addColorStop(0, "rgba(253, 224, 71, 0.28)");
        bg.addColorStop(1, "rgba(253, 224, 71, 0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        ctx.arc(u.x, u.y, u.vr, beamA - 0.32, beamA + 0.32);
        ctx.closePath();
        ctx.fill();

        // 3D 信标塔基座与发光顶珠
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(u.x, u.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(u.x + px * 0.5, u.y + py * 0.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (u.type === 3) { // UNIT_PHANTOM
        this.drawShip3D(ctx, u.x, u.y, u.angle, 0.95, PALETTES.phantom, 0.72, { parallaxX: px, parallaxY: py, noShadow: true });
      } else if (u.type === 4) { // UNIT_PLANET_TURRET
        ctx.save();
        ctx.translate(u.x, u.y);
        ctx.fillStyle = u.stealthed ? "rgba(168, 85, 247, 0.45)" : "#7f1d1d";
        ctx.strokeStyle = u.stealthed ? "#d8b4fe" : "#fca5a5";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const vx = Math.cos(a) * 10, vy = Math.sin(a) * 10;
          if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = u.stealthed ? "#e9d5ff" : "#ef4444";
        ctx.beginPath();
        ctx.arc(px * 0.35, py * 0.35, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (u.firing) {
        if (u.type === 4) { // 隐形炮台突袭高能紫红雷射光束
          ctx.save();
          ctx.lineCap = "round";
          ctx.strokeStyle = "rgba(192, 38, 211, 0.42)";
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(u.x, u.y);
          ctx.lineTo(u.ex, u.ey);
          ctx.stroke();
          ctx.strokeStyle = "rgba(244, 63, 94, 0.95)";
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.strokeStyle = isOwn ? "#38bdf8" : "#f43f5e";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(u.x, u.y);
          ctx.lineTo(u.ex, u.ey);
          ctx.stroke();
        }
      }
    }

    // 9. 3D 舰队群与立体旋转激光渲染
    for (const f of state.fleets || []) {
      if (!f.alive) continue;
      const isPlayer = f.id === 0;
      const isAlly = player && player.ally >= 0 && f.ally === player.ally && !isPlayer;
      const pal = isPlayer ? PALETTES.player : isAlly ? PALETTES.ally : PALETTES.enemy;
      const { px, py } = parallaxOf(f.x, f.y, 0.028);

      // 技能 7 干扰力场环
      if (f.jamming > 0) {
        ctx.strokeStyle = "rgba(168, 85, 247, 0.48)";
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(f.x, f.y, 280, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const spriteKey = isPlayer ? "shipPlayer" : isAlly ? "shipAlly" : "shipEnemy";

      // 实时计算受击闪烁 & 转向倾角（Banking Roll）
      const prevHp = this.prevHpMap.get(f.id);
      if (prevHp !== undefined && f.hp < prevHp - 0.5) {
        this.hitFlashMap.set(f.id, 1.0);
      }
      this.prevHpMap.set(f.id, f.hp);
      const curFlash = Math.max(0, (this.hitFlashMap.get(f.id) || 0) - dt * 5.2);
      this.hitFlashMap.set(f.id, curFlash);

      const prevH = this.prevHeadingMap.get(f.id);
      let dH = prevH !== undefined ? (f.heading - prevH) : 0;
      while (dH > Math.PI) dH -= Math.PI * 2;
      while (dH < -Math.PI) dH += Math.PI * 2;
      this.prevHeadingMap.set(f.id, f.heading);
      const targetBank = Math.max(-1, Math.min(1, (dH / Math.max(0.008, dt)) * 0.35));
      const curBank = (this.bankRollMap.get(f.id) || 0) * 0.82 + targetBank * 0.18;
      this.bankRollMap.set(f.id, curBank);

      // 4 艘 3D 护卫小船编队
      for (let e = 0; e < 4; e++) {
        const oa = f.heading + (e < 2 ? 0.65 : -0.65) + (e % 2 === 0 ? 0.4 : -0.4);
        const od = (e % 2 === 0) ? 32 : 44;
        const ex = f.x - Math.cos(oa) * od;
        const ey = f.y - Math.sin(oa) * od;
        this.drawShip3D(ctx, ex, ey, f.heading, 0.36, pal, 0.9, { parallaxX: px * 0.5, parallaxY: py * 0.5, spriteKey, bankRoll: curBank });
      }

      // 3D 多甲板主旗舰（使用高精 3D 建模贴图 + 转向倾角 + 受击闪烁 + 独立旋转炮塔）
      this.drawShip3D(ctx, f.x, f.y, f.heading, 1.08, pal, 1.0, {
        parallaxX: px,
        parallaxY: py,
        turretAngle: f.laserAngle,
        firing: f.firing,
        spriteKey,
        hitFlash: curFlash,
        bankRoll: curBank
      });

      // 旗舰尾迹离子粒子
      if (Math.random() < 0.45 && this.particles.length < 180) {
        const bx = f.x - Math.cos(f.heading) * 26;
        const by = f.y - Math.sin(f.heading) * 26;
        this.particles.push({
          x: bx + (Math.random() - 0.5) * 6,
          y: by + (Math.random() - 0.5) * 6,
          vx: -Math.cos(f.heading) * (24 + Math.random() * 28),
          vy: -Math.sin(f.heading) * (24 + Math.random() * 28),
          r: 1.2 + Math.random() * 1.4,
          life: 0,
          maxLife: 0.32 + Math.random() * 0.25,
          col: isPlayer ? "125,211,252" : (isAlly ? "110,231,183" : "251,146,60")
        });
      }

      // 技能 2 个人 3D 半球护盾
      if (f.shield > 0) {
        this._drawShieldDome3D(ctx, f.x + px * 0.35, f.y + py * 0.35, 31, "34, 211, 238", tNow);
      }

      // 技能 18 被入侵标识
      if (f.invaded > 0) {
        ctx.strokeStyle = "#e879f9";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#f0abfc";
        ctx.font = "700 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚠ 已入侵控制", f.x, f.y - 46);
      }

      // 玩家探测圈
      if (isPlayer || isAlly) {
        ctx.strokeStyle = isPlayer ? "rgba(56, 189, 248, 0.36)" : "rgba(52, 211, 153, 0.24)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.vision, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 玩家目标瞄准虚线 & 激光指向
      if (isPlayer) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(mouseWorld.x, mouseWorld.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + Math.cos(f.laserAngle) * f.range, f.y + Math.sin(f.laserAngle) * f.range);
        ctx.stroke();
      }

      // 多层体积光旋转激光束 + 炮口/命中耀斑
      if (f.firing) {
        const sx = f.x + px * 0.85;
        const sy = f.y + py * 0.85;
        const lx = f.x + Math.cos(f.laserAngle) * f.laserLen;
        const ly = f.y + Math.sin(f.laserAngle) * f.laserLen;
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = isPlayer ? "rgba(56, 189, 248, 0.25)" : "rgba(251, 113, 133, 0.25)";
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(lx, ly);
        ctx.stroke();

        ctx.strokeStyle = isPlayer ? "rgba(56, 189, 248, 0.82)" : "rgba(251, 113, 133, 0.82)";
        ctx.lineWidth = 6.5;
        ctx.stroke();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 激光末端高亮命中点 + 迸溅火花粒子
        const tipG = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
        tipG.addColorStop(0, "rgba(255,255,255,0.95)");
        tipG.addColorStop(0.5, isPlayer ? "rgba(56,189,248,0.55)" : "rgba(251,113,133,0.55)");
        tipG.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = tipG;
        ctx.beginPath();
        ctx.arc(lx, ly, 14, 0, Math.PI * 2);
        ctx.fill();
        if (Math.random() < 0.55 && this.particles.length < 180) {
          const sa = f.laserAngle + Math.PI + (Math.random() - 0.5) * 1.4;
          const ss = 40 + Math.random() * 90;
          this.particles.push({
            x: lx, y: ly, vx: Math.cos(sa) * ss, vy: Math.sin(sa) * ss,
            r: 1.1 + Math.random() * 1.4, life: 0, maxLife: 0.25 + Math.random() * 0.2,
            col: isPlayer ? "186,230,253" : "253,186,116"
          });
        }
        ctx.restore();
      }

      // 血条与激光充能条（含过载橙红警示）
      const barW = 56;
      const hpRatio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
      ctx.fillStyle = "rgba(8, 14, 26, 0.86)";
      ctx.fillRect(f.x - barW * 0.5, f.y - 38, barW, 5.5);
      ctx.fillStyle = isPlayer ? "#38bdf8" : isAlly ? "#34d399" : "#f43f5e";
      ctx.fillRect(f.x - barW * 0.5, f.y - 38, barW * hpRatio, 5.5);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.25)";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(f.x - barW * 0.5, f.y - 38, barW, 5.5);

      if (f.maxEnergy > 0) {
        const enRatio = Math.max(0, Math.min(1, (f.energy || 0) / f.maxEnergy));
        const flashOv = f.overheated && (Math.sin(now * 0.02) > 0);
        ctx.fillStyle = "rgba(8, 14, 26, 0.82)";
        ctx.fillRect(f.x - barW * 0.5, f.y - 31.2, barW, 3.2);
        ctx.fillStyle = f.overheated ? (flashOv ? "#ef4444" : "#f97316") : "#67e8f9";
        ctx.fillRect(f.x - barW * 0.5, f.y - 31.2, barW * enRatio, 3.2);
      }

      ctx.fillStyle = "#f1f5f9";
      ctx.font = "600 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.name, f.x, f.y - 41);
    }

    // 9.5 实时粒子（尾迹/命中火花/爆裂碎片）与旗舰爆裂冲击波
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) { this.shockwaves.splice(i, 1); continue; }
      const p = sw.life / sw.maxLife;
      const curR = sw.r + (sw.maxR - sw.r) * (1 - Math.pow(1 - p, 2));
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${(1 - p) * 0.9})`;
      ctx.lineWidth = (1 - p) * 7 + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) { this.particles.splice(i, 1); continue; }
      const a = 1 - pt.life / pt.maxLife;
      ctx.fillStyle = `rgba(${pt.col}, ${(a * 0.88).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    ctx.restore(); // 退出世界坐标，准备战争迷雾合成

    // 10. 动态战争迷雾遮罩（非上帝视角时启用）
    if (!godView && player && player.alive) {
      const fctx = this.fogCtx;
      fctx.save();
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.clearRect(0, 0, this.fogCanvas.width, this.fogCanvas.height);
      fctx.scale(dpr, dpr);
      fctx.fillStyle = "rgba(2, 5, 12, 0.68)";
      fctx.fillRect(0, 0, W, H);

      fctx.translate(W * 0.5, H * 0.5);
      fctx.scale(this.zoom, this.zoom);
      fctx.translate(-this.camX, -this.camY);

      fctx.globalCompositeOperation = "destination-out";
      const punchHole = (px, py, radius) => {
        const rg = fctx.createRadialGradient(px, py, radius * 0.5, px, py, radius);
        rg.addColorStop(0, "rgba(0,0,0,1)");
        rg.addColorStop(0.75, "rgba(0,0,0,0.82)");
        rg.addColorStop(1, "rgba(0,0,0,0)");
        fctx.fillStyle = rg;
        fctx.beginPath();
        fctx.arc(px, py, radius, 0, Math.PI * 2);
        fctx.fill();
      };

      punchHole(player.x, player.y, player.vision);
      for (const f of state.fleets || []) {
        if (f.id !== 0 && f.alive && player.ally >= 0 && f.ally === player.ally) {
          punchHole(f.x, f.y, f.vision);
        }
      }
      for (const u of state.units || []) {
        const isOwnOrAlly = (u.owner === 0) || (player.ally >= 0 && state.fleets.some((f) => f.id === u.owner && f.ally === player.ally));
        if (isOwnOrAlly && (u.type === 2 || u.type === 3) && u.vr > 0) {
          punchHole(u.x, u.y, u.vr);
        }
      }
      fctx.restore();
      ctx.drawImage(this.fogCanvas, 0, 0, W, H);
    }

    // 10.5 在迷雾之上绘制星球轮廓与名称（战争迷雾中仍可清楚辨识星球位置，不暴露资源）
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);
    for (const pl of state.planets || []) {
      const { px, py } = parallaxOf(pl.x, pl.y, 0.036);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pl.x + px, pl.y + py, pl.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
      ctx.font = "600 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pl.name, pl.x + px, pl.y + py + pl.r + 16);
    }
    ctx.restore();

    // 11. 技能 12 雷达扫描波纹与模糊回波
    if (player && player.alive && (player.radar > 0 || (state.radarBlips && state.radarBlips.length > 0))) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX, -this.camY);

      // 雷达扩散扫描波纹
      const waveFrac = ((now * 0.00055) % 1);
      const waveRad = 40 + waveFrac * 900;
      ctx.strokeStyle = `rgba(56, 189, 248, ${((1 - waveFrac) * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, waveRad, 0, Math.PI * 2);
      ctx.stroke();

      const pulse = 8 + Math.sin(now * 0.01) * 3;
      for (const b of state.radarBlips || []) {
        ctx.strokeStyle = "rgba(251, 113, 133, 0.9)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - pulse);
        ctx.lineTo(b.x + pulse, b.y);
        ctx.lineTo(b.x, b.y + pulse);
        ctx.lineTo(b.x - pulse, b.y);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = "#fda4af";
        ctx.font = "700 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("?", b.x, b.y + 4);
      }
      ctx.restore();
    }

    ctx.restore();
    this.renderMinimap(state);
  }

  renderMinimap(state) {
    const m = this.miniCtx;
    const mw = this.miniCanvas.width;
    const mh = this.miniCanvas.height;
    m.clearRect(0, 0, mw, mh);

    // 雷达动态扫描扇区
    const sweep = (performance.now() * 0.0014) % (Math.PI * 2);
    const rcx = mw * 0.5, rcy = mh * 0.5;
    const sg = m.createRadialGradient(rcx, rcy, 2, rcx, rcy, Math.max(mw, mh) * 0.6);
    sg.addColorStop(0, "rgba(56, 189, 248, 0.22)");
    sg.addColorStop(1, "rgba(56, 189, 248, 0)");
    m.fillStyle = sg;
    m.beginPath();
    m.moveTo(rcx, rcy);
    m.arc(rcx, rcy, Math.max(mw, mh) * 0.6, sweep - 0.45, sweep);
    m.closePath();
    m.fill();

    const sx = mw / state.mapW;
    const sy = mh / state.mapH;

    for (const pl of state.planets || []) {
      m.fillStyle = "rgba(148, 163, 184, 0.62)";
      m.beginPath();
      m.arc(pl.x * sx, pl.y * sy, 2.6, 0, Math.PI * 2);
      m.fill();
    }

    for (const b of state.radarBlips || []) {
      m.fillStyle = "#fb7185";
      m.fillRect(b.x * sx - 2, b.y * sy - 2, 4, 4);
    }

    for (const f of state.fleets || []) {
      if (!f.alive) continue;
      m.fillStyle = f.id === 0 ? "#38bdf8" : "#f43f5e";
      m.beginPath();
      m.arc(f.x * sx, f.y * sy, f.id === 0 ? 4 : 3, 0, Math.PI * 2);
      m.fill();
    }
  }
}
