import * as THREE from 'three';

const TAU = Math.PI * 2;
const SILVER = '#bdcdd2';
const CONTACT = '#e1a39b';
const FRIEND = '#91c5cd';
const ACTIVE = '#90bace';
const PASSIVE = '#cfad78';
const MONO = '10px "Cascadia Mono", Consolas, monospace';
const TEXT = '11px "Microsoft YaHei UI", system-ui, sans-serif';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const intersects = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Tactical {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.matrix = new THREE.Matrix4();
    this.fog = canvas.ownerDocument.createElement('canvas');
    this.fogContext = this.fog.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.scale = 1;
    this.hud = Array.from(canvas.ownerDocument.querySelectorAll(
      '.cockpit-command, #training, .cockpit-map, .cockpit-deck, #skillBrief, .cockpit-report'
    ));
  }

  resize(width, height, pixelRatio = 1) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.scale = Math.max(1, pixelRatio);
    this.canvas.width = Math.round(this.width * this.scale);
    this.canvas.height = Math.round(this.height * this.scale);
    // The fog mask is soft and only needs one sample per two CSS pixels.
    this.fog.width = Math.ceil(this.width/2);
    this.fog.height = Math.ceil(this.height/2);
    this.fogContext.setTransform(.5,0,0,.5,0,0);
  }

  clip(x, y, elevation = 0) {
    const m = this.matrix.elements;
    return {
      x: m[0] * x + m[4] * elevation + m[8] * y + m[12],
      y: m[1] * x + m[5] * elevation + m[9] * y + m[13],
      w: m[3] * x + m[7] * elevation + m[11] * y + m[15],
    };
  }

  screen({ x, y, w }) {
    return { x: (1 + x / w) * this.width / 2, y: (1 - y / w) * this.height / 2 };
  }

  project(x, y, elevation = 0) {
    const p = this.clip(x, y, elevation);
    return p.w >= this.near ? this.screen(p) : null;
  }

  nearPoint(a, b) {
    const t = (this.near - a.w) / (b.w - a.w);
    return this.screen({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), w: this.near });
  }

  linePath(ctx, a, b) {
    if (a.w < this.near && b.w < this.near) return;
    const from = a.w < this.near ? this.nearPoint(a, b) : this.screen(a);
    const to = b.w < this.near ? this.nearPoint(a, b) : this.screen(b);
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
  }

  circle(x, y, radius, count = 96) {
    return Array.from({ length: count }, (_, i) => {
      const angle = i * TAU / count;
      return this.clip(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    });
  }

  polygon(ctx, points) {
    let previous = points.at(-1);
    let started = false;
    const append = (p) => {
      if (started) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
      started = true;
    };
    for (const p of points) {
      if ((p.w < this.near) !== (previous.w < this.near)) append(this.nearPoint(previous, p));
      if (p.w >= this.near) append(this.screen(p));
      previous = p;
    }
    if (started) ctx.closePath();
  }

  visible({ x, y }, margin = 0) {
    return x >= margin && x <= this.width - margin && y >= margin && y <= this.height - margin;
  }

  label(x, y, name, color, alpha, font = TEXT, align = 'left') {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#081016';
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.strokeText(name, x, y);
    ctx.fillStyle = color;
    ctx.fillText(name, x, y);
    ctx.restore();
  }

  fogMask(viewers) {
    const ctx = this.fogContext;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = 'rgba(4, 9, 15, .33)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'destination-out';
    for (const v of viewers) {
      if (!(v.r > 0)) continue;
      for (const [scale, alpha] of [[1, .24], [.985, .34], [.966, .52], [.942, 1]]) {
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.beginPath();
        this.polygon(ctx, this.circle(v.x, v.y, v.r * scale, 72));
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    this.ctx.drawImage(this.fog, 0, 0, this.width, this.height);
  }

  mapBoundary(w, h) {
    if (!(w > 0 && h > 0)) return;
    const ctx = this.ctx;
    const edges = [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]];
    ctx.strokeStyle = 'rgba(188, 161, 117, .33)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of edges) this.linePath(ctx, this.clip(x1, y1), this.clip(x2, y2));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of edges) {
      const length = Math.hypot(x2 - x1, y2 - y1);
      const dx = (x2 - x1) / length;
      const dy = (y2 - y1) / length;
      for (let distance = 0; distance <= length; distance += 100) {
        const x = x1 + dx * distance;
        const y = y1 + dy * distance;
        const mark = distance % 500 === 0 ? 15 : 6;
        this.linePath(ctx, this.clip(x, y), this.clip(x - dy * mark, y + dx * mark));
      }
    }
    ctx.stroke();
  }

  range(player, radius, kind, caption) {
    if (!(radius > 0)) return;
    const ctx = this.ctx;
    const { x, y } = player;
    const points = this.circle(x, y, radius);
    ctx.lineWidth = kind === 'attack' ? 1 : .75;
    ctx.strokeStyle = kind === 'attack' ? '#bbcdd65b' : kind === 'sensor' ? '#acbcc94a' : '#bccad027';
    ctx.setLineDash(kind === 'sensor' ? [3, 6] : []);
    ctx.beginPath();
    this.polygon(ctx, points);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const angle = i * TAU / 48;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const inner = radius - (i % 6 === 0 ? 8 : 3);
      this.linePath(ctx, points[2 * i], this.clip(x + dx * inner, y + dy * inner));
    }
    ctx.stroke();
    if (!caption || this.width < 600 || this.height < 410) return;
    for (const angle of [-.65, -2.3, .45]) {
      const p = this.project(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      const labelBox = p && { x: p.x + 7, y: p.y - 13, w: 80, h: 15 };
      if (!labelBox || !this.free(labelBox)) continue;
      this.label(p.x + 8, p.y - 6, caption, SILVER, .54, MONO);
      this.occupied.push(labelBox);
      break;
    }
  }

  actualAim(player) {
    if (!Number.isFinite(player.laserAngle) || !(player.range > 30)) return;
    const ctx = this.ctx;
    const cos = Math.cos(player.laserAngle);
    const sin = Math.sin(player.laserAngle);
    const point = (r) => this.clip(player.x + r * cos, player.y + r * sin, 4);
    const limit = Math.min(player.range, 90);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#bfd4db9a';
    ctx.beginPath();
    this.linePath(ctx, point(31), point(limit - 6));
    const tip = point(limit);
    const base = point(limit - 9);
    this.linePath(ctx, tip, this.clip(player.x + cos * (limit - 9) - sin * 4, player.y + sin * (limit - 9) + cos * 4, 4));
    this.linePath(ctx, tip, this.clip(player.x + cos * (limit - 9) + sin * 4, player.y + sin * (limit - 9) - cos * 4, 4));
    ctx.stroke();
    if (player.firing || player.range <= limit) return;
    ctx.strokeStyle = '#b4d1db50';
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    this.linePath(ctx, base, point(player.range));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  targetReticle(aim, target, player) {
    if (!aim || !this.visible(aim, 12)) return;
    const ctx = this.ctx;
    const { x, y } = aim;
    const color = target?.color ?? SILVER;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.globalAlpha *= target ? .87 : .60;
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(x + dx * 6, y + dy * 6);
      ctx.lineTo(x + dx * 11, y + dy * 11);
    }
    ctx.stroke();
    ctx.restore();
    if (target || !player || this.width < 540) return;
    const box = { x: x + 14, y: y + 7, w: 36, h: 13 };
    if (!this.free(box)) return;
    this.label(x + 15, y + 13, String(Math.round(aim.distance)), SILVER, .57, MONO);
    this.occupied.push(box);
  }

  free(box) {
    return this.visible(box, 8) &&
      this.visible({ x: box.x + box.w, y: box.y + box.h }, 8) &&
      !this.occupied.some((other) => intersects(box, other));
  }

  objectLabel(entry, focused) {
    const { p, r, color, name, hp, type } = entry;
    if (!name) return;
    const ctx = this.ctx;
    ctx.font = TEXT;
    const w = Math.min(185, Math.ceil(ctx.measureText(name).width)) + 6;
    const h = hp === undefined ? 17 : 22;
    const offset = r + 8;
    const boxes = type === 'planet'
      ? [[p.x + offset, p.y - h / 2], [p.x - offset - w, p.y - h / 2], [p.x - w / 2, p.y + offset]]
      : [[p.x - w / 2, p.y - offset - h], [p.x + offset, p.y - h / 2], [p.x - offset - w, p.y - h / 2], [p.x - w / 2, p.y + offset]];
    const box = boxes.map(([x, y]) => ({ x, y, w, h })).find((candidate) => this.free(candidate));
    if (!box) return;
    this.occupied.push(box);
    const center = box.x + w / 2;
    this.label(center, box.y + 7.5, name, color, focused ? 1 : type === 'fleet' ? .86 : .69, TEXT, 'center');
    if (hp === undefined) {
      if (type !== 'planet' && !focused) return;
      const end = { x: clamp(p.x, box.x, box.x + w), y: clamp(p.y, box.y, box.y + h) };
      const d = dist(end, p);
      if (d <= r) return;
      ctx.strokeStyle = color + (focused ? '9a' : '45');
      ctx.beginPath();
      ctx.moveTo(p.x + (end.x - p.x) * r / d, p.y + (end.y - p.y) * r / d);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      return;
    }
    const span = clamp(w - 8, 26, 66);
    const left = center - span / 2;
    ctx.fillStyle = '#0a1217ac';
    ctx.fillRect(left - 1, box.y + 15, span + 2, 3);
    ctx.fillStyle = color + '45';
    ctx.fillRect(left, box.y + 16, span, 1);
    ctx.fillStyle = color;
    ctx.fillRect(left, box.y + 16, span * clamp(hp, 0, 1), 1);
  }

  edgeContact(contact, anchor, worldDistance) {
    const dx = contact.p.x - anchor.x;
    const dy = contact.p.y - anchor.y;
    const bottom = this.height - (this.height < 520 ? 62 : 90);
    const scale = Math.min(
      dx > 0 ? (this.width - 20 - anchor.x) / dx : dx < 0 ? (20 - anchor.x) / dx : Infinity,
      dy > 0 ? (bottom - anchor.y) / dy : dy < 0 ? (30 - anchor.y) / dy : Infinity
    );
    if (!(scale > 0 && scale < 1)) return false;
    const x = anchor.x + dx * scale;
    const y = anchor.y + dy * scale;
    const lx = clamp(x, 34, this.width - 34);
    const ly = y + (dy > 0 ? -14 : 16);
    const box = { x: Math.min(lx - 20, x - 8), y: Math.min(y - 8, ly - 6), w: 54, h: 30 };
    box.w = Math.max(x + 8, lx + 20) - box.x;
    if (!this.free(box)) return false;
    this.occupied.push(box);
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.strokeStyle = contact.color + 'a0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(3, 0);
    ctx.lineTo(-4, 4);
    ctx.stroke();
    ctx.restore();
    this.label(lx, ly, String(Math.round(worldDistance)), contact.color, .72, MONO, 'center');
    return true;
  }

  draw(state, camera, aim, godView, opacity = 1) {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width / this.scale, this.canvas.height / this.scale);
    if (!state || !camera || !(opacity > 0) || !this.width || !this.height) return;
    this.near = Math.max(camera.near, 12);
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    ctx.save();
    ctx.globalAlpha = clamp(opacity, 0, 1);
    const fleets = (state.fleets || []).filter((f) => f.alive);
    const player = fleets.find((f) => f.isPlayer) ?? fleets.find((f) => f.id === 0);
    const allied = (fleet) => player && (fleet.id === player.id || (player.ally >= 0 && fleet.ally === player.ally));
    const allies = fleets.filter(allied);
    if (!godView) {
      const alliedIds = new Set(allies.map((f) => f.id));
      const beacons = (state.units || []).filter((u) => (u.type === 2 || u.type === 3) && alliedIds.has(u.owner));
      this.fogMask([...allies.map((f) => ({ ...f, r: f.vision })), ...beacons.map((u) => ({ ...u, r: u.vr }))]);
    }
    this.mapBoundary(state.mapW, state.mapH);

    this.occupied = [];
    const canvasBounds = this.canvas.getBoundingClientRect();
    for (const hud of this.hud) {
      const rect = hud.getBoundingClientRect();
      if (rect.width && rect.height) this.occupied.push({
        x: rect.left - canvasBounds.left - 4, y: rect.top - canvasBounds.top - 4,
        w: rect.width + 8, h: rect.height + 8,
      });
    }

    const aimPoint = Number.isFinite(aim?.x) && Number.isFinite(aim?.y) ? this.project(aim.x, aim.y) : null;
    if (aimPoint) {
      aimPoint.distance = player ? dist(aim, player) : 0;
      this.occupied.push({ x: aimPoint.x - 10, y: aimPoint.y - 10, w: 20, h: 20 });
    }

    const objects = [];
    const add = (source, type, radius, color, hp) => {
      const height = type === 'fleet' ? 10 : type === 'resource' ? 8 : 0;
      const p = this.project(source.x, source.y, height);
      if (!p) return;
      const side = this.project(source.x + radius, source.y, height);
      const crown = this.project(source.x, source.y, radius);
      const r = Math.max(4, side ? dist(p, side) : 0, crown ? dist(p, crown) : 0);
      objects.push({ source, p, r, type, color, hp, name: source.name });
    };
    for (const f of fleets) add(f, 'fleet', 25, allied(f) ? FRIEND : CONTACT, f.maxHp > 0 ? f.hp / f.maxHp : 0);
    for (const planet of state.planets || []) add(planet, 'planet', planet.r, SILVER);
    for (const resource of state.resources || []) add(resource, 'resource', 6, resource.passive ? PASSIVE : ACTIVE);

    const onscreen = objects.filter(({ p, r }) => this.visible(p, -Math.min(r, 130)));
    let target;
    let nearest = Infinity;
    for (const entry of onscreen) {
      const { p, r, type } = entry;
      this.occupied.push({ x: p.x - r, y: p.y - r * .72, w: r * 2, h: r * 1.44 });
      if (!aimPoint || entry.source === player || type === 'planet') continue;
      const d = dist(p, aimPoint);
      if (d <= Math.max(15, r) && d < nearest) {
        target = entry;
        nearest = d;
      }
    }
    if (!target && aimPoint && aim) {
      target = onscreen.find((entry) => entry.type === 'planet' && dist(entry.source, aim) <= entry.source.r);
    }

    if (player) {
      for (const radius of [100, 200, 300]) {
        if (radius < player.range - 22 && radius < player.vision - 22) this.range(player, radius, 'distance', radius === 200 ? '200' : '');
      }
      this.range(player, player.range, 'attack', `射程 ${Math.round(player.range)}`);
      this.range(player, player.vision, 'sensor', `视野 ${Math.round(player.vision)}`);
      // A projected pointer below a live beam looks like a second, offset beam.
      const firingLance = state.effects?.some(fx => fx.owner === player.id && fx.type === 3);
      if (!player.firing && !firingLance) this.actualAim(player);
    }

    if (target) this.objectLabel(target, true);
    const small = this.width < 650 || this.height < 430;
    for (const entry of onscreen) {
      if (entry === target || entry.source === player || (small && entry.type === 'resource')) continue;
      this.objectLabel(entry, false);
    }

    const playerPoint = player && this.project(player.x, player.y);
    if (playerPoint && this.visible(playerPoint, 100) && this.width >= 520 && this.height >= 320) {
      const offscreen = objects.filter((entry) => entry.type === 'fleet' &&
        !allied(entry.source) && !this.visible(entry.p, -16));
      offscreen.sort((a, b) => dist(a.source, player) - dist(b.source, player));
      let shown = 0;
      for (const entry of offscreen) {
        if (this.edgeContact(entry, playerPoint, dist(entry.source, player))) shown++;
        if (shown === 2) break;
      }
    }
    this.targetReticle(aimPoint, target, player);
    ctx.restore();
  }
}
