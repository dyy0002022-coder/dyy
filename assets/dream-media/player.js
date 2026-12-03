(() => {
  const video = document.getElementById('opening');
  const message = document.getElementById('film-message');
  const retry = document.getElementById('film-retry');
  const workers = navigator.serviceWorker;
  const workerURL = new URL('video-worker.js?v=20261201-nov29', document.baseURI);

  const showError = () => { message.hidden = false; };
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
      const autoplay = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (autoplay) video.muted = true;
      video.src = 'nov29-original.mp4';
      video.load();
      if (autoplay) video.play().catch(() => {});
    } catch (error) {
      console.error(error);
      showError();
    }
  }
  start();
})();