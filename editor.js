// Редактор аватара внутри лаунчера (та же модель, что на сайте)
(() => {
  const $ = id => document.getElementById(id);
  const { MESH, CLOTHES, PARTS } = window.AVATAR_ASSETS || {};
  const TARGETS = { all: 'All', head: 'Head', right_arm: 'Right arm', left_arm: 'Left arm' };
  const PALETTE = ['#f2d6bd','#d7c59a','#cc8e69','#a05f35','#694028','#3f2a1d','#f2f3f3','#a3a2a5','#635f62','#1b2a35','#c4281c','#da8541',
    '#f5cd30','#a4bd47','#4b974b','#008f9c','#6e99ca','#0d69ac','#6b327c','#e8bac8','#ff66cc','#12eed4','#00ff00','#111111'];
  const everywhere = color => Object.fromEntries(PARTS.map(p => [p, color]));
  let colors = everywhere('#cc8e69'), saved = colors, target = 'all', yaw = -0.4, pitch = 0.1, count = 0, program;

  const say = (text, ok) => { $('avatar-msg').textContent = text; $('avatar-msg').classList.toggle('ok', !!ok); };
  const gl = MESH && $('stage').getContext('webgl', { preserveDrawingBuffer: true });
  if (gl) {
    const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      attribute vec3 pos, nor; attribute vec2 uv; attribute float part;
      uniform float yaw, pitch;
      varying vec2 vUv; varying float vPart, vLight;
      vec3 turn(vec3 v) {
        v = vec3(v.x*cos(yaw) + v.z*sin(yaw), v.y, v.z*cos(yaw) - v.x*sin(yaw));
        return vec3(v.x, v.y*cos(pitch) - v.z*sin(pitch), v.z*cos(pitch) + v.y*sin(pitch));
      }
      void main() {
        vec3 p = turn(pos);
        float w = (14.0 - p.z) / 14.0;
        gl_Position = vec4(p.x * 0.41, p.y * 0.29, -p.z * 0.1 * w, w);
        vUv = uv; vPart = part;
        vLight = 0.7 + 0.35 * max(dot(normalize(turn(nor)), normalize(vec3(0.3, 0.6, 0.7))), 0.0);
      }`));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform sampler2D clothes; uniform vec3 skin[6]; uniform bool picking;
      varying vec2 vUv; varying float vPart, vLight;
      void main() {
        int id = int(vPart + 0.5);
        if (picking) { gl_FragColor = vec4(float(id + 1) / 10.0, 0.0, 0.0, 1.0); return; }
        vec3 color = vec3(0.0);
        for (int i = 0; i < 6; i++) if (i == id) color = skin[i];
        if (vUv.x >= 0.0) { vec4 c = texture2D(clothes, vUv); color = mix(color, c.rgb, c.a); }
        gl_FragColor = vec4(color * vLight, 1.0);
      }`));
    gl.linkProgram(program);
    gl.useProgram(program);
    const data = new Float32Array(Uint8Array.from(atob(MESH), c => c.charCodeAt(0)).buffer);
    count = data.length / 9;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [['pos', 3, 0], ['nor', 3, 3], ['uv', 2, 6], ['part', 1, 8]].forEach(([name, size, offset]) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 36, offset * 4);
    });
    gl.enable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const image = new Image();
    image.onload = () => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      render();
    };
    image.src = CLOTHES;
  }

  function render(picking) {
    if (!gl) return;
    const at = name => gl.getUniformLocation(program, name);
    gl.viewport(0, 0, 480, 680);
    gl.uniform1f(at('yaw'), yaw);
    gl.uniform1f(at('pitch'), pitch);
    gl.uniform1i(at('picking'), picking ? 1 : 0);
    gl.uniform3fv(at('skin[0]'), PARTS.flatMap(p => [1, 3, 5].map(i => parseInt(colors[p].slice(i, i + 2), 16) / 255)));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  function draw() {
    render();
    const current = colors[target === 'all' ? 'head' : target];
    $('custom-color').value = current;
    [...$('targets').children].forEach(b => b.classList.toggle('on', b.dataset.target === target));
    [...$('palette').children].forEach(b => b.classList.toggle('sel', b.dataset.color === current));
  }
  function paint(color) {
    colors = target === 'all' ? everywhere(color) : { ...colors, [target]: color };
    say('');
    draw();
  }

  Object.entries(TARGETS).forEach(([key, name]) => {
    const b = document.createElement('button');
    b.className = 'btn gray'; b.textContent = name; b.dataset.target = key;
    b.onclick = () => { target = key; draw(); };
    $('targets').append(b);
  });
  PALETTE.forEach(color => {
    const b = document.createElement('button');
    b.dataset.color = color; b.style.background = color; b.setAttribute('aria-label', color);
    b.onclick = () => paint(color);
    $('palette').append(b);
  });
  $('custom-color').oninput = e => paint(e.target.value);
  $('avatar-random').onclick = () => { target = 'all'; paint(PALETTE[Math.floor(Math.random() * 6)]); };
  $('avatar-reset').onclick = () => { colors = saved; say(''); draw(); };

  function pickPart(e) {
    if (!gl) return;
    const r = $('stage').getBoundingClientRect(), pixel = new Uint8Array(4);
    render(true);
    gl.readPixels((e.clientX - r.left) / r.width * 480, 680 - (e.clientY - r.top) / r.height * 680, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const name = pixel[3] ? PARTS[Math.round(pixel[0] / 25.5) - 1] : null;
    if (name in TARGETS) target = name;
    draw();
  }
  let drag = null;
  $('stage').onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, moved: false }; $('stage').setPointerCapture(e.pointerId); };
  $('stage').onpointermove = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag = { x: e.clientX, y: e.clientY, moved: true };
    yaw += dx * 0.012;
    pitch = Math.max(-0.4, Math.min(0.5, pitch + dy * 0.008));
    render();
  };
  $('stage').onpointerup = e => { if (drag && !drag.moved) pickPart(e); drag = null; };
  $('stage').onpointercancel = () => { drag = null; };

  $('avatar-save').onclick = async () => {
    const next = { ...colors };
    const { data, error } = await sb.from('profiles').update({ avatar_colors: next }).eq('id', user.id).select('id');
    if (error) return say(error.message);
    if (!data.length) return say('Not saved: no profile or no permission.');
    saved = next;
    if (window.Avatar3D) window.Avatar3D.setColors(next);
    say('Saved! It applies next time you join.', true);
  };

  window.AvatarEditor = {
    async open() {
      say('Loading...', true);
      $('avatar-save').disabled = true;
      const { data, error } = await sb.from('profiles').select('avatar_colors').eq('id', user.id).maybeSingle();
      if (error) return say(error.message);
      const stored = (data && data.avatar_colors) || {};
      colors = saved = Object.fromEntries(PARTS.map(p => [p, stored[p] || '#cc8e69']));
      $('avatar-save').disabled = false;
      say(gl ? '' : '3D preview is not supported on this system.');
      draw();
    }
  };
})();
