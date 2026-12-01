const VIDEO_SIZE = 258046265;
const PART_SIZE = 4800000;
const videoUrl = new URL('living-opening-hd.mp4', self.registration.scope);
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.url !== videoUrl.href) return;
  event.respondWith(serveVideo(event.request));
});

function serveVideo(request) {
  const range = request.headers.get('range');
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);
  const from = match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0, VIDEO_SIZE - Number(match[2])) : 0;
  const to = match?.[1] && match[2] ? Math.min(VIDEO_SIZE - 1, Number(match[2])) : VIDEO_SIZE - 1;
  if ((range && !match) || from > to || from >= VIDEO_SIZE) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + VIDEO_SIZE } });
  }
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(to - from + 1) };
  if (range) headers['Content-Range'] = 'bytes ' + from + '-' + to + '/' + VIDEO_SIZE;
  let offset = from;
  const abort = new AbortController();
  const stream = new ReadableStream({
    async pull(controller) {
      const index = Math.floor(offset / PART_SIZE);
      const part = new URL('assets/living-media/opening-hd/' + String(index).padStart(3, '0') + '.bin', self.registration.scope);
      const response = await fetch(part, { signal: abort.signal });
      if (!response.ok) throw new Error('Video part unavailable');
      const bytes = new Uint8Array(await response.arrayBuffer());
      const start = offset % PART_SIZE;
      const end = Math.min(bytes.length, start + to - offset + 1);
      if (end <= start) throw new Error('Incomplete video part');
      controller.enqueue(bytes.subarray(start, end));
      offset += end - start;
      if (offset > to) controller.close();
    },
    cancel() { abort.abort(); }
  });
  return new Response(request.method === 'HEAD' ? null : stream, { status: range ? 206 : 200, headers });
}