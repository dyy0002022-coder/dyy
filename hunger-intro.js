(() => {
  const localise = (zh, en) => document.documentElement.lang === 'en' ? en : zh;

  const video = document.getElementById('hunger-intro-video');
  const caption = document.getElementById('hunger-intro-caption');
  const sound = document.getElementById('hunger-music-toggle');
  const enter = document.getElementById('hunger-enter');
  const world = document.getElementById('hunger-world');

  function enterInstallation() {
    video.pause();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    world.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  enter.addEventListener('click', enterInstallation);
  video.addEventListener('ended', () => {
    const bounds = video.getBoundingClientRect();
    if (bounds.bottom > 0 && bounds.top < innerHeight) enterInstallation();
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    sound.setAttribute('aria-pressed', String(!video.muted));
    sound.textContent = video.muted ? localise('开启声音 · SOUND ON', 'Unmute') : localise('关闭声音 · SOUND OFF', 'Mute');
    video.play().catch(() => {});
  });


  const original = 'assets/hunger-media/opening-v8.mp4';
  const backup = 'assets/hunger-media/hunger-opening-web.mp4';
  let usingBackup = false;
  let resumeAt = 0;
  let skipped = false;
  enter.addEventListener('click', () => { skipped = true; });

  function playSource(source) {
    if (skipped) return;
    video.src = source;
    video.play().catch(() => {});
  }

  function startBackup() {
    if (usingBackup || skipped) return;
    usingBackup = true;
    resumeAt = video.currentTime || 0;
    caption.textContent = localise('原画暂时无法加载，正在播放备用版本。', 'The original-quality film is unavailable. Playing the lower-resolution version.');
    playSource(backup);
  }

  video.addEventListener('loadedmetadata', () => {
    if (resumeAt > 0 && resumeAt < video.duration) video.currentTime = resumeAt;
  });
  video.addEventListener('playing', () => {
    caption.textContent = usingBackup ? localise('备用画质', 'Lower-resolution version') : '';
  });
  video.addEventListener('error', () => {
    if (!usingBackup) startBackup();
    else caption.textContent = localise('开场影片暂时无法播放，可进入装置。', 'The opening film is unavailable. You can still enter the installation.');
  });

  async function startOriginal() {
    const workers = navigator.serviceWorker;
    if (!workers) return startBackup();
    const workerURL = new URL('portfolio-video-worker.js?v=20261205-access', document.baseURI);
    const isReady = () => workers.controller?.scriptURL === workerURL.href;
    try {
      if (!isReady()) {
        await workers.register(workerURL.href, { updateViaCache: 'none' });
        if (!isReady()) {
          await new Promise((resolve, reject) => {
            const onChange = () => {
              if (!isReady()) return;
              clearTimeout(timeout);
              workers.removeEventListener('controllerchange', onChange);
              resolve();
            };
            const timeout = setTimeout(() => {
              workers.removeEventListener('controllerchange', onChange);
              reject(new Error('No controller for the original film'));
            }, 5000);
            workers.addEventListener('controllerchange', onChange);
            onChange();
          });
        }
      }
      playSource(original);
    } catch (error) {
      console.warn('Original Hunger film could not start', error);
      startBackup();
    }
  }
  startOriginal();
})();
