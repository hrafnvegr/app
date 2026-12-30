/* Este arquivo guarda a página no aparelho e mostra os avisos do coven. O nome foi mantido porque os aparelhos já o conhecem.
   Os dados do coven não ficam guardados aqui: só os arquivos públicos da página e quais avisos já foram mostrados. */
const GUARDADO = "hrafnvegr-pagina", AVISOS = "hrafnvegr-avisos";
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(GUARDADO).then(c => Promise.all(["./", "config.js", "emblema.png", "icone-192.png", "manifest.webmanifest"].map(x => c.add(x).catch(() => {})))));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
/* Com internet, vale sempre a versão do site; sem internet, a última guardada. */
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  const chave = e.request.mode === "navigate" ? self.registration.scope : url.origin + url.pathname;
  const pedido = e.request.mode === "navigate" ? url.href : e.request;      // sempre confere com o site se há versão nova
  e.respondWith(fetch(pedido, { cache: "no-cache" }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(GUARDADO).then(c => c.put(chave, copia))); }
    return r;
  }).catch(async falha => { const r = await (await caches.open(GUARDADO)).match(chave); if (r) return r; throw falha; }));
});

/* ---- avisos: chega só um toque, e o texto é buscado no servidor do coven ---- */
const ler = async k => { const r = await (await caches.open(AVISOS)).match(self.registration.scope + k); return r ? r.json() : null; };
const gravar = async (k, v) => (await caches.open(AVISOS)).put(self.registration.scope + k, new Response(JSON.stringify(v)));
const mostrar = a => self.registration.showNotification(a.titulo, { body: a.texto, tag: a.id, icon: "icone-192.png", badge: "icone-192.png", lang: "pt-BR", data: { tela: a.tela, ver: a.ref },
  actions: a.ref ? [{ action: "comprovante", title: "Ver comprovante" }] : [] });
async function buscar() {
  const eu = await ler("aparelho"); if (!eu) return [];
  const r = await (await fetch(eu.api, { method: "POST", body: JSON.stringify({ acao: "avisosDoAparelho", d: { chave: eu.chave } }) })).json();
  return r.ok ? r.dados.avisos : [];
}
async function chegou() {
  let l = [], novos = [], vistos = await ler("vistos") || [];
  for (let n = 0; n < 2 && !novos.length; n++) {
    if (n) await new Promise(ok => setTimeout(ok, 2500));      // o texto pode demorar um instante para ser gravado
    try { l = await buscar(); novos = l.filter(a => !vistos.includes(a.id)); } catch (e) {}
  }
  if (novos.length) { await gravar("vistos", [...vistos, ...novos.map(a => a.id)].slice(-60)); return Promise.all(novos.map(mostrar)); }
  return mostrar(l[l.length - 1] || { id: "geral", titulo: "Coven Hrafnvegr", texto: "Há um aviso para você no app.", tela: "avisos" });      // o navegador exige mostrar algo
}
let fila = Promise.resolve();
self.addEventListener("push", e => e.waitUntil(fila = fila.then(chegou, chegou)));
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const d = e.notification.data || {}, tela = d.tela || "avisos", ver = e.action === "comprovante" && d.ver || "";
  e.waitUntil((async () => {
    const l = await self.clients.matchAll({ type: "window", includeUncontrolled: true }), c = l.find(x => x.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ tela, ver }); return c.focus(); }
    return self.clients.openWindow(self.registration.scope + "#tela=" + encodeURIComponent(tela) + (ver ? "&ver=" + encodeURIComponent(ver) : ""));
  })());
});
