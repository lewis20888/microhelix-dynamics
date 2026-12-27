import { T, LANGS, NAMES } from './textos.js';

if (location.hostname.endsWith('.')) {
  location.replace(
    `${location.protocol}//${location.hostname.replace(/\.+$/, '')}${location.port ? ':' + location.port : ''}${location.pathname}${location.search}${location.hash}`
  );
}

const API = 'https://api.microhelix-dynamics.de', MEDIA = 'https://media.microhelix-dynamics.de';
const TEST = ['localhost', '127.0.0.1'].includes(location.hostname) ? location.origin : '';   // pruebas con un servidor simulado
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ------------------------------------------------------------------ memoria del navegador (puede no haberla)
const mem = {
  get(k, d) { try { const v = localStorage.getItem('mhx.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { v === undefined ? localStorage.removeItem('mhx.' + k) : localStorage.setItem('mhx.' + k, JSON.stringify(v)); } catch { /* sin memoria */ } }
};
let lang = mem.get('lang') || LANGS.find(l => (navigator.language || 'es').toLowerCase().startsWith(l)) || 'en';
const t = (k, v = {}) => (T[k] ? T[k][LANGS.indexOf(lang)] : k).replace(/\{(\w+)\}/g, (m, n) => n in v ? v[n] : m);
const loc = o => typeof o === 'string' ? o : o[lang] || o.en;

let key = mem.get('key'), me = null, status = null, templates = [], jobs = [], notes = mem.get('notes', {});
const blobs = new Map();

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', make: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.800-2.200zM19 17v4M17 19h4"/>',
  tpl: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', mine: '<path d="M3 6h6l2 2h10v11H3z"/>',
  send: '<path d="M5 12h13M12 5l7 7-7 7"/>', stop: '<path d="M7 7h10v10H7z"/>', photo: '<path d="M4 6h16v13H4zM4 16l5-5 4 4 3-3 4 4M15 10h.01"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

let toastT; function toast(s) { $('#toast').textContent = s; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').textContent = ''; }, 4200); }
async function copy(s) { try { await navigator.clipboard.writeText(s); toast(t('copied')); } catch { prompt('', s); } }

// ------------------------------------------------------------------ servidor
class Fail extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const why = e => e instanceof Fail ? (lang === 'es' && e.message && ![401, 404].includes(e.code) ? e.message : t('e' + ([400, 401, 402, 404, 429, 503].includes(e.code) ? e.code : 0))) : t('e0');

async function call(base, path, { body, method, raw, signal } = {}) {
  let r;
  try {
    r = await fetch((TEST || base) + path, { method: method || (body ? 'POST' : 'GET'), signal, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { Authorization: 'Bearer ' + key }) } });
  } catch (e) { if (e.name === 'AbortError') throw e; throw new Fail(0, ''); }
  if (r.ok) return raw ? r : r.json();
  let msg = ''; try { msg = (await r.json()).error.message; } catch { /* sin detalle */ }
  if (r.status === 401 && key) { sign(null); openDoor(); }
  throw new Fail(r.status, msg);
}
async function refresh() { if (!key) { me = null; return; } try { me = await call(MEDIA, '/v1/account/credits'); } catch { /* se queda lo último */ } head(); }
function sign(k) { key = k; mem.set('key', k || undefined); if (!k) { me = null; jobs = []; } head(); }

async function pulse() {
  try { status = await (await fetch((TEST || MEDIA) + '/v1/status')).json(); } catch { status = { chat: 'off', media: 'off', queue: 0 }; }
  $$('.live').forEach(e => { e.innerHTML = live(); });
}
const live = () => !status ? '' : `<span><i class="dot ${status.chat === 'on' ? 'on' : status.chat === 'wait' ? 'wait' : ''}"></i>${t('s_' + status.chat)}</span>` +
  (status.media === 'off' ? '' : `<span>${status.queue ? t('s_q', { n: status.queue }) : t('s_q0')}</span>`);

// ------------------------------------------------------------------ cabecera, pie y entrada
const route = () => { const h = location.hash.slice(1); if (/^MHX-/i.test(h)) { invite = h.toUpperCase(); return 'inicio'; } return h || 'inicio'; };
let invite = '';
const TABS = [['inicio', 'home'], ['chat', 'chat'], ['crear', 'make'], ['plantillas', 'tpl'], ['mio', 'mine']];
const INVITE = 'mendo20888@gmail.com'; // las peticiones de invitación llegan a este correo (el del aviso legal)
const askMail = () => `mailto:${INVITE}?subject=${encodeURIComponent(t('invsubj'))}&body=${encodeURIComponent(t('invbody'))}`;
const tabOf = r => ['imagen', 'video', '3d', 'crear'].includes(r) ? 'crear' : r === 'app' ? 'inicio' : r;

function head() {
  const r = tabOf(route());
  $('#nav').innerHTML = TABS.map(([h, k]) => `<a href="#${h}"${r === h ? ' aria-current="page"' : ''}>${svg(k)}<span>${t(k)}</span></a>`).join('');
  $('#enter').textContent = key ? (me ? t('credits', { n: me.media_credits }) : '…') : t('enter');
  $('#enter').classList.toggle('go', !key);
  $('#lang').setAttribute('aria-label', t('lang'));
}
function foot() {
  $('#foot').innerHTML = `<a href="legal.html">${t('legal')}</a><a href="privacidad.html">${t('priv')}</a><a href="normas.html">${t('rules')}</a><a href="#app">${t('app')}</a><a href="privacy-policy.html">${t('privapp')}</a><p>${t('ainote')}</p>`;
}
function openDoor() {
  const d = $('#door');
  if (key) {
    const lim = me?.daily_llm_limit || t('inf');
    d.innerHTML = `<div class="in"><h2>${t('acc')}</h2>${me ? `<p>${t('left', { c: me.media_credits, u: me.daily_llm_used, d: lim })}</p>` : ''}<p class="soft">${t('accp')}</p>
      <div class="row"><button data-a="key">${t('copykey')}</button><button data-a="bye">${t('bye')}</button></div>
      <h3>${t('dev')}</h3><p class="soft">${t('devp')}</p><pre class="box">URL: ${API}/v1\nModel: qwen3.5-9b-vision</pre><button data-a="x" class="go">${t('cancel')}</button></div>`;
  } else {
    d.innerHTML = `<form method="dialog"><h2>${t('doorh')}</h2><p class="soft">${t('doorp')}</p><label class="f">${t('code')}<input type="text" class="code" id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="MHX-XXXXX-XXXXX" value="${esc(invite)}"></label>
      <label class="ck"><input type="checkbox" id="adult"><span>${t('agree', {}).replace('{a}', '<a href="normas.html" target="_blank">').replace('{/a}', '</a>')}</span></label><p class="bad" id="doorbad" hidden></p>
      <div class="row"><button class="go" id="doorgo" disabled>${t('go')}</button><button type="button" data-a="x">${t('cancel')}</button></div><p class="soft">${t('nocode')}</p><button type="button" class="btn" data-a="inv">${t('askinv')}</button></form>`;
    const ok = () => { $('#doorgo').disabled = !$('#adult').checked || $('#code').value.replace(/\W/g, '').length < 10; };
    d.oninput = ok; ok();
  }
  if (!d.open) d.showModal();
}
function showInvite() {
  const d = $('#door'); d.oninput = null;
  d.innerHTML = `<div class="in"><h2>${t('invh')}</h2><p class="soft">${t('nocode')}</p>
    <p>${t('invto')}</p><div class="row" style="align-items:center;gap:8px"><code class="box" style="flex:1;word-break:break-all">${INVITE}</code><button type="button" data-a="invcopy" class="go">${t('invcopy')}</button></div>
    <p class="soft" style="margin-top:12px">${t('invmsg')}</p><pre class="box" style="white-space:pre-wrap">${esc(t('invsubj'))}\n\n${esc(t('invbody'))}</pre>
    <div class="row"><a class="btn" href="${askMail()}">${t('askinv')}</a><button type="button" data-a="x" class="go">${t('cancel')}</button></div></div>`;
  if (!d.open) d.showModal();
}
let byeT = 0;
$('#door').addEventListener('click', e => {
  const a = e.target.dataset?.a;
  if (a === 'x') $('#door').close();
  if (a === 'inv') showInvite();
  if (a === 'invcopy') copy(INVITE);
  if (a === 'key') copy(key);
  if (a === 'bye') { if (Date.now() - byeT < 6000) { sign(null); $('#door').close(); draw(); } else { byeT = Date.now(); toast(t('bye2')); } }
});
$('#door').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('#doorgo'), bad = $('#doorbad'); b.disabled = true; bad.hidden = true;
  try { const r = await call(MEDIA, '/v1/canjear', { body: { code: $('#code').value.trim() } }); invite = ''; sign(r.token); $('#door').close(); toast(t('welcome')); await refresh(); if (/^#MHX-/i.test(location.hash)) location.hash = '#inicio'; if (after) { const f = after; after = null; f(); } }
  catch (x) { bad.textContent = why(x); bad.hidden = false; b.disabled = false; }
});
let after = null;
function guard(f) { if (key) return f(); after = f; toast(t('need')); openDoor(); }
$('#enter').onclick = openDoor;
$('#lang').innerHTML = LANGS.map((l, i) => `<option value="${l}">${NAMES[i]}</option>`).join('');
$('#lang').value = lang;
$('#lang').onchange = e => { lang = e.target.value; mem.set('lang', lang); document.documentElement.lang = lang; foot(); head(); draw(); };

// ------------------------------------------------------------------ avatar
let holo = null, heads = null;
async function headsFile() { if (!heads) { const h = { f: [], m: [] }; for (const q of await (await fetch('vendor/heads.json')).json()) h[q.who].push(q); heads = h; } return heads; }
async function avatar(box) {
  const cv = $('canvas', box), still = matchMedia('(prefers-reduced-motion:reduce)').matches, style = mem.get('avatar', 'c');
  const small = innerWidth < 860;
  const A = new window.Avatar(cv, window.SHADERS, style === 'c' ? {} : await headsFile(), small ? 320000 : 600000); A.style = style; A.mode = 0;
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2.5); cv.width = Math.max(2, r.width * d); cv.height = Math.max(2, r.height * d); if (still && A.ready) A.draw(); };
  fit(); await A.start(); A.shown = small ? 160000 : 320000;
  const ro = new ResizeObserver(fit); ro.observe(cv);
  let last = performance.now(), n = 0, since = last, from = null;
  const me_ = holo = { A, stop() { me_.dead = true; ro.disconnect(); A.gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
  const loop = now => {
    if (me_.dead) return; requestAnimationFrame(loop); if (document.hidden || me_.busy) { last = since = now; n = 0; return; }
    A.mode = status?.chat === 'wait' ? 2 : me_.typing ? 1 : 0; A.step((now - last) / 1000, me_.typing ? .25 + .2 * Math.sin(now / 130) : .02); last = now; A.draw(); n++;
    if (now - since > 1000) { if (n < 42) A.shown = Math.max(50000, A.shown * .75); n = 0; since = now; }
  };
  if (still) { A.form = 1; A.draw(); } else requestAnimationFrame(loop);
  cv.onpointerdown = e => { from = [e.clientX, A.dragX]; A.held = true; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (from) A.dragX = Math.max(-1.1, Math.min(1.1, from[1] + (e.clientX - from[0]) / cv.clientWidth * 2.6)); };
  cv.onpointerup = cv.onpointercancel = () => { from = null; A.held = false; };
  box.onchange = async e => { const s = e.target.value; mem.set('avatar', s); me_.busy = true; if (s !== 'c') A.heads = await headsFile(); await A.setStyle(s); me_.busy = false; if (still) { A.form = 1; A.draw(); } };
}

// ------------------------------------------------------------------ inicio y plantillas
const KINDS = { image: 'imagen', video: 'video', mesh3d: '3d' };
const card = p => `<button class="card" data-tpl="${esc(p.id)}">${p.type === 'video' ? `<video class="pic" data-clip="img/${esc(p.id)}.mp4" poster="img/${esc(p.id)}.webp" muted loop playsinline preload="none"></video>` : `<img class="pic" src="img/${esc(p.id)}.webp" alt="" loading="lazy" width="400" height="400">`}${p.type === 'image' ? '' : `<span class="tag">${t(p.type)}</span>`}<span class="cap"><b>${esc(loc(p.title))}</b><span>${esc(loc(p.note))}</span></span></button>`;
const radios = (name, list, on) => list.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}"${v === on ? ' checked' : ''}><span>${l}</span></label>`).join('');

function viewHome(m) {
  m.innerHTML = `<div class="hero"><div><h1>${t('h1')}</h1><p class="lead">${t('lead')} <a href="#" data-inv>${t('askinv2')}</a></p>
    <form class="ask" id="ask"><textarea id="askt" rows="2" aria-label="${t('askph')}" placeholder="${t('askph')}"></textarea><div class="row"><fieldset class="seg">${radios('what', [['chat', t('chat')], ['imagen', t('image')], ['video', t('video')], ['3d', '3D']], 'chat')}</fieldset><button class="go">${t('send')}</button></div></form>
    <div class="live">${live()}</div></div>
    <div class="holo"><canvas aria-label="Avatar"></canvas><fieldset class="seg" aria-label="${t('holo')}">${[['c', '◎', 'core'], ['f', '♀\uFE0E', 'woman'], ['m', '♂\uFE0E', 'man']].map(([v, s, k]) => `<label title="${t(k)}"><input type="radio" name="holo" value="${v}" aria-label="${t(k)}"${mem.get('avatar', 'c') === v ? ' checked' : ''}><span>${s}</span></label>`).join('')}</fieldset></div></div>
    <section class="appsec" id="app"><video src="img/app-${lang}.mp4" data-clip="img/app-${lang}.mp4" poster="img/app.webp" muted loop playsinline controls preload="none" width="720" height="1280" aria-label="${t('appvid')}"></video>
      <div><h2>${t('apph')}</h2><p class="soft">${t('appp')}</p><ul class="ticks">${[1, 2, 3, 4].map(i => `<li>${t('appl' + i)}</li>`).join('')}</ul>
      <div class="row"><a class="btn go" href="https://github.com/lewis20888/microhelix-dynamics/releases/latest">${t('appdl')}</a><a class="btn" href="privacy-policy.html">${t('privapp')}</a></div><p class="soft note">${t('appnote')}</p></div></section>
    <section><h2>${t('tplh')}</h2><p class="soft">${t('tplp')}</p><div class="grid">${templates.filter(p => p.top).map(card).join('')}</div><div><a class="btn" href="#plantillas">${t('seeall')}</a></div></section>
    <section><div class="facts">${[1, 2, 3].map(i => `<div><h3>${t('f' + i)}</h3><p class="soft">${t(`f${i}p`)}</p></div>`).join('')}</div></section>`;
  const box = $('.holo', m), text = $('#askt');
  clips();
  avatar(box).catch(() => { box.hidden = true; });
  text.oninput = () => { if (holo) { holo.typing = true; clearTimeout(text.T); text.T = setTimeout(() => { if (holo) holo.typing = false; }, 900); } };
  text.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ask').requestSubmit(); } };
  $('#ask').onsubmit = e => {
    e.preventDefault(); const v = text.value.trim(), w = new FormData(e.target).get('what'); if (!v) { text.focus(); return; }
    if (w === 'chat') { pendingChat = v; location.hash = '#chat'; } else { draft[w] = { ...draft[w], prompt: v }; location.hash = '#' + w; }
  };
}
const seer = new IntersectionObserver(es => es.forEach(e => { // los vídeos de ejemplo solo se cargan y se mueven a la vista
  const v = e.target; if (!e.isIntersecting) return v.pause(); if (!v.src) v.src = v.dataset.clip; v.play().catch(() => {}); }), { threshold: .4 });
const clips = () => { if (!matchMedia('(prefers-reduced-motion:reduce)').matches) $$('[data-clip]').forEach(v => seer.observe(v)); };
let tplKind = 'all';
function viewTemplates(m) {
  m.innerHTML = `<section><h2>${t('tpl')}</h2><p class="soft">${t('tplp')}</p><fieldset class="seg" id="kinds">${radios('k', [['all', t('all')], ['image', t('image')], ['video', t('video')], ['mesh3d', '3D']], tplKind)}</fieldset><div class="grid" id="cards"></div></section>`;
  const fill = () => { $('#cards').innerHTML = templates.filter(p => tplKind === 'all' || p.type === tplKind).map(card).join(''); clips(); };
  $('#kinds').onchange = e => { tplKind = e.target.value; fill(); }; fill();
}
document.addEventListener('click', e => {
  const iv = e.target.closest?.('[data-inv]'); if (iv) { e.preventDefault(); showInvite(); return; }
  const c = e.target.closest?.('[data-tpl]'); if (!c) return;
  const p = templates.find(x => x.id === c.dataset.tpl), r = KINDS[p.type];
  draft[r] = { tpl: p.id, v: loc(p.def), size: p.size, quality: p.quality, seconds: p.seconds }; location.hash === '#' + r ? draw() : location.hash = '#' + r; scrollTo(0, 0);
});

// ------------------------------------------------------------------ crear
const draft = { imagen: {}, video: {}, '3d': {} };
const SIZES = { image: { sq: '640x640', po: '512x768', la: '768x512' }, image_hq: { sq: '1024x1024', po: '768x1024', la: '1024x768' }, video: { la: '640x352', po: '352x640' }, video_hq: { la: '832x480', po: '480x832' } };
const COST = () => status?.costs || { image: 1, image_hq: 3, video: 5, video10: 10, video_hq: 15, mesh3d: 8, mesh3d_hq: 12 };
const money = n => n === 1 ? t('one') : t('credits', { n });

async function picture(file, max = 1280) { // reduce la imagen y le quita los datos ocultos (GPS, cámara…)
  const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', .92);
}
function viewTool(m, r) {
  const type = { imagen: 'image', video: 'video', '3d': 'mesh3d' }[r], d = draft[r], p = templates.find(x => x.id === d.tpl);
  const hq = () => d.quality === 'high', kind = () => hq() ? type + '_hq' : type;
  if (type === 'video' && hq() && +d.seconds === 10) d.seconds = 5; // la calidad alta llega hasta 5 s
  d.size ??= type === 'video' ? 'la' : type === 'image' ? 'sq' : undefined; d.seconds ??= 5;
  m.innerHTML = `<div class="tool"><form id="f"><fieldset class="seg">${radios('tool', [['imagen', t('image')], ['video', t('video')], ['3d', '3D']], r)}</fieldset>
    ${p ? `<div class="row"><h3>${esc(loc(p.title))}</h3><button type="button" class="small" id="untpl">${t('drop')}</button></div><label class="f">${t('var')}<input type="text" id="p" maxlength="300" value="${esc(d.v)}"></label>`
      : `<label class="f">${t('prompt')}<textarea id="p" maxlength="1200" placeholder="${t('ph_' + type)}">${esc(d.prompt)}</textarea></label>`}
    ${type === 'mesh3d' ? '' : `<fieldset class="seg"><legend>${t('shape')}</legend>${radios('size', Object.keys(SIZES[type]).map(k => [k, t(k)]), d.size)}</fieldset>`}
    ${type === 'image' ? `<fieldset class="seg"><legend>${t('qual')}</legend>${radios('quality', [['fast', `${t('fast')} · ${money(COST().image)}`], ['high', `${t('high')} · ${money(COST().image_hq)}`]], d.quality || 'fast')}</fieldset>` : ''}
    ${type === 'video' ? `<fieldset class="seg"><legend>${t('qual')}</legend>${radios('quality', [['fast', `${t('fast')} · ${money(COST().video)}`], ['high', `${t('high')} · ${money(COST().video_hq || 15)}`]], d.quality || 'fast')}</fieldset>${hq() ? `<p class="soft">${t('hqv')}</p>` : ''}` : ''}
    ${type === 'mesh3d' ? `<fieldset class="seg"><legend>${t('qual')}</legend>${radios('quality', [['fast', `${t('fast')} · ${money(COST().mesh3d)}`], ['high', `${t('high')} · ${money(COST().mesh3d_hq || 12)}`]], d.quality || 'fast')}</fieldset>${hq() ? `<p class="soft">${t('hq3')}</p>` : ''}` : ''}
    ${type === 'video' ? `<fieldset class="seg"><legend>${t('secs')}</legend>${radios('seconds', hq() ? [[3, '3 s'], [5, '5 s']] : [[3, '3 s'], [5, '5 s'], [10, '10 s']], +d.seconds)}</fieldset>` : ''}
    ${type === 'image' || p || (hq() && type === 'video') ? '' : `<div class="drop"><b>${t(type === 'video' ? 'start' : 'start3')}</b>${d.image ? `<img src="${esc(d.image)}" alt="">` : ''}<span class="soft">${type === 'mesh3d' ? t('startp3') + ' ' : ''}${t('startp')}</span><div class="row"><label class="btn small">${t('pick')}<input type="file" id="pic" accept="image/png,image/jpeg,image/webp" hidden></label>${d.image ? `<button type="button" class="small" id="nopic">${t('drop')}</button>` : ''}</div></div>`}
    <button class="go" id="make"></button><p class="soft" id="eta"></p><div class="live">${live()}</div></form><div class="out" id="out"></div></div>`;
  const long = () => type === 'video' && !hq() && +d.seconds === 10, cost = () => long() ? COST().video10 || COST().video * 2 : COST()[kind()];
  const price = () => { $('#make').textContent = t('create', { n: money(cost()) }); $('#eta').textContent = t('time', { m: t('m_' + kind() + (long() ? '10' : '')) }); }; price();
  const f = $('#f');
  f.oninput = e => { const n = e.target.name; if (e.target.id === 'p') d[p ? 'v' : 'prompt'] = e.target.value; else if (n === 'tool') location.hash = '#' + e.target.value; else if (n) { d[n] = e.target.value; if (n === 'quality' && type !== 'image') viewTool(m, r); else price(); } };
  if ($('#pic')) $('#pic').onchange = async e => { try { d.image = await picture(e.target.files[0]); viewTool(m, r); } catch { toast(t('e400')); } };
  if ($('#nopic')) $('#nopic').onclick = () => { delete d.image; viewTool(m, r); };
  if ($('#untpl')) $('#untpl').onclick = () => { draft[r] = { prompt: d.v }; viewTool(m, r); };
  f.onsubmit = e => {
    e.preventDefault(); const said = (p ? d.v : d.prompt || '').trim();
    if (!said && !(type === 'mesh3d' && d.image)) { toast(t('empty')); $('#p').focus(); return; }
    guard(async () => {
      const b = $('#make'); if (b) b.disabled = true;
      const body = { enhance: true, ...(said && { prompt: p ? p.prompt.replace('{x}', said) : said }), ...(type !== 'mesh3d' && { size: SIZES[kind()][d.size] }), ...(hq() && { quality: 'high' }), ...(type === 'video' && { seconds: +d.seconds }), ...(d.image && !p && !(hq() && type === 'video') && { image: d.image }) };
      if (p?.negative) body.negative_prompt = p.negative;
      try {
        const j = await call(MEDIA, '/v1/' + type, { body }); notes[j.job_id] = { p: said, tpl: p?.id, r }; mem.set('notes', notes); jobs.unshift(j); if (me) me.media_credits = j.credits_left; head(); list(); watch(); pulse();
        if (innerWidth < 860) $('#out')?.scrollIntoView({ behavior: 'smooth' });
      } catch (x) { toast(why(x)); }
      if (b) b.disabled = false;
    });
  };
  list(); if (key) load();
}

// ------------------------------------------------------------------ trabajos
const busy = j => j.status === 'queued' || j.status === 'running';
async function load() { try { jobs = (await call(MEDIA, '/v1/jobs')).jobs; list(); watch(); } catch (e) { if (e.code) toast(why(e)); } }
let watchT; function watch() { clearTimeout(watchT); if (key && jobs.some(busy)) watchT = setTimeout(async () => {
  try { const was = jobs.filter(busy).map(j => j.job_id), next = (await call(MEDIA, '/v1/jobs')).jobs, ended = next.some(j => was.includes(j.job_id) && !busy(j)); const same = JSON.stringify(next) === JSON.stringify(jobs); jobs = next; if (!same) list(); if (ended) { refresh(); pulse(); } } catch { /* se vuelve a intentar */ }
  watch(); }, document.hidden ? 12000 : 3500); }
async function blob(j) { if (!blobs.has(j.job_id)) blobs.set(j.job_id, call(MEDIA, j.file.url, { raw: true }).then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(e => { if (e.code !== 410) blobs.delete(j.job_id); throw e; })); return blobs.get(j.job_id); }

function list() {
  const box = $('#out'); if (!box) return; const r = route(), kinds = { imagen: ['image', 'image_hq'], video: ['video', 'video_hq'], '3d': ['mesh3d', 'mesh3d_hq'] }[tabOf(r) === 'crear' && r !== 'crear' ? r : r === 'crear' ? 'imagen' : ''];
  const show = jobs.filter(j => !kinds || kinds.includes(j.type)).slice(0, kinds ? 12 : 60);
  if (!show.length) { box.innerHTML = `<div class="empty"><p>${t(kinds ? 'none' : 'none2')}</p>${kinds ? '' : `<a class="btn go" href="#plantillas">${t('seeall')}</a>`}</div>`; return; }
  $$('.empty', box).forEach(e => e.remove()); const seen = new Set();
  show.forEach((j, i) => {
    let el = document.getElementById('j' + j.job_id); const mark = j.status + (kinds && !i) + lang; seen.add('j' + j.job_id);
    if (!el) { el = document.createElement('article'); el.id = 'j' + j.job_id; }
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    if (el.dataset.mark !== mark) { el.dataset.mark = mark; el.className = 'job' + (kinds && !i ? ' big' : ''); paint(el, j); }
  });
  $$('.job', box).forEach(e => { if (!seen.has(e.id)) e.remove(); });
}
function paint(el, j) {
  const n = notes[j.job_id] || {}, tp = templates.find(p => p.id === n.tpl), name = [tp && loc(tp.title), n.p].filter(Boolean).join(': ');
  if (busy(j)) { el.innerHTML = `<div class="see"><div><b>${t(j.status)}</b><div class="bar"><i></i></div></div></div><div class="info"><p>${esc(name)}</p></div>`; return; }
  if (j.status === 'failed') { el.innerHTML = `<div class="see"><p class="bad" style="padding:20px">${esc(lang === 'es' && j.error ? j.error + '. ' : '')}${t('failed')}</p></div><div class="info"><p>${esc(name)}</p><div class="row"><button class="small" data-do="del">${t('del')}</button></div></div>`; act(el, j, n); return; }
  el.innerHTML = `<div class="see">…</div><div class="info"><p>${esc(name)}</p><div class="row"><a class="btn small go" data-do="save">${t('save')}</a>${j.type.startsWith('image') ? `<button class="small" data-do="anim">${t('anim')}</button><button class="small" data-do="to3d">${t('to3d')}</button>` : ''}${n.p ? `<button class="small" data-do="again">${t('again')}</button>` : ''}<button class="small" data-do="del">${t('del')}</button></div></div>`;
  act(el, j, n);
  blob(j).then(async u => {
    const see = $('.see', el), a = $('[data-do=save]', el); if (a) { a.href = u; a.download = 'microhelix-' + j.file.filename; }
    if (j.type.startsWith('video')) see.innerHTML = `<video src="${u}" controls loop muted autoplay playsinline></video>`;
    else if (j.type.startsWith('mesh3d')) { if (!customElements.get('model-viewer')) await import('./vendor/model-viewer.min.js'); see.innerHTML = `<model-viewer src="${u}" camera-controls auto-rotate touch-action="pan-y" shadow-intensity="1" alt="${esc(name)}"></model-viewer>`; }
    else see.innerHTML = `<img src="${u}" alt="${esc(name)}">`;
  }).catch(e => { $('.see', el).innerHTML = `<p class="soft" style="padding:20px">${e.code === 410 ? t('gone') : why(e)}</p>`; });
}
function act(el, j, n) {
  el.onclick = async e => {
    const a = e.target.closest('[data-do]')?.dataset.do; if (!a || a === 'save') return;
    if (a === 'del') { try { await call(MEDIA, '/v1/jobs/' + j.job_id, { method: 'DELETE' }); } catch (x) { if (x.code !== 404) return toast(why(x)); } jobs = jobs.filter(x => x !== j && x.job_id !== j.job_id); delete notes[j.job_id]; mem.set('notes', notes); list(); return; }
    if (a === 'again') { draft[n.r] = { ...draft[n.r], tpl: n.tpl, [n.tpl ? 'v' : 'prompt']: n.p }; location.hash === '#' + n.r ? draw() : location.hash = '#' + n.r; scrollTo(0, 0); return; }
    const img = await picture(await (await fetch(await blob(j))).blob()), r = a === 'anim' ? 'video' : '3d';
    draft[r] = { image: img, prompt: n.p || '' }; location.hash = '#' + r; scrollTo(0, 0);
  };
}
function viewMine(m) { m.innerHTML = `<section><h2>${t('mine')}</h2><p class="soft">${t('f3p')}</p><div class="out" id="out"></div></section>`; list(); if (key) load(); }

// ------------------------------------------------------------------ chat
let talk = mem.get('talk', []), pendingChat = '', attach = '', stopper = null;
function md(s) { // solo lo básico, siempre a partir de texto escapado
  return s.split(/```/).map((part, i) => {
    if (i % 2) return `<pre><code>${esc(part.replace(/^[\w+-]*\n/, '').replace(/\n$/, ''))}</code></pre>`;
    return part.trim().split(/\n{2,}/).filter(Boolean).map(b => {
      const inl = x => esc(x).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g, '$1<i>$2</i>');
      const L = b.split('\n'); if (L.every(l => /^\s*[-*•]\s+/.test(l))) return `<ul>${L.map(l => `<li>${inl(l.replace(/^\s*[-*•]\s+/, ''))}</li>`).join('')}</ul>`;
      if (L.every(l => /^\s*\d+[.)]\s+/.test(l))) return `<ol start="${parseInt(L[0], 10)}">${L.map(l => `<li>${inl(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`;
      return `<p>${L.map(l => /^#{1,4}\s/.test(l) ? `<b>${inl(l.replace(/^#+\s/, ''))}</b>` : inl(l)).join('<br>')}</p>`;
    }).join('');
  }).join('');
}
const keep = () => mem.set('talk', talk.slice(-40).map(m => ({ role: m.role, text: m.text })));
function bubble(m, i) { return `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}" data-i="${i}">${m.img ? `<img src="${esc(m.img)}" alt="">` : ''}${m.role === 'user' ? `<p>${esc(m.text).replace(/\n/g, '<br>')}</p>` : md(m.text) || `<p class="soft">${t('think')}</p>`}${m.role === 'user' || !m.text || m.live ? '' : `<div class="row"><button data-c="copy">${t('copy')}</button>${'speechSynthesis' in window ? `<button data-c="speak">${t('speak')}</button>` : ''}</div>`}</div>`; }
function viewChat(m) {
  m.innerHTML = `<div class="chat"><div class="row" style="justify-content:space-between"><div class="live">${live()}</div><button class="small" id="newc">${t('newc')}</button></div><div class="log" id="log" aria-live="polite"></div>
    <form class="say" id="say"><label class="btn icon" title="${t('photo')}">${svg('photo')}<input type="file" id="cpic" accept="image/png,image/jpeg,image/webp" hidden aria-label="${t('photo')}"></label><textarea id="ct" rows="1" maxlength="8000" placeholder="${t('say')}" aria-label="${t('say')}"></textarea><button class="go icon" id="cs" aria-label="${t('send')}">${svg('send')}</button></form></div>`;
  const log = $('#log'), ta = $('#ct');
  const all = () => { log.innerHTML = talk.length ? talk.map(bubble).join('') : `<div class="hint"><h2>${t('chath')}</h2><p class="soft">${t('ainote').split('. ')[0]}.</p>${[1, 2, 3].map(i => `<button type="button" data-q="q${i}" style="justify-content:start;text-align:start;font-weight:500">${t('q' + i)}</button>`).join('')}</div>`; log.scrollTop = 1e9; };
  all(); viewChat.all = all;
  log.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.q) return submit(t(b.dataset.q));
    const x = talk[+b.closest('.msg').dataset.i]; if (b.dataset.c === 'copy') copy(x.text);
    if (b.dataset.c === 'speak') { const on = speechSynthesis.speaking; speechSynthesis.cancel(); if (!on) { const u = new SpeechSynthesisUtterance(x.text.replace(/[*`#]/g, '')); u.lang = lang; speechSynthesis.speak(u); } }
  };
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(180, ta.scrollHeight) + 'px'; };
  ta.oninput = grow; ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && innerWidth > 860) { e.preventDefault(); $('#say').requestSubmit(); } };
  $('#cpic').onchange = async e => { try { attach = await picture(e.target.files[0], 1024); e.target.closest('label').style.borderColor = 'var(--cyan)'; ta.focus(); } catch { toast(t('e400')); } };
  $('#newc').onclick = () => { stopper?.abort(); talk = []; attach = ''; keep(); all(); ta.focus(); };
  $('#say').onsubmit = e => { e.preventDefault(); if (stopper) return stopper.abort(); submit(ta.value.trim()); };
  const submit = text => { if (!text && !attach) return ta.focus(); guard(() => { const v = text; ta.value = ''; grow(); send(v); }); };
  if (pendingChat) { const v = pendingChat; pendingChat = ''; submit(v); }
}
async function send(text) {
  if (stopper) return; const mine = { role: 'user', text, img: attach }, ans = { role: 'assistant', text: '', live: true }; attach = ''; talk.push(mine, ans); stopper = new AbortController(); const ctl = stopper;
  const show = () => { const el = $(`.msg[data-i="${talk.indexOf(ans)}"]`), log = $('#log'); if (!el) return; const end = log.scrollHeight - log.scrollTop - log.clientHeight < 90; el.outerHTML = bubble(ans, talk.indexOf(ans)); if (end) log.scrollTop = 1e9; };
  const btn = () => { const b = $('#cs'); if (b) { b.innerHTML = svg(stopper ? 'stop' : 'send'); b.setAttribute('aria-label', t(stopper ? 'stop' : 'send')); } };
  viewChat.all?.(); btn(); const lab = $('#cpic')?.closest('label'); if (lab) lab.style.borderColor = '';
  try {
    const past = talk.slice(0, -1).slice(-20).map(m => ({ role: m.role, content: m.img ? [{ type: 'image_url', image_url: { url: m.img } }, { type: 'text', text: m.text || '?' }] : m.text }));
    const r = await call(API, '/v1/chat/completions', { raw: true, signal: ctl.signal, body: { stream: true, max_tokens: 1500, messages: [{ role: 'system', content: `You are the assistant of Microhelix, a small independent AI service. Be warm, clear and brief. Answer in the language of the user's last message. Today is ${new Date().toDateString()}. You are an AI and say so if asked. You cannot browse the web. Pictures, videos and 3D models are made in the "${t('make')}" tab, not in this chat.` }, ...past] } });
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', drawT = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) { if (!l.startsWith('data:') || l.includes('[DONE]')) continue; const o = JSON.parse(l.slice(5)); if (o.error) throw new Fail(o.error.code, o.error.message); ans.text += o.choices?.[0]?.delta?.content || ''; }
      if (performance.now() - drawT > 60) { drawT = performance.now(); show(); }
    }
    if (!ans.text) throw new Fail(503, '');
  } catch (e) { if (e.name !== 'AbortError') { if (!ans.text) { talk.splice(talk.indexOf(mine), 2); const ta = $('#ct'); if (ta && !ta.value) ta.value = mine.text; viewChat.all?.(); } toast(why(e)); } else if (!ans.text) talk.splice(talk.indexOf(ans), 1); }
  ans.live = false; stopper = null; btn(); show(); if (!talk.includes(ans)) viewChat.all?.(); keep(); refresh(); pulse();
}

// ------------------------------------------------------------------ arranque
function draw() {
  holo?.stop(); holo = null; const r = route(), m = $('#main'); head(); document.body.classList.toggle('talk', r === 'chat'); viewChat.all = null;
  if (r === 'chat') viewChat(m); else if (tabOf(r) === 'crear') viewTool(m, r === 'crear' ? 'imagen' : r); else if (r === 'plantillas') viewTemplates(m); else if (r === 'mio') viewMine(m); else viewHome(m);
  if (invite && !key) openDoor();
}
const toApp = () => { if (route() !== 'app') return; const go = () => $('#app')?.scrollIntoView({ block: 'start' }); go(); setTimeout(go, 450); }; // otra vez cuando el avatar ya tiene su tamaño
addEventListener('hashchange', () => { draw(); if (route() === 'app') toApp(); else if (!/^#MHX-/i.test(location.hash)) scrollTo(0, 0); });
document.documentElement.lang = lang;
(async () => {
  foot(); head();
  try { templates = await (await fetch('plantillas.json')).json(); } catch { templates = []; }
  await new Promise(r => document.readyState === 'loading' ? addEventListener('DOMContentLoaded', r, { once: true }) : r());
  draw(); toApp(); pulse(); refresh(); if (key) load(); setInterval(() => { if (!document.hidden) pulse(); }, 15000);
})();
