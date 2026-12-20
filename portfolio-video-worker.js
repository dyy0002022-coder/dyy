async function fetchPart(url, options) {
  const request = new AbortController();
  const cancel = () => request.abort();
  if (options.signal.aborted) cancel();
  options.signal.addEventListener('abort', cancel, {once:true});
  const timer = setTimeout(cancel, 12000);
  try {
    const response=await fetch(url, {...options,signal:request.signal});
    if (response.headers.get('content-type')?.includes('text/html')) throw new Error('Invalid video response');
    return response;
  } finally {
    clearTimeout(timer);
    options.signal.removeEventListener('abort',cancel);
  }
}
(() => {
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
  if ((range && (!match || (!match[1] && !match[2]))) || from > to || from >= VIDEO_SIZE) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + VIDEO_SIZE } });
  }
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(to - from + 1) };
  if (range) headers['Content-Range'] = 'bytes ' + from + '-' + to + '/' + VIDEO_SIZE;
  return new Response(request.method === 'HEAD' ? null : streamRange(from, to), { status: range ? 206 : 200, headers });
}
function streamRange(start, end) {
  const abort = new AbortController();
  let position = start;
  let reader;
  let skip = 0;
  let remaining = 0;

  async function openPart() {
    const index = Math.floor(position / PART_SIZE);
    const name = 'assets/living-media/opening-hd/' + String(index).padStart(3, '0') + '.bin';
    const offset = position % PART_SIZE;
    remaining = Math.min(PART_SIZE - offset, end - position + 1);
    const response = await fetchPart(new URL(name, self.registration.scope), {
      headers: { Range: 'bytes=' + offset + '-' + (offset + remaining - 1) },
      signal: abort.signal,
    });
    if (!response.ok || !response.body) throw new Error('Could not read opening video: ' + response.status);
    skip = response.status === 206 ? 0 : offset;
    reader = response.body.getReader();
  }

  // Resume the original byte range from the first unread byte after a disconnect.
  let failures = 0;
  async function nextChunk() {
    for (;;) {
      let timer;
      try {
        if (!reader) await openPart();
        const active = reader;
        timer = setTimeout(() => active.cancel().catch(() => {}), 16000);
        const result = await active.read();
        if (result.done) throw new Error('Video part ended early');
        return result.value;
      } catch (error) {
        if (reader) reader.cancel().catch(() => {});
        reader = null;
        if (abort.signal.aborted || ++failures > 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 400 * failures));
        if (abort.signal.aborted) throw error;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return new ReadableStream({
    async pull(controller) {
      if (position > end) {
        controller.close();
        return;
      }
      while (true) {
        const value = await nextChunk();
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
          failures = 0;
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
})();

(() => {
const ROOT = new URL('assets/hunger-media/', self.registration.scope);
const VIDEO = new URL('opening-v8.mp4', ROOT).href;
const HEADER_LENGTH = 35827;
const ORIGINAL_DATA_START = 28;
const VIDEO_LENGTH = 253576181;
const PART_LENGTH = 10485760;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.url === VIDEO) event.respondWith(serveVideo(event.request));
});

function parseRange(value) {
  if (!value) return [0, VIDEO_LENGTH - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, VIDEO_LENGTH - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), VIDEO_LENGTH - 1) : VIDEO_LENGTH - 1;
  return start <= end ? [start, end] : null;
}

// Serve the existing media bytes with the indexed MP4 header at the front.
// Each response reads only the numbered parts needed for the client's range.
function serveVideo(request) {
  const rangeHeader = request.headers.get('Range');
  const range = parseRange(rangeHeader);
  if (!range) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + VIDEO_LENGTH } });
  const [start, end] = range;
  const headers = {
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
  };
  if (rangeHeader) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + VIDEO_LENGTH;
  return new Response(request.method === 'HEAD' ? null : streamRange(start, end), {
    status: rangeHeader ? 206 : 200,
    headers,
  });
}

function streamRange(start, end) {
  const abort = new AbortController();
  let position = start;
  let reader;
  let skip = 0;
  let remaining = 0;

  async function openPart() {
    let name, offset, length;
    if (position < HEADER_LENGTH) {
      name = 'hunger-intro-header.bin';
      offset = position;
      length = HEADER_LENGTH - offset;
    } else {
      const physical = position - HEADER_LENGTH + ORIGINAL_DATA_START;
      const index = Math.floor(physical / PART_LENGTH);
      name = 'hunger-intro-' + String(index).padStart(2, '0') + '.bin';
      offset = physical % PART_LENGTH;
      length = PART_LENGTH - offset;
    }
    remaining = Math.min(length, end - position + 1);
    const response = await fetchPart(new URL(name, ROOT), {
      headers: { Range: 'bytes=' + offset + '-' + (offset + remaining - 1) },
      signal: abort.signal,
    });
    if (!response.ok || !response.body) throw new Error('Could not read opening video: ' + response.status);
    skip = response.status === 206 ? 0 : offset;
    reader = response.body.getReader();
  }

  // Resume the original byte range from the first unread byte after a disconnect.
  let failures = 0;
  async function nextChunk() {
    for (;;) {
      let timer;
      try {
        if (!reader) await openPart();
        const active = reader;
        timer = setTimeout(() => active.cancel().catch(() => {}), 16000);
        const result = await active.read();
        if (result.done) throw new Error('Video part ended early');
        return result.value;
      } catch (error) {
        if (reader) reader.cancel().catch(() => {});
        reader = null;
        if (abort.signal.aborted || ++failures > 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 400 * failures));
        if (abort.signal.aborted) throw error;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return new ReadableStream({
    async pull(controller) {
      if (position > end) {
        controller.close();
        return;
      }
      while (true) {
        const value = await nextChunk();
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
          failures = 0;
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
})();
// Keep a verified copy of the public portfolio pages, never media or range requests.
(() => {
 const root=self.registration.scope, home=new URL('index.html',root).href;
 const cacheName='dyy-portfolio-html-1';
 const pages=new Map([[root,home],[home,home],...['portfolio.html','selected-works.html'].map(path=>{
   const url=new URL(path,root).href;return [url,url]
 })]);
 async function save(cache,key,res){
   if(!res.ok||res.redirected||!res.headers.get('content-type')?.includes('text/html'))return;
   const body=await res.clone().text();
   if(!body.trimEnd().endsWith('</html>')||(key===home&&!body.includes('id="project-backup"')))return;
   await cache.put(key,res);
 }
 self.addEventListener('message',event=>{
   if(event.data?.type!=='cache-home'||!event.source?.url)return;
   const url=new URL(event.source.url);url.hash='';
   if(!pages.has(url.origin+url.pathname)||pages.get(url.origin+url.pathname)!==home)return;
   event.waitUntil((async()=>{
     const cache=await caches.open(cacheName);
     if(await cache.match(home))return;
     // Only reuse the initial browser response, do not issue a second network download.
     const response=await fetch(url.href,{mode:'same-origin',cache:'only-if-cached'});
     await save(cache,home,response);
   })().catch(()=>{}));
 });
 self.addEventListener('fetch',event=>{
   const request=event.request;
   if(request.method!=='GET'||request.mode!=='navigate')return;
   const url=new URL(request.url);
   const key=pages.get(url.origin+url.pathname);
   if(!key)return;
   const cache=caches.open(cacheName).catch(()=>null);
   const network=fetch(request);
   const update=network.then(async response=>{
     const clone=response.clone();
     const storage=await cache;
     if(storage)await save(storage,key,clone);
   }).catch(()=>{});
   event.waitUntil(update);
   event.respondWith((async()=>{
     const storage=await cache;
     const cached=await storage?.match(key).catch(()=>null);
     if(!cached)return network;
     return Promise.race([
       network.then(r=>r.ok?r:cached).catch(()=>cached),
       new Promise(resolve=>setTimeout(()=>resolve(cached),1800))
     ]);
   })());
 });
})();
