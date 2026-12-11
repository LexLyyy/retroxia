const { app, BrowserWindow, ipcMain, shell, Menu, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const { spawn } = require('child_process');
const crypto = require('crypto');
const extract = require('extract-zip');

// ---- Настройки ----
const REPO = 'LexLyyy/retroxia';                         // GitHub-репозиторий с релизами игры
const SITE = 'https://play.retroxia.workers.dev';
const ASSETS = { win32: 'RetroxiaBuild-windows.zip', linux: 'RetroxiaBuild-linux.zip', darwin: 'RetroxiaBuild-macos.zip' };
const EXES = { win32: 'Retroxia.exe', linux: 'Retroxia.x86_64', darwin: 'Retroxia.app/Contents/MacOS/Retroxia' };
const GAME_TAG = 'game';                                 // релиз (pre-release), где лежат zip игры
const JOIN_URI = /^retroxia:\/\/join\?token=[0-9a-fA-F-]{36}(&(ip|port)=[A-Za-z0-9.-]{1,64})*$/;

const GAME_DIR = () => path.join(app.getPath('userData'), 'game');
const VERSION_FILE = () => path.join(app.getPath('userData'), 'game-version.txt');

let win = null;
let pendingUri = null;
let working = false;

const findUri = argv => argv.find(a => JOIN_URI.test(a));
const say = (text, percent = null) => win && win.webContents.send('status', { text, percent });
const installedVersion = () => { try { return fs.readFileSync(VERSION_FILE(), 'utf8').trim(); } catch { return ''; } };

// Запрос сначала через сетевой слой Chromium (как в браузере), потом через Node. Возвращает первый успешный ответ.
async function get(url, options = {}) {
  const errors = [];
  for (const [name, request] of [['chromium', u => net.fetch(u, options)], ['node', u => fetch(u, options)]]) {
    try {
      const res = await request(url);
      if (res.ok) return res;
      errors.push(`${name}: HTTP ${res.status} ${res.url || ''}`.trim());
    } catch (e) { errors.push(`${name}: ${e.message}`); }
  }
  throw new Error(errors.join(' | '));
}

// Запасной способ: curl (есть в Windows 10+, macOS и большинстве Linux). Прогресс считаем по размеру файла
function downloadWithCurl(url, size, file) {
  return new Promise((resolve, reject) => {
    const child = spawn('curl', ['-L', '--fail', '--silent', '--show-error', '--retry', '2', '-o', file, url], { windowsHide: true });
    let err = '';
    child.stderr.on('data', d => { err += d; });
    const timer = setInterval(() => {
      try { if (size) { const got = fs.statSync(file).size; say(`Downloading game... ${Math.round(got / size * 100)}%`, got / size * 100); } } catch {}
    }, 400);
    child.on('error', e => { clearInterval(timer); reject(e); });
    child.on('close', code => { clearInterval(timer); code === 0 ? resolve() : reject(new Error('curl: ' + (err.trim() || 'exit code ' + code))); });
  });
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', d => hash.update(d)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });
}

async function download(url, size, file) {
  let res;
  try { res = await get(url); } catch (e) { throw new Error(`Download failed: ${e.message} (${url})`); }
  const total = Number(res.headers.get('content-length')) || size || 0;
  let got = 0;
  const source = Readable.fromWeb(res.body);
  source.on('data', chunk => {
    got += chunk.length;
    if (total) say(`Downloading game... ${Math.round(got / total * 100)}%`, got / total * 100);
  });
  await pipeline(source, fs.createWriteStream(file));
  if (total && got !== total) throw new Error(`Download incomplete (${got} of ${total} bytes)`);
}

// Скачивает или обновляет игру, возвращает путь к исполняемому файлу
// Если игру уже готовят (старт + клик Play), второй вызов ждёт первый, а не качает в тот же файл
let gameJob = null;
function ensureGame() {
  if (!gameJob) gameJob = prepareGame().finally(() => { gameJob = null; });
  return gameJob;
}

async function prepareGame() {
  const asset = ASSETS[process.platform];
  if (!asset) throw new Error('This platform is not supported yet.');
  const exe = path.join(GAME_DIR(), EXES[process.platform]);

  // Игра лежит в отдельном релизе с тегом game: заменили там zip - у всех обновится при следующем Play
  let digest = '', token = '', url = `https://github.com/${REPO}/releases/download/${GAME_TAG}/${asset}`, size = 0, problem = '';
  try {
    const res = await get(`https://api.github.com/repos/${REPO}/releases/tags/${GAME_TAG}`, { headers: { 'User-Agent': 'RetroxiaLauncher' } });
    {
      const file = (await res.json()).assets.find(a => a.name === asset);
      if (!file) throw new Error(`The game release has no file ${asset}.`);
      token = `${file.updated_at}:${file.size}`; url = file.browser_download_url; size = file.size;
      digest = /^sha256:([0-9a-f]{64})$/.exec(file.digest || '')?.[1] || '';
    }
  } catch (e) {
    if (/has no file/.test(e.message)) throw e;
    problem = 'GitHub API: ' + e.message;
  }

  if (!fs.existsSync(exe) || (token && token !== installedVersion())) {
    const zip = path.join(app.getPath('userData'), asset);
    const fresh = GAME_DIR() + '_new';
    say('Downloading game...');
    // До 3 попыток разными способами: Chromium/Node, потом curl. Битый или оборванный архив удаляем
    let lastError;
    const methods = [download, downloadWithCurl, download];
    for (let attempt = 0; attempt < methods.length; attempt++) {
      try {
        await methods[attempt](url, size, zip);
        if (digest && (await sha256(zip)) !== digest) throw new Error('Downloaded file is corrupted (checksum mismatch)');
        say('Installing...', 100);
        fs.rmSync(fresh, { recursive: true, force: true });
        await extract(zip, { dir: fresh });
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        fs.rmSync(zip, { force: true });
        fs.rmSync(fresh, { recursive: true, force: true });
        if (attempt < methods.length - 1) say(`Download failed (${e.message.slice(0, 60)}), trying another way...`);
      }
    }
    if (lastError) throw lastError;
    fs.rmSync(GAME_DIR(), { recursive: true, force: true });
    fs.renameSync(fresh, GAME_DIR());
    fs.rmSync(zip, { force: true });
    fs.writeFileSync(VERSION_FILE(), token || 'direct');
  }
  if (!fs.existsSync(exe)) throw new Error('The game is not installed and could not be downloaded. ' + (problem || 'Check your connection.'));
  if (process.platform !== 'win32') fs.chmodSync(exe, 0o755);
  return exe;
}

async function launch(uri) {
  if (!JOIN_URI.test(uri)) throw new Error('Invalid launch link.');
  if (working) return;
  working = true;
  try {
    const exe = await ensureGame();
    say('Starting game...');
    spawn(exe, ['--', uri], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' }).unref();
    say('Game started. Have fun!');
  } catch (error) {
    say('Error: ' + error.message);
    throw error;
  } finally {
    working = false;
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 760, minHeight: 560,
    backgroundColor: '#10131a', title: 'Retroxia',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}

ipcMain.handle('prepare', async () => { await ensureGame(); say('Game is ready.'); });
ipcMain.handle('play', (_e, uri) => launch(String(uri)));
// ---- Автообновление самого лаунчера (из последнего релиза на GitHub) ----
function setupUpdates() {
  if (!app.isPackaged) return;
  let updater;
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch { return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('update-available', () => say('Downloading launcher update...'));
  updater.on('download-progress', p => say(`Updating launcher... ${Math.round(p.percent)}%`, p.percent));
  updater.on('update-downloaded', info => {
    say('Launcher update ready.');
    if (win) win.webContents.send('update-ready', info.version);
  });
  updater.on('error', e => say('Launcher update check failed: ' + String((e && e.message) || e).split('\n')[0].slice(0, 120)));
  ipcMain.handle('install-update', () => updater.quitAndInstall());
  const check = () => updater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 4 * 60 * 60 * 1000);
}

ipcMain.handle('open-site', () => shell.openExternal(SITE));
// Только страницы нашего сайта
ipcMain.handle('open-url', (_e, url) => { if (typeof url === 'string' && url.startsWith(SITE + '/')) return shell.openExternal(url); });
ipcMain.handle('game-info', () => ({ version: installedVersion(), platform: process.platform, supported: !!ASSETS[process.platform] }));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    const uri = findUri(argv);
    if (uri) launch(uri).catch(() => {});
  });
  app.on('open-url', (event, url) => {  // macOS
    event.preventDefault();
    if (app.isReady()) launch(url).catch(() => {}); else pendingUri = url;
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    if (app.isPackaged) app.setAsDefaultProtocolClient('retroxia');
    createWindow();
    setupUpdates();
    const uri = pendingUri || findUri(process.argv);
    if (uri) win.webContents.once('did-finish-load', () => launch(uri).catch(() => {}));
  });
  app.on('window-all-closed', () => app.quit());
}
