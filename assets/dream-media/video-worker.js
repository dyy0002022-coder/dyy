const ROOT = new URL(self.registration.scope);
const VIDEO = new URL('nov29-original.mp4', ROOT).href;
const VIDEO_SIZE = 622564722;
const HEADER_SIZE = 178480;
const DATA_START = 28;
const PART_SIZE = 4500000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.url === VIDEO && ['GET', 'HEAD'].includes(request.method)) {
    event.respondWith(serveVideo(request));
  }
});

function parseRange(header) {
  if (!header) return [0, VIDEO_SIZE - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, VIDEO_SIZE - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), VIDEO_SIZE - 1) : VIDEO_SIZE - 1;
  return start <= end ? [start, end] : null;
}

function serveVideo(request) {
  const rangeHeader = request.headers.get('Range');
  const range = parseRange(rangeHeader);
  if (!range) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + VIDEO_SIZE } });
  const [start, end] = range;
  const headers = {
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
  };
  if (rangeHeader) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + VIDEO_SIZE;
  return new Response(request.method === 'HEAD' ? null : streamVideo(start, end), {
    status: rangeHeader ? 206 : 200,
    headers,
  });
}

// Present the original H.264 and AAC data with only the MP4 index moved to the front.
function streamVideo(start, end) {
  const abort = new AbortController();
  let position = start;
  let reader;
  let skip = 0;
  let remaining = 0;

  async function openPart() {
    let path, offset, count;
    if (position < HEADER_SIZE) {
      path = 'nov29-header.bin';
      offset = position;
      count = HEADER_SIZE - offset;
    } else {
      const physical = position - HEADER_SIZE + DATA_START;
      const index = Math.floor(physical / PART_SIZE);
      const folder = String(Math.floor(index / 10)).padStart(2, '0');
      path = 'nov29/' + folder + '/' + String(index).padStart(3, '0') + '.bin';
      offset = physical % PART_SIZE;
      count = PART_SIZE - offset;
    }
    remaining = Math.min(count, end - position + 1);
    const response = await fetch(new URL(path, ROOT), {
      headers: { Range: 'bytes=' + offset + '-' + (offset + remaining - 1) },
      signal: abort.signal,
    });
    if (!response.ok || !response.body) throw new Error('Opening video segment unavailable: ' + response.status);
    skip = response.status === 206 ? 0 : offset;
    reader = response.body.getReader();
  }

  return new ReadableStream({
    async pull(controller) {
      if (!reader) await openPart();
      while (true) {
        const { value, done } = await reader.read();
        if (done) throw new Error('Opening video segment ended early');
        if (skip >= value.length) {
          skip -= value.length;
          continue;
        }
        const chunk = value.subarray(skip, skip + remaining);
        skip = 0;
        position += chunk.length;
        remaining -= chunk.length;
        controller.enqueue(chunk);
        if (!remaining) {
          reader.cancel().catch(() => {});
          reader = null;
        }
        if (position > end) controller.close();
        return;
      }
    },
    cancel() {
      abort.abort();
      if (reader) reader.cancel().catch(() => {});
    },
  });
}
