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
  const DAYS = 30;                       // pedidos de los últimos 30 días con algo pendiente se ofrecen al recibir
  // Producto del pedido -> producto con que se recepciona y sección (c = Carnicería, e = Envasados al vacío)
  const MAP = {
    'Media res': ['Media Res', 'c'], 'Parrillero': ['Parrillero', 'c'], 'Cuarto': ['Cuarto', 'c'],
    'Codillo': ['Paleta', 'c'], 'Bife': ['Bife', 'c'], 'Asado c/ entraña y vacío': ['Asado', 'c'],
    // Envasados al vacío: se reciben en la pestaña Envasados (una caja = su peso aproximado)
    'Caja entraña envasada 20 kg': ['03553 - SWIFT ENTRAÑA ENVASADA', 'e'], 'Caja colita envasada 20 kg': ['03549 - SWIFT COLITA CUADRIL ENVASADA', 'e'],
    'Caja vacío envasado 20 kg': ['03560 - SWIFT VACIO ENVASADO X PIEZA', 'e'], 'Caja bife angosto envasado': ['*BIFE', 'e']
  };
  const mapOf = name => MAP[name] || ['', 'e'];
  const SECN = { c: 'Carnicería', e: 'Envasados al vacío' }, CLOSE_MIN = 20;
  const matchP = (x, prod) => x.prod && (x.prod[0] === '*' ? new RegExp(x.prod.slice(1), 'i').test(prod || '') : x.prod === prod);
  // Recepciones de las dos secciones, por id (la sucursal ve las suyas; el administrador, todas)
  function recMap() {
    const m = new Map();
    try { all().forEach(r => m.set(r.id, { r, sec: 'c', kg: +r.peso_real || 0 })) } catch (e) { }
    try { if (typeof allE === 'function') allE().forEach(r => m.set(r.id, { r, sec: 'e', kg: +r.peso || 0 })) } catch (e) { }
    return m;
  }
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
.pcol{display:grid;gap:14px;align-content:start;min-width:0}
.lnkq{background:none;border:0;padding:0 2px;color:#a1241f;text-decoration:underline;font:inherit;font-size:12px;cursor:pointer}.lnkq.big{font-size:14px;font-weight:700;margin-top:10px;color:#8a5a00}
.pclose{margin-top:8px}.pclose textarea{width:100%;box-sizing:border-box;font:inherit;border:1.5px solid var(--ln);border-radius:10px;padding:8px 10px;margin-top:6px}.pcc{font-size:12.5px;font-weight:700;color:#2f7a4f;margin-top:2px}.pcc.bad{color:#a1241f}`;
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
    if (user && user.role === 'suc' && ((sec === 'c' && !editId) || (sec === 'e' && !editE)) && !busy()) safeRender();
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
  // Qué llegó de un pedido: cada recepción asociada se asigna al producto pedido que corresponde.
  // Carnicería: una recepción = una unidad. Envasados: unidades = peso / peso esperado de la caja.
  function gotOf(o, links, recs) {
    recs = recs || recMap();
    const its = itemsOf(o), G = its.map(() => []), extra = [];
    links = links || [...S.links, ...queue().filter(x => x.t === 'pedido_recepciones').map(x => x.row)];
    const seen = new Set();
    const lastL = new Map(); links.forEach(l => lastL.set(l.recepcion_id, l.pedido_id));
    links.filter(l => l.pedido_id === o.id && lastL.get(l.recepcion_id) === o.id).forEach(l => { if (seen.has(l.recepcion_id)) return; seen.add(l.recepcion_id); const q = recs.get(l.recepcion_id); if (!q) return;
      const u = q.sec === 'e' ? 0 : 1;
      const i = its.findIndex((x, i) => x.sec === q.sec && matchP(x, q.r.producto) && units(x, G[i]) < x.n);
      if (i >= 0) G[i].push({ id: q.r.id, kg: q.kg, u: q.sec === 'e' ? Math.max(1, Math.round(q.kg / (its[i].kg || q.kg || 1))) : 1 });
      else extra.push({ p: q.r.producto, kg: q.kg }) });
    const left = its.reduce((a, x, i) => a + Math.max(0, x.n - units(x, G[i])), 0), tot = its.reduce((a, x) => a + x.n, 0);
    const leftS = s => its.reduce((a, x, i) => a + (x.sec === s ? Math.max(0, x.n - units(x, G[i])) : 0), 0);
    return { its, G, extra, left, tot, got: tot - left, leftS };
  }
  const units = (x, g) => g.reduce((a, r) => a + r.u, 0);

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
      if (user && user.role === 'suc') { addTab(); if (sec === 'p') showPedido(); else if (sec === 'c' && !editId) { askPedido('c'); load() } else if (sec === 'e' && !editE) { askPedido('e'); load() } }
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
      const ds = L.map(x => x.d).filter(Boolean).sort();
      out[id] = { d0: ds[0] || null, d1: ds[ds.length - 1] || null, kg: R.reduce((a, b) => a + b, 0) / R.length, n: R.length, mn: Math.min(...R), mx: Math.max(...R), mer: M.length ? M.reduce((a, b) => a + b, 0) / M.length : 0 } }
    return { stats: out, desde: d0, hasta: d1, byDay, since };
  }
  // Pedidos guardados para mostrar en la vista del pedido: el administrador ve todos; la sucursal, los suyos.
  async function sendOrds(post) {
    if (!ON || !user) return;
    const k = 'ped_allords_' + user.n;
    try {
      const w = user.role === 'adm' ? '' : '&sucursal=eq.' + encodeURIComponent(user.n);
      const r = await api('pedidos?select=*' + w + '&order=created_at.desc&limit=400');
      let links = null;
      try { links = await api('pedido_recepciones?select=*' + w + '&limit=5000'); links = [...links, ...queue().filter(x => x.t === 'pedido_recepciones').map(x => x.row)] } catch (e) { }
      if (links) { const recs = recMap(); r.forEach(o => { try { const g = gotOf(o, links, recs); o.rec = { tot: g.tot, got: g.got, left: g.left } } catch (e) { } }) }
      put(k, r); post({ cvords: r });
    } catch (e) { const c = get(k); if (c) post({ cvords: c }) }
  }
  // Ventas diarias que carga el script de Google desde el mail de Tango (últimos 70 días).
  async function sendVentas(post) {
    if (!ON) return;
    try {
      const d0 = new Date(Date.now() - 70 * 864e5).toISOString().slice(0, 10); let out = [];
      for (let off = 0; off < 40000; off += 1000) {
        const r = await api('ventas_diarias?select=fecha,sucursal,articulo,kg,precio_costo,precio_venta&fecha=gte.' + d0 + '&order=fecha.asc,sucursal.asc,codigo.asc&limit=1000&offset=' + off);
        out = out.concat(r || []); if (!r || r.length < 1000) break;
      }
      try { put('ped_ventas', out) } catch (e) { }
      post({ cvventas: out });
    } catch (e) { const c = get('ped_ventas'); if (c) post({ cvventas: c }) }
  }
  // Mensajes del pedido (alto de la página y pedidos emitidos)
  addEventListener('message', e => {
    const f = document.getElementById('pedFr'); if (!f || e.source !== f.contentWindow || !e.data || !e.data.cvp) return;
    if (e.data.h) f.style.height = Math.max(600, e.data.h) + 'px';
    if (e.data.need === 'recep') { recepStats().then(r => { if (r) f.contentWindow.postMessage({ cvrecep: r }, '*') }).catch(() => { }); return }
    const post = m => { try { f.contentWindow.postMessage(m, '*') } catch (er) { } };
    if (e.data.need === 'cfg') { if (ON) api('pedido_config?select=key,value,updated_at').then(r => { put('ped_cfg', r); post({ cvcfg: r }) }).catch(() => { const c = get('ped_cfg'); if (c) post({ cvcfg: c }) }); return }
    if (e.data.need === 'ords') { sendOrds(post); return }
    if (e.data.need === 'ventas') { sendVentas(post); return }
    if (e.data.save) { const v = e.data.save; if (ON && user && user.role === 'adm' && v.key) enqueue('pedido_config', { key: v.key, value: v.value, updated_at: new Date().toISOString(), updated_by: user.n }); return }
    const o = e.data.emit; if (!o || !user || user.role !== 'suc' || o.s !== user.n || !ON) return;
    enqueue('pedidos', { id: o.id || uid(), detalle: o.det || null, sucursal: user.n, dia_recepcion: o.desde || null, dias: o.dias || null, estado: 'emitido', creado_por: user.n,
      items: (o.rows || []).map(x => ({ tipo: x.kind, n: x.n, nombre: x.name, kg: x.kg, motivo: x.w || '', sugerido: x.sug ?? null, real: x.real ?? null })), created_at: new Date().toISOString() })
      .then(() => sendOrds(m => { try { f.contentWindow.postMessage(m, '*') } catch (er) { } }));
    S.at = 0;
  });

  // ---------- Recepción (Carnicería o Envasados): ¿de qué pedido es? Lo que falta queda pendiente.
  function askPedido(sk) {
    const f = document.getElementById(sk === 'e' ? 'fE' : 'f'); if (!f || document.getElementById('pedAsk')) return;
    const pendQ = queue().filter(x => x.t === 'pedidos').map(x => x.row).filter(o => o.sucursal === user.n);
    const closed = new Set(pendQ.filter(o => o.estado === 'cerrado').map(o => o.id));
    const ords = [...pendQ, ...(S.ords || [])].filter((o, i, a) => !closed.has(o.id) && o.estado !== 'cerrado' && a.findIndex(x => x.id === o.id) === i);
    let v = link(); if (v && v !== 'none' && !ords.some(o => o.id === v)) { if (S.ords != null) setLink(null); v = null }
    const recs = recMap(), L = ords.filter(o => gotOf(o, null, recs).leftS(sk) > 0 || v === o.id);
    if (!L.length && !v) return; // sin pedidos pendientes en esta sección: la recepción queda exactamente como hoy
    const grid = f.parentElement, box = document.createElement('div'); box.className = 'card'; box.id = 'pedAsk';
    grid.before(box);
    const name = o => o.numero ? 'Pedido N.º ' + o.numero : 'Pedido (se está guardando)';
    if (!v) {
      grid.style.display = 'none';
      box.innerHTML = `<h2><span class="nw">PEDIDO</span> ¿Esta recepción es de un pedido?</h2><div class="hint" style="margin:-8px 0 12px">Antes de cargar, elegí el pedido que estás recibiendo. Lo que no llegue queda pendiente en el pedido hasta que se reciba.</div>
      <div class="ords">${L.map(o => { const g = gotOf(o, null, recs); return `<button type="button" class="ord" data-lk="${ex(o.id)}"><b>${name(o)}</b><small>${o.dia_recepcion ? 'Para el ' + dshow(o.dia_recepcion) + ' · ' : ''}emitido el ${dshow((o.created_at || '').slice(0, 10))}${g.got ? ' · <b style="font-size:13px;color:#8a5a00">pendiente: faltan ' + g.left + '</b>' : ''}</small><ul>${g.its.map((x, i) => { const k = Math.max(0, x.n - units(x, g.G[i])); return `<li${!k ? ' style="color:var(--mu);text-decoration:line-through"' : ''}>${x.n > 1 ? x.n + ' × ' : ''}${ex(x.nombre)}${k && k < x.n ? ' (faltan ' + k + ')' : ''}${x.sec !== sk ? ' · <small>en ' + SECN[x.sec] + '</small>' : ''}</li>` }).join('')}</ul><span class="go">Asociar a este pedido</span></button>` }).join('')}</div>
      <div style="margin-top:12px"><button type="button" class="btn o" data-lk="none">No, es una recepción sin pedido</button></div>`;
    } else if (v === 'none') {
      box.innerHTML = `<div class="pstrip"><span>📋 Recepción <b>sin pedido</b></span><button type="button" data-unlk="1">Cambiar</button></div>`;
    } else {
      const o = ords.find(x => x.id === v), g = gotOf(o, null, recs);
      box.innerHTML = `<div class="pstrip"><span class="nw">PEDIDO</span><span>Recibiendo el <b>${name(o)}</b>${o.dia_recepcion ? ' · para el ' + dshow(o.dia_recepcion) : ''}</span><button type="button" data-unlk="1">Cambiar</button></div>`;
      const side = f.nextElementSibling, col = document.createElement('div'); col.className = 'pcol';
      if (side) { side.before(col); col.append(side) } else grid.append(col);
      const card = document.createElement('div'); card.className = 'card'; col.prepend(card);
      // Recepciones ya cargadas (últimos 30 días) que podrían ser de este pedido y no están asociadas a ninguno
      const LL = [...S.links, ...queue().filter(x => x.t === 'pedido_recepciones').map(x => x.row)], last = new Map(); LL.forEach(l => last.set(l.recepcion_id, l.pedido_id));
      const linked = new Set([...last].filter(([, v]) => v).map(([k]) => k));
      const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
      const sueltas = [...recs.values()].filter(q => !linked.has(q.r.id) && (q.r.f_recepcion || '') >= since && g.its.some((x, i) => x.sec === q.sec && matchP(x, q.r.producto) && units(x, g.G[i]) < x.n))
        .sort((a, b) => (b.r.f_recepcion || '').localeCompare(a.r.f_recepcion || '')).slice(0, 8);
      card.innerHTML = `<h2><span class="nw">PEDIDO</span> ${name(o).replace('Pedido ', '')}: qué llegó</h2><ul class="pchk">${g.its.map((x, i) => { const r = g.G[i], u = units(x, r), done = u >= x.n, other = x.sec !== sk;
        return `<li class="${done ? 'ok' : u ? 'part' : ''}"><i>${done ? '✓' : u + '/' + x.n}</i><b>${x.n > 1 ? x.n + ' × ' : ''}${ex(x.nombre)}</b><small>${r.length ? 'Recibido: ' + r.map(z => `${nf(z.kg)} kg <button type="button" class="lnkq" data-unasoc="${ex(z.id)}" title="Quitar esta recepción del pedido">quitar</button>`).join(' + ') + ' · ' : ''}${x.kg ? 'esperado ≈ ' + nf(x.kg) + ' kg c/u' : ''}${other ? ' · se recibe en ' + SECN[x.sec] : ''}${x.prod === 'Paleta' ? ' · se carga como Paleta + otro corte' : ''}</small></li>` }).join('')}${g.extra.map(r => `<li class="ex"><i>+</i><b>${ex(r.p)}</b><small>No estaba en el pedido · ${nf(r.kg)} kg</small></li>`).join('')}</ul>${g.left ? `<div class="hint" style="margin-top:8px">Falta${g.left > 1 ? 'n' : ''} ${g.left} unidad${g.left > 1 ? 'es' : ''}. El pedido queda <b>pendiente</b> hasta que se reciba lo que falta.</div>
      <div class="pclose">${S.closing === o.id ? `<label for="pcm"><b>Cerrar el pedido con faltante</b><span class="hint" style="display:block">Lo que falta no va a llegar. Explicá por qué (mínimo ${CLOSE_MIN} caracteres): qué faltó y qué dijo el proveedor.</span></label><textarea id="pcm" rows="3" maxlength="400" placeholder="Ej.: El frigorífico avisó que no tiene media res hasta el lunes; se cubre con lo que hay en cámara.">${ex(S.closeTxt || '')}</textarea><div class="pcc" id="pcc"></div><div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn" data-pclose="ok" id="pcok" disabled>Cerrar pedido</button><button type="button" class="btn o" data-pclose="cancel">Cancelar</button></div>` : `<button type="button" class="lnkq big" data-pclose="open">Cerrar pedido (lo que falta no va a llegar)</button>`}</div>` : '<div class="pfull">✓ Todo lo de este pedido ya está recibido.</div>'}
      ${sueltas.length ? `<div style="margin-top:12px"><b style="font-size:14px">¿Ya cargaste algo de este pedido sin asociarlo?</b><div class="hint" style="margin:2px 0 6px">Recepciones de los últimos ${DAYS} días que no están en ningún pedido. Tocá "Asociar" para sumarla.</div><ul class="pchk">${sueltas.map(q => `<li><i>📋</i><b>${ex(q.r.producto)}</b><small>${dshow(q.r.f_recepcion)} · ${nf(q.kg)} kg · ${SECN[q.sec]} <button type="button" class="btn s" data-asoc="${ex(q.r.id)}" style="margin-left:6px;padding:4px 10px">Asociar</button></small></li>`).join('')}</ul></div>` : ''}`;
      const pcm = card.querySelector('#pcm'); if (pcm) { const upd = () => { S.closeTxt = pcm.value; const n = pcm.value.trim().length, c = card.querySelector('#pcc'); c.textContent = n < CLOSE_MIN ? 'Faltan ' + (CLOSE_MIN - n) + ' caracteres' : '✓ Motivo completo'; c.className = 'pcc' + (n < CLOSE_MIN ? ' bad' : ''); card.querySelector('#pcok').disabled = n < CLOSE_MIN }; pcm.oninput = upd; upd(); pcm.focus() }
      card.onclick = e => {
        const q = e.target.closest('[data-unasoc]');
        if (q) { if (!confirm('¿Quitar esta recepción del pedido? Vuelve a quedar como pendiente.')) return; enqueue('pedido_recepciones', { recepcion_id: q.dataset.unasoc, pedido_id: '', sucursal: user.n, created_at: new Date().toISOString() }); S.links.push({ recepcion_id: q.dataset.unasoc, pedido_id: '', sucursal: user.n }); render(); return }
        const c = e.target.closest('[data-pclose]');
        if (c) { const a = c.dataset.pclose;
          if (a === 'open') { S.closing = o.id; S.closeTxt = ''; render(); return }
          if (a === 'cancel') { S.closing = null; render(); return }
          if (a === 'ok') { const m = (S.closeTxt || '').trim(); if (m.length < CLOSE_MIN) return;
            const row = { ...o }; delete row.rec; row.estado = 'cerrado'; row.detalle = { ...(o.detalle || {}), cierre: { motivo: m, por: user.n, fecha: new Date().toISOString(), faltaban: g.left } };
            enqueue('pedidos', row); S.ords = (S.ords || []).filter(x => x.id !== o.id); S.closing = null; S.closeTxt = ''; setLink(null); render(); return } }
        const b = e.target.closest('[data-asoc]'); if (!b) return; b.disabled = true;
        enqueue('pedido_recepciones', { recepcion_id: b.dataset.asoc, pedido_id: o.id, sucursal: user.n, created_at: new Date().toISOString() });
        S.links.push({ recepcion_id: b.dataset.asoc, pedido_id: o.id, sucursal: user.n }); render() };
      // Guía: propone el próximo producto que falta de esta sección y su peso esperado.
      const nx = g.its.findIndex((x, i) => x.sec === sk && units(x, g.G[i]) < x.n);
      if (nx >= 0) { const it = g.its[nx];
        if (sk === 'c') { const p = document.getElementById('prod');
          if (p && !document.getElementById('pr').value) {
            if ([...p.options].some(op => op.value === it.prod) && p.value !== it.prod) { p.value = it.prod; p.dispatchEvent(new Event('change')) }
            if (it.kg) ['pr', 'pe'].forEach(i => { const e = document.getElementById(i); if (e) e.placeholder = 'esperado ≈ ' + nf(it.kg) }) }
        } else { const p = document.getElementById('ep'), k = document.getElementById('ekg');
          if (p && k && !k.value) { if (it.prod[0] !== '*' && [...p.options].some(op => op.value === it.prod) && p.value !== it.prod) { p.value = it.prod; p.dispatchEvent(new Event('change')) }
            if (it.kg) k.placeholder = 'esperado ≈ ' + nf(it.kg) + ' kg por caja' } }
      }
    }
    box.onclick = e => { const t = e.target.closest('[data-lk],[data-unlk]'); if (!t) return;
      setLink(t.dataset.unlk ? null : t.dataset.lk); render() };
  }
  // Al guardar una recepción se anota qué se guardó (sin tocar el guardado de la app).
  // Cuando aparece el registro nuevo, se lo asocia al pedido elegido en la tabla pedido_recepciones.
  document.addEventListener('submit', e => {
    try {
      if (!user || user.role !== 'suc') return;
      const sk = e.target.id === 'f' ? 'c' : e.target.id === 'fE' ? 'e' : null; if (!sk || (sk === 'c' ? editId : editE)) return;
      const v = link(); if (!v || v === 'none') return;
      S.pend = sk === 'c' ? { sk, v, ids: new Set(all().map(r => r.id)), prod: (document.getElementById('prod') || {}).value, kg: num((document.getElementById('pe') || {}).value), t: Date.now() }
        : { sk, v, ids: new Set(allE().map(r => r.id)), prod: (document.getElementById('ep') || {}).value, kg: num((document.getElementById('ekg') || {}).value), t: Date.now() };
    } catch (err) { }
  }, true);
  function catchSaved() {
    if (!S.pend || !user || user.role !== 'suc') return;
    if (Date.now() - S.pend.t > 120000) { S.pend = null; return }
    const nr = S.pend.sk === 'e' ? allE().find(r => !S.pend.ids.has(r.id) && (S.pend.prod === '__o' || r.producto === S.pend.prod) && Math.abs(+r.peso - S.pend.kg) < 0.05)
      : all().find(r => !S.pend.ids.has(r.id) && r.producto === S.pend.prod && Math.abs(+r.peso_real - S.pend.kg) < 0.05);
    if (!nr) return;
    enqueue('pedido_recepciones', { recepcion_id: nr.id, pedido_id: S.pend.v, sucursal: user.n, created_at: new Date().toISOString() });
    S.pend = null;
  }
  setInterval(() => { if (user && ON) flush().catch(() => { }) }, 60000);
  window.PEDIDO_OK = true;
  if (user) safeRender();
})();
