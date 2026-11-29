(() => {
  const stage = document.querySelector('[data-infinite-spiral] .spiral-stage');
  if (!stage) return;
  const rows = [['8(1)', '9', 'a(1)', 'b(1)', 'c(1)'], ['d(1)', 'e(1)', 'f(1)', 'g(1)', 'h(1)'], ['i(1)', 'l(1)', 'o(1)', 'u(1)']];
  for (const files of rows) {
    const row = document.createElement('div');
    row.className = 'drift-row';
    const track = document.createElement('div');
    track.className = 'drift-track';
    const group = document.createElement('div');
    group.className = 'drift-group';
    for (const file of [...files, ...files]) {
      const tile = document.createElement('div');
      tile.className = 'drift-piece';
      const img = new Image();
      img.src = 'assets/tea-theatre/props/' + encodeURIComponent(file) + '.png';
      img.alt = '';
      img.decoding = 'async';
      tile.append(img);
      group.append(tile);
    }
    const repeat = group.cloneNode(true);
    repeat.setAttribute('aria-hidden', 'true');
    track.append(group, repeat);
    row.append(track);
    stage.append(row);
  }
})();
