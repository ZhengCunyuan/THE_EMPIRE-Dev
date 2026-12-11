/**
 * 《帝国余烬：暗林法则》实机战斗音效管理器 (ElevenLabs SFX V3 资源驱动)
 */
(function () {
  const TRACKS = {
    engine:    { src: "assets/sfx/engine_ignite.mp3",  vol: 0.72, cooldown: 800 },
    laser:     { src: "assets/sfx/laser_fire.mp3",     vol: 0.28, cooldown: 420 },
    explosion: { src: "assets/sfx/explosion.mp3",      vol: 0.65, cooldown: 260 },
    shield:    { src: "assets/sfx/shield_on.mp3",      vol: 0.55, cooldown: 350 },
    alert:     { src: "assets/sfx/alert_protocol.mp3", vol: 0.75, cooldown: 1500 },
  };

  let muted = false;
  const lastPlayed = {};
  const pools = {};

  Object.keys(TRACKS).forEach((key) => {
    const cfg = TRACKS[key];
    pools[key] = [0, 1].map(() => {
      const a = new Audio(cfg.src);
      a.preload = "auto";
      a.volume = cfg.vol;
      return a;
    });
    lastPlayed[key] = 0;
  });

  function play(key) {
    if (muted || !pools[key]) return;
    const now = performance.now();
    if (now - lastPlayed[key] < TRACKS[key].cooldown) return;
    lastPlayed[key] = now;

    const pool = pools[key];
    const audio = pool.find((a) => a.paused || a.ended) || pool[0];
    try {
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
  }

  window.GameSFX = {
    play,
    setMuted: (m) => { muted = !!m; },
    isMuted: () => muted,
  };
})();
