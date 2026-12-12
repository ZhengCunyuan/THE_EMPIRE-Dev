import {Training} from './training.js?v=40';
import {tailOverlap} from './battle_effects.js?v=40';
import {SpaceRenderer} from './renderer.js?v=40';
/**
 * 《帝国余烬：暗林法则》WebSocket 客户端与键鼠交互控制器
 */
(function () {
  // Buffer two simulation ticks. Only interpolate positions, never input, fog or combat events.
  const samples = [];
  const delay = 2 / 60;
  let playTime, lastPaint;
  function remember(st) {
    const prev = samples.at(-1);
    if (prev && prev.lesson !== st.lesson) samples.length = 0;
    if (samples.length && st.frame === prev.frame && st.frame !== 0) return;
    if (!samples.length || st.frame < prev.frame || !st.frame || st.time - prev.time > .25) {
      samples.length = 0;
      playTime = st.time - delay;
      lastPaint = performance.now();
    }
    samples.push(st);
    if (samples.length > 12) samples.shift();
  }

  function visualState(st, now) {
    if (!st || samples.length < 2) return st;
    const dt = Math.max(0, now - lastPaint) / 1000;
    lastPaint = now;
    const error = st.time - delay - (playTime + dt);
    // Correct drift slowly instead of replicating WebSocket arrival jitter.
    playTime = Math.min(st.time, playTime + dt *
      (1 + Math.max(-.10, Math.min(.10, error * 5))));
    while (samples.length > 2 && samples[1].time <= playTime) samples.shift();
    const [a,b] = samples;
    const u = Math.max(0, (playTime - a.time) / Math.max(.0001, b.time - a.time));
    const fleets = st.fleets.map(f => {
      const left = a.fleets.find(v => v.id === f.id);
      const right = b.fleets.find(v => v.id === f.id);
      if (!left || !right || !f.alive || Math.hypot(f.x-left.x,f.y-left.y) > 60) return f;
      return {...f, x:left.x+(right.x-left.x)*u, y:left.y+(right.y-left.y)*u};
    });
    return {...st, fleets};
  }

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
  let heardEvents = [];
  let nextHUD = 0;
  let lastMode;
  let prevPlayerShield = 0;
  let killToastTimer = 0;
  let gamePaused = document.body.classList.contains("in-title") || !!(window.TitleScreen && window.TitleScreen.isActive());

  let watching = false, grab = null;
  const training = new Training((lesson) => {
    clearControls();
    renderer.zoom = renderer.currentZoom = 1;
    clearRound();
    sendJson({type:"train", lesson});
  }, () => document.getElementById("btnReturnTitle").click());

  function clearControls() {
    firing = 0;
    pendingCastSlot = pendingAllyId = -1;
    Object.keys(keys).forEach(k => keys[k] = false);
    grab = null;
    canvas.classList.remove("panning");
  }

  function observe(enabled) {
    if (enabled === watching) return;
    watching = enabled;
    clearControls();
    document.body.classList.toggle("watching", enabled);
    document.getElementById("spectator").hidden = !enabled;
    if (godView !== Number(enabled)) toggleGodView();
    if (!enabled) {
      renderer.observer = null;
      renderer.zoom = renderer.currentZoom = 1;
    }
  }

  canvas.addEventListener("pointerdown", e => {
    if (!watching || e.button !== 0 || !renderer.observer) return;
    grab = renderer.screenToWorld(e.clientX,e.clientY);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("panning");
  });
  canvas.addEventListener("pointermove", e => {
    if (!grab || !watching) return;
    const point = renderer.screenToWorld(e.clientX,e.clientY);
    renderer.panTo(renderer.center.x+grab.x-point.x, renderer.center.z+grab.y-point.y);
  });
  canvas.addEventListener("lostpointercapture", () => {
    grab = null;
    canvas.classList.remove("panning");
  });
  minimap.addEventListener("pointerdown", e => {
    const p = window.Cockpit.chartPoint(e.clientX,e.clientY);
    if (watching && p) renderer.panTo(p.x,p.y);
  });

  function bindTitleScreen() {
    if (!window.TitleScreen) return;
    if (window.TitleScreen.onPreLaunch) {
      window.TitleScreen.onPreLaunch((tutorial) => {
        firing = 0;
        // A page reload can reconnect to a previously suspended match.
        if (tutorial) training.open();
        else if (latestState?.frame > 0 || latestState?.lesson) resetGame();
        renderer.startCameraArrival();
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
        training.close();
        sendJson({ type: "input", paused: true, firing: 0, moveX: 0, moveY: 0 });
        if (godView) toggleGodView();
        firing = 0;
        Object.keys(keys).forEach((k) => { keys[k] = false; });
        resetGame();
        document.getElementById('debugDrawer').classList.add('collapsed');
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
    btn.textContent = String(i);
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

  function clearRound() {
    observe(false);
    if (godView) toggleGodView();
    clearControls();
    samples.length = 0;
    nextHUD = 0;
    document.getElementById("endOverlay").classList.add("hidden");
    document.getElementById("protocolBanner").classList.add("hidden");
    lastPhase = 0;
    heardEvents = [];
    prevPlayerShield = 0;
  }

  function resetGame() {
    clearRound();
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
    if (training.active && e.key === "Escape") { training.exit(); return; }
    if (e.target.tagName === "SELECT") return;
    if ((watching || training.active) && e.key === "F1") { e.preventDefault(); return; }
    if (watching) return;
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
    if (gamePaused || watching) return;
    if (e.button === 0) firing = 1;
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) firing = 0;
  });
  canvas.addEventListener("wheel", (e) => {
    renderer.zoom = Math.max(0.44, Math.min(2.25, renderer.zoom - e.deltaY * 0.0008));
  }, { passive: true });

  function connectWS() {
    ws = new WebSocket(`ws://${location.hostname || "127.0.0.1"}:${location.port === "19765" ? 19766 : 8766}`);
    ws.onopen = () => {
      lastMode = undefined;
      if (window.TitleScreen) window.TitleScreen.setServerStatus(true, "SYNCING...");
    };
    ws.onmessage = (ev) => {
      try {
        latestState = JSON.parse(ev.data);
        remember(latestState);
        if (!gamePaused) {
          const pilot = latestState.fleets.find(f => f.id === 0);
          observe(!latestState.lesson && pilot?.alive === 0);
          if (training.active) training.update(latestState, pilot, renderer.zoom);
        }
        training.catalog(latestState.skills || []);
        for (const skill of latestState.skills || []) {
          const button = debugGrid.children[skill.id - 1];
          if (button.title === skill.desc) continue;
          button.textContent = skill.id + "." + skill.name;
          button.title = skill.desc;
        }
        if (window.TitleScreen && lastMode !== !!latestState.demoMode) {
          lastMode = !!latestState.demoMode;
          window.TitleScreen.setServerStatus(true, latestState.demoMode ? "SANDBOX PREVIEW" : "STANDARD 4-MODULE CORE");
        }
        if (!gamePaused) updateHUD(latestState);
        else if (!nextHUD) {
          window.Cockpit.update(latestState);
          nextHUD = performance.now();
        }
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
    phaseEl.textContent = watching && st.phase === 2
      ? (st.fleets.find(f => f.id === st.winner)?.name || "无舰队") + " · 终局胜者"
      : st.phaseName;
    phaseEl.classList.toggle("showdown", st.phase === 1);

    if (!st.lesson && st.phase === 1 && lastPhase === 0) {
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
    const tail = evs.map(e => `${e.type}:${e.actor}:${e.target}:${e.skill}`);
    const start = tailOverlap(heardEvents, tail);
    if (start < evs.length) {
      for (let i = start; i < evs.length; i++) {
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
    heardEvents = tail;

    const p0 = (st.fleets || []).find((f) => f.id === 0);
    if (p0) {
      if (p0.shield > prevPlayerShield + 0.5 && window.GameSFX) {
        window.GameSFX.play("shield");
      }
      prevPlayerShield = p0.shield || 0;
      if (p0.firing && !gamePaused && window.GameSFX) {
        window.GameSFX.play("laser");
      }

    }
    const now = performance.now();
    if (now >= nextHUD || start < evs.length) {
      nextHUD = now + 48;
      window.Cockpit.update(st, watching ? renderer.observer : null);
    }
  }

  window.addEventListener('empire-cast', e => {
    if (!gamePaused && !watching) pendingCastSlot = e.detail;
  });
  window.addEventListener('blur', () => {
    clearControls();
  });

  // 主渲染与输入采样循环
  function tick(frameTime) {
    let mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;

    // Resolve the pointer with the same camera matrix used to draw this frame.
    const aimWorld = renderer.render(visualState(latestState, frameTime), mouseScreen, !!godView)
      || renderer.screenToWorld(mouseScreen.x, mouseScreen.y);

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

    requestAnimationFrame(tick);
  }

  connectWS();
  requestAnimationFrame(tick);
})();
