// Каталог Retroxia: лица, майки, штаны. Один файл для сайта и лаунчера.
// RxStore.mount(container, { sb, supabaseUrl, siteUrl, getUser, onCoins, openExternal })
(() => {
  const KINDS = { face: 'Faces', shirt: 'Shirts', pants: 'Pants' };
  const SIZES = { face: 256, shirt: 512, pants: 512 };
  const CSS = `
  .rxs{color:#f1f4fa;font:14px/1.45 'Segoe UI',system-ui,sans-serif}
  .rxs *{box-sizing:border-box}
  .rxs .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;align-items:center}
  .rxs .tab,.rxs .b{border:2px solid #000;border-radius:5px;padding:7px 14px;font:inherit;font-weight:800;color:#fff;cursor:pointer;background:#59658a linear-gradient(#ffffff55,#fff0 50%,#00000030);text-shadow:0 2px 0 #0006;box-shadow:inset 0 2px 0 #fff7,0 3px 0 #000}
  .rxs .tab.on{background-color:#2f7bff}
  .rxs .b.green{background-color:#3ddc84;color:#05281a;text-shadow:none}
  .rxs .b.red{background-color:#d9453a}
  .rxs .b:disabled{opacity:.55;cursor:default}
  .rxs .b:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 #000}
  .rxs .coins{margin-left:auto;color:#ffc83d;font-weight:800}
  .rxs .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}
  .rxs .card{background:#1b2030;border:3px solid #000;border-radius:8px;overflow:hidden;box-shadow:0 4px 0 #000,0 10px 18px #0007;display:flex;flex-direction:column}
  .rxs .pic{height:150px;display:flex;align-items:center;justify-content:center;background:linear-gradient(#4d8ff0,#a9ccff)}
  .rxs .pic img,.rxs .pic canvas{height:130px;width:auto;image-rendering:pixelated}
  .rxs .pic .head{width:110px;height:110px;background:#cc8e69;border:3px solid #0006;border-radius:12px;display:flex}
  .rxs .pic .head img{height:100%;width:100%}
  .rxs .info{padding:10px;display:flex;flex-direction:column;gap:6px;flex:1}
  .rxs .info b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .rxs .by{color:#9aa5bb;font-size:12px}
  .rxs .price{color:#ffc83d;font-weight:800}
  .rxs .badge{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;font-weight:800;background:#ffc83d;color:#3a2a00}
  .rxs .badge.rejected{background:#d9453a;color:#fff}.rxs .badge.approved{background:#3ddc84;color:#05281a}
  .rxs .msg{min-height:20px;margin:0 0 10px;color:#ff8a8a}.rxs .msg.ok{color:#3ddc84}
  .rxs form{display:flex;flex-direction:column;gap:12px;max-width:440px;padding:18px;background:#1b2030;border:3px solid #000;border-radius:8px}
  .rxs label{display:flex;flex-direction:column;gap:4px;color:#9aa5bb;font-weight:700}
  .rxs input,.rxs select{font:inherit;padding:9px 10px;color:#f1f4fa;background:#12151c;border:2px solid #323b52;border-radius:4px}
  .rxs a{color:#7cc0ff}.rxs .muted{color:#9aa5bb}.rxs .empty{padding:30px;text-align:center;color:#9aa5bb}`;
  if (!document.getElementById('rxs-css')) {
    const s = document.createElement('style'); s.id = 'rxs-css'; s.textContent = CSS; document.head.append(s);
  }
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  function mount(root, opts) {
    const { sb } = opts;
    const st = { tab: 'face', items: [], inv: new Set(), equipped: {}, coins: 0, admin: false, uid: null, busy: false };
    root.classList.add('rxs');
    const url = path => /^https?:\/\//.test(path) ? path : `${opts.supabaseUrl}/storage/v1/object/public/items/${path}`;
    const say = (text, ok) => { const m = root.querySelector('.msg'); if (m) { m.textContent = text || ''; m.classList.toggle('ok', !!ok); } };

    async function load() {
      const u = opts.getUser();
      if (!u) { root.replaceChildren(el('p', 'empty', 'Login to open the store.')); return; }
      st.uid = u.id;
      const [p, inv, items] = await Promise.all([
        sb.from('profiles').select('coins, equipped, is_admin').eq('id', u.id).maybeSingle(),
        sb.from('inventory').select('item_id'),
        sb.from('items').select('*').order('created_at', { ascending: false }),
      ]);
      if (items.error) { root.replaceChildren(el('p', 'empty', 'Store is not set up yet: ' + items.error.message)); return; }
      st.coins = p.data ? p.data.coins : 0;
      st.equipped = (p.data && p.data.equipped) || {};
      st.admin = !!(p.data && p.data.is_admin);
      st.inv = new Set((inv.data || []).map(r => r.item_id));
      st.items = items.data || [];
      if (opts.onCoins) opts.onCoins(st.coins);
      render();
    }

    // Картинка вещи: лицо — на голове, одежда — вид спереди
    function thumb(item) {
      const box = el('div', 'pic'), img = new Image();
      img.alt = item.name;
      if (item.kind === 'face') {
        const head = el('div', 'head'); img.src = url(item.path); head.append(img); box.append(head); return box;
      }
      const c = document.createElement('canvas'); c.width = c.height = 160;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      const skin = '#cc8e69';
      g.fillStyle = skin; g.fillRect(0, 0, 40, 80); g.fillRect(120, 0, 40, 80);
      g.fillStyle = item.kind === 'pants' ? '#232a3d' : skin; g.fillRect(40, 0, 80, 80);
      g.fillStyle = item.kind === 'shirt' ? '#232a3d' : skin; g.fillRect(40, 80, 80, 80);
      img.onload = () => {
        const cut = (sx, sy, sw, sh, dx, dy) => g.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh);
        if (item.kind === 'shirt') { cut(296, 48, 40, 80, 0, 0); cut(48, 216, 40, 80, 120, 0); cut(48, 48, 80, 80, 40, 0); }
        else { cut(216, 216, 40, 80, 40, 80); cut(384, 216, 40, 80, 80, 80); }
      };
      img.src = url(item.path);
      box.append(c);
      return box;
    }

    async function act(fn, okText) {
      if (st.busy) return; st.busy = true;
      try { await fn(); await load(); if (okText) say(okText, true); }
      catch (e) { say(e.message || String(e)); }
      finally { st.busy = false; }
    }
    const rpc = async (name, args) => { const { data, error } = await sb.rpc(name, args); if (error) throw new Error(error.message); return data; };

    function card(item, mode) {
      const c = el('article', 'card'), info = el('div', 'info');
      info.append(el('b', '', item.name), el('span', 'by', 'By ' + item.creator_name));
      const owned = st.inv.has(item.id), worn = st.equipped[item.kind] === item.id;
      if (mode === 'review') {
        const row = el('div'); row.style.cssText = 'display:flex;gap:6px';
        const ok = el('button', 'b green', 'Approve'), no = el('button', 'b red', 'Reject');
        ok.onclick = () => act(() => rpc('review_item', { p_item: item.id, p_approve: true }), 'Approved.');
        no.onclick = () => { const r = prompt('Reason for rejection?', 'Not allowed'); if (r !== null) act(() => rpc('review_item', { p_item: item.id, p_approve: false, p_reason: r }), 'Rejected.'); };
        info.append(el('span', 'price', `${KINDS[item.kind]} · ${item.price} coins`), row); row.append(ok, no);
      } else if (mode === 'mine' && item.creator_id === st.uid && item.status !== 'approved') {
        info.append(el('span', 'badge ' + item.status, item.status === 'pending' ? 'Waiting for review' : 'Rejected'));
        if (item.reject_reason) info.append(el('span', 'by', item.reject_reason));
      } else if (owned) {
        const b = el('button', 'b ' + (worn ? '' : 'green'), worn ? 'Take off' : 'Wear');
        b.onclick = () => act(() => rpc('equip_item', { p_kind: item.kind, p_item: worn ? null : item.id }), worn ? 'Removed.' : 'Equipped! It shows up next time you join a game.');
        info.append(b);
      } else {
        info.append(el('span', 'price', item.price ? `🪙 ${item.price}` : 'Free'));
        const b = el('button', 'b green', item.price ? 'Buy' : 'Get');
        b.disabled = st.coins < item.price;
        b.onclick = () => act(() => rpc('buy_item', { p_item: item.id }), 'Added to your items!');
        info.append(b);
      }
      c.append(thumb(item), info);
      return c;
    }

    function grid(list, mode) {
      if (!list.length) return el('p', 'empty', 'Nothing here yet.');
      const g = el('div', 'grid'); g.append(...list.map(i => card(i, mode))); return g;
    }

    function uploadForm() {
      const f = el('form');
      f.innerHTML = `<label>Type<select name="kind"><option value="face">Face (256×256)</option><option value="shirt">Shirt (512×512)</option><option value="pants">Pants (512×512)</option></select></label>
        <label>Name<input name="name" maxlength="40" placeholder="3–40 characters"></label>
        <label>Price in coins (you get 70%)<input name="price" type="number" min="0" max="10000" value="0"></label>
        <label>PNG file (up to 1 MB)<input name="file" type="file" accept="image/png"></label>
        <div class="muted">Clothes use our template: <a href="${opts.siteUrl}items/template.png" data-ext>download template</a>. Transparent areas show the skin color. Every item is checked by a moderator before it appears in the store.</div>
        <button class="b green" type="submit">Send for review</button>`;
      f.querySelectorAll('a[data-ext]').forEach(a => a.onclick = e => { if (opts.openExternal) { e.preventDefault(); opts.openExternal(a.href); } else a.target = '_blank'; });
      f.onsubmit = async e => {
        e.preventDefault();
        const kind = f.kind.value, file = f.file.files[0], name = f.name.value.trim(), price = parseInt(f.price.value, 10) || 0;
        if (name.length < 3) return say('Name must be at least 3 characters.');
        if (!file) return say('Choose a PNG file.');
        if (file.type !== 'image/png' || file.size > 1048576) return say('PNG only, up to 1 MB.');
        const size = await new Promise(res => { const i = new Image(); i.onload = () => res([i.width, i.height]); i.onerror = () => res([0, 0]); i.src = URL.createObjectURL(file); });
        if (size[0] !== SIZES[kind] || size[1] !== SIZES[kind]) return say(`This type needs exactly ${SIZES[kind]}×${SIZES[kind]} pixels (yours: ${size[0]}×${size[1]}).`);
        await act(async () => {
          const path = `${st.uid}/${crypto.randomUUID()}.png`;
          const up = await sb.storage.from('items').upload(path, file, { contentType: 'image/png' });
          if (up.error) throw new Error(up.error.message);
          await rpc('submit_item', { p_kind: kind, p_name: name, p_price: price, p_path: path });
          st.tab = 'mine';
        }, 'Sent! You will see it in My items once approved.');
      };
      return f;
    }

    function render() {
      const tabs = el('div', 'tabs');
      const add = (key, label) => { const b = el('button', 'tab' + (st.tab === key ? ' on' : ''), label); b.onclick = () => { st.tab = key; render(); }; tabs.append(b); };
      Object.entries(KINDS).forEach(([k, v]) => add(k, v));
      add('mine', 'My items'); add('create', 'Create');
      if (st.admin) add('review', 'Review (' + st.items.filter(i => i.status === 'pending').length + ')');
      tabs.append(el('span', 'coins', '🪙 ' + st.coins));
      const msg = el('p', 'msg'); msg.setAttribute('role', 'status');
      let body;
      if (st.tab === 'create') body = uploadForm();
      else if (st.tab === 'mine') body = grid(st.items.filter(i => st.inv.has(i.id) || i.creator_id === st.uid).sort((a, b) => (a.status === 'approved') - (b.status === 'approved')), 'mine');
      else if (st.tab === 'review') body = grid(st.items.filter(i => i.status === 'pending'), 'review');
      else body = grid(st.items.filter(i => i.kind === st.tab && i.status === 'approved'), 'shop');
      root.replaceChildren(tabs, msg, body);
    }
    load();
    return { reload: load };
  }
  window.RxStore = { mount };
})();
