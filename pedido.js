// pedido.js — Pedido de carne (módulo NUEVO).
// Se carga con una sola línea al final de index.html. No cambia ninguna función de la app:
// envuelve render() para sumar
//  - la pestaña "Pedido de carne" (sucursales) y el perfil Administrador,
//  - en Carnicería, la pregunta "¿Esta recepción es de un pedido?" antes de cargar.
// Reglas:
//  - Si algo de este archivo falla, la app sigue funcionando como hoy (todo va en try/catch).
//  - La recepción nunca se traba: sin internet o sin pedidos, se carga como siempre.
//  - Lee y escribe solo tablas nuevas (pedidos, pedido_recepciones, pedido_config). Las recepciones solo se leen.
(function () {
  const ON = !!(CONFIG && CONFIG.SUPABASE_URL);
  const DAYS = 14;                       // pedidos de los últimos 14 días se ofrecen al recibir
  // Producto del pedido -> producto con que se recepciona y sección (c = Carnicería, e = Envasados al vacío)
  const MAP = {
    'Media res': ['Media Res', 'c'], 'Parrillero': ['Parrillero', 'c'], 'Cuarto': ['Cuarto', 'c'],
    'Codillo': ['Paleta', 'c'], 'Bife': ['Bife', 'c'], 'Asado c/ entraña y vacío': ['Asado', 'c']
  };
  const mapOf = name => MAP[name] || ['', 'e'];
  const S = { ords: null, links: [], loading: false, at: 0, pend: null };
  const nf = v => (+v).toLocaleString('es-AR', { maximumFractionDigits: 1 });
  const ex = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = parseFloat(String(v || '').replace(',', '.')); return isNaN(n) ? 0 : n };
  const K = k => 'ped_' + k + '_' + (user ? user.n : '');
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };
  const link = () => { try { return sessionStorage.getItem(K('link')) } catch (e) { return S.mem } };
  const setLink = v => { S.mem = v; try { v == null ? sessionStorage.removeItem(K('link')) : sessionStorage.setItem(K('link'), v) } catch (e) { } };
  const dshow = d => d ? String(d).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '';

  const css = document.createElement('style');
  css.textContent = `.nw{background:#ebb433;color:#3d2c00;font-size:11px;font-weight:800;padding:2px 7px;border-radius:99px;letter-spacing:.03em;vertical-align:2px}
.tab.pd{border-style:dashed;border-width:2px}.tab.pd.on{border-style:solid}
.ords{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.ord{border:1px solid var(--ln);border-radius:14px;padding:12px 14px;background:#fbfdfb;text-align:left;display:grid;gap:6px;font:inherit;color:inherit}
.ord:hover{border-color:var(--g)}.ord b{font-size:16px}.ord small{color:var(--mu);font-size:13px}.ord ul{margin:0;padding-left:18px;font-size:14px}
.ord .go{justify-self:start;background:var(--g);color:#fff;border-radius:10px;padding:7px 12px;font-weight:600;font-size:14px}
.pstrip{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.pstrip button{background:none;border:0;color:var(--g);font-weight:700;text-decoration:underline;padding:6px 0}
.pchk{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:8px}
.pchk li{border:1px solid var(--ln);border-radius:12px;padding:10px 12px;display:grid;grid-template-columns:26px 1fr;gap:2px 10px;font-size:14px}
.pchk li i{grid-row:1/3;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:800;font-size:12px;background:#eaf2ec;color:var(--mu)}
.pchk li.ok i{background:var(--ok);color:#fff}.pchk li.part i{background:var(--dv);color:#3d2c00}.pchk li small{color:var(--mu);font-size:13px}.pchk li.ex{border-style:dashed}
.pfull{background:#dff3e6;color:#1d6b3a;border-radius:10px;padding:10px 12px;font-weight:600;font-size:14px;margin-top:10px}
.pcol{display:grid;gap:14px;align-content:start;min-width:0}`;
  document.head.append(css);

  // ---------- Supabase (solo tablas nuevas)
  async function api(path, opt) {
    const r = await fetch(B + '/' + path, { ...(opt || {}), headers: { ...HD, ...((opt && opt.headers) || {}) } });
    if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 120));
    const t = r.status === 204 ? '' : await r.text(); return t ? JSON.parse(t) : null;
  }
  // Pedidos emitidos de la sucursal y sus recepciones asociadas. Si falla, se usa lo último guardado en el equipo.
  async function load(force) {
    if (!ON || !user || user.role !== 'suc' || S.loading) return;
    if (!force && Date.now() - S.at < 60000) return;
    S.loading = true;
    try {
      await flush();
      const since = new Date(Date.now() - DAYS * 864e5).toISOString(), s = encodeURIComponent(user.n);
      const [o, l] = await Promise.all([
        api(`pedidos?select=*&sucursal=eq.${s}&estado=eq.emitido&created_at=gte.${since}&order=created_at.desc`),
        api(`pedido_recepciones?select=*&sucursal=eq.${s}&created_at=gte.${since}`)]);
      S.ords = o; S.links = l; S.at = Date.now(); put(K('ords'), o); put(K('links'), l);
    } catch (e) { if (S.ords == null) { S.ords = get(K('ords')) || []; S.links = get(K('links')) || [] } }
    finally { S.loading = false }
    if (user && user.role === 'suc' && sec === 'c' && !editId && !busy()) safeRender();
  }
  // Cola de cosas para guardar (asociaciones y pedidos emitidos). Se reintenta sola, como las recepciones.
  const queue = () => get('ped_q') || [];
  const KEYS = { pedidos: 'id', pedido_recepciones: 'recepcion_id', pedido_config: 'key' };
  const idOf = it => it.t + ':' + (it.row[KEYS[it.t]] || '');
  // Cada cosa se guarda por separado: si una falla (por ejemplo, falta una tabla), las demás se guardan igual.
  async function flush() {
    const q = queue(); if (!q.length) return;
    let err = null;
    for (const it of q) {
      try {
        try { await api(it.t + '?on_conflict=' + KEYS[it.t], { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(it.row) }) }
        catch (e) { // base sin las columnas nuevas del pedido: se guarda igual, sin el detalle
          if (it.t === 'pedidos' && 'detalle' in it.row && /detalle/.test(e.message)) { const r = { ...it.row }; delete r.detalle; await api('pedidos?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(r) }) }
          else throw e
        }
        put('ped_q', queue().filter(x => idOf(x) !== idOf(it) || (x.t === 'pedido_config' && x.row.updated_at !== it.row.updated_at)));
        if (it.t === 'pedido_recepciones' && !S.links.some(l => l.recepcion_id === it.row.recepcion_id)) S.links.push(it.row);
      } catch (e) { err = e }
    }
    if (err) throw err;
  }
  function enqueue(t, row) { const it = { t, row }; put('ped_q', [...queue().filter(x => !(t === 'pedido_config' && idOf(x) === idOf(it))), it]); return flush().catch(() => { }) }

  // ---------- Qué llegó de cada pedido (sale de las recepciones de la sucursal)
  function itemsOf(o) {
    return (o.items || []).filter(x => x.tipo !== 'quita' && x.n > 0).map(x => { const m = mapOf(x.nombre); return { n: x.n, nombre: x.nombre, prod: m[0], sec: m[1], kg: x.n ? x.kg / x.n : 0 } });
  }
  function gotOf(o) {
    const its = itemsOf(o), G = its.map(() => []), extra = [], recs = new Map(all().map(r => [r.id, r]));
    const mine = [...S.links, ...queue().filter(x => x.t === 'pedido_recepciones').map(x => x.row)].filter(l => l.pedido_id === o.id);
    const seen = new Set();
    mine.forEach(l => { if (seen.has(l.recepcion_id)) return; seen.add(l.recepcion_id); const r = recs.get(l.recepcion_id); if (!r) return;
      const i = its.findIndex((x, i) => x.sec === 'c' && x.prod === r.producto && G[i].length < x.n);
      if (i >= 0) G[i].push(+r.peso_real); else extra.push({ p: r.producto, kg: +r.peso_real }) });
    const left = its.reduce((a, x, i) => a + (x.sec === 'c' ? Math.max(0, x.n - G[i].length) : 0), 0);
    return { its, G, extra, left };
  }

  // ---------- render envuelto
  const tell = () => { };
  const base = window.render;
  function safeRender() { try { window.render() } catch (e) { base() } }
  window.render = function () {
    try {
      // En la vista del pedido no se vuelve a dibujar (la app redibuja al sincronizar): así no se pierde lo que se está cargando
      const pf = document.getElementById('pedFr');
      if (user && pf && (user.role === 'adm' || sec === 'p') && pf.dataset.u === user.n) return;
      if (user && user.role === 'adm') { renderAdm(); return }
      catchSaved();
    } catch (e) { console.warn('pedido', e) }
    base.apply(this, arguments);
    try {
      if (user && user.role === 'suc') { addTab(); if (sec === 'p') showPedido(); else if (sec === 'c' && !editId) { askPedido(); load() } }
    } catch (e) { console.warn('pedido', e) }
  };

  function addTab() {
    const t = document.querySelector('.tabs'); if (!t || t.querySelector('[data-ped]')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tab pd' + (sec === 'p' ? ' on' : ''); b.dataset.ped = '1';
    b.innerHTML = '🧾 Pedido de carne <span class="nw">NUEVO</span>';
    b.onclick = () => { sec = 'p'; SSt.setItem('sec', sec); render(); scrollTo(0, 0) };
    t.append(b);
    if (sec === 'p') t.querySelectorAll('[data-sec]').forEach(x => x.classList.remove('on'));
  }
  function slot() {
    const role = user.role === 'adm' ? 'admin' : user.n;
    return `<div><iframe id="pedFr" data-u="${ex(user.n)}" title="Pedido de carne" src="pedido-proto.html?role=${encodeURIComponent(role)}" allowtransparency="true" style="display:block;width:100%;height:1400px;border:0;background:transparent"></iframe></div>`;
  }
  function showPedido() {
    const m = document.querySelector('main'); if (!m) return;
    [...m.children].slice(1).forEach(x => x.remove()); m.insertAdjacentHTML('beforeend', slot());
  }
  function renderAdm() {
    const a = document.getElementById('app'); document.body.classList.toggle('mob', vw === 'm'); sec = 'p';
    a.innerHTML = head('Administrador · Pedido de carne') + `<main>${slot()}</main>`;
    document.getElementById('out').onclick = () => { ['u', 'r', 'sec'].forEach(k => SSt.removeItem(k)); user = null; sec = 'c'; render() };
    bv();
  }
  // ---------- Pesos reales por unidad: salen de las recepciones guardadas en la base (todas las sucursales)
  // Producto de la recepción -> compra del pedido. El codillo (Paleta + otro corte) y las cajas envasadas
  // siguen con los valores fijos hasta definir cómo se calculan.
  const RMAP = { 'Media Res': 'mr', 'Parrillero': 'par', 'Cuarto': 'cua', 'Bife': 'cos', 'Asado': 'aev' };
  const RDAYS = 60;
  async function recepStats() {
    if (!ON) return null;
    const since = new Date(Date.now() - RDAYS * 864e5).toISOString().slice(0, 10);
    const rows = await api(`recepciones?select=producto,peso_remito,peso_real,f_recepcion&f_recepcion=gte.${since}&limit=5000`);
    const g = {}, byDay = {};
    rows.forEach(r => { if (r.f_recepcion) { const k = String(r.f_recepcion).slice(0, 10); byDay[k] = (byDay[k] || 0) + 1 } });
    rows.forEach(r => { const id = RMAP[r.producto], real = +r.peso_real, rem = +r.peso_remito; if (!id || !(real > 0)) return;
      (g[id] = g[id] || []).push({ real, rem, d: r.f_recepcion }) });
    const out = {}; let d0 = null, d1 = null;
    for (const id in g) { const L = g[id], R = L.map(x => x.real), M = L.filter(x => x.rem > 0).map(x => (x.rem - x.real) / x.real * 100);
      L.forEach(x => { if (x.d) { if (!d0 || x.d < d0) d0 = x.d; if (!d1 || x.d > d1) d1 = x.d } });
      out[id] = { kg: R.reduce((a, b) => a + b, 0) / R.length, n: R.length, mn: Math.min(...R), mx: Math.max(...R), mer: M.length ? M.reduce((a, b) => a + b, 0) / M.length : 0 } }
    return { stats: out, desde: d0, hasta: d1, byDay, since };
  }
  // Pedidos guardados para mostrar en la vista del pedido: el administrador ve todos; la sucursal, los suyos.
  async function sendOrds(post) {
    if (!ON || !user) return;
    const k = 'ped_allords_' + user.n;
    try {
      const w = user.role === 'adm' ? '' : '&sucursal=eq.' + encodeURIComponent(user.n);
      const r = await api('pedidos?select=*' + w + '&order=created_at.desc&limit=400');
      put(k, r); post({ cvords: r });
    } catch (e) { const c = get(k); if (c) post({ cvords: c }) }
  }
  // Mensajes del pedido (alto de la página y pedidos emitidos)
  addEventListener('message', e => {
    const f = document.getElementById('pedFr'); if (!f || e.source !== f.contentWindow || !e.data || !e.data.cvp) return;
    if (e.data.h) f.style.height = Math.max(600, e.data.h) + 'px';
    if (e.data.need === 'recep') { recepStats().then(r => { if (r) f.contentWindow.postMessage({ cvrecep: r }, '*') }).catch(() => { }); return }
    const post = m => { try { f.contentWindow.postMessage(m, '*') } catch (er) { } };
    if (e.data.need === 'cfg') { if (ON) api('pedido_config?select=key,value,updated_at').then(r => { put('ped_cfg', r); post({ cvcfg: r }) }).catch(() => { const c = get('ped_cfg'); if (c) post({ cvcfg: c }) }); return }
    if (e.data.need === 'ords') { sendOrds(post); return }
    if (e.data.save) { const v = e.data.save; if (ON && user && user.role === 'adm' && v.key) enqueue('pedido_config', { key: v.key, value: v.value, updated_at: new Date().toISOString(), updated_by: user.n }); return }
    const o = e.data.emit; if (!o || !user || user.role !== 'suc' || o.s !== user.n || !ON) return;
    enqueue('pedidos', { id: o.id || uid(), detalle: o.det || null, sucursal: user.n, dia_recepcion: o.desde || null, dias: o.dias || null, estado: 'emitido', creado_por: user.n,
      items: (o.rows || []).map(x => ({ tipo: x.kind, n: x.n, nombre: x.name, kg: x.kg, motivo: x.w || '', sugerido: x.sug ?? null, real: x.real ?? null })), created_at: new Date().toISOString() })
      .then(() => sendOrds(m => { try { f.contentWindow.postMessage(m, '*') } catch (er) { } }));
    S.at = 0;
  });

  // ---------- Recepción de Carnicería: ¿de qué pedido es?
  function askPedido() {
    const f = document.getElementById('f'); if (!f) return;
    const pendQ = queue().filter(x => x.t === 'pedidos').map(x => x.row).filter(o => o.sucursal === user.n);
    const ords = [...pendQ, ...(S.ords || [])].filter((o, i, a) => a.findIndex(x => x.id === o.id) === i);
    let v = link(); if (v && v !== 'none' && !ords.some(o => o.id === v)) { if (S.ords != null) setLink(null); v = null }
    const L = ords.filter(o => gotOf(o).left > 0 || v === o.id);
    if (!L.length && !v) return; // sin pedidos pendientes: la recepción queda exactamente como hoy
    const grid = f.parentElement, box = document.createElement('div'); box.className = 'card'; box.id = 'pedAsk';
    grid.before(box);
    const name = o => o.numero ? 'Pedido N.º ' + o.numero : 'Pedido (se está guardando)';
    if (!v) {
      grid.style.display = 'none';
      box.innerHTML = `<h2><span class="nw">NUEVO</span> ¿Esta recepción es de un pedido?</h2><div class="hint" style="margin:-8px 0 12px">Antes de cargar, elegí el pedido que estás recibiendo. Así queda registrado qué llegó de cada pedido y qué falta. El resto de la carga es igual que siempre.</div>
      <div class="ords">${L.map(o => `<button type="button" class="ord" data-lk="${ex(o.id)}"><b>${name(o)}</b><small>${o.dia_recepcion ? 'Para el ' + dshow(o.dia_recepcion) + ' · ' : ''}emitido el ${dshow((o.created_at || '').slice(0, 10))}</small><ul>${itemsOf(o).map(x => `<li>${x.n > 1 ? x.n + ' × ' : ''}${ex(x.nombre)}</li>`).join('')}</ul><span class="go">Asociar a este pedido</span></button>`).join('')}</div>
      <div style="margin-top:12px"><button type="button" class="btn o" data-lk="none">No, es una recepción sin pedido</button></div>`;
    } else if (v === 'none') {
      box.innerHTML = `<div class="pstrip"><span>📋 Recepción <b>sin pedido</b></span><button type="button" data-unlk="1">Cambiar</button></div>`;
    } else {
      const o = ords.find(x => x.id === v), g = gotOf(o);
      box.innerHTML = `<div class="pstrip"><span class="nw">PEDIDO</span><span>Recibiendo el <b>${name(o)}</b>${o.dia_recepcion ? ' · para el ' + dshow(o.dia_recepcion) : ''}</span><button type="button" data-unlk="1">Cambiar</button></div>`;
      const side = f.nextElementSibling, col = document.createElement('div'); col.className = 'pcol';
      if (side) { side.before(col); col.append(side) } else grid.append(col);
      const card = document.createElement('div'); card.className = 'card'; col.prepend(card);
      card.innerHTML = `<h2><span class="nw">PEDIDO</span> ${name(o).replace('Pedido ', '')}: qué llegó</h2><ul class="pchk">${g.its.map((x, i) => { const r = g.G[i], env = x.sec === 'e', done = r.length >= x.n;
        return `<li class="${env ? '' : done ? 'ok' : r.length ? 'part' : ''}"><i>${env ? '📦' : done ? '✓' : r.length + '/' + x.n}</i><b>${x.n > 1 ? x.n + ' × ' : ''}${ex(x.nombre)}</b><small>${env ? 'Se recibe en Envasados al vacío' : `${r.length ? 'Recibido: ' + r.map(nf).join(' + ') + ' kg · ' : ''}${x.kg ? 'esperado ≈ ' + nf(x.kg) + ' kg c/u' : ''}${x.prod === 'Paleta' ? ' · se carga como Paleta + otro corte' : ''}`}</small></li>` }).join('')}${g.extra.map(r => `<li class="ex"><i>+</i><b>${ex(r.p)}</b><small>No estaba en el pedido · ${nf(r.kg)} kg</small></li>`).join('')}</ul>${g.left ? `<div class="hint" style="margin-top:8px">Falta${g.left > 1 ? 'n' : ''} ${g.left} unidad${g.left > 1 ? 'es' : ''} de Carnicería.</div>` : '<div class="pfull">✓ Todo lo de Carnicería de este pedido ya está recibido.</div>'}`;
      // Guía: propone el próximo producto que falta y su peso esperado. No cambia nada más del formulario.
      const nx = g.its.findIndex((x, i) => x.sec === 'c' && g.G[i].length < x.n), p = document.getElementById('prod');
      if (nx >= 0 && p && !document.getElementById('pr').value) {
        const it = g.its[nx];
        if ([...p.options].some(op => op.value === it.prod) && p.value !== it.prod) { p.value = it.prod; p.dispatchEvent(new Event('change')) }
        if (it.kg) ['pr', 'pe'].forEach(i => { const e = document.getElementById(i); if (e) e.placeholder = 'esperado ≈ ' + nf(it.kg) });
      }
    }
    box.onclick = e => { const t = e.target.closest('[data-lk],[data-unlk]'); if (!t) return;
      setLink(t.dataset.unlk ? null : t.dataset.lk); render() };
  }
  // Al guardar una recepción se anota qué se guardó (sin tocar el guardado de la app).
  // Cuando aparece el registro nuevo, se lo asocia al pedido elegido en la tabla pedido_recepciones.
  document.addEventListener('submit', e => {
    try {
      if (!user || user.role !== 'suc' || e.target.id !== 'f' || editId) return;
      const v = link(); if (!v || v === 'none') return;
      S.pend = { v, ids: new Set(all().map(r => r.id)), prod: (document.getElementById('prod') || {}).value, kg: num((document.getElementById('pe') || {}).value), t: Date.now() };
    } catch (err) { }
  }, true);
  function catchSaved() {
    if (!S.pend || !user || user.role !== 'suc') return;
    if (Date.now() - S.pend.t > 120000) { S.pend = null; return }
    const nr = all().find(r => !S.pend.ids.has(r.id) && r.producto === S.pend.prod && Math.abs(+r.peso_real - S.pend.kg) < 0.05);
    if (!nr) return;
    enqueue('pedido_recepciones', { recepcion_id: nr.id, pedido_id: S.pend.v, sucursal: user.n, created_at: new Date().toISOString() });
    S.pend = null;
  }
  setInterval(() => { if (user && ON) flush().catch(() => { }) }, 60000);
  window.PEDIDO_OK = true;
  if (user) safeRender();
})();
