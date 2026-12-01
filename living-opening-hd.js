(async () => {
  const localise = (zh, en) => document.documentElement.lang === 'en' ? en : zh;

  const video = document.querySelector('[data-manual-opening]');
  const status = document.querySelector('[data-opening-status]');
  if (!video || !status) return;
  try {
    await navigator.serviceWorker.register('./living-video-worker.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Video service timed out')), 12000);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }
    video.src = './living-opening-hd.mp4';
    video.addEventListener('loadedmetadata', () => { status.hidden = true; }, { once: true });
    video.addEventListener('error', () => { status.hidden = false; status.textContent = localise('高清开场视频加载失败，请刷新重试。', 'The high-definition opening film could not load. Refresh to try again.'); }, { once: true });
  } catch {
    status.textContent = localise('高清开场视频加载失败，请刷新重试。', 'The high-definition opening film could not load. Refresh to try again.');
  }
})();