/**
 * 《帝国余烬：暗林法则》WebSocket 客户端与键鼠交互控制器
 */
(function () {
  const SKILL_NAMES = [
    "",
    "1.范围攻击", "2.持续护盾", "3.快速移动", "4.军团",
    "5.移速提升+", "6.攻击提升+", "7.干扰", "8.大范围护盾",
    "9.探照灯", "10.视野扩大+", "11.幻影", "12.雷达",
    "13.星球炮台", "14.强力激光", "15.射程提高+", "16.防御提高+",
    "17.血量提高+", "18.入侵", "19.充能上限+", "20.血量恢复"
  ];

  const canvas = document.getElementById("gameCanvas");
  const minimap = document.getElementById("minimapCanvas");
  const renderer = new SpaceRenderer(canvas, minimap);
  renderer.resize();
  window.addEventListener("resize", () => renderer.resize());

  let ws = null;
  let latestState = null;
  let godView = 0;

  const keys = {};
  let mouseScreen = { x: window.innerWidth * 0.5 + 120, y: window.innerHeight * 0.5 };
  let firing = 0;
  let pendingCastSlot = -1;
  let pendingAllyId = -1;
  let lastPhase = 0;
  let lastEventTotal = 0;
  let prevPlayerShield = 0;
  let killToastTimer = 0;
  let gamePaused = document.body.classList.contains("in-title") || !!(window.TitleScreen && window.TitleScreen.isActive());

  function bindTitleScreen() {
    if (!window.TitleScreen) return;
    if (window.TitleScreen.onPreLaunch) {
      window.TitleScreen.onPreLaunch(() => {
        firing = 0;
        if (renderer.startCameraArrival) renderer.startCameraArrival();
        resetGame();
      });
    }
    window.TitleScreen.onStart(() => {
      gamePaused = false;
      firing = 0;
    });
    const btnReturnTitle = document.getElementById("btnReturnTitle");
    if (btnReturnTitle) {
      btnReturnTitle.onclick = () => {
        gamePaused = true;
        firing = 0;
        Object.keys(keys).forEach((k) => { keys[k] = false; });
        window.TitleScreen.open();
      };
    }
  }
  bindTitleScreen();
  window.addEventListener("title-screen-ready", bindTitleScreen);

  function triggerScreenAlert(cls, durationMs) {
    const el = document.getElementById("screenAlertFx");
    if (!el) return;
    el.classList.remove("alert-kill", "alert-protocol");
    void el.offsetWidth;
    el.classList.add(cls);
    if (durationMs > 0) {
      setTimeout(() => el.classList.remove(cls), durationMs);
    }
  }

  function showKillToast(msg) {
    const el = document.getElementById("killToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(killToastTimer);
    killToastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  // (TitleScreen 回调已在 bindTitleScreen 中绑定)

  // 初始化调试面板 1~20 技能与资源按钮
  const debugGrid = document.getElementById("debugSkillGrid");
  for (let i = 1; i <= 20; i++) {
    const btn = document.createElement("button");
    btn.className = "debug-skill-btn";
    btn.textContent = SKILL_NAMES[i];
    btn.onclick = () => {
      sendJson({ type: "grantSkill", fleetId: 0, skillType: i });
    };
    debugGrid.appendChild(btn);
  }

  document.getElementById("btnToggleDebug").onclick = () => {
    const drawer = document.getElementById("debugDrawer");
    drawer.classList.toggle("collapsed");
  };

  document.getElementById("btnDebugAlly").onclick = () => {
    sendJson({ type: "debugAlly", fleetA: 0, fleetB: 1 });
  };

  document.getElementById("btnGodView").onclick = () => toggleGodView();
  document.getElementById("btnReset").onclick = () => resetGame();
  document.getElementById("btnPlayAgain").onclick = () => resetGame();

  function toggleGodView() {
    godView = godView ? 0 : 1;
    const btn = document.getElementById("btnGodView");
    btn.classList.toggle("active", godView === 1);
    btn.textContent = godView ? "上帝全图 (F1)" : "迷雾视野 (F1)";
  }

  function resetGame() {
    document.getElementById("endOverlay").classList.add("hidden");
    document.getElementById("protocolBanner").classList.add("hidden");
    lastPhase = 0;
    sendJson({ type: "reset", seed: Date.now() & 0x7fffffff });
  }

  function sendJson(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  }

  // 键盘事件
  window.addEventListener("keydown", (e) => {
    if (gamePaused) return;
    const k = e.key.toLowerCase();
    keys[k] = true;

    if (e.key >= "1" && e.key <= "8") {
      pendingCastSlot = parseInt(e.key, 10) - 1;
    } else if (e.key === "F1") {
      e.preventDefault();
      toggleGodView();
    } else if (k === "g" && latestState) {
      // 向最近可见非同盟舰队发起结盟
      const p0 = latestState.fleets.find((f) => f.id === 0);
      if (p0) {
        let bestId = -1;
        let bestD2 = 1e18;
        for (const f of latestState.fleets) {
          if (f.id === 0 || !f.alive) continue;
          if (p0.ally >= 0 && f.ally === p0.ally) continue;
          const d2 = (f.x - p0.x) ** 2 + (f.y - p0.y) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestId = f.id;
          }
        }
        if (bestId >= 0) pendingAllyId = bestId;
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  // 鼠标移动、点击开火、滚轮缩放
  canvas.addEventListener("mousemove", (e) => {
    mouseScreen.x = e.clientX;
    mouseScreen.y = e.clientY;
  });
  canvas.addEventListener("mousedown", (e) => {
    if (gamePaused) return;
    if (e.button === 0) firing = 1;
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) firing = 0;
  });
  canvas.addEventListener("wheel", (e) => {
    renderer.zoom = Math.max(0.4, Math.min(1.6, renderer.zoom - e.deltaY * 0.0008));
  }, { passive: true });

  function connectWS() {
    ws = new WebSocket(`ws://${location.hostname || "127.0.0.1"}:8766`);
    ws.onopen = () => {
      if (window.TitleScreen) window.TitleScreen.setServerStatus(true, "SYNCING...");
    };
    ws.onmessage = (ev) => {
      try {
        latestState = JSON.parse(ev.data);
        if (window.TitleScreen) {
          window.TitleScreen.setServerStatus(true, latestState.demoMode ? "SANDBOX PREVIEW" : "STANDARD 4-MODULE CORE");
        }
        updateHUD(latestState);
      } catch (err) {
        console.error(err);
      }
    };
    ws.onclose = () => {
      if (window.TitleScreen) window.TitleScreen.setServerStatus(false);
      setTimeout(connectWS, 1000);
    };
  }

  function updateHUD(st) {
    const phaseEl = document.getElementById("phaseLabel");
    phaseEl.textContent = st.phaseName;
    phaseEl.classList.toggle("showdown", st.phase === 1);

    if (st.phase === 1 && lastPhase === 0) {
      const banner = document.getElementById("protocolBanner");
      banner.textContent = "⚠️ 《零号皇权协定》触发：临时同盟已自动熔断，决死内战开启！";
      banner.classList.remove("hidden");
      triggerScreenAlert("alert-protocol", 3600);
      if (window.GameSFX) window.GameSFX.play("alert");
      setTimeout(() => banner.classList.add("hidden"), 5000);
    }
    lastPhase = st.phase;

    // 根据新事件触发实机音效与全屏击杀警示
    const evs = st.events || [];
    if (evs.length > lastEventTotal) {
      for (let i = lastEventTotal; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.type === 1) {
          if (window.GameSFX) window.GameSFX.play("explosion");
          if (ev.actor === 0) {
            triggerScreenAlert("alert-kill", 950);
            showKillToast(`⚡ 击毁敌舰 #${ev.target} // 技能已吞噬继承`);
          }
        } else if (ev.type === 3 && (ev.skill === 2 || ev.skill === 8) && ev.actor === 0) {
          if (window.GameSFX) window.GameSFX.play("shield");
        }
      }
    }
    lastEventTotal = evs.length;

    const alive = (st.fleets || []).filter((f) => f.alive).length;
    document.getElementById("aliveLabel").textContent = `可见存活: ${alive}/6`;

    const modeEl = document.getElementById("modeBadge");
    modeEl.textContent = st.demoMode ? "沙盒预览模式 (demo)" : "标准组员联调模式";
    modeEl.classList.toggle("demo", !!st.demoMode);

    const p0 = (st.fleets || []).find((f) => f.id === 0);
    if (p0) {
      const energyVal = Math.ceil(p0.energy != null ? p0.energy : 100);
      const energyMax = Math.ceil(p0.maxEnergy != null ? p0.maxEnergy : 100);
      const energyLabel = p0.overheated
        ? `<b style="color:#f97316;">${energyVal}/${energyMax} 过载</b>`
        : `<b style="color:#38bdf8;">${energyVal}/${energyMax}</b>`;
      document.getElementById("statsGrid").innerHTML = `
        <div class="stat-item">血量<b>${Math.ceil(p0.hp)}/${Math.ceil(p0.maxHp)}</b></div>
        <div class="stat-item">充能${energyLabel}</div>
        <div class="stat-item">防御<b>${p0.def.toFixed(0)}</b></div>
        <div class="stat-item">移速<b>${p0.spd.toFixed(0)}</b></div>
        <div class="stat-item">攻倍<b>${p0.atkMult.toFixed(2)}x</b></div>
        <div class="stat-item">射程<b>${p0.range.toFixed(0)}</b></div>
        <div class="stat-item">视野<b>${p0.vision.toFixed(0)}</b></div>
      `;

      const pLabels = ["移速+", "攻击+", "视野+", "射程+", "防御+", "血量+", "充能+"];
      const passivesHtml = (p0.passives || [])
        .map((cnt, idx) => (cnt > 0 ? `<span class="passive-chip">${pLabels[idx]} x${cnt}</span>` : ""))
        .join("");
      document.getElementById("passivesRow").innerHTML = passivesHtml || '<span style="font-size:10px;color:#64748b;">暂无永久被动增益</span>';

      // 低血量警示 & 护盾/激光音效触发
      const alertEl = document.getElementById("screenAlertFx");
      if (alertEl) {
        alertEl.classList.toggle("alert-lowhp", p0.alive && p0.hp > 0 && p0.hp / Math.max(1, p0.maxHp) < 0.28);
      }
      if (p0.shield > prevPlayerShield + 0.5 && window.GameSFX) {
        window.GameSFX.play("shield");
      }
      prevPlayerShield = p0.shield || 0;
      if (p0.firing && !gamePaused && window.GameSFX) {
        window.GameSFX.play("laser");
      }

      // 更新 8 个主动技能槽（含冷却扇形动画 --cd-pct）
      const bar = document.getElementById("skillBar");
      bar.innerHTML = "";
      (p0.slots || []).forEach((sl, idx) => {
        const div = document.createElement("div");
        const isReady = sl.owned && sl.cd <= 0.01 && sl.chg > 0;
        const maxCd = Math.max(0.5, sl.maxCd || 8.0);
        const cdPct = sl.owned && sl.cd > 0.05 ? Math.min(100, Math.round((sl.cd / maxCd) * 100)) : 0;
        div.className = `skill-slot ${sl.owned ? (isReady ? "ready" : "") : "empty"}`;
        div.innerHTML = `
          <span class="skill-key">${idx + 1}</span>
          ${sl.owned && sl.maxChg > 1 ? `<span class="skill-chg">${sl.chg}/${sl.maxChg}</span>` : ""}
          <span class="skill-name">${sl.owned ? sl.name : "空槽"}</span>
          ${sl.owned && sl.cd > 0.05 ? `<div class="skill-cd-overlay" style="--cd-pct:${cdPct}">${sl.cd.toFixed(1)}</div>` : ""}
        `;
        if (sl.owned) {
          div.onclick = () => { pendingCastSlot = idx; };
        }
        bar.appendChild(div);
      });
    }

    // 更新事件日志
    const logEl = document.getElementById("eventLog");
    logEl.innerHTML = (st.events || []).slice().reverse().map((ev) => {
      if (ev.type === 1) return `<li class="warn">[战损] 舰队#${ev.actor} 击毁了 舰队#${ev.target}</li>`;
      if (ev.type === 2) return `<li class="pick">[遗迹] 舰队#${ev.actor} 获得了「${ev.skillName}」</li>`;
      if (ev.type === 3) return `<li>[战术] 舰队#${ev.actor} 释放了「${ev.skillName}」</li>`;
      if (ev.type === 4) return `<li class="ally">[结盟] 舰队#${ev.actor} 与 舰队#${ev.target} 缔结临时同盟</li>`;
      if (ev.type === 5) return `<li class="ally">[共享] 同盟分享了技能「${ev.skillName}」</li>`;
      if (ev.type === 6) return `<li class="warn">[熔断] 仅剩单一战队，同盟自动解散！</li>`;
      if (ev.type === 7) return `<li class="warn">[伏击] 星球隐形炮台袭击了 舰队#${ev.target}！</li>`;
      if (ev.type === 8) return `<li class="warn">[入侵] 舰队#${ev.actor} 成功神经劫持 舰队#${ev.target}！</li>`;
      return "";
    }).join("");

    if (st.phase === 2) {
      document.getElementById("endOverlay").classList.remove("hidden");
      const winText = st.winner === 0 ? "恭喜！你的舰队统治了这片暗林星渊！" : `胜者：舰队 #${st.winner}`;
      document.getElementById("endSubtitle").textContent = st.winner >= 0 ? winText : "所有舰队同归于尽，星渊重归死寂。";
    }
  }

  // 主渲染与输入采样循环
  function tick() {
    let mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;

    const aimWorld = renderer.screenToWorld(mouseScreen.x, mouseScreen.y);

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "input",
        moveX: gamePaused ? 0 : mx,
        moveY: gamePaused ? 0 : my,
        aimX: aimWorld.x,
        aimY: aimWorld.y,
        firing: gamePaused ? 0 : firing,
        castSlot: gamePaused ? -1 : pendingCastSlot,
        skillX: aimWorld.x,
        skillY: aimWorld.y,
        skillTargetId: -1,
        allyTargetId: gamePaused ? -1 : pendingAllyId,
        godView: godView,
        paused: gamePaused
      }));
      pendingCastSlot = -1;
      pendingAllyId = -1;
    }

    const titleBlocking = window.TitleScreen && window.TitleScreen.isActive() && !window.TitleScreen.isLaunching();
    if (latestState && !titleBlocking) {
      renderer.render(latestState, aimWorld, godView);
    }
    requestAnimationFrame(tick);
  }

  connectWS();
  requestAnimationFrame(tick);
})();
