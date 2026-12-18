/* Shnopia TS303 : service worker de l'appli installée (Android / écran d'accueil).
   Règle : le réseau d'abord, toujours. La copie gardée ne sert que hors connexion,
   pour que l'appli s'ouvre quand même (exigence des applis Android « TWA »).
   access.js n'est jamais gardé : c'est le portail qui dit, à chaque ouverture, qui est connecté. */
var CACHE = 'ts303-v1';
var BASE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }).catch(function () {}));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var self_origin = url.origin === self.location.origin;
  var fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!self_origin && !fonts) return;
  if (self_origin && (/\/access\.js$/.test(url.pathname) || url.pathname.indexOf('/api/') === 0)) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok && (res.type === 'basic' || res.type === 'cors')) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
      if (hit) return hit;
      if (req.mode !== 'navigate') return Response.error();
      return caches.match('index.html').then(function (page) { return page || Response.error(); });
    });
  }));
});
