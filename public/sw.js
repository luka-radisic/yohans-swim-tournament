const CACHE_NAME = "yohan-swim-v2.2";

const PRECACHE_ASSETS = [
  "/",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/art/title-keyart.jpg",
  "/art/hero-yohan.jpg",
  "/art/hero-tessa.jpg",
  "/art/kit-dumaguete.jpg",
  "/art/kit-nir.jpg",
  "/art/kit-spacecat.jpg",
  "/art/venue-dumaguete.jpg",
  "/art/venue-palaro.jpg",
  "/art/venue-singapore.jpg",
  "/art/venue-barcelona.jpg",
  "/art/venue-sydney.jpg",
  "/art/venue-tokyo.jpg",
  "/art/venue-beijing.jpg",
  "/art/venue-paris.jpg",
  "/audio/music/menu-theme.mp3",
  "/audio/music/race-theme.mp3",
  "/audio/music/final-lap.mp3",
  "/audio/music/victory-fanfare.mp3",
  "/audio/voices/tessa-go.mp3",
  "/audio/voices/tessa-wings.mp3",
  "/audio/voices/tessa-bawi.mp3",
  "/audio/voices/tessa-dive.mp3",
  "/audio/voices/tessa-champ.mp3",
  "/audio/voices/tessa-proud.mp3",
  "/audio/voices/tessa-spam.mp3",
  "/audio/voices/tessa-flow.mp3",
  "/audio/voices/tessa-turn.mp3",
  "/audio/voices/tessa-false.mp3",
  "/audio/voices/ref-marks.mp3",
  "/audio/voices/ref-start.mp3",
  "/audio/voices/ref-turn.mp3",
  "/audio/voices/ref-final.mp3",
  "/audio/voices/ref-gold.mp3",
  "/audio/voices/ref-record.mp3",
  "/audio/voices/ref-splash.mp3",
  "/audio/voices/ref-breakout.mp3",
  "/audio/voices/ref-photo.mp3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

async function handleRangeAudio(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (!cached) return fetch(request);
  const rangeHeader = request.headers.get("range");
  if (!rangeHeader) return cached;

  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
  const start = match ? parseInt(match[1], 10) : 0;
  const end = match && match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
  const chunk = buf.slice(start, end + 1);

  return new Response(chunk, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Content-Length": String(chunk.byteLength),
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.pathname.startsWith("/audio/") && req.headers.get("range")) {
    event.respondWith(handleRangeAudio(req));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/", { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && (url.origin === self.location.origin || url.hostname.includes("fonts.g"))) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
