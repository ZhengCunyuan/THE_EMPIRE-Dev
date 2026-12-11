/**
 * 《帝国余烬：暗林法则》THE EMPIRE — 暗紫深空渐亮 + 纤细锐利 3D 旋转标题模块
 */
(function () {
  const screenEl = document.getElementById("titleScreen");
  const fxCanvas = document.getElementById("titleFxCanvas");
  const bgImageEl = document.getElementById("titleBgImage");
  const darkVeilEl = document.getElementById("titleDarkVeil");
  const coreIgniteEl = document.getElementById("titleCoreIgnition");
  const monolithRow = document.getElementById("empireMonolithRow");
  const orbitRig = document.getElementById("titleOrbitRig");
  const btnStart = document.getElementById("btnStartGame");
  const btnLore = document.getElementById("btnOpenLore");
  const btnReplay = document.getElementById("btnReplayIntro");
  const btnCloseLore = document.getElementById("btnCloseLore");
  const loreBackdrop = document.getElementById("loreModalBackdrop");
  const btnAudioToggle = document.getElementById("btnAudioToggle");
  const statusDot = document.getElementById("titleServerDot");
  const statusText = document.getElementById("titleServerStatus");

  if (!screenEl || !fxCanvas) return;
  if (bgImageEl && bgImageEl.tagName === "VIDEO") {
    bgImageEl.playbackRate = 0.72;
  }

  /* ==================== 1. 构建纤细锐利逐字 3D 暗紫金属雕塑 ==================== */
  const TITLE_TEXT = "THE EMPIRE";
  const DEPTH_COLORS = [
    "#7e8ea3", "#68778c", "#546275", "#434f61", "#343e4f",
    "#27303e", "#1d2430", "#141923", "#0c1018", "#05070d"
  ];

  /* 按每个字母的真实笔画结构精确拆分，并赋予大幅度 3D 多轴旋转角（±180°~±360°），
   * 同时精简每根笔画的 DOM 厚度层数为 2 层 + 封合后完整 4 层，确保全程丝滑 60FPS */
  const LETTER_STROKES = {
    T: [
      { clip: "polygon(30% 12%, 70% 12%, 70% 125%, 30% 125%)", sx: 0, sy: 105, sz: 220, srx: 135, sry: -320, srz: -65, dt: 0.00 },
      { clip: "polygon(-25% -25%, 125% -25%, 125% 24%, -25% 24%)", sx: -48, sy: -105, sz: -210, srx: -240, sry: 240, srz: 85, dt: 0.16 },
    ],
    H: [
      { clip: "polygon(-25% -25%, 38% -25%, 38% 125%, -25% 125%)", sx: -110, sy: -32, sz: 240, srx: 110, sry: -340, srz: -70, dt: 0.00 },
      { clip: "polygon(62% -25%, 125% -25%, 125% 125%, 62% 125%)", sx: 110, sy: 32, sz: -215, srx: -110, sry: 340, srz: 70, dt: 0.12 },
      { clip: "polygon(24% 38%, 76% 38%, 76% 62%, 24% 62%)", sx: 0, sy: 0, sz: 280, srx: 260, sry: -210, srz: 115, dt: 0.24 },
    ],
    E: [
      { clip: "polygon(-25% -25%, 36% -25%, 36% 125%, -25% 125%)", sx: -95, sy: 24, sz: 225, srx: 95, sry: -330, srz: -60, dt: 0.00 },
      { clip: "polygon(26% -25%, 125% -25%, 125% 25%, 26% 25%)", sx: 88, sy: -92, sz: -200, srx: -230, sry: 260, srz: 90, dt: 0.10 },
      { clip: "polygon(26% 37%, 110% 37%, 110% 62%, 26% 62%)", sx: 118, sy: 0, sz: 245, srx: 210, sry: -280, srz: -95, dt: 0.20 },
      { clip: "polygon(26% 74%, 125% 74%, 125% 125%, 26% 125%)", sx: 88, sy: 96, sz: -195, srx: 230, sry: 280, srz: -85, dt: 0.28 },
    ],
    M: [
      { clip: "polygon(-25% -25%, 25% -25%, 25% 125%, -25% 125%)", sx: -120, sy: 30, sz: 215, srx: 95, sry: -350, srz: -65, dt: 0.00 },
      { clip: "polygon(75% -25%, 125% -25%, 125% 125%, 75% 125%)", sx: 120, sy: 30, sz: 215, srx: 95, sry: 350, srz: 65, dt: 0.06 },
      { clip: "polygon(12% -25%, 34% -25%, 54% 96%, 45% 118%, 16% 30%)", sx: -54, sy: -115, sz: -235, srx: -185, sry: -270, srz: -125, dt: 0.16 },
      { clip: "polygon(66% -25%, 88% -25%, 84% 30%, 55% 118%, 46% 96%)", sx: 54, sy: -115, sz: -235, srx: -185, sry: 270, srz: 125, dt: 0.22 },
    ],
    P: [
      { clip: "polygon(-25% -25%, 42% -25%, 42% 125%, -25% 125%)", sx: -92, sy: 54, sz: 225, srx: 120, sry: -330, srz: -65, dt: 0.00 },
      { clip: "polygon(32% -25%, 125% -25%, 125% 63%, 32% 63%)", sx: 108, sy: -78, sz: -220, srx: -195, sry: 310, srz: 110, dt: 0.16 },
    ],
    I: [
      { clip: "polygon(-25% -25%, 125% -25%, 125% 21%, -25% 21%)", sx: 0, sy: -100, sz: -190, srx: -240, sry: 250, srz: 85, dt: 0.12 },
      { clip: "polygon(-25% 16%, 125% 16%, 125% 84%, -25% 84%)", sx: 0, sy: 0, sz: 260, srx: 90, sry: -360, srz: -50, dt: 0.00 },
      { clip: "polygon(-25% 79%, 125% 79%, 125% 125%, -25% 125%)", sx: 0, sy: 100, sz: -190, srx: 240, sry: -250, srz: -85, dt: 0.20 },
    ],
    R: [
      { clip: "polygon(-25% -25%, 38% -25%, 38% 125%, -25% 125%)", sx: -98, sy: 26, sz: 225, srx: 110, sry: -335, srz: -60, dt: 0.00 },
      { clip: "polygon(28% -25%, 125% -25%, 125% 58%, 28% 58%)", sx: 98, sy: -84, sz: -215, srx: -185, sry: 300, srz: 105, dt: 0.12 },
      { clip: "polygon(34% 48%, 74% 48%, 125% 125%, 48% 125%)", sx: 115, sy: 105, sz: 250, srx: 190, sry: -290, srz: -135, dt: 0.24 },
    ],
  };

  function buildMonolithTitle() {
    if (!monolithRow) return;
    monolithRow.innerHTML = "";
    const chars = Array.from(TITLE_TEXT);
    const centerIdx = (chars.length - 1) * 0.5;

    chars.forEach((ch, idx) => {
      if (ch === " ") {
        const sp = document.createElement("span");
        sp.className = "monolith-space";
        sp.setAttribute("aria-hidden", "true");
        monolithRow.appendChild(sp);
        return;
      }

      const distFromCenter = Math.abs(idx - centerIdx);
      const strokes = LETTER_STROKES[ch] || [
        { clip: "none", sx: 0, sy: 0, sz: 200, srx: 120, sry: 300, srz: 0, dt: 0 }
      ];

      const wrap = document.createElement("span");
      wrap.className = "monolith-char";

      const placeholder = document.createElement("span");
      placeholder.className = "char-layer char-placeholder";
      placeholder.textContent = ch;
      wrap.appendChild(placeholder);

      const baseDelay = 0.45 + distFromCenter * 0.1;
      let maxStrokeDelay = baseDelay;

      strokes.forEach((st) => {
        const shard = document.createElement("span");
        shard.className = "char-shard";
        shard.setAttribute("aria-hidden", "true");

        const delay = baseDelay + st.dt;
        if (delay > maxStrokeDelay) maxStrokeDelay = delay;

        shard.style.setProperty("--stroke-clip", st.clip);
        shard.style.setProperty("--shard-delay", `${delay.toFixed(3)}s`);
        shard.style.setProperty("--sx", `${st.sx.toFixed(1)}px`);
        shard.style.setProperty("--sy", `${st.sy.toFixed(1)}px`);
        shard.style.setProperty("--sz", `${st.sz.toFixed(1)}px`);
        shard.style.setProperty("--srx", `${st.srx.toFixed(1)}deg`);
        shard.style.setProperty("--sry", `${st.sry.toFixed(1)}deg`);
        shard.style.setProperty("--srz", `${st.srz.toFixed(1)}deg`);

        // 极简 1 层冷钢背面 + 1 层正面（仅 58 个合成层，彻底消除旋转掉帧）
        const back = document.createElement("span");
        back.className = "char-layer depth";
        back.textContent = ch;
        back.style.setProperty("--dz", "-4px");
        back.style.setProperty("--dy", "2.2px");
        back.style.setProperty("--dc", "#3c4b61");
        shard.appendChild(back);

        const shardFace = document.createElement("span");
        shardFace.className = "char-layer face";
        shardFace.textContent = ch;
        shard.appendChild(shardFace);

        wrap.appendChild(shard);
      });

      // 所有笔画拼合归位后，切换为完整 4 层冷钢 3D 立体字（同时零散笔画自动隐去）
      const seal = document.createElement("span");
      seal.className = "char-solid-seal";
      const sealDelay = maxStrokeDelay + 2.98;
      seal.style.setProperty("--seal-delay", `${sealDelay.toFixed(3)}s`);

      const sealDepths = [
        { dz: "-9px", dy: "5.2px", dc: "#0b1019", shadow: true },
        { dz: "-6px", dy: "3.4px", dc: "#232e3f", shadow: false },
        { dz: "-3px", dy: "1.7px", dc: "#526278", shadow: false },
      ];
      sealDepths.forEach((sd) => {
        const sl = document.createElement("span");
        sl.className = sd.shadow ? "char-layer depth back-shadow" : "char-layer depth";
        sl.setAttribute("aria-hidden", "true");
        sl.textContent = ch;
        sl.style.setProperty("--dz", sd.dz);
        sl.style.setProperty("--dy", sd.dy);
        sl.style.setProperty("--dc", sd.dc);
        seal.appendChild(sl);
      });

      const solidFace = document.createElement("span");
      solidFace.className = "char-layer face";
      solidFace.textContent = ch;
      seal.appendChild(solidFace);

      const sheen = document.createElement("span");
      sheen.className = "char-layer sheen";
      sheen.setAttribute("aria-hidden", "true");
      sheen.textContent = ch;
      sheen.style.setProperty("--sheen-delay", `${(3.75 + idx * 0.08).toFixed(2)}s`);
      seal.appendChild(sheen);

      wrap.appendChild(seal);
      monolithRow.appendChild(wrap);
    });
  }

  function replayIntroAnimation() {
    if (!orbitRig) return;
    const animTargets = [
      bgImageEl,
      darkVeilEl,
      coreIgniteEl,
      orbitRig,
      orbitRig.querySelector(".title-optical-slash"),
      screenEl.querySelector(".title-horizon-flare"),
      screenEl.querySelector(".title-subtitle-cn"),
      screenEl.querySelector(".title-tagline"),
      screenEl.querySelector(".title-cta-group"),
    ].filter(Boolean);

    animTargets.forEach((el) => { el.style.animation = "none"; });
    buildMonolithTitle();
    void orbitRig.offsetWidth; // 强制回流以重新触发全套由暗渐亮 + 3D 旋转关键帧
    animTargets.forEach((el) => { el.style.animation = ""; });
    introStartMs = performance.now();
    playIntroBoom();
  }

  /* ==================== 2. 深沉暗紫星空、微尘与星门呼吸光晕 ==================== */
  const ctx = fxCanvas.getContext("2d");
  let active = true;
  let rafId = 0;
  let soundEnabled = true;
  let audioCtx = null;
  let onStartCallback = null;
  let introStartMs = performance.now();
  let igniteStartMs = 0;
  let isLaunching = false;

  // 对应背景原画中 4 艘前景战舰的引擎喷口归一化位置
  const ENGINE_NOZZLES = [
    { nx: 0.128, ny: 0.795, scale: 0.92, ang: 2.66 }, // 左下立翼护卫舰
    { nx: 0.335, ny: 0.865, scale: 1.02, ang: 2.48 }, // 中左驱逐舰
    { nx: 0.542, ny: 0.768, scale: 0.72, ang: 1.88 }, // 中央远景巡洋舰
    { nx: 0.805, ny: 0.848, scale: 1.38, ang: 0.62 }, // 右下四喷口主力无畏舰
  ];
  const launchSparks = [];

  let targetMx = 0, targetMy = 0;
  let curMx = 0, curMy = 0;

  const stars = [];
  const dust = [];
  const streaks = [];

  function initParticles(w, h) {
    stars.length = 0;
    dust.length = 0;
    const starCount = Math.min(130, Math.floor((w * h) / 11000));
    for (let i = 0; i < starCount; i++) {
      const roll = Math.random();
      stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.3 + 0.35,
        depth: Math.random() * 0.8 + 0.2,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.55 + Math.random() * 1.5,
        tint: roll < 0.22 ? "#e0f2fe" : (roll < 0.34 ? "#ddd6fe" : "#f8fafc"),
      });
    }
    for (let i = 0; i < 24; i++) {
      dust.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 7,
        vy: -3.5 - Math.random() * 8,
        r: 1.1 + Math.random() * 1.9,
        alpha: 0.08 + Math.random() * 0.2,
      });
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    fxCanvas.width = Math.floor(window.innerWidth * dpr);
    fxCanvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initParticles(window.innerWidth, window.innerHeight);
  }

  function spawnStreak(w, h) {
    const cx = w * 0.5;
    const cy = h * 0.52;
    const ang = Math.random() * Math.PI * 2;
    const dist = 36 + Math.random() * 145;
    streaks.push({
      x: cx + Math.cos(ang) * dist,
      y: cy + Math.sin(ang) * dist,
      vx: Math.cos(ang) * (115 + Math.random() * 175),
      vy: Math.sin(ang) * (115 + Math.random() * 175),
      life: 0,
      maxLife: 0.65 + Math.random() * 0.55,
    });
  }

  let lastTs = performance.now();
  function drawFrame(now) {
    if (!active) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const t = now * 0.001;
    const w = window.innerWidth;
    const h = window.innerHeight;

    // 随纯黑帷幔 4.2s 缓升同步点亮星空与光晕
    const illum = Math.min(1, Math.max(0, (now - introStartMs - 200) / 4000));
    const smoothIllum = illum * illum * (3 - 2 * illum);

    // 仅在鼠标视差值明显变化时才写入 CSS 变量，避免每帧触发全局样式重算
    const dx = targetMx - curMx;
    const dy = targetMy - curMy;
    if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
      curMx += dx * Math.min(1, dt * 6);
      curMy += dy * Math.min(1, dt * 6);
      screenEl.style.setProperty("--emp-mx", curMx.toFixed(4));
      screenEl.style.setProperty("--emp-my", curMy.toFixed(4));
    }

    ctx.clearRect(0, 0, w, h);

    // 1. 中心星门冷白呼吸光晕（仅星云外缘带一丝极淡暗紫）
    const cx = w * 0.5 - curMx * 12;
    const cy = h * 0.52 - curMy * 8;
    const pulse = 0.86 + Math.sin(t * 1.35) * 0.14;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.min(w, h) * 0.34);
    glow.addColorStop(0, `rgba(248, 250, 252, ${0.2 * pulse * smoothIllum})`);
    glow.addColorStop(0.24, `rgba(186, 230, 253, ${0.1 * pulse * smoothIllum})`);
    glow.addColorStop(0.55, `rgba(109, 40, 217, ${0.065 * pulse * smoothIllum})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 2. 暗紫银星点
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const px = (s.x - curMx * 24 * s.depth + w) % w;
      const py = (s.y - curMy * 16 * s.depth + h) % h;
      const alpha = (0.22 + 0.78 * (0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.phase))) * smoothIllum;
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 浮游暗紫星尘
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
      if (d.x < -10) d.x = w + 10;
      if (d.x > w + 10) d.x = -10;
      ctx.globalAlpha = d.alpha * smoothIllum;
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 偶发冷白星门跃迁光丝
    if (smoothIllum > 0.5 && Math.random() < dt * 1.4 && streaks.length < 6) {
      spawnStreak(w, h);
    }
    for (let i = streaks.length - 1; i >= 0; i--) {
      const st = streaks[i];
      st.life += dt;
      if (st.life >= st.maxLife) {
        streaks.splice(i, 1);
        continue;
      }
      const p = st.life / st.maxLife;
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.44 * smoothIllum;
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x - st.vx * 0.08, st.y - st.vy * 0.08);
      ctx.stroke();
      st.x += st.vx * dt;
      st.y += st.vy * dt;
    }

    // 5. 点击开始游戏后的飞船引擎点火烈焰 & 镜头上移加速流光
    if (isLaunching && igniteStartMs > 0) {
      const elapsed = (now - igniteStartMs) / 1000;
      const ramp = Math.min(1, elapsed / 0.42);
      const liftShiftY = elapsed > 0.52 ? Math.min(1, (elapsed - 0.52) / 0.95) * h * 0.34 : 0;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < ENGINE_NOZZLES.length; i++) {
        const nz = ENGINE_NOZZLES[i];
        const ex = nz.nx * w;
        const ey = nz.ny * h + liftShiftY;
        const flicker = 0.86 + Math.sin(now * 0.045 + i * 2.1) * 0.14;
        const power = ramp * flicker * nz.scale;

        // 引擎喷口白热核心耀斑
        const coreR = 56 * power;
        const cg = ctx.createRadialGradient(ex, ey, 2, ex, ey, Math.max(4, coreR));
        cg.addColorStop(0, `rgba(255, 255, 255, ${0.95 * ramp})`);
        cg.addColorStop(0.28, `rgba(125, 211, 252, ${0.78 * ramp})`);
        cg.addColorStop(0.62, `rgba(251, 146, 60, ${0.35 * ramp})`);
        cg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(4, coreR), 0, Math.PI * 2);
        ctx.fill();

        // 引擎尾焰喷射锥
        const plumeLen = (110 + elapsed * 180) * power;
        const px2 = ex + Math.cos(nz.ang) * plumeLen;
        const py2 = ey + Math.sin(nz.ang) * plumeLen;
        const pg = ctx.createLinearGradient(ex, ey, px2, py2);
        pg.addColorStop(0, `rgba(224, 242, 254, ${0.92 * ramp})`);
        pg.addColorStop(0.35, `rgba(56, 189, 248, ${0.58 * ramp})`);
        pg.addColorStop(0.7, `rgba(245, 158, 11, ${0.28 * ramp})`);
        pg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.strokeStyle = pg;
        ctx.lineWidth = 22 * power;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(px2, py2);
        ctx.stroke();

        // 喷口高速火花
        if (Math.random() < 0.7 && launchSparks.length < 90) {
          const spAng = nz.ang + (Math.random() - 0.5) * 0.45;
          const spSpd = 260 + Math.random() * 420;
          launchSparks.push({
            x: ex, y: ey,
            vx: Math.cos(spAng) * spSpd,
            vy: Math.sin(spAng) * spSpd,
            life: 0, maxLife: 0.35 + Math.random() * 0.3
          });
        }
      }

      for (let i = launchSparks.length - 1; i >= 0; i--) {
        const sp = launchSparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) { launchSparks.splice(i, 1); continue; }
        const a = 1 - sp.life / sp.maxLife;
        ctx.strokeStyle = `rgba(186, 230, 253, ${a * 0.85})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 0.03, sp.y - sp.vy * 0.03);
        ctx.stroke();
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }

      // 镜头上移加速时的垂直跃迁星轨
      if (elapsed > 0.45) {
        const streakAlpha = Math.min(0.65, (elapsed - 0.45) * 1.1);
        ctx.strokeStyle = `rgba(186, 230, 253, ${streakAlpha})`;
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 22; k++) {
          const sx = ((k * 173 + elapsed * 40) % w);
          const sy = ((k * 97 + elapsed * 920) % h);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 52 + elapsed * 60);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(drawFrame);
  }

  /* ==================== 3. Web Audio 科幻低频与交互音效 ==================== */
  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playHoverTick() {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.045);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  function playIntroBoom() {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(86, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 2.2);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 2.45);
  }

  const deploySfx = new Audio("assets/sfx/engine_ignite.mp3");
  deploySfx.preload = "auto";
  deploySfx.volume = 0.72;

  function playDeploySound() {
    if (!soundEnabled) return;
    try {
      deploySfx.currentTime = 0;
      const p = deploySfx.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    [98, 196].forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = idx === 0 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(freq * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.025, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    });
  }

  function launchGame() {
    if (!active || isLaunching) return;
    isLaunching = true;
    igniteStartMs = performance.now();
    launchSparks.length = 0;
    playDeploySound();

    // 阶段 1 (0 ~ 0.55s): 隐藏文字与按钮，聚焦前景战舰点燃发动机
    screenEl.classList.add("igniting");

    // 阶段 2 (0.52s ~ 1.50s): 镜头上移，同时唤醒伪 3D 战场渲染并切入俯瞰视角
    setTimeout(() => {
      screenEl.classList.add("lifting");
      document.body.classList.remove("in-title");
      if (typeof onStartCallback === "function") {
        onStartCallback();
      }
    }, 520);

    setTimeout(() => {
      active = false;
      isLaunching = false;
      igniteStartMs = 0;
      screenEl.classList.add("hidden");
      screenEl.classList.remove("igniting", "lifting");
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }, 1520);
  }

  function openTitle() {
    active = true;
    isLaunching = false;
    igniteStartMs = 0;
    document.body.classList.add("in-title");
    screenEl.classList.remove("hidden", "igniting", "lifting");
    replayIntroAnimation();
    lastTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(drawFrame);
  }

  window.addEventListener("mousemove", (e) => {
    if (!active) return;
    targetMx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    targetMy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  });

  window.addEventListener("resize", () => {
    if (active) resize();
  });

  window.addEventListener("keydown", (e) => {
    if (!active) return;
    if (e.key === "Enter" && loreBackdrop.classList.contains("hidden")) {
      launchGame();
    } else if (e.key === "Escape" && !loreBackdrop.classList.contains("hidden")) {
      loreBackdrop.classList.add("hidden");
    }
  });

  if (btnStart) {
    btnStart.addEventListener("mouseenter", playHoverTick);
    btnStart.addEventListener("click", launchGame);
  }
  if (btnLore && loreBackdrop) {
    btnLore.addEventListener("mouseenter", playHoverTick);
    btnLore.addEventListener("click", () => loreBackdrop.classList.remove("hidden"));
  }
  if (btnReplay) {
    btnReplay.addEventListener("mouseenter", playHoverTick);
    btnReplay.addEventListener("click", replayIntroAnimation);
  }
  if (btnCloseLore && loreBackdrop) {
    btnCloseLore.addEventListener("click", () => loreBackdrop.classList.add("hidden"));
    loreBackdrop.addEventListener("click", (e) => {
      if (e.target === loreBackdrop) loreBackdrop.classList.add("hidden");
    });
  }
  if (btnAudioToggle) {
    btnAudioToggle.addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      if (window.GameSFX) window.GameSFX.setMuted(!soundEnabled);
      btnAudioToggle.textContent = soundEnabled ? "音效：开启" : "音效：静音";
      if (soundEnabled) playHoverTick();
    });
  }

  document.body.classList.add("in-title");
  introStartMs = performance.now();
  buildMonolithTitle();
  resize();
  rafId = requestAnimationFrame(drawFrame);

  window.TitleScreen = {
    isActive: () => active,
    isLaunching: () => isLaunching,
    open: openTitle,
    replay: replayIntroAnimation,
    onStart: (fn) => { onStartCallback = fn; },
    setServerStatus: (connected, modeText) => {
      if (statusDot) statusDot.classList.toggle("offline", !connected);
      if (statusText) {
        statusText.textContent = connected
          ? `CORE LINK ONLINE // ${modeText || "STANDARD MODE"}`
          : "AWAITING CORE LINK (WS:8766)...";
      }
    },
  };
})();
