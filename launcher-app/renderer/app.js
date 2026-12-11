const SUPABASE_URL = 'https://rbeziydckrbejluorznz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_rKWsKr8AAYH_QVwYjr2AZQ_MViDMFst';

const SITE_URL = 'https://play.retroxia.workers.dev/';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const REMEMBER_DAYS = 30, LOGIN_KEY = 'rx_login_at';
let sb = null, user = null, worlds = [], busy = false, authMode = 'login';

function setStatus(text, percent = null) {
  $('status-text').textContent = text || '';
  $('bar-wrap').hidden = percent === null;
  $('bar').style.width = (percent || 0) + '%';
}

// ---------- Вход ----------
function openAuth(mode) {
  authMode = mode;
  $('auth-title').textContent = mode === 'login' ? 'Login' : 'Create your account';
  $('auth-submit').textContent = mode === 'login' ? 'Login' : 'Register';
  $('username-row').hidden = mode === 'login';
  $('auth-msg').textContent = '';
  if (!$('auth').open) $('auth').showModal();
}
const say = (text, ok) => { $('auth-msg').textContent = text; $('auth-msg').classList.toggle('ok', !!ok); };

$('auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!sb) return say('No connection to the server.');
  const email = $('auth-email').value.trim(), password = $('auth-password').value, username = $('auth-username').value.trim();
  if (authMode === 'register' && username.length < 3) return say('Username must be at least 3 characters.');
  if (!email || password.length < 6) return say('Enter email and a password of 6+ characters.');
  $('auth-submit').disabled = true;
  try {
    const result = authMode === 'login'
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password, options: { data: { username } } });
    if (result.error) return say(result.error.message);
    if (!result.data.session) return say('Check your email to confirm the account.', true);
    try { localStorage.setItem(LOGIN_KEY, String(Date.now())); } catch {}
    $('auth').close();
  } catch (e) {
    say(e.message);
  } finally {
    $('auth-submit').disabled = false;
  }
});
$('auth-cancel').onclick = () => $('auth').close();
$('login-btn').onclick = () => openAuth('login');
$('register-btn').onclick = () => openAuth('register');
$('logout-btn').onclick = () => sb && sb.auth.signOut();
$('register-btn2').onclick = () => openAuth('register');
function showView(name) {
  $('view-home').hidden = name !== 'home';
  $('view-avatar').hidden = name !== 'avatar';
  $('view-store').hidden = name !== 'store';
  $('store-btn').classList.toggle('active', name === 'store');
  $('home-btn').classList.toggle('active', name === 'home');
  $('avatar-btn').classList.toggle('active', name === 'avatar');
  if (name === 'avatar') window.AvatarEditor.open();
  if (name === 'store') openStore();
}
function openAvatar() {
  if (!user) { openAuth('login'); say('Login to edit your avatar.'); return; }
  showView('avatar');
}
$('avatar-btn').onclick = $('avatar-btn2').onclick = openAvatar;
$('home-btn').onclick = () => showView('home');
let storeUi = null;
function openStore() {
  if (!storeUi) storeUi = RxStore.mount($('store-root'), {
    sb, supabaseUrl: SUPABASE_URL, siteUrl: SITE_URL, getUser: () => user,
    onCoins: n => { $('user-coins').textContent = $('side-coins').textContent = n; },
    openExternal: url => window.rx.openUrl(url)
  });
  else storeUi.reload();
}
$('store-btn').onclick = () => { if (!user) { openAuth('login'); say('Login to open the store.'); return; } showView('store'); };
$('logo').onclick = e => e.preventDefault();

async function refreshUser() {
  const { data } = await sb.auth.getSession();
  user = data.session ? data.session.user : null;
  if (!user) { showView('home'); storeUi = null; }
  $('guest-box').hidden = !!user;
  $('user-box').hidden = !user;
  $('profile-user').hidden = !user;
  $('profile-guest').hidden = !!user;
  if (!user) return;
  const { data: profile } = await sb.from('profiles').select('username, coins, avatar_colors').eq('id', user.id).maybeSingle();
  $('user-name').textContent = profile ? profile.username : 'Retroxian';
  $('user-coins').textContent = $('side-coins').textContent = profile ? profile.coins : 0;
  $('hello-name').textContent = $('user-name').textContent;
  if (profile && profile.avatar_colors && window.Avatar3D) window.Avatar3D.setColors(profile.avatar_colors);
}

// ---------- Миры ----------
// Превью-сцена: небо, базплейт и пара блоков, у каждого мира своя
function sceneUrl(title) {
  let seed = 7;
  for (const c of title) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pick = list => list[Math.floor(rnd() * list.length)];
  const [top, mid, bottom] = pick([['#2c6fd6', '#7db2ff', '#dcebff'], ['#c8453c', '#f58a5c', '#ffe3bf'], ['#1f8f86', '#5cc9bd', '#e1f7f1'], ['#5a45c8', '#9a86f0', '#e6e0fb']]);
  const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  let blocks = '';
  const list = [];
  for (let i = 0; i < 4 + Math.floor(rnd() * 3); i++) list.push({ w: 14 + rnd() * 22, h: 12 + rnd() * 30, x: 8 + rnd() * 110, d: 7 + rnd() * 6, c: pick(['#d9382b', '#1f7fd6', '#f5cd30', '#4fae52', '#8a42a8', '#e8903f']) });
  list.sort((p, q) => p.x - q.x).forEach(({ w, h, x, d, c }) => {
    const y = 86 - h;  // нижний край на травe
    blocks += `<ellipse cx="${x + w / 2 + d / 2}" cy="87" rx="${w * .7}" ry="3" fill="#0006"/>` +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>` +
      `<polygon points="${x},${y} ${x + d},${y - d * .7} ${x + w + d},${y - d * .7} ${x + w},${y}" fill="${shade(c, 1.35)}"/>` +
      `<polygon points="${x + w},${y} ${x + w + d},${y - d * .7} ${x + w + d},${y + h - d * .7} ${x + w},${y + h}" fill="${shade(c, .6)}"/>` +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#0008"/>`;
  });
  const cloud = (x, y, k) => `<g fill="#fff" opacity=".75"><ellipse cx="${x}" cy="${y}" rx="${14 * k}" ry="${4.5 * k}"/><ellipse cx="${x + 8 * k}" cy="${y - 3 * k}" rx="${8 * k}" ry="${4 * k}"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6bc45e"/><stop offset="1" stop-color="#2f7a33"/></linearGradient>
    <radialGradient id="v" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#0000"/><stop offset="1" stop-color="#0007"/></radialGradient>
    <radialGradient id="o"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff0"/></radialGradient></defs>
    <rect width="160" height="100" fill="url(#s)"/><circle cx="${30 + rnd() * 100}" cy="22" r="26" fill="url(#o)" opacity=".7"/>
    ${cloud(30 + rnd() * 30, 20 + rnd() * 10, 1)}${cloud(100 + rnd() * 30, 30 + rnd() * 8, .8)}
    <rect y="74" width="160" height="26" fill="url(#g)"/><path d="M0 80H160M0 88H160M0 96H160M24 74L4 100M64 74L52 100M104 74L108 100M144 74L164 100" stroke="#0002" fill="none"/>
    ${blocks}<rect width="160" height="100" fill="url(#v)"/></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

function renderWorlds() {
  const query = $('search').value.trim().toLowerCase();
  const shown = worlds.filter(w => (w.title + ' ' + (w.creator_name || '')).toLowerCase().includes(query));
  $('count').textContent = shown.length ? `(${shown.length})` : '';
  if (!shown.length) { $('grid').replaceChildren(el('p', 'muted', worlds.length ? 'Nothing found.' : 'No games yet.')); return; }
  $('grid').replaceChildren(...shown.map(w => {
    const card = el('article', 'card'), info = el('div', 'info');
    const thumb = el('div', 'thumb');
    thumb.style.backgroundImage = sceneUrl(w.title);
    const play = el('button', 'btn green wide', '▶ Play');
    play.onclick = () => playWorld(w, play);
    info.append(el('b', '', w.title), el('span', '', 'By ' + (w.creator_name || 'unknown')), el('p', '', w.description || ''), play);
    card.append(thumb, info);
    return card;
  }));
}
$('search').addEventListener('input', renderWorlds);

async function loadWorlds() {
  const { data, error } = await sb.from('worlds').select('*').eq('is_active', true);
  if (error) { $('grid').replaceChildren(el('p', 'muted', 'Failed to load games: ' + error.message)); return; }
  worlds = data;
  renderWorlds();
}

async function playWorld(world, button) {
  if (!user) { openAuth('login'); return; }
  if (busy) return;
  busy = true;
  button.disabled = true;
  try {
    // Сначала игра (может скачиваться долго), потом токен: он живёт всего пару минут
    await window.rx.prepare();
    const { data, error } = await sb.from('join_tokens').insert({ user_id: user.id, world_id: world.id }).select('token').single();
    if (error) throw new Error(error.message);
    let uri = 'retroxia://join?token=' + encodeURIComponent(data.token);
    if (world.server_ip) uri += '&ip=' + encodeURIComponent(world.server_ip);
    if (world.server_port) uri += '&port=' + encodeURIComponent(world.server_port);
    await window.rx.play(uri);
  } catch (e) {
    setStatus('Error: ' + e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  } finally {
    busy = false;
    button.disabled = false;
  }
}

async function showGameInfo() {
  const info = await window.rx.gameInfo();
  $('game-info').textContent = !info.supported ? 'Platform not supported yet' : info.version ? `Game ${info.version}` : 'Game not installed yet';
}

async function start() {
  window.rx.onStatus(s => setStatus(s.text, s.percent));
  window.rx.onUpdateReady(v => { $('update-btn').textContent = 'Restart to update to ' + v; $('update-btn').hidden = false; });
  $('update-btn').onclick = () => window.rx.installUpdate();
  showGameInfo();
  try {
    if (!window.supabase) throw new Error('Could not load the server library.');
    // lock: без navigator.locks (в Electron иногда зависает), сессия хранится в localStorage приложения
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, lock: async (_name, _timeout, fn) => await fn() }
    });
    // Устройство запоминается на 30 дней с момента входа
    let at = 0;
    try { at = Number(localStorage.getItem(LOGIN_KEY)) || 0; } catch {}
    if (at && Date.now() - at > REMEMBER_DAYS * 864e5) {
      await sb.auth.signOut();
      try { localStorage.removeItem(LOGIN_KEY); } catch {}
    }
    sb.auth.onAuthStateChange(() => { refreshUser().catch(() => {}); });
    await refreshUser();
  } catch (e) {
    $('grid').replaceChildren(el('p', 'muted', 'Connection problem: ' + e.message));
    return;
  }
  loadWorlds();
}
start();
