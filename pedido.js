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
  css.textContent += `
#pedAsk .npc h2{margin:0;font-size:20px}.ntop{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}.nchip{font-size:12.5px;font-weight:800;border-radius:99px;padding:4px 12px}.nchip.pend{background:#faeeda;color:#7a4a00}.nchip.okc{background:#dff3e6;color:#1d6b3a}
.nlk{margin-left:auto;background:none;border:0;color:var(--g);font-weight:700;text-decoration:underline;font:inherit;font-weight:700;cursor:pointer;padding:6px 0}
.nprog{height:10px;background:#eef2ef;border-radius:99px;overflow:hidden;margin:14px 0 4px}.nprog i{display:block;height:100%;background:#2f9a6a;border-radius:99px}
.nits{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:10px;margin-top:14px}
.nit{display:flex;gap:12px;align-items:flex-start;border:1px solid var(--ln);border-radius:14px;padding:12px;background:#fff;flex-wrap:wrap}.nit>i{font-style:normal;font-weight:800;font-size:13px;border-radius:10px;min-width:44px;text-align:center;padding:6px 0;background:#f1f3f2;color:#5d6b63}
.nit.n-ok{background:#f1faf5;border-color:#bfe5cf}.nit.n-ok>i{background:#dff3e6;color:#1d6b3a}.nit.n-pa>i{background:#faeeda;color:#7a4a00}.nit.n-lo>i{background:#fcebeb;color:#791f1f}.nit .nib>b{color:#1b2a22!important}.nit.ex{border-style:dashed}
.nib{flex:1;min-width:150px}.nib b{display:block}.nib small{color:var(--mu);font-size:13px;line-height:1.45;display:block}.nib small b{display:inline}.nfal{color:#7a4a00}.nlo{color:#a32d2d}
.ned{display:flex;align-items:center;gap:6px;margin-left:auto}.ned span{font-size:12px;color:var(--mu)}.ned button{width:36px;height:36px;border:1px solid var(--ln);border-radius:10px;background:#fff;font-size:18px;cursor:pointer}.ned button:disabled{opacity:.3}.ned b{min-width:22px;text-align:center;font-size:16px}.ned b.chg{color:#854f0b}
.nokb{margin-left:auto;font-size:12px;font-weight:800;color:#1d6b3a;background:#dff3e6;border-radius:99px;padding:4px 10px;white-space:nowrap}
.nacts{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px}.nbred{background:#fff!important;border:1.5px solid #e9a3a3!important;color:#a32d2d!important}.ndel{background:#a32d2d!important;border-color:#a32d2d!important;color:#fff!important}.nacts .btn:disabled{opacity:.45}
.npn{border-radius:14px;padding:16px;margin-top:16px}.npn.red{border:1.5px solid #f09595;background:#fffafa}.npn.grn{border:1.5px solid #9fe1cb;background:#fbfffd}.npn h3{margin:0 0 2px;font-size:17px}
.nttl{font-weight:800;font-size:14px;margin:14px 0 6px}.nus{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:8px}
.nu{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1.5px solid var(--ln);background:#fff;border-radius:12px;font-weight:600;cursor:pointer}.nu input{width:20px;height:20px;accent-color:#a32d2d;flex:none}.nu small{margin-left:auto;color:var(--mu);font-weight:700;white-space:nowrap}.nu.on{border-color:#f09595;background:#fdeeee}.nu.on small{color:#a32d2d}
.nmot{display:flex;flex-wrap:wrap;gap:8px}.nmot button{border:1.5px solid var(--ln);border-radius:99px;padding:8px 14px;font:inherit;font-weight:600;font-size:14px;background:#fff;cursor:pointer;color:inherit}.nmot button.on{background:var(--g);color:#fff;border-color:var(--g)}
#pmt{width:100%;box-sizing:border-box;margin-top:10px;border:1.5px solid var(--ln);border-radius:12px;padding:10px 12px;font:inherit}
.nlst{margin:0;padding-left:20px;font-size:15px;line-height:1.7}.nres{background:#f3f6f4;border-radius:12px;padding:12px 14px;margin-top:12px;font-size:14px}
.nhist{font-size:13px;color:var(--mu);border-left:3px solid var(--ln);padding-left:10px;margin-top:14px;display:grid;gap:6px;line-height:1.45}
.nits[hidden]{display:none}.nsue{margin-top:14px;border:1px solid var(--ln);border-radius:12px;padding:4px 12px 8px}.nsuh{width:100%;display:flex;justify-content:space-between;gap:10px;align-items:center;background:none;border:0;padding:8px 0 4px;font:inherit;font-weight:700;font-size:14px;color:inherit;cursor:pointer;text-align:left}.nsuh u{color:var(--g)}.nsuc{font-weight:600;color:var(--mu);font-size:13px;white-space:nowrap}.naddr{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.naddr select{width:auto!important;flex:0 1 340px;min-height:40px;border:1.5px solid var(--ln);border-radius:10px;padding:6px 10px;font:inherit;max-width:100%}.ntag{font-size:11px;font-weight:800;background:#faeeda;color:#7a4a00;border-radius:99px;padding:1px 7px;margin-left:4px}.nadd td{background:#fffbf3}.ordb{display:flex;gap:8px;flex-wrap:wrap}.ord .go2{background:#fff;color:var(--g);border:1.5px solid var(--g);border-radius:10px;padding:6px 12px;font:inherit;font-weight:600;font-size:14px;cursor:pointer}.ord .go{border:0;cursor:pointer;font:inherit;font-weight:600}
.netb{width:100%;border-collapse:collapse;margin-top:14px;font-size:15px}.netb th{font-size:12.5px;color:var(--mu);font-weight:700;text-align:center;padding:8px;border-bottom:1px solid var(--ln)}.netb th:first-child,.netb td:first-child{text-align:left}.netb td{text-align:center;padding:10px 8px;border-bottom:1px solid #edf1ee}.netb .ned{margin:0;display:inline-flex}.netb b.chg{color:#854f0b}.nold{color:var(--mu);font-size:13px}.nokt{color:#1d6b3a;font-weight:700;font-size:13px}
@media(max-width:600px){.nlk{margin-left:0}.netb{font-size:13.5px}.netb th,.netb td{padding:8px 3px}.netb .ned button{width:30px;height:30px}}`;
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
    return (o.items || []).map((x, k) => ({ x, k })).filter(({ x }) => x.tipo !== 'quita' && x.n > 0).map(({ x, k }) => { const m = mapOf(x.nombre); return { k, n: x.n, nombre: x.nombre, prod: m[0], sec: m[1], kg: x.n ? x.kg / x.n : 0 } });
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
      else extra.push({ id: q.r.id, p: q.r.producto, kg: q.kg }) });
    const rem = { ...((o.detalle && o.detalle.perdidas) || {}) }, lost = its.map((x, i) => { const t = Math.min(Math.max(0, x.n - units(x, G[i])), rem[x.nombre] || 0); rem[x.nombre] = (rem[x.nombre] || 0) - t; return t });
    const pendI = i => Math.max(0, its[i].n - units(its[i], G[i]) - lost[i]);
    const left = its.reduce((a, x, i) => a + pendI(i), 0), tot = its.reduce((a, x) => a + x.n, 0), lostT = lost.reduce((a, b) => a + b, 0);
    const leftS = s => its.reduce((a, x, i) => a + (x.sec === s ? pendI(i) : 0), 0);
    return { its, G, extra, left, tot, got: tot - left - lostT, lost, lostT, pendI, leftS };
  }
  const units = (x, g) => g.reduce((a, r) => a + r.u, 0);
  // ---------- Editar lo que falta / dar unidades por perdidas / cerrar (encargado de la sucursal o administrador)
  const MOT = { e: ['El proveedor no tiene stock', 'Cambió la venta esperada', 'Error al cargar el pedido', 'Llegó otro producto en su lugar', 'Otro'] }; MOT.c = MOT.e;
  const KGU = { 'Media res': 94.8, 'Parrillero': 54.5, 'Cuarto': 37.8, 'Codillo': 31.3, 'Bife': 17.5, 'Asado c/ entraña y vacío': 15.9, 'Caja entraña envasada 20 kg': 20.35, 'Caja colita envasada 20 kg': 20, 'Caja vacío envasado 20 kg': 20, 'Caja bife angosto envasado': 20 };
  const motOk = (m, t) => m != null && (m !== 'Otro' || (t || '').trim().length >= CLOSE_MIN);
  const motTxt = (m, t) => { t = (t || '').trim(); return m === 'Otro' ? t : m + (t ? ': ' + t : '') };
  const canEditOrd = o => !!user && (user.role === 'adm' || (user.role === 'suc' && o.sucursal === user.n));
  // act: { kind: 'edit', cambios: [{ k, pend }], motivo } | { kind: 'baja', unidades: [{ k, n }], motivo }
  function applyAct(o, act) {
    const row = JSON.parse(JSON.stringify(o)); delete row.rec; const g = gotOf(o);
    const det = row.detalle = { ...(row.detalle || {}) }; if (det.orig == null) det.orig = (o.items || []).filter(x => x.tipo !== 'quita').reduce((a, x) => a + (+x.n || 0), 0); const _d = det, lost = det.perdidas = { ...(det.perdidas || {}) }, hist = det.hist = [...(det.hist || [])], txt = [], now = new Date().toISOString();
    if (act.kind === 'edit') (act.cambios || []).forEach(c => { const i = g.its.findIndex(x => x.k === c.k); if (i < 0) return; const it = row.items[c.k], old = it.n, nn = units(g.its[i], g.G[i]) + g.lost[i] + Math.max(0, Math.round(c.pend));
      if (nn === old) return; it.kg = old ? it.kg / old * nn : it.kg; it.n = nn; if (it.real != null) it.real = nn; txt.push(it.nombre + ': ' + old + ' → ' + nn) });
    let red = 0; (act.cambios || []).forEach(c => { const i = g.its.findIndex(x => x.k === c.k); if (i >= 0 && c.pend < g.pendI(i)) red += g.pendI(i) - c.pend });
    if (act.kind === 'edit') (act.adds || []).forEach(a => { const n = Math.max(0, Math.round(a.n)); if (!n || !MAP[a.nombre]) return; row.items.push({ tipo: 'extra', n, nombre: a.nombre, kg: (a.kg || KGU[a.nombre] || 0) * n, motivo: act.motivo, sugerido: 0, real: n, agregado: now }); txt.push('Se agregó: ' + n + ' × ' + a.nombre) });
    if (act.kind === 'baja') (act.unidades || []).forEach(u => { const i = g.its.findIndex(x => x.k === u.k); if (i < 0) return; const n = Math.min(Math.max(0, Math.round(u.n)), g.pendI(i)); if (!n) return; lost[g.its[i].nombre] = (lost[g.its[i].nombre] || 0) + n; txt.push(n + ' × ' + g.its[i].nombre) });
    if (!txt.length) return null;
    const g2 = gotOf(row), cierra = g2.left === 0 && (g2.lostT > 0 || red > 0);
    hist.push({ t: cierra ? 'cierre' : act.kind === 'edit' ? 'edit' : 'baja', fecha: now, por: user.n, motivo: act.motivo, txt });
    if (cierra) { row.estado = 'cerrado'; det.cierre = { motivo: act.motivo, por: user.n, fecha: now, faltaban: g2.lostT + red } }
    return row;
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
      const qp = queue().filter(x => x.t === 'pedidos').map(x => x.row); r.forEach((o, i) => { const q = qp.find(x => x.id === o.id); if (q) r[i] = { ...q, numero: q.numero || o.numero } });
      if (links) { const recs = recMap(); r.forEach(o => { try { const g = gotOf(o, links, recs); o.rec = { tot: g.tot, got: g.got, left: g.left, lost: g.lostT, recs: [...g.G.flat(), ...g.extra].map(z => { const q = recs.get(z.id); return q ? { f: q.r.f_recepcion || '', c: q.r.created_at || '', resp: q.r.responsable || '', p: q.r.producto || '', prov: q.r.proveedor || '', kg: q.kg, t: q.r.temp ?? null, sec: q.sec } : null }).filter(Boolean), its: g.its.map((x, i) => ({ k: x.k, nombre: x.nombre, n: x.n, got: units(x, g.G[i]), lost: g.lost[i], sec: x.sec })) } } catch (e) { } }) }
      S.all = r; try { put(k, r) } catch (e) { } post({ cvords: r, can: user.role === 'adm' ? '*' : user.n });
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
    if (e.data.anul) { if (!user) return; const a = e.data.anul; try { const L0 = S.all || get('ped_allords_' + user.n) || [], o = L0.find(x => x.id === a.id);
      const bad = () => post({ cvupd: { id: a.id, ok: false, msg: 'No se pudo anular el pedido' } });
      if (!o || !ON || user.role !== 'adm' || o.estado === 'anulado' || !motOk(a.mot, a.txt)) return bad();
      const g = gotOf(o); if (g.got > 0 || g.extra.length) return post({ cvupd: { id: a.id, ok: false, msg: 'No se puede anular: tiene recepciones asociadas' } });
      const row = JSON.parse(JSON.stringify(o)); delete row.rec; const now = new Date().toISOString(), m = motTxt(a.mot, a.txt);
      row.estado = 'anulado'; row.detalle = { ...(row.detalle || {}) }; row.detalle.anulado = { motivo: m, por: user.n, fecha: now }; row.detalle.hist = [...(row.detalle.hist || []), { t: 'anul', fecha: now, por: user.n, motivo: m, txt: [] }];
      S.ords = (S.ords || []).filter(x => x.id !== row.id); if (S.all) S.all = S.all.map(x => x.id === row.id ? { ...row, rec: x.rec } : x); enqueue('pedidos', row).then(() => sendOrds(post)); post({ cvupd: { id: a.id, ok: true, anulado: true } }) } catch (er) { console.log('anular', er); post({ cvupd: { id: a.id, ok: false, msg: 'No se pudo anular: ' + (er.message || er) } }) } return }
    if (e.data.upd) { if (!user) return; const a = e.data.upd, L0 = S.all || get('ped_allords_' + user.n) || [], o = L0.find(x => x.id === a.id) || (S.ords || []).find(x => x.id === a.id);
      if (!o || !ON || !canEditOrd(o) || o.estado === 'cerrado' || o.estado === 'anulado' || !motOk(a.mot, a.txt)) { post({ cvupd: { id: a.id, ok: false } }); return }
      const row = applyAct(o, { kind: a.kind, cambios: a.cambios, adds: a.adds, unidades: a.unidades, motivo: motTxt(a.mot, a.txt) }); if (!row) { post({ cvupd: { id: a.id, ok: false } }); return }
      S.ords = (S.ords || []).map(x => x.id === row.id ? row : x);
      enqueue('pedidos', row).then(() => sendOrds(post)); post({ cvupd: { id: a.id, ok: true, cerrado: row.estado === 'cerrado' } }); return }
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
    const closed = new Set(pendQ.filter(o => o.estado === 'cerrado' || o.estado === 'anulado').map(o => o.id));
    const ords = [...pendQ, ...(S.ords || [])].filter((o, i, a) => !closed.has(o.id) && o.estado !== 'cerrado' && o.estado !== 'anulado' && a.findIndex(x => x.id === o.id) === i);
    let v = link(); if (v && v !== 'none' && !ords.some(o => o.id === v)) { if (S.ords != null) setLink(null); v = null }
    const recs = recMap(), L = ords.filter(o => gotOf(o, null, recs).leftS(sk) > 0 || v === o.id);
    const mv = !v && S.pview && ords.some(o => o.id === S.pview) ? S.pview : null; if (!mv) S.pview = null;
    if (!L.length && !v) return; // sin pedidos pendientes en esta sección: la recepción queda exactamente como hoy
    const grid = f.parentElement, box = document.createElement('div'); box.className = 'card'; box.id = 'pedAsk';
    grid.before(box);
    const name = o => o.numero ? 'Pedido N.º ' + o.numero : 'Pedido (se está guardando)';
    if (!v && !mv) {
      grid.style.display = 'none';
      box.innerHTML = `<h2><span class="nw">PEDIDO</span> ¿Esta recepción es de un pedido?</h2><div class="hint" style="margin:-8px 0 12px">Antes de cargar, elegí el pedido que estás recibiendo. Lo que no llegue queda pendiente en el pedido hasta que se reciba.</div>
      <div class="ords">${L.map(o => { const g = gotOf(o, null, recs); return `<div class="ord"><b>${name(o)}</b><small>${o.dia_recepcion ? 'Para el ' + dshow(o.dia_recepcion) + ' · ' : ''}emitido el ${dshow((o.created_at || '').slice(0, 10))}${g.got ? ' · <b style="font-size:13px;color:#8a5a00">pendiente: faltan ' + g.left + '</b>' : ''}</small><ul>${g.its.map((x, i) => { const k = Math.max(0, x.n - units(x, g.G[i])); return `<li${!k ? ' style="color:var(--mu);text-decoration:line-through"' : ''}>${x.n > 1 ? x.n + ' × ' : ''}${ex(x.nombre)}${k && k < x.n ? ' (faltan ' + k + ')' : ''}${x.sec !== sk ? ' · <small>en ' + SECN[x.sec] + '</small>' : ''}</li>` }).join('')}</ul><div class="ordb"><button type="button" class="go" data-lk="${ex(o.id)}">Asociar a este pedido</button>${canEditOrd(o) ? `<button type="button" class="go2" data-pview="${ex(o.id)}">✎ Editar o cerrar</button>` : ''}</div></div>` }).join('')}</div>
      <div style="margin-top:12px"><button type="button" class="btn o" data-lk="none">No, es una recepción sin pedido</button></div>`;
    } else if (v === 'none') {
      box.innerHTML = `<div class="pstrip"><span>📋 Recepción <b>sin pedido</b></span><button type="button" data-unlk="1">Cambiar</button></div>`;
    } else {
      if (mv) grid.style.display = 'none';
      const o = ords.find(x => x.id === (v || mv)), g = gotOf(o, null, recs);
      // Recepciones ya cargadas (últimos 30 días) que podrían ser de este pedido y no están asociadas a ninguno
      const LL = [...S.links, ...queue().filter(x => x.t === 'pedido_recepciones').map(x => x.row)], last = new Map(); LL.forEach(l => last.set(l.recepcion_id, l.pedido_id));
      const linked = new Set([...last].filter(([, v]) => v).map(([k]) => k));
      const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
      const emit0 = (o.created_at || '').slice(0, 10), sueltas = [...recs.values()].filter(q => !linked.has(q.r.id) && (q.r.f_recepcion || '') >= since && (!emit0 || (q.r.f_recepcion || '') >= emit0) && g.its.some((x, i) => x.sec === q.sec && matchP(x, q.r.producto) && g.pendI(i) > 0))
        .sort((a, b) => (b.r.f_recepcion || '').localeCompare(a.r.f_recepcion || '')).slice(0, 8);
      const pm = S.pm && S.pm.id === o.id ? S.pm : null, can = canEditOrd(o) && g.left > 0;
      const stC = g.left ? ['pend', 'Pendiente · faltan ' + g.left] : ['okc', 'Completo'];
      const tile = (x, i) => { const r = g.G[i], u = units(x, r), l = g.lost[i], p = g.pendI(i), done = !p && !l, other = x.sec !== sk;
        const ed = false && pm && pm.mode === 'e' ? (p > 0 || pm.pend[x.k] != null ? (() => { const v = pm.pend[x.k] ?? p; return `<div class="ned"><span>Faltan</span><button type="button" data-ped="${x.k}" data-d="-1"${v <= 0 ? ' disabled' : ''} aria-label="Restar">−</button><b${v !== p ? ' class="chg"' : ''}>${v}</b><button type="button" data-ped="${x.k}" data-d="1" aria-label="Sumar">+</button></div>` })() : '<span class="nokb">✓ completo</span>') : '';
        return `<div class="nit ${done ? 'n-ok' : u ? 'n-pa' : l && !p ? 'n-lo' : 'n-no'}"><i>${done ? '✓' : u + '/' + x.n}</i><div class="nib"><b>${x.n > 1 ? x.n + ' × ' : ''}${ex(x.nombre)}</b><small>${r.length ? 'Recibido: ' + u + ' · ' + nf(r.reduce((a, z) => a + (+z.kg || 0), 0)) + ' kg' : 'Nada recibido todavía'}${p ? ' · <b class="nfal">faltan ' + p + '</b>' : ''}${l ? ' · <b class="nlo">' + l + ' no llega' + (l > 1 ? 'n' : '') + '</b>' : ''}${x.kg && p ? ' · esperado ≈ ' + nf(x.kg) + ' kg c/u' : ''}${other ? ' · se recibe en ' + SECN[x.sec] : ''}${x.prod === 'Paleta' ? ' · se carga como Paleta + otro corte' : ''}</small></div>${ed}</div>` };
      const mots = (k, m) => `<div class="nmot">${MOT[k].map(t => `<button type="button" data-pmot="${ex(t)}" class="${m === t ? 'on' : ''}">${t}</button>`).join('')}</div><textarea id="pmt" rows="2" maxlength="400" placeholder="${m === 'Otro' ? 'Contá qué pasó (mínimo ' + CLOSE_MIN + ' caracteres)' : 'Detalle (opcional)'}">${ex(pm.txt || '')}</textarea><div class="pcc" id="pmc"></div>`;
      const etab = pm && pm.mode === 'e' ? `<table class="netb"><thead><tr><th>Producto</th><th>Pedido</th><th>Llegó</th><th>Falta</th><th>El pedido queda en</th></tr></thead><tbody>${g.its.map((x, i) => { const u = units(x, g.G[i]), l = g.lost[i], p = g.pendI(i), v2 = pm.pend[x.k] ?? p, ch = v2 !== p;
        return `<tr><td>${ex(x.nombre)}${l ? `<br><small class="nlo">${l} no llega${l > 1 ? 'n' : ''}</small>` : ''}</td><td>${x.n}</td><td>${u}</td><td>${p > 0 || ch ? `<span class="ned"><button type="button" data-ped="${x.k}" data-d="-1"${v2 <= 0 ? ' disabled' : ''} aria-label="Restar">−</button><b${ch ? ' class="chg"' : ''}>${v2}</b><button type="button" data-ped="${x.k}" data-d="1" aria-label="Sumar">+</button></span>` : '<span class="nokt">✓ llegó todo</span>'}</td><td><b${ch ? ' class="chg"' : ''}>${x.n - p + v2}</b>${ch ? ` <s class="nold">${x.n}</s>` : ''}</td></tr>` }).join('')}${Object.entries(pm.add).map(([nm, n]) => `<tr class="nadd"><td>${ex(nm)} <span class="ntag">nuevo</span></td><td>–</td><td>–</td><td><span class="ned"><button type="button" data-padd="${ex(nm)}" data-d="-1" aria-label="Restar">−</button><b class="chg">${n}</b><button type="button" data-padd="${ex(nm)}" data-d="1" aria-label="Sumar">+</button></span></td><td><b class="chg">${n}</b></td></tr>`).join('')}</tbody></table>` : '';
      let panel = '';
      if (pm && pm.mode === 'c') panel = `<div class="npn red"><h3>Cerrar pedido</h3><div class="hint">Se cierra con todo lo que falta. Si solo una parte no va a llegar, usá <b>Editar lo que falta</b>.</div><div class="nttl">Esto no va a llegar</div><ul class="nlst">${g.its.map((x, i) => g.pendI(i) ? `<li><b>${g.pendI(i)} × ${ex(x.nombre)}</b></li>` : '').join('')}</ul><div class="nttl">¿Por qué?</div>${mots('c', pm.mot)}<div class="nres" id="pms"></div><div class="nacts"><button type="button" class="btn ndel" id="pmok" data-pm="ok">Confirmar</button><button type="button" class="btn o" data-pm="x">Cancelar</button></div></div>`;
      if (pm && pm.mode === 'e') panel = `<div class="npn grn"><h3>Editar o cerrar pedido</h3><div class="hint">Cambiá la columna <b>Falta</b> o sumá productos. Lo que ya llegó no se toca. Si dejás todo en 0, el pedido se cierra.</div>${etab}<div class="naddr"><select id="paddsel" aria-label="Producto para agregar"><option value="">+ Agregar producto…</option>${Object.keys(MAP).filter(nm => !g.its.some(x => x.nombre === nm && g.pendI(g.its.indexOf(x)) > 0) && !pm.add[nm]).map(nm => `<option>${ex(nm)}</option>`).join('')}</select><button type="button" class="btn o s" data-paddgo="1">Agregar</button></div><div class="nttl">Motivo del cambio (obligatorio)</div>${mots('e', pm.mot)}<div class="nres" id="pms"></div><div class="nacts"><button type="button" class="btn" id="pmok" data-pm="ok">Guardar cambios</button><button type="button" class="btn o" data-pm="x">Cancelar</button></div></div>`;
      const hist = ((o.detalle && o.detalle.hist) || []).slice().reverse();
      box.innerHTML = `<div class="npc"><div class="ntop"><span class="nw">PEDIDO</span><h2>${mv ? name(o) : 'Recibiendo el ' + name(o)}</h2><span class="hint">${o.dia_recepcion ? 'para el ' + dshow(o.dia_recepcion) + ' · ' : ''}emitido el ${dshow((o.created_at || '').slice(0, 10))}</span><span class="nchip ${stC[0]}">${stC[1]}</span>${mv ? '<button type="button" class="nlk" data-pview="">← Volver a la lista</button>' : '<button type="button" class="nlk" data-unlk="1">Cambiar pedido</button>'}</div>
      <div class="nprog"><i style="width:${g.tot ? Math.round(g.got / g.tot * 100) : 0}%"></i></div><div class="hint">Llegó ${g.got} de ${g.tot} unidad${g.tot === 1 ? '' : 'es'}${g.lostT ? ' · ' + g.lostT + ' no llega' + (g.lostT > 1 ? 'n' : '') : ''}</div>
      <div class="nits"${pm && pm.mode === 'e' ? ' hidden' : ''}>${g.its.map(tile).join('')}${g.extra.map(r => `<div class="nit ex"><i>+</i><div class="nib"><b>${ex(r.p)}</b><small>No estaba en el pedido · ${nf(r.kg)} kg</small></div></div>`).join('')}</div>
      ${panel || (can ? `<div class="nacts"><button type="button" class="btn o" data-pm="e">✎ Editar o cerrar pedido</button><span class="hint">Si lo que falta todavía puede llegar, no hagas nada: el pedido queda pendiente.</span></div>` : g.left ? '' : '<div class="pfull">✓ Todo lo de este pedido ya llegó.</div>')}
      ${hist.length ? `<div class="nhist">${hist.map(x => `<div><b>${x.t === 'edit' ? 'Editado' : x.t === 'cierre' ? 'Cerrado' : 'Marcado como que no llega'}</b> por ${ex(x.por)} · ${dshow(x.fecha)} ${String(x.fecha || '').slice(11, 16)} · ${ex(x.motivo)}<br>${x.txt.map(ex).join(' · ')}</div>`).join('')}</div>` : ''}
      ${sueltas.length && !mv ? `<div class="nsue"><button type="button" class="nsuh" data-psue="1" aria-expanded="${!!S.sueOpen}"><span>¿Ya recepcionaste algo de este pedido? <u>Tocá acá</u></span><span class="nsuc">${sueltas.length} recepci${sueltas.length === 1 ? 'ón' : 'ones'} ${S.sueOpen ? '▾' : '▸'}</span></button>${S.sueOpen ? `<div class="hint" style="margin:6px 0">Recepciones cargadas desde que se emitió el pedido que no están en ningún pedido. Tocá "Asociar" para sumarla.</div><ul class="pchk">${sueltas.map(q => `<li><i>📋</i><b>${ex(q.r.producto)}</b><small>${dshow(q.r.f_recepcion)} · ${nf(q.kg)} kg · ${SECN[q.sec]} <button type="button" class="btn s" data-asoc="${ex(q.r.id)}" style="margin-left:6px;padding:4px 10px">Asociar</button></small></li>`).join('')}</ul>` : ''}</div>` : ''}</div>`;
      // Estado del panel: motivo, texto, resumen y botón (sin redibujar mientras se escribe)
      const ctl = () => { if (!pm) return; const t = (pm.txt || '').trim(), c = box.querySelector('#pmc'), s = box.querySelector('#pms'), b = box.querySelector('#pmok');
        if (c) { c.textContent = pm.mot === 'Otro' ? (t.length < CLOSE_MIN ? 'Faltan ' + (CLOSE_MIN - t.length) + ' caracteres' : '✓ Motivo completo') : ''; c.className = 'pcc' + (pm.mot === 'Otro' && t.length < CLOSE_MIN ? ' bad' : '') }
        let ok = motOk(pm.mot, pm.txt), msg = '';
        if (pm.mode === 'c') { msg = 'El pedido queda <b>Cerrado con faltante</b>: no llega' + (g.left > 1 ? 'n <b>' + g.left + ' unidades</b>.' : ' <b>1 unidad</b>.'); if (b) b.textContent = 'Cerrar pedido' }
        else { const ch = g.its.map((x, i) => pm.pend[x.k] != null && pm.pend[x.k] !== g.pendI(i) ? ex(x.nombre) + ': ' + x.n + ' → ' + (x.n - g.pendI(i) + pm.pend[x.k]) : '').filter(Boolean).concat(Object.entries(pm.add).map(([nm, n]) => 'se agrega ' + n + ' × ' + ex(nm)));
          const nl = g.its.reduce((a, x, i) => a + (pm.pend[x.k] ?? g.pendI(i)), 0) + Object.values(pm.add).reduce((a, b) => a + b, 0), cl = ch.length && nl === 0;
          msg = ch.length ? 'Cambios: <b>' + ch.join(' · ') + '</b><br>' + (cl ? 'Con esto el pedido queda <b>Cerrado con faltante</b>.' : 'El pedido sigue <b>pendiente</b>: faltan ' + nl + '.') : 'Todavía no cambiaste nada.'; ok = ok && ch.length > 0; if (b) b.textContent = cl ? 'Guardar y cerrar pedido' : 'Guardar cambios'; if (b) b.classList.toggle('ndel', !!cl) }
        if (s) s.innerHTML = msg; if (b) b.disabled = !ok };
      ctl();
      const ta = box.querySelector('#pmt'); if (ta) ta.oninput = () => { pm.txt = ta.value; ctl() };
      box.addEventListener('change', e => { const c = e.target.closest('[data-pu]'); if (!c || !pm) return; const [k, j] = c.dataset.pu.split('|').map(Number); (pm.sel[k] = pm.sel[k] || [])[j] = c.checked; render() });
      box.addEventListener('click', e => {
        const q = e.target.closest('[data-unasoc]');
        if (q) { if (!confirm('¿Quitar esta recepción del pedido? Vuelve a quedar como pendiente.')) return; enqueue('pedido_recepciones', { recepcion_id: q.dataset.unasoc, pedido_id: '', sucursal: user.n, created_at: new Date().toISOString() }); S.links.push({ recepcion_id: q.dataset.unasoc, pedido_id: '', sucursal: user.n }); render(); return }
        const su = e.target.closest('[data-psue]'); if (su) { S.sueOpen = !S.sueOpen; render(); return }
        const pv = e.target.closest('[data-pview]'); if (pv) { S.pview = pv.dataset.pview || null; S.pm = null; render(); return }
        const m = e.target.closest('[data-pm]');
        if (m) { const a = m.dataset.pm;
          if (a === 'c' || a === 'e') { S.pm = { id: o.id, mode: a, sel: {}, pend: {}, add: {}, mot: null, txt: '' }; render(); return }
          if (a === 'x') { S.pm = null; render(); return }
          if (a === 'ok' && pm && !m.disabled) { const act = pm.mode === 'c' ? { kind: 'baja', unidades: g.its.map((x, i) => ({ k: x.k, n: g.pendI(i) })).filter(u => u.n) } : { kind: 'edit', cambios: Object.entries(pm.pend).map(([k, v]) => ({ k: +k, pend: v })), adds: Object.entries(pm.add).map(([nombre, n]) => ({ nombre, n })) };
            act.motivo = motTxt(pm.mot, pm.txt); const row = applyAct(o, act); if (!row) return;
            enqueue('pedidos', row); S.pm = null;
            if (row.estado === 'cerrado') { S.ords = (S.ords || []).filter(x => x.id !== o.id); if (mv) S.pview = null; else setLink(null) } else S.ords = (S.ords || []).map(x => x.id === o.id ? row : x);
            render(); return } }
        const mt = e.target.closest('[data-pmot]'); if (mt && pm) { pm.mot = mt.dataset.pmot; render(); setTimeout(() => { const t = document.getElementById('pmt'); if (t && pm.mot === 'Otro') t.focus() }, 0); return }
        const ag = e.target.closest('[data-paddgo]'); if (ag && pm) { const sl = document.getElementById('paddsel'); if (sl && sl.value) { pm.add[sl.value] = 1; render() } return }
        const pa = e.target.closest('[data-padd]'); if (pa && pm) { const nm = pa.dataset.padd; pm.add[nm] = (pm.add[nm] || 0) + +pa.dataset.d; if (pm.add[nm] <= 0) delete pm.add[nm]; render(); return }
        const pe = e.target.closest('[data-ped]'); if (pe && pm) { const k = +pe.dataset.ped, i = g.its.findIndex(x => x.k === k); pm.pend[k] = Math.max(0, (pm.pend[k] ?? g.pendI(i)) + +pe.dataset.d); if (pm.pend[k] === g.pendI(i)) delete pm.pend[k]; render(); return }
        const b = e.target.closest('[data-asoc]'); if (!b) return; b.disabled = true;
        enqueue('pedido_recepciones', { recepcion_id: b.dataset.asoc, pedido_id: o.id, sucursal: user.n, created_at: new Date().toISOString() });
        S.links.push({ recepcion_id: b.dataset.asoc, pedido_id: o.id, sucursal: user.n }); render() });
      // Guía: propone el próximo producto que falta de esta sección y su peso esperado.
      const nx = g.its.findIndex((x, i) => x.sec === sk && g.pendI(i) > 0);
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
    box.onclick = e => { const pv = e.target.closest('[data-pview]'); if (pv && !v && !mv) { S.pview = pv.dataset.pview || null; S.pm = null; render(); return }
      const t = e.target.closest('[data-lk],[data-unlk]'); if (!t) return; S.pview = null;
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
