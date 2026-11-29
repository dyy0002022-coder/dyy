(() => {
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
  video.addEventListener('playing', () => {
    caption.textContent = '';
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    sound.setAttribute('aria-pressed', String(!video.muted));
    sound.textContent = video.muted ? '开启声音 · SOUND ON' : '关闭声音 · SOUND OFF';
    video.play().catch(() => {});
  });

  function showVideoError() {
    caption.textContent = '开场影片暂时无法播放，可进入装置。';
  }
  video.addEventListener('error', showVideoError);
  if (video.error) showVideoError();
  else if (!video.paused) caption.textContent = '';
})();
