(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const put = (node, value) => {
    const text = String(value);
    if (node.textContent !== text) node.textContent = text;
  };
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const round = (value) => Number.isFinite(value) ? Math.round(value) : "—";
  const pct = (value, capacity) => clamp(value / Math.max(1, capacity));
  const setAttr = (node, name, value) => {
    if (node.getAttribute(name) !== String(value)) node.setAttribute(name, value);
  };
  const polar = (radius, angle) => {
    const radians = angle * Math.PI / 180;
    return [92 + Math.sin(radians) * radius, 92 - Math.cos(radians) * radius];
  };
  const arc = (radius, start, end) => {
    const [x, y] = polar(radius, start);
    const [ex, ey] = polar(radius, end);
    return `M${x} ${y} A${radius} ${radius} 0 ${end - start > 180 ? 1 : 0} 1 ${ex} ${ey}`;
  };

  const gauge = $("cockpitGauge");
  const dial = $("gaugeDial");
  const dialParts = [
    '<defs><radialGradient id="dialGlass"><stop stop-color="#10222a" stop-opacity=".72"/><stop offset="1" stop-color="#060b10" stop-opacity=".93"/></radialGradient></defs>',
    '<circle cx="92" cy="92" r="81" fill="url(#dialGlass)" stroke="#a8c6c9" stroke-opacity=".34"/>',
    '<circle cx="92" cy="92" r="69" fill="none" stroke="#abcacf" stroke-opacity=".15" stroke-dasharray="1 4"/>',
    '<circle cx="92" cy="92" r="43.5" fill="none" stroke="#9bc1c6" stroke-opacity=".22"/>',
  ];
  for (let angle = -136; angle <= 136; angle += 4) {
    const major = angle % 20 === 0;
    dialParts.push(`<path class="dial-tick${major ? " major" : ""}" d="M${polar(85, angle).join(" ")} L${polar(major ? 91 : 88, angle).join(" ")}"/>`);
  }
  const tracks = [
    ["hullArc", 76, -132, -5],
    ["energyArc", 76, 5, 132],
    ["speedArc", 56, -119, 119],
  ];
  for (const [id, radius, start, end] of tracks) {
    const geometry = arc(radius, start, end);
    dialParts.push(`<path class="dial-track" d="${geometry}"/>`);
    dialParts.push(`<path id="${id}" class="dial-value" d="${geometry}" pathLength="100" stroke-dasharray="0 100"/>`);
  }
  dialParts.push('<path class="dial-index" d="M92 2l3 4-3 3-3-3zM87 171h10M89 175h6"/>');
  dial.innerHTML = dialParts.join("");
  const needles = tracks.map(([id]) => $(id));
  const gaugeState = $("gaugeState");
  const gaugeSpeed = $("gaugeSpeed");
  const gaugeHull = $("gaugeHull");
  const gaugeEnergy = $("gaugeEnergy");

  const icons = {
    0: '<path d="M7 8h3m12 0h3v3m0 10v3h-3m-12 0H7v-3m0-10V8m9 4 4 4-4 4-4-4z"/>',
    1: '<circle cx="16" cy="16" r="5"/><path d="M16 3v4m0 18v4M3 16h4m18 0h4M8 8l3 3m10 10 3 3m0-16-3 3M11 21l-3 3"/><circle cx="16" cy="16" r="11" stroke-dasharray="11 6"/>',
    2: '<path d="m16 4 10 4v8c0 6-6 10-10 12-4-2-10-6-10-12V8zM16 8v15m-6-12 6-3 6 3v5"/>',
    3: '<path d="m4 20 7-4-7-4m8 12 13-8-13-8v5m4 8-4 3m13-12 4 4-4 4"/><path d="M4 26h9m-9-20h9" opacity=".5"/>',
    4: '<path d="m16 4 5 9-5-2-5 2zm-8 12 4 9-4-2-4 2zm16 0 4 9-4-2-4 2zM16 15v8m-4 5h8"/>',
    5: '<path d="m6 24 10-7 10 7M6 18l10-7 10 7M9 11l7-5 7 5"/>',
    6: '<path d="m16 4 3 8 9 4-9 4-3 8-3-8-9-4 9-4zM16 13v6m-3-3h6"/>',
    7: '<path d="M5 7a14 14 0 0 1 0 18m22-18a14 14 0 0 0 0 18M9 11a8 8 0 0 1 0 10m14-10a8 8 0 0 0 0 10m-8-10 4 4-6 2 4 4"/>',
    8: '<path d="M4 24a12 12 0 1 1 24 0zm6-3a6 6 0 0 1 12 0M16 5v3M5 12l2 2m20-2-2 2"/>',
    9: '<path d="m5 19 10-7 10-6-2 16-8-5-10 6zm5 1-2 6m11-2 6 4m2-19 3-2m-3 7h3"/>',
    10: '<path d="M3 16s5-8 13-8 13 8 13 8-5 8-13 8S3 16 3 16z"/><circle cx="16" cy="16" r="4"/>',
    11: '<path d="m11 5 7 16-7-4-7 4zM20 8l8 16-8-4-3 2m-7 2 5 3v-5" stroke-dasharray="4 2"/>',
    12: '<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="7" stroke-dasharray="3 3"/><path d="M16 16l7-8M16 4v2m-12 10h2m10 10v2"/><circle cx="21" cy="20" r="1"/>',
    13: '<path d="M4 25h24M10 25v-7h12v7M13 18v-4l11-8 3 4-9 8M4 16c1-5 5-9 10-10"/><circle cx="16" cy="21" r="1"/>',
    14: '<path d="m5 25 20-20m-12 8 12-8-8 12M5 19l-1 9 9-1m7-1 6-6M6 12l6-6"/>',
    15: '<path d="M5 27 27 5m-9 0h9v9M5 18v9h9m1-7-3-3m8-2-3-3"/>',
    16: '<path d="m16 4 11 6v12l-11 6-11-6V10zM5 10l11 6 11-6M16 16v12m-5-21 11 6v10"/>',
    17: '<path d="M7 7h18v18H7zm9 4v10m-5-5h10M4 12V4h8m8 24h8v-8"/>',
    18: '<path d="M11 4h10l7 7v10l-7 7H11l-7-7V11zm2 9h6v6h-6zm3-9v9m0 6v9M4 16h9m6 0h9M7 7l6 6m6 6 6 6"/>',
    19: '<path d="M5 10h22v14H5zm22 4h2v6h-2m-12-7-3 5h5l-2 4"/>',
    20: '<path d="M16 26 6 16c-6-7 5-13 10-5 5-8 16-2 10 5zM4 17h7l2-4 3 8 3-4h9"/>',
  };

  const brief = $("skillBrief");
  const known = new Map();
  const queue = [];
  const roles = {1:"范围伤害", 2:"减伤免控", 3:"定向瞬移", 4:"召唤护卫", 7:"减速降攻",
    8:"群体减伤", 9:"定点侦察", 11:"诱敌侦察", 12:"信号探测", 13:"伏击采集",
    14:"自动索敌", 18:"控制敌舰"};
  let lastLesson;
  let hoverId = 0, expires = 0, lastFrame = -1;

  function drawBrief() {
    const skill = known.get(hoverId) || queue[0];
    brief.hidden = !skill;
    if (!skill) return;
    const slot = slots.findIndex(view => view.type === skill.id);
    const channel = slot >= 0 ? "按 " + (slot + 1) : skill.id === 20 ? "即时" : "被动";
    put($("briefSource"), (hoverId ? "" : "获得 · ") + channel);
    put($("briefName"), skill.name);
    put($("briefText"), skill.desc);
  }

  function watchSkill(node, id) {
    function show() { hoverId = id(); drawBrief(); }
    function hide() { hoverId = 0; expires = 0; drawBrief(); }
    node.addEventListener("pointerenter", show);
    node.addEventListener("pointerleave", hide);
    node.addEventListener("focus", show);
    node.addEventListener("blur", hide);
  }

  function receiveSkills(st) {
    if (st.frame < lastFrame || st.lesson !== lastLesson) {
      lastLesson = st.lesson;
      known.clear();
      queue.length = 0;
      expires = hoverId = 0;
    }
    lastFrame = st.frame;
    for (const skill of st.skills || []) {
      const prev = known.get(skill.id)?.count || 0;
      if (skill.count > prev && !queue.some(e => e.id === skill.id)) queue.push(skill);
      known.set(skill.id,skill);
    }
    const now = performance.now();
    if (queue.length && !hoverId) {
      if (expires && now >= expires) {
        queue.shift();
        expires = 0;
      }
      if (queue.length && !expires) expires = now + (queue.length > 1 ? 3000 : 5000);
    }
  }

  const wings = [$("skillBankPort"), $("skillBankStarboard")];
  const slots = Array.from({ length: 8 }, (_, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cockpit-skill";
    button.innerHTML = `
      <span class="slot-frame">
        <span class="slot-key">${index + 1}</span>
        <svg viewBox="0 0 32 32" aria-hidden="true">${icons[0]}</svg>
        <span class="slot-cooldown"></span><span class="slot-charges"></span>
        <span class="slot-capacity"></span>
      </span>
      <span class="slot-name">空槽</span><span class="slot-role"></span>`;
    button.disabled = true;
    button.addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("empire-cast", { detail: index }));
    });
    wings[index < 4 ? 0 : 1].append(button);
    const view = {
      role: button.querySelector(".slot-role"),
      button, icon: button.querySelector("svg"), name: button.querySelector(".slot-name"),
      cooldown: button.querySelector(".slot-cooldown"), charges: button.querySelector(".slot-charges"),
      type: 0,
    };
    watchSkill(button, () => view.type);
    return view;
  });

  function updateSlot(view, slot, index, alive) {
    const owned = !!slot?.owned;
    const type = owned ? slot.type : 0;
    const name = owned ? slot.name : "空槽";
    const cooling = owned && slot.cd > 0;
    const ready = owned && !cooling && slot.chg > 0 && alive;
    view.button.disabled = !ready;
    view.button.classList.toggle("empty", !owned);
    view.button.classList.toggle("ready", ready);
    view.button.classList.toggle("cooling", cooling);
    setAttr(view.button, "aria-label", (index+1) + " · " + name + " " + (known.get(type)?.desc || ""));
    if (type !== view.type) {
      view.icon.innerHTML = icons[type] || icons[0];
      view.type = type;
      put(view.role, roles[type] || "");
    }
    put(view.name, name);
    put(view.cooldown, cooling ? (Math.ceil(slot.cd * 10) / 10).toFixed(1) : "");
    put(view.charges, owned && slot.maxChg > 1 ? `${slot.chg}/${slot.maxChg}` : "");
    const availability = owned ? (cooling ? 1 - pct(slot.cd, slot.maxCd) : pct(slot.chg, slot.maxChg)) : 0;
    view.button.style.setProperty("--capacity", `${Math.round(availability * 100)}%`);
  }

  const telemetry = [
    ["防御", "def"], ["标称移速", "spd"], ["攻倍", "atkMult", 2],
    ["射程", "range"], ["视野", "vision"], ["击毁", "kills"],
  ].map(([name, field, digits = 0]) => {
    const item = document.createElement("div");
    item.className = "stat-item";
    item.append(name, document.createElement("b"));
    $("statsGrid").append(item);
    return { value: item.lastChild, field, digits };
  });
  const passiveLabels = ["移速", "攻击", "视野", "射程", "防御", "舰体", "充能"];
  const passives = $("passivesRow");
  let passiveKey = "";
  const log = $("eventLog");
  let eventKey = "";
  const endOverlay = $("endOverlay");
  const endTitle = $("endTitle");
  const endSubtitle = $("endSubtitle");
  const screenAlert = $("screenAlertFx");
  const sectorLabel = $("sectorLabel");
  const mapCoordinates = $("mapCoordinates");
  const mapContacts = $("mapContacts");
  const clock = $("cockpitClock");
  const aliveLabel = $("aliveLabel");
  const modeBadge = $("modeBadge");
  const debugDrawer = $("debugDrawer");
  const debugToggle = $("btnToggleDebug");
  const debugBody = $("debugBody");
  const syncDebug = () => {
    const open = !debugDrawer.classList.contains("collapsed");
    debugBody.hidden = !open;
    setAttr(debugToggle, "aria-expanded", open);
  };
  new MutationObserver(syncDebug).observe(debugDrawer, { attributes: true, attributeFilter: ["class"] });
  syncDebug();

  function eventInfo({ type, actor, target, skillName }) {
    switch (type) {
      case 1: return ["warn", "战损", `#${actor} 击毁 #${target}`];
      case 2: return ["pick", "拾获", `#${actor} 取得${skillName}`];
      case 3: return ["", "战术", `#${actor} 释放${skillName}`];
      case 4: return ["ally", "结盟", `#${actor} 与 #${target} 建立同盟`];
      case 5: return ["ally", "共享", skillName];
      case 6: return ["warn", "熔断", "临时同盟已解散"];
      case 7: return ["warn", "伏击", `#${target} 遭遇隐形炮台`];
      case 8: return ["warn", "入侵", `#${actor} 劫持 #${target}`];
      default: return null;
    }
  }

  function updateLog(events) {
    const recent = events.slice(-16);
    const key = JSON.stringify(recent);
    if (key === eventKey) return;
    eventKey = key;
    const rows = recent.reverse().map(eventInfo).filter(Boolean);
    log.replaceChildren(...(rows.length ? rows : [["", "", "等待战术通讯"]]).map(([cls, label, message]) => {
      const row = document.createElement("li");
      row.className = cls;
      const category = document.createElement("span");
      category.textContent = label;
      row.append(category, message);
      return row;
    }));
  }

  const map = $("minimapCanvas");
  const ctx = map.getContext("2d");
  const mapBase = document.createElement("canvas");
  mapBase.width = map.width;
  mapBase.height = map.height;
  const base = mapBase.getContext("2d");
  const width = map.width / 2;
  const height = map.height / 2;
  const margin = 10;
  let baseKey = "";

  const path = (context, points) => {
    context.beginPath();
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  };
  const circle = (context, x, y, radius) => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
  };

  let chart;
  function drawMap(st, fleet, observer) {
    if (!(st.mapW > 0 && st.mapH > 0)) return;
    const scale = Math.min((width - margin * 2) / st.mapW, (height - margin * 2) / st.mapH);
    const mapW = st.mapW * scale;
    const mapH = st.mapH * scale;
    const left = (width - mapW) / 2;
    const top = (height - mapH) / 2;
    chart = {left,top,scale,width,height};
    const at = ({ x, y }) => [left + x * scale, top + y * scale];
    const systems = st.systems || [];
    const planets = st.planets || [];
    const key = JSON.stringify([st.mapW, st.mapH, systems, planets]);
    if (key !== baseKey) {
      baseKey = key;
      base.setTransform(2, 0, 0, 2, 0, 0);
      base.clearRect(0, 0, width, height);
      base.lineWidth = .65;
      base.strokeStyle = "#65828b";
      base.setLineDash([7, 2, 1, 2]);
      base.strokeRect(left, top, mapW, mapH);
      base.setLineDash([]);
      base.fillStyle = "#53747d";
      for (let x = 1; x < 12; x += 1) {
        for (let y = 1; y < 9; y += 1) {
          base.fillRect(left + x * mapW / 12, top + y * mapH / 9, .7, .7);
        }
      }
      base.strokeStyle = "#67838c";
      base.globalAlpha = .42;
      systems.forEach((system) => {
        const [x, y] = at(system);
        circle(base, x, y, system.r * scale);
        base.stroke();
        path(base, [[x - 4, y], [x + 4, y]]);
        base.stroke();
        path(base, [[x, y - 4], [x, y + 4]]);
        base.stroke();
      });
      base.globalAlpha = 1;
      for (const planet of planets) {
        const [x, y] = at(planet);
        circle(base, x, y, Math.max(1.2, planet.r * scale));
        base.fillStyle = "#8ca7ac";
        base.fill();
        base.strokeStyle = "#4d6d74";
        circle(base, x, y, Math.max(2.5, planet.r * scale + 1.3));
        base.stroke();
      }
    }

    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(mapBase, 0, 0, width, height);
    if (fleet?.alive) {
      const [x, y] = at(fleet);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, mapW, mapH);
      ctx.clip();
      circle(ctx, x, y, Math.max(1, fleet.vision * scale));
      ctx.fillStyle = "#89e8ec12";
      ctx.strokeStyle = "#83dce071";
      ctx.lineWidth = .65;
      ctx.setLineDash([3, 3]);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = "#dbbd89";
    for (const resource of st.resources || []) {
      ctx.fillRect(...at(resource), 1.6, 1.6);
    }
    ctx.strokeStyle = "#dbbd89";
    ctx.lineWidth = .8;
    for (const blip of st.radarBlips || []) {
      const [x, y] = at(blip);
      path(ctx, [[x, y - 3], [x + 3, y], [x, y + 3], [x - 3, y]]);
      ctx.closePath();
      ctx.stroke();
    }

    let contacts = 0;
    const drawFleet = (contact) => {
      const self = contact.id === 0;
      const ally = !self && fleet?.ally >= 0 && fleet.ally === contact.ally;
      const [x, y] = at(contact);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(contact.heading || 0);
      ctx.fillStyle = self ? "#e2f3ed" : ally ? "#8adad8" : "#ebaa83";
      ctx.strokeStyle = ctx.fillStyle;
      const size = self ? 5 : 3.5;
      path(ctx, [[size, 0], [-size * .65, -size * .72], [-size * .3, 0], [-size * .65, size * .72]]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    for (const contact of st.fleets || []) {
      if (!contact.alive || contact.id === 0) continue;
      contacts += 1;
      drawFleet(contact);
    }
    if (fleet?.alive) drawFleet(fleet);
    if (observer) {
      const [x,y] = at(observer);
      ctx.strokeStyle = "#a9ffff";
      ctx.strokeRect(x-6,y-4,12,8);
      fleet = observer;
    }
    put(mapContacts, `接触 ${String(contacts).padStart(2, "0")}`);
    put(mapCoordinates, fleet ? `X ${round(fleet.x)}   Y ${round(fleet.y)}` : "X —   Y —");
    let sector;
    let closest = Infinity;
    if (fleet) {
      for (const system of systems) {
        const distance = Math.hypot(fleet.x - system.x, fleet.y - system.y);
        if (distance > system.r || distance >= closest) continue;
        closest = distance;
        sector = system;
      }
    }
    put(sectorLabel, sector?.name || (fleet ? "深空航区" : "未定位星区"));
  }

  let previousPosition;
  let speed = 0;
  function update(st, observer) {
    receiveSkills(st);
    const fleet = (st.fleets || []).find(({ id }) => id === 0);
    const seconds = Math.max(0, Math.floor(st.time || 0));
    put(clock, `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`);
    const aliveCount = (st.fleets || []).filter(({ alive }) => alive).length;
    put(aliveLabel, (observer ? "存活 " : "可见存活 ") + aliveCount + (st.lesson ? "/3" : "/6"));
    put(modeBadge, st.demoMode ? "沙盒预览" : "标准内核");
    drawMap(st, fleet, observer);
    updateLog(st.events || []);

    const active = !!fleet?.alive;
    const elapsed = st.time - previousPosition?.time;
    if (!active || !previousPosition || elapsed < 0 || elapsed > .5) {
      speed = 0;
    } else if (elapsed > 0) {
      const measured = Math.hypot(fleet.x - previousPosition.x, fleet.y - previousPosition.y) / elapsed;
      speed = Math.min(fleet.spd, measured) * .55 + speed * .45;
      if (speed < .8) speed = 0;
    }
    previousPosition = fleet ? { x: fleet.x, y: fleet.y, time: st.time } : null;

    const hp = pct(fleet?.hp || 0, fleet?.maxHp || 1);
    const energy = pct(fleet?.energy || 0, fleet?.maxEnergy || 1);
    [hp, energy, pct(speed, fleet?.spd || 1)].forEach((ratio, index) => {
      setAttr(needles[index], "stroke-dasharray", `${(ratio * 100).toFixed(1)} 100`);
    });
    put(gaugeSpeed, fleet ? round(speed) : "—");
    put(gaugeHull, fleet ? `${Math.round(hp * 100)}%` : "—");
    put(gaugeEnergy, fleet ? `${Math.round(energy * 100)}%` : "—");
    if (fleet) {
      setAttr(gauge, "title", `舰体 ${round(fleet.hp)}/${round(fleet.maxHp)} · 充能 ${round(fleet.energy)}/${round(fleet.maxEnergy)}`);
    }
    put(gaugeState, fleet?.overheated ? "过载" : fleet?.shield > 0 ? "护盾激活" : fleet && !active ? "离线" : "推进");
    gauge.classList.toggle("overheated", !!fleet?.overheated);
    const lowHp = active && hp > 0 && hp < .28;
    gauge.classList.toggle("critical", lowHp);
    screenAlert.classList.toggle("alert-lowhp", lowHp);
    telemetry.forEach(({ value, field, digits }) => put(value, fleet?.[field]?.toFixed(digits) ?? "—"));
    const stacks = fleet?.passives || [];
    const stackKey = stacks.join(",");
    if (stackKey !== passiveKey) {
      passiveKey = stackKey;
      const visible = stacks.flatMap((count, index) => {
        if (!(count > 0)) return [];
        const chip = document.createElement("span");
        chip.textContent = `${passiveLabels[index]} +${count}`;
        const id = [5,6,10,15,16,17,19][index];
        watchSkill(chip, () => id);
        chip.tabIndex = 0;
        return [chip];
      });
      passives.replaceChildren(...(visible.length ? visible : ["暂无永久增益"]));
    }
    slots.forEach((view, index) => updateSlot(view, fleet?.slots?.[index], index, active));

    drawBrief();
    if (st.phase === 2 && !st.lesson && fleet?.alive) {
      put(endTitle, st.winner === 0 ? "舰队获胜" : "星渊终局");
      put(endSubtitle, st.winner < 0 ? "所有舰队覆灭" : st.winner === 0 ? "你的舰队控制了暗林星渊" : `舰队 #${st.winner} 获胜`);
      endOverlay.classList.remove("hidden");
    } else {
      endOverlay.classList.add("hidden");
    }
  }

  function chartPoint(x,y) {
    if (!chart) return null;
    const rect = $("minimapCanvas").getBoundingClientRect();
    return {x:((x-rect.left)*chart.width/rect.width-chart.left)/chart.scale,
            y:((y-rect.top)*chart.height/rect.height-chart.top)/chart.scale};
  }
  window.Cockpit = { update, chartPoint };
})();
