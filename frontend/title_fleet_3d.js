// Title typography and input. The same WebGL camera remains alive after launch.
export function setupTitle(world) {
  const screenEl = document.getElementById('titleScreen');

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

      const baseDelay = 0.65 + distFromCenter * 0.085;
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
      sheen.style.setProperty('--sheen-delay', `${(3.5 + idx * 0.07).toFixed(2)}s`);
      seal.appendChild(sheen);

      wrap.appendChild(seal);
      monolithRow.appendChild(wrap);
    });
  }


  let active = true, ready = false, isLaunching = false, soundEnabled = true;
  let sealStart = 0;
  let onPreLaunchCallback, onStartCallback;
  function replayIntroAnimation() {
    if (!ready || isLaunching) return;
    sealStart = performance.now();
    screenEl.classList.remove('assembled');
    world.resetTitle();
    const animTargets = [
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

  function triggerLaunch(training = false) {
    if (!active || !ready || isLaunching || btnStart.disabled) return;
    isLaunching = true;
    if (window.GameSFX && soundEnabled) {
      window.GameSFX.play('engine');
    }
    if (typeof onPreLaunchCallback === 'function') {
      onPreLaunchCallback(training);
    }
    screenEl.classList.add('launching');
  }

  function finishLaunch() {
    active = false;
    isLaunching = false;
    screenEl.classList.add('hidden');
    screenEl.classList.remove('launching');
    screenEl.style.opacity = '';
    document.body.classList.remove('in-title');
    onStartCallback?.();
  }

  function openTitle() {
    active = true;
    document.body.classList.add('in-title');
    screenEl.classList.remove('hidden');
    replayIntroAnimation();
  }
  window.addEventListener('pointermove', e => {
    if (!active || isLaunching) return;
    world.pointer.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5);
  });

  window.addEventListener('keydown', (e) => {
    if (!active || !ready || isLaunching) return;
    if (e.key === 'Enter' && !e.target.closest('button') && loreBackdrop && loreBackdrop.classList.contains('hidden')) {
      triggerLaunch();
    } else if (e.key === 'Escape' && loreBackdrop && !loreBackdrop.classList.contains('hidden')) {
      loreBackdrop.classList.add('hidden');
    }
  });

  const train = document.getElementById('btnTrain');
  btnStart.addEventListener('click', () => triggerLaunch());
  train.addEventListener('click', () => triggerLaunch(true));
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

  btnStart.disabled = true;
  screenEl.addEventListener('animationend', e => {
    if (e.animationName === 'sealReveal' && performance.now() - sealStart >= 4000) {
      screenEl.classList.add('assembled');
    }
  });
  document.body.classList.add('in-title');

  world.ready.then(() => {
    ready = true;
    screenEl.classList.remove('loading');
    replayIntroAnimation();
  }).catch(error => {
    console.error(error);
    screenEl.classList.remove('loading');
    screenEl.querySelector('.title-subtitle-cn').textContent = '星门载入失败 · 请刷新重试';
  });
  window.TitleScreen = {
    finishLaunch,
    isActive: () => active,
    isLaunching: () => isLaunching,
    open: openTitle,
    replay: replayIntroAnimation,
    onPreLaunch: (fn) => { onPreLaunchCallback = fn; },
    onStart: (fn) => { onStartCallback = fn; },
    setServerStatus: (connected, modeText) => {
      train.disabled = btnStart.disabled = !connected || modeText === "SYNCING...";
      if (statusDot) statusDot.classList.toggle('offline', !connected);
      if (statusText) {
        statusText.textContent = connected
          ? `CORE LINK ONLINE // ${modeText || 'STANDARD 4-MODULE CORE'}`
          : 'AWAITING CORE LINK...';
      }
    },
  };
  window.dispatchEvent(new CustomEvent('title-screen-ready'));
}
