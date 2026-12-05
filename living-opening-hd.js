(async () => {
  const video = document.querySelector('[data-manual-opening]');
  const status = document.querySelector('[data-opening-status]');
  const alternatives = document.querySelector('[data-opening-alternatives]');
  if (!video || !status || !alternatives) return;

  const localise = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
  function showAlternatives() {
    status.hidden = false;
    status.textContent = localise(
      '高清开场暂未载入。可打开采茶片段或跳到作品介绍。',
      'The high-definition opening has not loaded. You can open the tea-picking clip or skip to the project.',
    );
    alternatives.hidden = false;
  }

  const workers = navigator.serviceWorker;
  if (!workers) {
    showAlternatives();
    return;
  }

  const workerURL = new URL('portfolio-video-worker.js?v=20261205-access', document.baseURI);
  const controlsPage = () => workers.controller?.scriptURL === workerURL.href;
  const loadingTimer = setTimeout(showAlternatives, 7500);
  try {
    await workers.register(workerURL.href, { updateViaCache: 'none' });
    if (!controlsPage()) {
      await new Promise((resolve, reject) => {
        function onControllerChange() {
          if (!controlsPage()) return;
          clearTimeout(timer);
          workers.removeEventListener('controllerchange', onControllerChange);
          resolve();
        }
        const timer = setTimeout(() => {
          workers.removeEventListener('controllerchange', onControllerChange);
          reject(new Error('Video worker did not activate'));
        }, 7000);
        workers.addEventListener('controllerchange', onControllerChange);
        onControllerChange();
      });
    }
    video.addEventListener('loadedmetadata', () => {
      clearTimeout(loadingTimer);
      status.hidden = true;
      alternatives.hidden = true;
    }, { once: true });
    video.addEventListener('error', () => {
      clearTimeout(loadingTimer);
      showAlternatives();
    });
    video.src = './living-opening-hd.mp4';
  } catch {
    clearTimeout(loadingTimer);
    showAlternatives();
  }
})();
