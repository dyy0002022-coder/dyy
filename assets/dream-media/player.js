(() => {
  const video = document.getElementById('opening');
  const message = document.getElementById('film-message');
  const retry = document.getElementById('film-retry');
  const sound = document.getElementById('film-sound');
  const fullFilm = new URLSearchParams(location.search).get('view') === 'full';
  const workers = navigator.serviceWorker;
  const workerURL = new URL('video-worker.js?v=20261205-original', document.baseURI);

  const updateSound = () => {
    sound.textContent = video.muted ? '开启声音 / Sound on' : '关闭声音 / Sound off';
  };

  const showError = () => {
    sound.hidden = true;
    message.hidden = false;
  };
  video.addEventListener('loadedmetadata', () => {
    sound.hidden = fullFilm;
    updateSound();
  });
  video.addEventListener('volumechange', updateSound);
  sound.addEventListener('click', () => {
    const enable = video.muted;
    video.muted = !enable;
    updateSound();
    if (enable) video.play().catch(() => {});
  });
  video.addEventListener('error', showError);
  retry.addEventListener('click', () => start());

  async function start() {
    message.hidden = true;
    if (!workers) return showError();
    const isReady = () => workers.controller?.scriptURL === workerURL.href;
    try {
      if (!isReady()) {
        await workers.register(workerURL.href);
        if (!isReady()) {
          await new Promise((resolve, reject) => {
            const change = () => {
              if (!isReady()) return;
              cleanup();
              resolve();
            };
            const timeout = setTimeout(() => {
              cleanup();
              reject(new Error('Dream media worker did not start'));
            }, 10000);
            const cleanup = () => {
              clearTimeout(timeout);
              workers.removeEventListener('controllerchange', change);
            };
            workers.addEventListener('controllerchange', change);
            change();
          });
        }
      }
      const autoplay = !fullFilm && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      video.defaultMuted = false;
      video.muted = !fullFilm;
      video.src = 'nov29-original.mp4';
      video.load();
      if (autoplay) {
        video.muted = false;
        try {
          await video.play();
        } catch (error) {
          if (error.name === 'NotAllowedError' && !video.muted) {
            video.muted = true;
            await video.play().catch(() => {});
          }
        }
      }
      updateSound();
    } catch (error) {
      console.error(error);
      showError();
    }
  }
  start();
})();