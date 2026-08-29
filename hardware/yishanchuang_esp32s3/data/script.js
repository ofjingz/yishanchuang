(function () {
  'use strict';

  // ===== 全局状态 =====
  var currentWorld = 'DAY';
  var body = document.body;
  var stage = document.getElementById('stage');
  var fxLayer = document.getElementById('fx-layer');

  // ============================================================
  // 一、统一世界状态接口 —— 所有视觉/声音变化都经过这里
  // ============================================================
  function setWorld(mode) {
    mode = String(mode || '').toUpperCase();
    if (mode !== 'DAY' && mode !== 'NIGHT') return;
    if (mode === currentWorld) return;
    currentWorld = mode;

    if (mode === 'NIGHT') {
      body.classList.add('world-night');
      body.classList.remove('world-day');
    } else {
      body.classList.add('world-day');
      body.classList.remove('world-night');
    }
    Audio.crossfadeTo(mode);

    // 开发板离线版：网页手势切换后，反向同步灯带状态。
    if (location.hostname === '192.168.4.1') {
      fetch('/set?mode=' + mode, { method: 'POST', cache: 'no-store' })
        .catch(function () {});
    }
  }

  // 硬件状态入口：ESP32 之后把 DAY/NIGHT 传进来即可
  function receiveHardwareState(state) {
    setWorld(state);
  }

  window.setWorld = setWorld;
  window.receiveHardwareState = receiveHardwareState;

  // ============================================================
  // 二、音频系统 —— 双音轨、首次触摸解锁、crossfade
  // ============================================================
  var Audio = (function () {
    var elDay = document.getElementById('audio-day');
    var elNight = document.getElementById('audio-night');
    var toggle = document.getElementById('sound-toggle');
    var unlocked = false;   // 是否已通过用户手势解锁
    var muted = false;      // 用户是否主动静音
    var TARGET_VOL = 0.35;  // 默认低音量
    var fadeTimer = null;

    function ready(el) { return el && el.src && !/\/$/.test(el.src); }

    function setVolSafe(el, v) {
      if (!el) return;
      try { el.volume = Math.max(0, Math.min(1, v)); } catch (e) {}
    }

    // 首次用户手势后解锁播放
    function unlock() {
      if (unlocked) return;
      unlocked = true;
      [elDay, elNight].forEach(function (el) {
        if (!ready(el)) return;
        setVolSafe(el, 0);
        var p = el.play();
        if (p && p.catch) p.catch(function () {}); // 素材缺失/被拦截时静默失败
      });
      if (!muted) crossfadeTo(currentWorld);
    }

    // 在两条音轨之间平滑过渡（也用于初次淡入）
    function crossfadeTo(mode) {
      if (!unlocked || muted) return;
      var inEl = mode === 'NIGHT' ? elNight : elDay;
      var outEl = mode === 'NIGHT' ? elDay : elNight;
      if (fadeTimer) clearInterval(fadeTimer);
      var steps = 40, i = 0;
      var startIn = inEl ? inEl.volume : 0;
      var startOut = outEl ? outEl.volume : 0;
      fadeTimer = setInterval(function () {
        i++;
        var t = i / steps;
        setVolSafe(inEl, startIn + (TARGET_VOL - startIn) * t);
        setVolSafe(outEl, startOut * (1 - t));
        if (i >= steps) { clearInterval(fadeTimer); fadeTimer = null; }
      }, 50);
    }

    function toggleMute() {
      muted = !muted;
      toggle.classList.toggle('on', !muted);
      if (muted) {
        setVolSafe(elDay, 0);
        setVolSafe(elNight, 0);
      } else {
        if (!unlocked) unlock();
        else crossfadeTo(currentWorld);
      }
    }

    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMute();
    });

    return { unlock: unlock, crossfadeTo: crossfadeTo };
  })();

  function rand(a, b) { return a + Math.random() * (b - a); }

  // ============================================================
  // 三、夜晚静态星星（少量、随机分布，只生成一次）
  // ============================================================
  (function seedStars() {
    var host = document.getElementById('stars-static');
    if (!host) return;
    var count = 50;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var s = document.createElement('div');
      s.className = 'star';
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      // 没有树了，星星可铺满更大范围
      s.style.top = (Math.random() * 82).toFixed(2) + '%';
      var size = Math.random() < 0.2 ? 3 : 2;
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.setProperty('--dur', (4 + Math.random() * 6).toFixed(1) + 's');
      s.style.setProperty('--delay', (Math.random() * 6).toFixed(1) + 's');
      frag.appendChild(s);
    }
    host.appendChild(frag);
  })();

  // ============================================================
  // 三·B、森林：十几颗简化树，分远近两层，深色近树呼吸更明显
  // ============================================================
  (function seedForest() {
    // 简化树冠路径（viewBox 0 0 120 150）：大树冠 + 细树干，轮廓有起伏、非椭圆
    var TREES = [
      'M66,150 L66,100 C90,98 114,78 108,54 C118,30 96,6 70,16 C64,6 56,6 50,16 C24,6 2,30 12,54 C6,78 30,98 54,100 L54,150 Z',
      'M65,150 L65,96 C88,94 110,74 105,50 C114,26 94,4 70,14 C64,4 56,4 50,14 C26,4 6,26 15,50 C10,74 32,94 55,96 L55,150 Z',
      'M64,150 L64,102 C86,104 106,92 104,68 C120,60 116,32 94,34 C92,14 68,10 60,24 C52,10 28,14 26,34 C4,32 0,60 16,68 C14,92 42,104 56,102 L56,150 Z',
      'M64,150 L64,92 C82,90 96,72 88,52 C100,44 92,20 74,26 C72,10 48,10 46,26 C28,20 20,44 32,52 C24,72 38,90 56,92 L56,150 Z'
    ];
    function makeTree(col, wv) {
      var el = document.createElement('div');
      el.className = 'tree';
      var path = TREES[Math.floor(Math.random() * TREES.length)];
      el.innerHTML = '<svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax meet"><path fill="' + col + '" d="' + path + '"/></svg>';
      el.style.setProperty('--w', wv.toFixed(1) + 'vmax');
      return el;
    }

    // 远层：浅嫩、偏小、略虚，树线偏高（露出更多天空）
    var far = document.getElementById('forestFar');
    var farColors = ['#8fc255', '#79b04a', '#a6d264'];
    for (var i = 0; i < 6; i++) {
      var t = makeTree(farColors[Math.floor(Math.random() * farColors.length)], rand(22, 32));
      t.style.setProperty('--x', rand(4, 96).toFixed(1) + '%');
      t.style.setProperty('--b', rand(26, 38).toFixed(1) + '%');
      t.style.setProperty('--s', (1 + rand(0.015, 0.03)).toFixed(3));
      t.style.setProperty('--r', rand(-0.5, 0.5).toFixed(2) + 'deg');
      t.style.setProperty('--d', rand(9, 14).toFixed(1) + 's');
      t.style.setProperty('--dl', rand(0, 8).toFixed(1) + 's');
      t.style.opacity = rand(0.6, 0.8).toFixed(2);
      far.appendChild(t);
    }

    // 近层：深绿、偏大、清晰，锚在底部，呼吸更明显
    var near = document.getElementById('forestNear');
    var nearColors = ['#2f6b34', '#26592c', '#358039', '#1f4d28'];
    var NEAR_N = 8;
    for (var j = 0; j < NEAR_N; j++) {
      var t2 = makeTree(nearColors[Math.floor(Math.random() * nearColors.length)], rand(34, 52));
      t2.style.setProperty('--x', ((j / (NEAR_N - 1)) * 104 - 2 + rand(-4, 4)).toFixed(1) + '%');
      t2.style.setProperty('--b', rand(-8, 2).toFixed(1) + '%');
      t2.style.setProperty('--s', (1 + rand(0.03, 0.055)).toFixed(3));
      t2.style.setProperty('--r', rand(-0.9, 0.9).toFixed(2) + 'deg');
      t2.style.setProperty('--d', rand(7, 12).toFixed(1) + 's');
      t2.style.setProperty('--dl', rand(0, 8).toFixed(1) + 's');
      near.appendChild(t2);
    }
  })();

  // ============================================================
  // 三·C、漏光斑（白天叶隙漏光的明亮点）
  // ============================================================
  (function seedGlints() {
    var gh = document.getElementById('glints');
    if (!gh) return;
    var frag = document.createDocumentFragment();
    for (var k = 0; k < 16; k++) {
      var g = document.createElement('div');
      g.className = 'glint';
      var s = 4 + Math.random() * 14;
      g.style.width = s + 'px';
      g.style.height = s + 'px';
      g.style.left = (Math.random() * 100).toFixed(1) + '%';
      g.style.top = (Math.random() * 64).toFixed(1) + '%';
      g.style.setProperty('--gd', (6 + Math.random() * 8).toFixed(1) + 's');
      g.style.setProperty('--gdl', (Math.random() * 6).toFixed(1) + 's');
      frag.appendChild(g);
    }
    gh.appendChild(frag);
  })();

  // ============================================================
  // 四、白天互动 —— 轻触，放出一束发光流萤，拖尾、明灭、消散
  // ============================================================
  var Fireflies = (function () {
    var cv = document.getElementById('fireflies');
    var ctx = cv.getContext('2d');
    var W, H, DPR = Math.min(window.devicePixelRatio || 1, 2);
    var motes = [];
    var running = false;

    function resize() {
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * DPR; cv.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    window.addEventListener('resize', resize); resize();

    function Mote(x, y, dir) {
      this.x = x; this.y = y;
      this.vx = dir * (0.5 + Math.random() * 0.7);
      this.vy = -0.2 - Math.random() * 0.4;
      this.phase = Math.random() * Math.PI * 2;
      this.wobble = 0.01 + Math.random() * 0.02;
      this.amp = 0.25 + Math.random() * 0.4;
      this.r = 1.5 + Math.random() * 2.5;
      this.life = 0;
      this.max = 260 + Math.random() * 180;
      this.hue = 70 + Math.random() * 40;
      this.trail = [];
    }
    Mote.prototype.step = function () {
      this.phase += this.wobble;
      this.vx += Math.cos(this.phase) * this.amp * 0.06;
      this.vy += Math.sin(this.phase * 1.3) * this.amp * 0.05;
      this.vx *= 0.99; this.vy *= 0.99;
      this.x += this.vx; this.y += this.vy;
      this.life++;
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 18) this.trail.shift();
    };
    Mote.prototype.alpha = function () {
      var t = this.life / this.max;
      if (t < 0.12) return t / 0.12;   // 快速淡入（约 0.4 秒可见）
      if (t > 0.7) return (1 - t) / 0.3;
      return 1;
    };
    Mote.prototype.draw = function () {
      var a = Math.max(0, this.alpha());
      for (var i = 0; i < this.trail.length; i++) {
        var p = this.trail[i];
        var ta = a * (i / this.trail.length) * 0.5;
        var tr = this.r * (i / this.trail.length);
        ctx.beginPath();
        ctx.fillStyle = 'hsla(' + this.hue + ',80%,80%,' + ta + ')';
        ctx.arc(p.x, p.y, tr, 0, Math.PI * 2); ctx.fill();
      }
      var g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r * 6);
      g.addColorStop(0, 'hsla(' + this.hue + ',90%,90%,' + (a * 0.9) + ')');
      g.addColorStop(0.4, 'hsla(' + this.hue + ',85%,75%,' + (a * 0.35) + ')');
      g.addColorStop(1, 'hsla(' + this.hue + ',85%,70%,0)');
      ctx.beginPath(); ctx.fillStyle = g;
      ctx.arc(this.x, this.y, this.r * 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.fillStyle = 'hsla(' + this.hue + ',95%,96%,' + a + ')';
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill();
    };

    function loop() {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (var i = motes.length - 1; i >= 0; i--) {
        var m = motes[i]; m.step(); m.draw();
        if (m.life > m.max) motes.splice(i, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (motes.length > 0) { requestAnimationFrame(loop); }
      else { ctx.clearRect(0, 0, W, H); running = false; }
    }

    function release(cx, cy) {
      var count = 10 + Math.floor(Math.random() * 8);
      var dir = cx < W * 0.5 ? 1 : -1;
      for (var i = 0; i < count; i++) {
        motes.push(new Mote(cx + (Math.random() - 0.5) * 40, cy + (Math.random() - 0.5) * 40, dir));
      }
      if (!running) { running = true; requestAnimationFrame(loop); }
    }

    return { release: release };
  })();

  function spawnFireflies(x, y) {
    Fireflies.release(x, y);
  }

  // ============================================================
  // 五、夜晚互动 —— 轻触，附近缓慢亮起一颗小星，停留后消退
  // ============================================================
  var activeSparks = 0;
  var MAX_SPARKS = 5;

  function spawnSpark(x, y) {
    // 触点处先荡开一圈柔和涟漪（每次点击都有即时反馈）
    var ripple = document.createElement('div');
    ripple.className = 'ripple';
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    fxLayer.appendChild(ripple);
    var rip = ripple.animate([
      { opacity: 0.7, transform: 'scale(0.4)' },
      { opacity: 0, transform: 'scale(9)' }
    ], { duration: 1400, easing: 'ease-out' });
    rip.onfinish = function () { ripple.remove(); };

    if (activeSparks >= MAX_SPARKS) return;
    activeSparks++;

    var spark = document.createElement('div');
    spark.className = 'spark';
    // 在触点附近轻微偏移
    spark.style.left = (x + (Math.random() - 0.5) * 24) + 'px';
    spark.style.top = (y + (Math.random() - 0.5) * 24) + 'px';
    fxLayer.appendChild(spark);

    // 快速亮起（点击后约 0.5 秒到位），停留后缓慢消退
    var anim = spark.animate([
      { opacity: 0, transform: 'scale(0.4)' },
      { opacity: 1, transform: 'scale(1)', offset: 0.13 },
      { opacity: 0.9, transform: 'scale(1)', offset: 0.65 },
      { opacity: 0, transform: 'scale(0.6)' }
    ], { duration: 3800, easing: 'ease-in-out' });
    anim.onfinish = function () { spark.remove(); activeSparks--; };
  }

  // ============================================================
  // 六、视差 —— 鼠标/手指移动，天空轻微改变观看角度（1~3%）
  // ============================================================
  var px = 0, py = 0, tx = 0, ty = 0, rafId = null;
  var MAX_SHIFT = 22; // px 级别的最大位移，非常克制

  function applyParallax() {
    tx += (px - tx) * 0.08;
    ty += (py - ty) * 0.08;
    stage.style.transform = 'translate(' + tx.toFixed(2) + 'px, ' + ty.toFixed(2) + 'px)';
    if (Math.abs(px - tx) > 0.1 || Math.abs(py - ty) > 0.1) {
      rafId = requestAnimationFrame(applyParallax);
    } else {
      rafId = null;
    }
  }
  function nudgeParallax(nx, ny) {
    // nx, ny 归一化到 [-1, 1]
    px = nx * MAX_SHIFT;
    py = ny * MAX_SHIFT;
    if (!rafId) rafId = requestAnimationFrame(applyParallax);
  }

  window.addEventListener('mousemove', function (e) {
    var nx = (e.clientX / window.innerWidth) * 2 - 1;
    var ny = (e.clientY / window.innerHeight) * 2 - 1;
    nudgeParallax(-nx, -ny);
  });

  // ============================================================
  // 七、手势 —— 轻触=互动，上下轻扫=切换昼夜
  // ============================================================
  var SWIPE_THRESHOLD = 60; // 超过才算切换，避免和视差/轻触冲突
  var TAP_MOVE_MAX = 12;    // 位移小于此值算轻触
  var startX = 0, startY = 0, startT = 0, moved = false, swiped = false;

  function onDown(x, y) {
    startX = x; startY = y; startT = Date.now(); moved = false; swiped = false;
    Audio.unlock(); // 首次手势解锁声音
  }
  function onMove(x, y) {
    var dx = x - startX, dy = y - startY;
    if (Math.abs(dx) > TAP_MOVE_MAX || Math.abs(dy) > TAP_MOVE_MAX) moved = true;

    // 触摸端视差
    var nx = (x / window.innerWidth) * 2 - 1;
    var ny = (y / window.innerHeight) * 2 - 1;
    nudgeParallax(-nx * 0.6, -ny * 0.6);

    // 上下轻扫切换（下滑→夜，上滑→昼）
    if (!swiped && Math.abs(dy) > SWIPE_THRESHOLD && Math.abs(dy) > Math.abs(dx)) {
      swiped = true;
      hideHint();
      setWorld(dy > 0 ? 'NIGHT' : 'DAY');
    }
  }
  function onUp(x, y) {
    if (swiped) return;
    var dt = Date.now() - startT;
    if (!moved && dt < 600) {
      // 轻触互动：按当前世界触发
      hideHint();
      if (currentWorld === 'NIGHT') spawnSpark(x, y);
      else spawnFireflies(x, y);
    }
    // 松手后视差缓缓归位
    nudgeParallax(0, 0);
  }

  // 触摸事件
  window.addEventListener('touchstart', function (e) {
    if (e.target.closest('.sound-toggle')) return;
    var t = e.touches[0]; onDown(t.clientX, t.clientY);
  }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    var t = e.touches[0]; onMove(t.clientX, t.clientY);
  }, { passive: true });
  window.addEventListener('touchend', function (e) {
    var t = e.changedTouches[0]; onUp(t.clientX, t.clientY);
  }, { passive: true });

  // 鼠标点击（PC 轻触互动）
  window.addEventListener('mousedown', function (e) {
    if (e.target.closest('.sound-toggle')) return;
    onDown(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', function (e) {
    if (e.target.closest('.sound-toggle')) return;
    onUp(e.clientX, e.clientY);
  });

  // ============================================================
  // 八、演示保险 —— 键盘 D/N，URL ?mode=day|night
  // ============================================================
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'd') { hideHint(); setWorld('DAY'); }
    else if (k === 'n') { hideHint(); setWorld('NIGHT'); }
  });

  (function initFromURL() {
    var params = new URLSearchParams(location.search);
    var mode = (params.get('mode') || '').toUpperCase();
    if (mode === 'DAY' || mode === 'NIGHT') {
      // 初始直接就位，无过渡
      var noTrans = document.querySelectorAll('.sky, .rays, .night-sky, .forest, .glints');
      noTrans.forEach(function (el) { el.style.transition = 'none'; });
      setWorld(mode);
      // 强制重排后恢复过渡
      void document.body.offsetWidth;
      setTimeout(function () {
        noTrans.forEach(function (el) { el.style.transition = ''; });
      }, 50);
    }
  })();

  // ============================================================
  // 九、首次进入的轻提示 —— 几秒后短暂显示，自动消失
  // ============================================================
  var hintEl = document.getElementById('hint');
  var hintHidden = false;
  function hideHint() {
    if (hintHidden) return;
    hintHidden = true;
    hintEl.classList.remove('show');
  }
  (function showHintOnce() {
    var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    hintEl.textContent = isTouch ? '上下轻扫这扇窗' : '试着停留一会儿';
    setTimeout(function () {
      if (hintHidden) return;
      hintEl.classList.add('show');
      setTimeout(hideHint, 4200);
    }, 2600);
  })();

  // ============================================================
  // 十、可选硬件桥接 —— ESP32 通过 WebSocket 推送 DAY/NIGHT
  // ------------------------------------------------------------
  // · 有 ESP32（同一 Wi-Fi、页面由开发板托管）：自动连上、听指令切换
  // · 没有硬件（在线部署、别人扫码）：连接失败后静默放弃，完全不影响体验
  // · 给整合到 Arduino 的 AI：开发板只需向所有 WS 客户端发送纯文本
  //   "DAY" 或 "NIGHT"（也接受 JSON: {"state":"DAY"}），即可控制本页
  // ============================================================
  (function hardwareBridge() {
    // 只在 http(s) 环境尝试；file:// 直接打开时跳过
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    // 离线 ESP32 版使用下方的 HTTP 轮询，不额外尝试 WebSocket。
    if (location.hostname === '192.168.4.1') return;

    var RETRY_MS = 4000;   // 断线后重连间隔
    var MAX_TRIES = 8;     // 独立部署时连不到硬件，试几次就放弃，不空耗
    var tries = 0;
    var ws = null;

    function parseState(raw) {
      if (!raw) return null;
      var s = String(raw).trim();
      // 支持纯文本 "DAY"/"NIGHT"
      var up = s.toUpperCase();
      if (up === 'DAY' || up === 'NIGHT') return up;
      // 支持 JSON: {"state":"DAY"} 或 {"mode":"night"}
      try {
        var obj = JSON.parse(s);
        var v = (obj.state || obj.mode || obj.world || '').toString().toUpperCase();
        if (v === 'DAY' || v === 'NIGHT') return v;
      } catch (e) {}
      return null;
    }

    function connect() {
      if (tries >= MAX_TRIES) return;
      tries++;
      // 默认连接与页面同源的主机（ESP32 托管页面时即是开发板地址）
      // 如需指定，可用 URL 参数 ?ws=192.168.4.1:81 覆盖
      var params = new URLSearchParams(location.search);
      var override = params.get('ws');
      var url = override
        ? (override.indexOf('ws') === 0 ? override : 'ws://' + override)
        : ((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      try {
        ws = new WebSocket(url);
      } catch (e) { return; }

      ws.onmessage = function (ev) {
        var state = parseState(ev.data);
        if (state) receiveHardwareState(state);
      };
      ws.onopen = function () { tries = 0; }; // 连上后重置重试计数
      ws.onclose = function () { setTimeout(connect, RETRY_MS); };
      ws.onerror = function () { try { ws.close(); } catch (e) {} };
    }

    connect();
  })();

  // ============================================================
  // 十一、离线硬件同步——不需要 WebSocket 库
  // ESP32 自建热点时，每 600ms 读取一次 BOOT/灯带状态。
  // 公网部署版不会启动这段轮询。
  // ============================================================
  (function offlineHardwarePolling() {
    if (location.hostname !== '192.168.4.1') return;

    function poll() {
      fetch('/state', { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) throw new Error('state unavailable');
          return response.json();
        })
        .then(function (data) {
          if (data && data.state) receiveHardwareState(data.state);
        })
        .catch(function () {});
    }

    poll();
    setInterval(poll, 600);
  })();

})();
