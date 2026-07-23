/*
 * CannyCat Mod Hub — Uncanny Cat Golf mods
 *
 * Supabase setup:
 *   1. Sign up at https://supabase.com, create a project
 *   2. Project Settings > API — copy URL and anon key below:
 */
const SUPABASE_URL = 'https://fsgizcihpuauvewsvnhs.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZzZ2l6Y2locHVhdXZld3N2bmhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4MTgxMzEsImV4cCI6MjEwMDM5NDEzMX0.akGvHj8pgqf0DHUzXWE_Ru0gOKHJ7ACjZQ-4bLcLvl0';
/*
 *   3. Authentication > Settings > enable email auth
 *   4. SQL Editor → paste and run supabase-schema.sql
 *   5. Keys empty = works with localStorage.
 */

let supabase = null;

async function initSupabase() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (e) {
    console.warn('Supabase failed to load, using localStorage:', e);
    return null;
  }
}

// ===== HELPERS =====
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }
function esc(s) { if (!s) return ''; const d = document.createElement('div'); d.textContent = s; return d.innerHTML }
function timeAgo(ts) {
  if (!ts) return '';
  const sec = (Date.now() - ts) / 1000;
  if (sec < 60) return 'just now';
  const min = sec / 60; if (min < 60) return Math.floor(min) + 'm ago';
  const h = min / 60; if (h < 24) return Math.floor(h) + 'h ago';
  const d = h / 24; if (d < 30) return Math.floor(d) + 'd ago';
  const mo = d / 30; if (mo < 12) return Math.floor(mo) + 'mo ago';
  return Math.floor(mo / 12) + 'y ago';
}
const PREDEFINED_TAGS = ['Gameplay','QOL','Visual','Library','Joke','Audio','UI','Bug Fix','Content','Utility','Performance','Misc'];
function fmtN(n) {
  if (!n) return '0';
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return '' + n;
}

function DB(k, v) {
  if (v !== undefined) { try { localStorage.setItem('cc_' + k, JSON.stringify(v)) } catch {}; return v }
  try { return JSON.parse(localStorage.getItem('cc_' + k)) } catch { return null }
}
function localUsers() { return DB('users') || [] }
function saveLocalUsers(u) { DB('users', u) }
function localMods() { return DB('mods') || [] }
function saveLocalMods(m) { DB('mods', m) }
function localTags() { return DB('tags') || [] }
function saveLocalTags(t) { DB('tags', t) }

// ===== DATA LAYER =====
const store = {
  async mods(search, tag, sort, status) {
    if (supabase) {
      let orderCol = 'created_at'; let asc = false;
      if (sort === 'downloads') orderCol = 'downloads';
      else if (sort === 'newest') orderCol = 'created_at';
      else if (sort === 'updated') orderCol = 'updated_at';
      else if (sort === 'oldest') { orderCol = 'created_at'; asc = true }
      else if (sort === 'name') { orderCol = 'title'; asc = true }
      else if (sort === 'name-desc') orderCol = 'title';
      let q = supabase.from('mods').select('*').order(orderCol, { ascending: asc });
      if (search) q = q.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
      if (tag) q = q.contains('tags', [tag]);
      if (status === 'approved') q = q.eq('approved', true);
      else if (status === 'pending') q = q.eq('approved', false);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    }
    let ms = localMods();
    if (search) ms = ms.filter(m => m.t.toLowerCase().includes(search) || m.d.toLowerCase().includes(search));
    if (tag) ms = ms.filter(m => (m.tgs || []).includes(tag));
    if (status === 'approved') ms = ms.filter(m => m.ap === 1 || m.ap === undefined);
    else if (status === 'pending') ms = ms.filter(m => m.ap === 0);
    else if (status === 'rejected') ms = ms.filter(m => m.ap === -1);
    if (sort === 'downloads') ms.sort((a, b) => (b.dl || 0) - (a.dl || 0));
    else if (sort === 'newest') ms.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    else if (sort === 'updated') ms.sort((a, b) => (b.us || 0) - (a.us || 0));
    else if (sort === 'oldest') ms.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    else if (sort === 'name') ms.sort((a, b) => (a.t || '').localeCompare(b.t || ''));
    else if (sort === 'name-desc') ms.sort((a, b) => (b.t || '').localeCompare(a.t || ''));
    else ms.sort((a, b) => (b.dl || 0) - (a.dl || 0));
    return ms;
  },

  async setApproval(id, approved) {
    if (supabase) {
      const val = approved === true ? true : false;
      const { error } = await supabase.from('mods').update({ approved: val, updated_at: Date.now() }).eq('id', id);
      if (error) throw error;
      return;
    }
    const ms = localMods();
    const m = ms.find(x => x.id === id);
    if (!m) return;
    m.ap = approved === true ? 1 : (approved === false ? -1 : 0);
    m.us = Date.now();
    saveLocalMods(ms);
  },

  async mod(id) {
    if (supabase) {
      const { data, error } = await supabase.from('mods').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    }
    return localMods().find(m => m.id === id) || null;
  },

  async create(m) {
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      const row = {
        id: m.id, title: m.title, description: m.description, version: m.version,
        file_url: m.file_url, image_url: m.image_url || null, tags: m.tags || [],
        author_id: user?.id || m.author_id, author_name: m.author_name,
        downloads: 0, approved: false, created_at: Date.now(), updated_at: Date.now()
      };
      const { error } = await supabase.from('mods').insert(row);
      if (error) throw error;
      return row;
    }
    const ms = localMods();
    ms.push({
      id: m.id, t: m.title, d: m.description, v: m.version, f: m.file_url,
      im: m.image_url || null, tgs: m.tags || [], a: m.author_name, au: m.author_id,
      dl: 0, ts: Date.now(), us: Date.now(), ap: 0
    });
    saveLocalMods(ms);
    const ts = localTags();
    (m.tags || []).forEach(t => { if (!ts.includes(t)) ts.push(t) });
    saveLocalTags(ts);
  },

  async update(id, data) {
    if (supabase) {
      const { error } = await supabase.from('mods').update({ ...data, updated_at: Date.now() }).eq('id', id);
      if (error) throw error;
      return;
    }
    const ms = localMods();
    const idx = ms.findIndex(m => m.id === id);
    if (idx === -1) return;
    Object.assign(ms[idx], {
      t: data.title || ms[idx].t, d: data.description || ms[idx].d,
      v: data.version || ms[idx].v, f: data.file_url || ms[idx].f,
      im: data.image_url !== undefined ? data.image_url : ms[idx].im,
      tgs: data.tags || ms[idx].tgs, us: Date.now()
    });
    saveLocalMods(ms);
  },

  async delete(id) {
    if (supabase) {
      const { error } = await supabase.from('mods').delete().eq('id', id);
      if (error) throw error;
      return;
    }
    saveLocalMods(localMods().filter(m => m.id !== id));
  },

  async trackDownload(id) {
    if (supabase) {
      await supabase.rpc('increment_downloads', { mod_id: id });
      return;
    }
    const ms = localMods();
    const m = ms.find(x => x.id === id);
    if (m) { m.dl = (m.dl || 0) + 1; saveLocalMods(ms) }
  },

  async tags() {
    if (supabase) {
      const { data, error } = await supabase.from('mods').select('tags');
      if (error) return [];
      const set = new Set();
      data.forEach(r => (r.tags || []).forEach(t => set.add(t)));
      return [...set].sort();
    }
    return localTags();
  },

  async addTags(tgs) {
    if (supabase) return;
    const ts = localTags();
    tgs.forEach(t => { if (!ts.includes(t)) ts.push(t) });
    saveLocalTags(ts);
  },

  // ----- User roles (Supabase only) -----
  async ensureUser(u) {
    if (!supabase) return;
    const { data: existing } = await supabase.from('user_roles').select('user_id').eq('user_id', u.id).maybeSingle();
    if (existing) return;
    await supabase.from('user_roles').insert({
      user_id: u.id, email: u.email, name: u.name, role: u.role || 'user'
    });
  },

  async users() {
    if (supabase) {
      const { data, error } = await supabase.from('user_roles').select('*').order('created_at', { ascending: true });
      if (error) throw error;
      return data || [];
    }
    return localUsers();
  },

  async setUserRole(userId, role) {
    if (supabase) {
      const { error } = await supabase.from('user_roles').update({ role }).eq('user_id', userId);
      if (error) throw error;
      return;
    }
    saveLocalUsers(localUsers().map(u => u.id === userId ? { ...u, role } : u));
  }
};

// ===== USER =====
let user = null;
const ROLES = { user: 0, author: 1, moderator: 2, admin: 3 };
function roleLevel(r) { return ROLES[r] || 0 }
function canModerate() { return user && roleLevel(user.role) >= 2 }
function isAdmin() { return user && user.role === 'admin' }

async function getUser() {
  if (supabase) {
    try {
      const { data: { user: u } } = await supabase.auth.getUser();
      if (!u) return null;
      const { data: roleRow } = await supabase.from('user_roles').select('role,name').eq('user_id', u.id).maybeSingle();
      const role = roleRow?.role || 'user';
      const name = roleRow?.name || u.user_metadata?.name || u.email;
      await store.ensureUser({ id: u.id, email: u.email, name, role });
      return { id: u.id, name, email: u.email, role };
    } catch { return null }
  }
  const id = DB('uid');
  if (!id) return null;
  return localUsers().find(x => x.id === id) || null;
}

function setUser(u) { DB('uid', u ? u.id : null); user = u; navUpd() }

// ===== AUTH =====
document.getElementById('leml')?.addEventListener('keydown', e => { if (e.key === 'Enter') login() });
document.getElementById('lpw')?.addEventListener('keydown', e => { if (e.key === 'Enter') login() });
document.getElementById('rn')?.addEventListener('keydown', e => { if (e.key === 'Enter') reg() });
document.getElementById('reml')?.addEventListener('keydown', e => { if (e.key === 'Enter') reg() });
document.getElementById('rpw')?.addEventListener('keydown', e => { if (e.key === 'Enter') reg() });
document.getElementById('rpw2')?.addEventListener('keydown', e => { if (e.key === 'Enter') reg() });

async function login() {
  const email = document.getElementById('leml').value.trim();
  const pw = document.getElementById('lpw').value;
  if (!email || !pw) { showErr('le', 'Fill in all fields'); return }

  document.getElementById('lbtn').classList.add('dn');
  document.getElementById('lload').classList.remove('dn');

  if (supabase) {
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    document.getElementById('lbtn').classList.remove('dn');
    document.getElementById('lload').classList.add('dn');
    if (error) { showErr('le', error.message); return }
    user = await getUser();
    if (user) {
      const existing = await supabase.from('user_roles').select('user_id').eq('user_id', user.id).maybeSingle();
      if (!existing) {
        const allUsers = await store.users();
        user.role = allUsers.length === 0 ? 'admin' : 'user';
        await store.ensureUser(user);
      }
    }
    setUser(user);
    go('/');
  } else {
    const u = localUsers().find(x => x.email === email);
    document.getElementById('lbtn').classList.remove('dn');
    document.getElementById('lload').classList.add('dn');
    if (!u || u.pw !== btoa(pw)) { showErr('le', 'Invalid email or password'); return }
    setUser(u);
    go('/');
  }
}

async function reg() {
  const name = document.getElementById('rn').value.trim();
  const email = document.getElementById('reml').value.trim();
  const pw = document.getElementById('rpw').value;
  const pw2 = document.getElementById('rpw2').value;
  if (!name || !email || !pw || !pw2) { showErr('re', 'Fill in all fields'); return }
  if (pw.length < 6) { showErr('re', 'Password must be at least 6 characters'); return }
  if (pw !== pw2) { showErr('re', 'Passwords do not match'); return }

  document.getElementById('rbtn').classList.add('dn');
  document.getElementById('rload').classList.remove('dn');

  if (supabase) {
    const { data: signData, error } = await supabase.auth.signUp({ email, password: pw, options: { data: { name } } });
    document.getElementById('rbtn').classList.remove('dn');
    document.getElementById('rload').classList.add('dn');
    if (error) { showErr('re', error.message); return }
    if (signData?.user) {
      const allUsers = await store.users();
      await store.ensureUser({ id: signData.user.id, email, name, role: allUsers.length === 0 ? 'admin' : 'user' });
      const u = await getUser();
      if (u) { setUser(u); go('/'); return }
    }
    document.getElementById('rok').textContent = 'Account created! Check your email for confirmation.';
    document.getElementById('rok').style.display = 'block';
  } else {
    if (localUsers().find(x => x.email === email)) { document.getElementById('rbtn').classList.remove('dn'); document.getElementById('rload').classList.add('dn'); showErr('re', 'Email already registered'); return }
    if (localUsers().find(x => x.name === name)) { document.getElementById('rbtn').classList.remove('dn'); document.getElementById('rload').classList.add('dn'); showErr('re', 'Username already taken'); return }
    const u = { id: uid(), name, email, pw: btoa(pw), role: localUsers().length === 0 ? 'admin' : 'user' };
    const us = localUsers(); us.push(u); saveLocalUsers(us);
    document.getElementById('rbtn').classList.remove('dn');
    document.getElementById('rload').classList.add('dn');
    setUser(u);
    go('/');
  }
}

async function logout() {
  if (supabase) await supabase.auth.signOut();
  DB('uid', null); user = null; navUpd(); go('/');
}

function navUpd() {
  document.getElementById('n-out').className = user ? 'dn' : '';
  document.getElementById('n-in').className = user ? '' : 'dn';
  document.getElementById('n-up').className = user ? 'nav-link' : 'dn';
  if (user) {
    const badge = user.role === 'admin' ? ' 👑' : user.role === 'moderator' ? ' 🛡' : '';
    document.getElementById('n-un').innerHTML = esc(user.name) + badge;
    document.getElementById('n-adm').className = canModerate() ? 'nav-link' : 'dn';
  }
}

function showErr(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg; el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none' }, 5000);
}

// ===== ROUTING =====
function go(p) { location.hash = '#' + p }
window.addEventListener('hashchange', route);
window.addEventListener('load', async () => {
  supabase = await initSupabase();
  user = await getUser();
  navUpd();
  if (!user) initDemo();
  else localStorage.setItem('cc_demo_cleared', '1');
  route();
});

async function route() {
  const p = (location.hash || '#/').slice(1) || '/';
  document.querySelectorAll('.page').forEach(x => x.classList.remove('active'));
  if (p === '/') { document.getElementById('p-home').classList.add('active'); await load() }
  else if (p === '/login') { document.getElementById('p-login').classList.add('active') }
  else if (p === '/register') { document.getElementById('p-reg').classList.add('active') }
  else if (p === '/upload') { showUp() }
  else if (p.startsWith('/mods/')) { await showMod(p.split('/')[2]) }
  else if (p === '/admin') { await showAdm() }
  else { document.getElementById('p-home').classList.add('active'); await load() }
}

// ===== HOME =====
async function load() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  const at = document.querySelector('.tb button[data-t].on');
  const sort = document.getElementById('sort').value;
  const statusEl = document.querySelector('#sb-status button.on');
  const status = statusEl?.dataset?.s || (canModerate() ? 'all' : 'approved');
  const grid = document.getElementById('grid');
  const pgEl = document.getElementById('pg');
  const giText = document.getElementById('gi-text');
  let page = parseInt(pgEl.dataset.page) || 1;
  const ppEl = document.getElementById('pp');
  const perPage = ppEl ? parseInt(ppEl.value) : 15;
  let total = 0, totalPages = 0, start = 0, pageMs = [];

  grid.innerHTML = '<div class="load">Loading...</div>';
  giText.textContent = '';
  pgEl.innerHTML = '';

  try {
    const ms = await store.mods(q || undefined, at?.dataset.t || undefined, sort, status !== 'all' ? status : undefined);
    total = ms.length;
    totalPages = Math.ceil(total / perPage);
    if (page > totalPages && totalPages > 0) page = totalPages;
    start = (page - 1) * perPage;
    pageMs = ms.slice(start, start + perPage);

    giText.textContent = total ? `Showing ${start + 1}–${Math.min(start + perPage, total)} of ${total} mod${total === 1 ? '' : 's'}` : '';

    grid.innerHTML = pageMs.length ? pageMs.map(m => {
      const id = m.id;
      const t = m.t || m.title;
      const d = m.d || m.description;
      const a = m.a || m.author_name;
      const v = m.v || m.version;
      const im = m.im || m.image_url;
      const dl = m.dl ?? m.downloads ?? 0;
      const tgs = m.tgs || m.tags || [];
      const ts = m.ts || m.created_at;
      const us = m.us || m.updated_at || ts;
      const ap = m.ap ?? (m.approved === undefined ? 1 : m.approved ? 1 : 0);
      const bdg = ap === 0 ? '<span class="card-bdg p">Pending</span>' : ap === -1 ? '<span class="card-bdg r">Rejected</span>' : '';
      return `<div class="card" onclick="go('/mods/${id}')">
  <div class="card-i">${im ? `<img src="${im}" alt="" loading="lazy">` : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>'}</div>
  <div class="card-b">
    <div class="card-top">
      <h3>${esc(t)}</h3>
      <span class="card-v">v${esc(v)}</span>
      ${bdg}
      <span class="card-meta">${fmtN(dl)} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span class="card-meta-dot">•</span>${timeAgo(ts)}</span>
    </div>
    <div class="card-author">${esc(a)}</div>
    <div class="card-desc">${esc(d)}</div>
    ${tgs.length ? `<div class="card-tags">${tgs.map(tg => `<span>${esc(tg)}</span>`).join('')}</div>` : ''}
  </div>
</div>`;
    }).join('') : '<div class="emp"><p>No mods yet</p><p>Be the first to upload one!</p></div>';
  } catch { grid.innerHTML = '<div class="emp"><p>Failed to load mods</p></div>' }

  renderPagination(page, totalPages, perPage);
  await renderSidebar(at, status);
}

function renderPagination(page, totalPages, perPage) {
  const pgEl = document.getElementById('pg');
  if (totalPages <= 1) { pgEl.innerHTML = ''; return }
  let h = '<div class="pg-info">Page</div>';
  const maxVis = 5;
  let startP = Math.max(1, page - Math.floor(maxVis / 2));
  let endP = Math.min(totalPages, startP + maxVis - 1);
  if (endP - startP + 1 < maxVis) startP = Math.max(1, endP - maxVis + 1);
  for (let i = startP; i <= endP; i++) {
    h += `<button class="pg-btn${i === page ? ' pg-a' : ''}" onclick="goPage(${i})">${i}</button>`;
  }
  h += `<span class="pg-info">of ${totalPages}</span>`;
  h += `<span class="pg-per">Per page: <select id="pp" onchange="document.getElementById('pg').dataset.page='1';load()"><option value="10"${perPage===10?' selected':''}>10</option><option value="15"${perPage===15?' selected':''}>15</option><option value="20"${perPage===20?' selected':''}>20</option><option value="50"${perPage===50?' selected':''}>50</option></select></span>`;
  pgEl.innerHTML = h;
}

function goPage(p) {
  document.getElementById('pg').dataset.page = p;
  load();
}

async function renderSidebar(at, curStatus) {
  const tagsEl = document.getElementById('tb');
  const statusEl = document.getElementById('sb-status');
  const ts = await store.tags();
  const allTags = [...new Set([...PREDEFINED_TAGS.map(t => t.toLowerCase()), ...ts])].sort();
  const hasF = document.getElementById('q').value || at;
  tagsEl.innerHTML = allTags.map(t => `<button data-t="${esc(t)}" class="${at?.dataset.t === t ? 'on' : ''}" onclick="filterT(this)">${esc(t)}</button>`).join('') || '<span style="font-size:12px;color:var(--muted)">No tags</span>';
  const can = canModerate();
  statusEl.innerHTML = `<button data-s="approved" class="${curStatus === 'approved' || (!can && curStatus === undefined) ? 'on' : ''}" onclick="setStatus('approved')"><span class="sb-dot a"></span>Approved</button>
<button data-s="pending" class="${curStatus === 'pending' ? 'on' : ''}" onclick="setStatus('pending')"><span class="sb-dot p"></span>Pending</button>
${can ? `<button data-s="all" class="${curStatus === 'all' ? 'on' : ''}" onclick="setStatus('all')"><span class="sb-dot" style="background:var(--muted)"></span>All</button>` : ''}`;

}

function setStatus(s) {
  document.querySelectorAll('#sb-status button').forEach(b => b.classList.remove('on'));
  document.querySelector(`#sb-status button[data-s="${s}"]`)?.classList.add('on');
  document.getElementById('pg').dataset.page = '1';
  load();
}

function filterT(el) {
  document.querySelectorAll('.tb button[data-t]').forEach(b => b.classList.remove('on'));
  el.classList.toggle('on');
  document.getElementById('pg').dataset.page = '1';
  load();
}
function clr() {
  document.getElementById('q').value = '';
  document.querySelectorAll('.tb button[data-t].on').forEach(b => b.classList.remove('on'));
  document.querySelectorAll('#sb-status button').forEach((b, i) => { b.classList.toggle('on', i === 0) });
  document.getElementById('pg').dataset.page = '1';
  load();
}

// ===== UPLOAD =====
function showUp() {
  if (!user) {
    document.getElementById('p-up').classList.add('active');
    document.getElementById('up-f').innerHTML = '<p style="color:var(--muted);padding:30px;text-align:center">Sign in to upload mods</p><p style="text-align:center"><a onclick="go(\'/login\')" style="cursor:pointer">Sign In</a></p>';
    return;
  }
  document.getElementById('p-up').classList.add('active');
  renderTagPicker();
}

function renderTagPicker() {
  const el = document.getElementById('tag-picker');
  if (!el) return;
  const ut = document.getElementById('utg');
  el.innerHTML = PREDEFINED_TAGS.map(t => `<button data-tg="${t.toLowerCase()}" class="${ut.value.toLowerCase().split(',').map(x=>x.trim()).includes(t.toLowerCase())?'on':''}" onclick="toggleTag(this)">${t}</button>`).join('');
  document.getElementById('utg').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = this.value.trim().toLowerCase();
      if (v && !el.querySelector(`[data-tg="${v}"]`)) {
        el.insertAdjacentHTML('beforeend', `<button data-tg="${v}" class="on" onclick="toggleTag(this)">${v.charAt(0).toUpperCase()+v.slice(1)}</button>`);
      }
      this.value = '';
    }
  });
}

function toggleTag(btn) {
  btn.classList.toggle('on');
  syncTagInput();
}

function syncTagInput() {
  const tags = [...document.querySelectorAll('#tag-picker button.on')].map(b => b.dataset.tg);
  document.getElementById('utg').value = tags.join(', ');
}

window.syncTagInput = syncTagInput;

async function upload() {
  const title = document.getElementById('ut').value.trim();
  const ver = document.getElementById('uv').value.trim();
  const desc = document.getElementById('ud').value.trim();
  const tagsStr = document.getElementById('utg').value.trim();
  const fileUrl = document.getElementById('uf').value.trim();
  const imgUrl = document.getElementById('ui').value.trim();

  if (!title) { showErr('ue', 'Enter a title'); return }
  if (!desc) { showErr('ue', 'Enter a description'); return }
  if (!fileUrl) { showErr('ue', 'Enter a ZIP URL'); return }
  try { new URL(fileUrl) } catch { showErr('ue', 'Invalid URL'); return }
  if (imgUrl) { try { new URL(imgUrl) } catch { showErr('ue', 'Invalid screenshot URL'); return } }

  const tags = tagsStr ? tagsStr.split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : [];
  document.getElementById('utg').value = tags.join(', ');
  const id = uid();

  await store.create({
    id, title, version: ver || '1.0.0', description: desc,
    file_url: fileUrl, image_url: imgUrl || null,
    tags, author_name: user.name, author_id: user.id
  });
  await store.addTags(tags);

  document.getElementById('ut').value = '';
  document.getElementById('ud').value = '';
  document.getElementById('uf').value = '';
  document.getElementById('ui').value = '';
  document.getElementById('utg').value = '';
  document.getElementById('ue').textContent = 'Mod submitted and pending review by a moderator.';
  document.getElementById('ue').style.display = 'block';
  setTimeout(() => { document.getElementById('ue').style.display = 'none' }, 5000);
  go('/mods/' + id);
}

// ===== MOD DETAIL =====
async function showMod(id) {
  document.getElementById('p-mod').classList.add('active');
  const div = document.getElementById('md');
  div.innerHTML = '<div class="load">Loading...</div>';

  try {
    const m = await store.mod(id);
    if (!m) { div.innerHTML = '<div class="emp"><p>Mod not found</p></div>'; return }

    const t = m.t || m.title, d = m.d || m.description, v = m.v || m.version,
          f = m.f || m.file_url, im = m.im || m.image_url, a = m.a || m.author_name,
          au = m.au || m.author_id, dl = m.dl ?? m.downloads ?? 0,
          ts = m.ts || m.created_at, tgs = m.tgs || m.tags || [];
    const ap = m.ap ?? (m.approved === undefined ? 1 : m.approved ? 1 : 0);

    const canDel = user && (user.id === au || user.role === 'admin');
    const isOwner = user && user.id === au;
    const canMod = canModerate();
    const bdg = ap === 0 ? '<span class="card-bdg p" style="font-size:13px;padding:2px 10px">Pending</span>' :
                ap === -1 ? '<span class="card-bdg r" style="font-size:13px;padding:2px 10px">Rejected</span>' : '';

    div.innerHTML = `
      <div class="md">
        <div class="md-i">${im ? `<img src="${im}" alt="">` : '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>'}</div>
        <div class="md-b">
          <div class="md-h">
            <h2>${esc(t)} <span class="md-v">v${esc(v)}</span> ${bdg}</h2>
            <div style="display:flex;gap:4px;flex-shrink:0;align-items:flex-start">
              ${isOwner ? `<button class="btn-x" onclick="editMod('${id}')" title="Edit"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>` : ''}
              ${canDel ? `<button class="btn-x" onclick="delMod('${id}')" title="Delete"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>` : ''}
            </div>
          </div>
          <div class="md-m"><span>👤 ${esc(a)}</span><span>📅 ${new Date(ts).toLocaleDateString('en-US')}</span><span>⬇ ${dl}</span></div>
          <div class="card-t" style="margin-top:10px">${(tgs||[]).map(t => `<span>${esc(t)}</span>`).join('')}</div>
          ${ap !== 1 && canMod ? `<div style="display:flex;gap:8px;margin-top:12px">
            <button class="btn" onclick="appr('${id}',true)" style="flex:1">✅ Approve</button>
            <button class="btn" onclick="appr('${id}',false)" style="flex:1;background:var(--danger);color:#fff">❌ Reject</button>
          </div>` : ''}
          <div class="md-d">${esc(d)}</div>
          <a href="${f}" target="_blank" rel="noopener" class="btn-d" onclick="trackDl('${id}')">⬇ Download Mod</a>
        </div>
      </div>`;
  } catch { div.innerHTML = '<div class="emp"><p>Failed to load mod</p></div>' }
}

async function trackDl(id) { await store.trackDownload(id) }

async function delMod(id) {
  if (!confirm('Delete this mod?')) return;
  await store.delete(id);
  go('/');
}

async function appr(id, approved) {
  const label = approved ? 'approve' : 'reject';
  if (!confirm(`Are you sure you want to ${label} this mod?`)) return;
  await store.setApproval(id, approved);
  showMod(id);
}

async function editMod(id) {
  const m = await store.mod(id);
  if (!m) return;
  document.getElementById('ut').value = m.t || m.title;
  document.getElementById('uv').value = m.v || m.version;
  document.getElementById('ud').value = m.d || m.description;
  document.getElementById('utg').value = (m.tgs || m.tags || []).join(', ');
  document.getElementById('uf').value = m.f || m.file_url;
  document.getElementById('ui').value = m.im || m.image_url || '';
  await store.delete(id);
  go('/upload');
}

// ===== ADMIN =====
async function showAdm() {
  document.getElementById('p-adm').classList.add('active');
  const el = document.getElementById('adm');
  if (!user || !canModerate()) { el.innerHTML = '<p style="color:var(--muted);padding:20px">🔒 Access denied</p>'; return }

  try {
    const ms = await store.mods('', null, 'newest', 'all');
    const pending = ms.filter(m => {
      const ap = m.ap ?? (m.approved === undefined ? 1 : m.approved ? 1 : 0);
      return ap === 0;
    });
    const us = await store.users();

    el.innerHTML = `
      ${pending.length ? `<div class="sec"><h3>⏳ Pending Mods (${pending.length})</h3>
        <div class="tw"><table><thead><tr><th>Name</th><th>Author</th><th>⬇</th><th>Approve</th></tr></thead>
          <tbody>${pending.map(m => `<tr><td><a onclick="go('/mods/${m.id}')">${esc(m.t || m.title)}</a></td><td style="color:var(--muted)">${esc(m.a || m.author_name)}</td><td style="color:var(--muted)">${m.dl ?? m.downloads ?? 0}</td><td style="display:flex;gap:4px"><button class="btn-s" onclick="appr('${m.id}',true)" style="color:#22c55e">Approve</button><button class="btn-s" onclick="appr('${m.id}',false)" style="color:var(--danger)">Reject</button></td></tr>`).join('')}
          </tbody></table></div></div>` : ''}
      <div class="sec"><h3>📦 All Mods (${ms.length})</h3>
        ${ms.length ? `<div class="tw"><table><thead><tr><th>Name</th><th>Author</th><th>Status</th><th>⬇</th><th></th></tr></thead>
          <tbody>${ms.map(m => {
            const ap = m.ap ?? (m.approved === undefined ? 1 : m.approved ? 1 : 0);
            const st = ap === 1 ? '<span class="bdg" style="background:rgba(34,197,94,.15);color:#22c55e">Approved</span>' : ap === 0 ? '<span class="bdg" style="background:rgba(245,158,11,.15);color:var(--accent)">Pending</span>' : '<span class="bdg" style="background:rgba(239,68,68,.15);color:var(--danger)">Rejected</span>';
            return `<tr><td><a onclick="go('/mods/${m.id}')">${esc(m.t || m.title)}</a></td><td style="color:var(--muted)">${esc(m.a || m.author_name)}</td><td>${st}</td><td style="color:var(--muted)">${m.dl ?? m.downloads ?? 0}</td><td><button class="btn-x" onclick="delMod('${m.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></td></tr>`;
          }).join('')}
          </tbody></table></div>` : '<p style="color:var(--muted);font-size:14px">No mods</p>'}
      </div>
      <div class="sec"><h3>👥 Users (${us.length})</h3>
        <div class="tw"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead>
          <tbody>${us.map(u => {
            const uid = u.user_id || u.id;
            const nm = u.name || esc(u.email);
            const isMe = user && (user.id === uid || user.user_id === uid);
            const canEdit = u.role !== 'admin' && !isMe;
            return `<tr${isMe?' style="background:rgba(245,158,11,.05)"':''}><td>${esc(nm)}${isMe?' <span style="font-size:11px;color:var(--accent)">(you)</span>':''}</td><td style="color:var(--muted)">${esc(u.email)}</td><td><span class="bdg ${u.role==='admin'?'bdg-a':u.role==='moderator'?'bdg-m':'bdg-u'}">${u.role}</span></td><td>${canEdit?`<select class="adm-role" onchange="setRole('${uid}',this.value)"><option value="user"${u.role==='user'?' selected':''}>user</option><option value="moderator"${u.role==='moderator'?' selected':''}>moderator</option><option value="admin"${u.role==='admin'?' selected':''}>admin</option></select>`:'—'}</td></tr>`;
          }).join('')}
          </tbody></table></div>
      </div>
      <div class="sec"><h3>💾 Data</h3>
        <p style="font-size:14px;color:var(--muted)">
          ${supabase ? 'Mods stored in Supabase.' : 'All data stored in localStorage.'}
          <button class="btn-s" onclick="expData()" style="margin-left:8px">Export JSON</button>
          ${!supabase ? `<button class="btn-s" onclick="if(confirm('Delete all data?')){localStorage.clear();location.reload()}" style="color:var(--danger)">Delete all</button>` : ''}
        </p>
      </div>`;
  } catch (e) { el.innerHTML = '<div class="emp"><p>Failed to load</p></div>'; console.error(e) }
}

async function setRole(id, role) {
  await store.setUserRole(id, role);
  if (user && (user.id === id || user.user_id === id)) { user.role = role; navUpd() }
  showAdm();
}

function expData() {
  const blob = new Blob([JSON.stringify({ backup: true }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'cannycat-export.json'; a.click();
  URL.revokeObjectURL(a.href);
}

// ===== DEMO =====
function initDemo() {
  if (localStorage.getItem('cc_demo_cleared') || DB('demo')) return;
  DB('demo', true);
  const us = [{ id: 'demo', name: 'Demo', email: 'demo@ucg', pw: btoa('demo'), role: 'admin' }];
  saveLocalUsers(us);
  saveLocalMods([
    { id: 'd1', t: 'Cat Ball Mod', v: '1.2.0', d: 'Replaces the golf ball with a cat. Now you play as a cat! Meow!', f: 'https://example.com/cat-ball.zip', im: '', tgs: ['fun', 'gameplay'], a: 'Demo', au: 'demo', dl: 42, ts: Date.now() - 86400000, us: Date.now() - 3600000, ap: 1 },
    { id: 'd2', t: 'HD Texture Pack', v: '2.0.0', d: '4K texture pack for all surfaces, characters and objects.', f: 'https://example.com/hd-textures.zip', im: '', tgs: ['visual'], a: 'Demo', au: 'demo', dl: 28, ts: Date.now() - 172800000, us: Date.now() - 86400000, ap: 1 },
    { id: 'd3', t: 'Lo-Fi Music Pack', v: '1.0.0', d: 'Replaces soundtrack with relaxing lo-fi hip hop beats.', f: 'https://example.com/lofi.zip', im: '', tgs: ['audio', 'fun'], a: 'Demo', au: 'demo', dl: 15, ts: Date.now() - 259200000, us: Date.now() - 259200000, ap: 1 }
  ]);
  saveLocalTags(['fun', 'gameplay', 'visual', 'audio']);
}
