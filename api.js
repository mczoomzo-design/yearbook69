// ตัวเชื่อมกับ Apps Script + ฟังก์ชันที่ใช้ร่วมกันทุกหน้า
(function () {
  const C = window.YB_CONFIG || {};
  const DEMO = !C.API_URL || /^\s*$|วาง URL/.test(C.API_URL);
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const store = {
    get(k, session) { try { return (session ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    set(k, v, session) { try { (session ? sessionStorage : localStorage).setItem(k, v); } catch (e) { } },
    del(k, session) { try { (session ? sessionStorage : localStorage).removeItem(k); } catch (e) { } }
  };

  let toastTimer;
  function toast(msg, bad) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.className = bad ? 'bad' : ''; el.hidden = false;
    void el.offsetWidth; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, bad ? 5000 : 2600);
  }

  const STUDENT_ACTIONS = ['me', 'roomS', 'notes', 'saveMessage', 'addNote', 'deleteNote'];
  async function api(action, data) {
    const body = Object.assign({ action: action }, data || {});
    if (STUDENT_ACTIONS.includes(action)) body.token = store.get('yb_token');
    else if (/^a[A-Z]/.test(action)) body.token = store.get('yb_admin', true);
    let res;
    if (DEMO) { await sleep(150 + Math.random() * 200); res = Demo.handle(JSON.parse(JSON.stringify(body))); }
    else {
      let r;
      try {
        r = await fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
      } catch (e) { throw Object.assign(new Error('เชื่อมต่อระบบไม่ได้ ลองตรวจอินเทอร์เน็ตแล้วลองใหม่'), { code: 'NET' }); }
      try { res = await r.json(); } catch (e) { throw Object.assign(new Error('ระบบตอบกลับผิดรูปแบบ ตรวจ API_URL ใน config.js และการ Deploy ของ Apps Script'), { code: 'NET' }); }
    }
    if (!res || !res.ok) throw Object.assign(new Error((res && res.error) || 'เกิดข้อผิดพลาด'), { code: res && res.code });
    return res;
  }

  function photoUrl(id, w) {
    if (!id) return '';
    if (DEMO) return Demo.img(id);
    return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w' + (w || 600);
  }

  const SIL = '<svg class="sil" viewBox="0 0 100 90" aria-hidden="true"><circle cx="50" cy="34" r="20" fill="rgba(255,255,255,.35)"/><path d="M10 90c4-24 20-34 40-34s36 10 40 34z" fill="rgba(255,255,255,.35)"/></svg>';
  const TINTS = ['#5f6f96', '#7a6a8f', '#4f7a8a', '#8a6f5c'];
  const ICON = {
    back: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    down: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    lock: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    eye: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/></svg>',
    heart: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    print: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/></svg>'
  };

  /** การ์ดโพลารอยด์ของนักเรียน 1 คน */
  function polaroid(s, o) {
    o = o || {};
    const i = Number(s.no) || 0;
    const rot = o.noTilt ? 0 : (i % 2 ? 1.2 : -1.4);
    const tag = o.href ? 'a' : 'div';
    const ph = s.thumb || s.photo
      ? '<span class="ph" style="background:' + TINTS[i % 4] + '"><img class="dv" loading="lazy" onload="this.classList.add(\'ok\')" alt="รูปของ ' + esc(s.fullName) + '" src="' + esc(photoUrl(s.thumb || s.photo, 600)) + '" onerror="this.remove()">' + SIL + '<span class="noseal">' + i + '</span></span>'
      : '<span class="ph empty"><span class="none">ยังไม่มีรูป<br>รอคุณครูแปะ</span><span class="noseal">' + i + '</span></span>';
    let q;
    if (o.showStatus && s.mine && s.message && s.msgStatus === 'pending') q = '<span class="q">' + esc(s.message) + '</span><span class="notes-tag">รอครูตรวจข้อความ</span>';
    else q = s.message ? '<span class="q">' + esc(s.message) + '</span>' : '<span class="q none">ยังไม่ได้เขียนข้อความ</span>';
    return '<' + tag + ' class="pol"' + (o.href ? ' href="' + esc(o.href) + '"' : '') + ' style="--rot:' + rot + 'deg" data-name="' + esc((s.fullName + ' ' + s.nickname + ' ' + s.no).toLowerCase()) + '">' +
      '<span class="clip" aria-hidden="true"></span>' + ph +
      '<span class="full">' + esc(s.fullName) + '</span>' +
      (s.nickname ? '<span class="nick">(' + esc(s.nickname) + ')</span>' : '') + q +
      (s.notes ? '<span class="notes-tag">เพื่อนเขียนถึง ' + s.notes + ' ข้อความ</span>' : '') +
      (s.mine ? '<span class="mine-tag">รูปของฉัน</span>' : '') + '</' + tag + '>';
  }

  /** รวมชื่อ: ก และ ข / ก ข และ ค */
  function joinNames(a) { return a.length > 1 ? a.slice(0, -1).join(' ') + ' และ ' + a[a.length - 1] : (a[0] || ''); }

  /** ส่วนครูประจำชั้นของห้อง (รูปครู ชื่อ ข้อความจากครู และรูปหมู่) */
  function teacherSection(room, inf) {
    inf = inf || {};
    const ts = [[inf.teacher1, inf.t1Thumb || inf.t1], [inf.teacher2, inf.t2Thumb || inf.t2], [inf.teacher3, inf.t3Thumb || inf.t3]].filter(t => t[0] || t[1]);
    if (!ts.length && !inf.group && !inf.teacherMsg) return '';
    let h = '<section class="tsec' + (inf.group && (ts.length || inf.teacherMsg) ? ' has-group' : '') + '" aria-label="ครูประจำชั้น">';
    if (inf.group) h += '<div class="pol tgroup" style="--rot:-.6deg"><span class="clip" aria-hidden="true"></span><span class="ph" style="aspect-ratio:3/2"><img class="dv" onload="this.classList.add(\'ok\')" alt="รูปหมู่ห้อง ' + esc(room) + '" src="' + esc(photoUrl(inf.groupThumb || inf.group, 1200)) + '" onerror="this.remove()"></span><span class="nick center">พวกเราห้อง ' + esc(room) + '</span></div>';
    if (ts.length) h += '<h2 class="tsec-h">ครูประจำชั้น</h2><div class="tcards' + (ts.length > 2 ? ' n3' : '') + '">' + ts.map((t, i) =>
      '<div class="pol tpol" style="--rot:' + [-1.6, 1.6, -0.8][i] + 'deg"><span class="clip" aria-hidden="true"></span>' +
      (t[1] ? '<span class="ph" style="background:' + TINTS[(i + 3) % 4] + '"><img class="dv" onload="this.classList.add(\'ok\')" alt="รูปของ ' + esc(t[0] || 'ครูประจำชั้น') + '" src="' + esc(photoUrl(t[1], 600)) + '" onerror="this.remove()">' + SIL + '</span>'
        : '<span class="ph" style="background:' + TINTS[(i + 3) % 4] + '">' + SIL + '</span>') +
      '<span class="ttag">ครูประจำชั้น</span><span class="full">' + esc(t[0] || '') + '</span></div>').join('') + '</div>';
    if (inf.teacherMsg) h += '<div class="paper tmsg"><div class="hand" style="font-size:22px">ฝากถึงลูกศิษย์ ' + esc(room) + '</div><div class="hand tmsg-t">' + esc(inf.teacherMsg) + '</div>' +
      (ts.length ? '<div class="muted" style="text-align:right;font-size:14px">— ' + esc(joinNames(ts.map(t => t[0]).filter(Boolean))) + '</div>' : '') + '</div>';
    return h + '</section>';
  }

  /** ย่อรูปในเบราว์เซอร์ คืนค่าเป็น data URL แบบ JPEG */
  async function resizeImage(file, max, quality) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('เปิดรูป ' + file.name + ' ไม่ได้')); im.src = url; });
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/jpeg', quality || .85);
    } finally { URL.revokeObjectURL(url); }
  }

  /* ---------- แอนิเมชัน ---------- */
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** การ์ดค่อย ๆ หล่นลงบนโต๊ะเมื่อเลื่อนมาเห็น (ทีละใบ ไล่จากซ้ายบน) */
  function reveal(sel, root) {
    const els = $$(sel, root).filter(e => !e.dataset.rv);
    if (!els.length || calm() || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).map(e => e.target);
      vis.sort((a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return (x.top - y.top) || (x.left - y.left); });
      vis.forEach((el, i) => {
        io.unobserve(el);
        const d = Math.min(i, 14) * 65;
        el.style.setProperty('--d', d + 'ms');
        requestAnimationFrame(() => el.classList.add('in'));
        setTimeout(() => { el.classList.remove('rv', 'in'); el.style.removeProperty('--d'); }, 950 + d);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    els.forEach(el => { el.dataset.rv = '1'; el.classList.add('rv'); io.observe(el); });
  }
  /** เล่นแอนิเมชันซ้ำได้ (ลบคลาสแล้วใส่ใหม่) */
  function play(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  /** กระดาษสีโปรยฉลอง */
  function confetti(n) {
    if (calm()) return;
    const box = document.createElement('div');
    box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    const cols = ['#f2c14e', '#a3242b', '#f6efdf', '#7d8fc7', '#d6b382', '#fffdf8'];
    let h = '';
    for (let i = 0; i < (n || 70); i++) {
      const w = 6 + Math.random() * 8;
      h += '<i style="left:' + (Math.random() * 100) + '%;width:' + w + 'px;height:' + (w * (1 + Math.random())) + 'px;background:' + cols[i % cols.length] +
        ';--t:' + (2.4 + Math.random() * 2) + 's;--d:' + (Math.random() * .9) + 's;--x:' + Math.round(Math.random() * 160 - 80) + 'px;--r:' + Math.round(360 + Math.random() * 720) + 'deg"></i>';
    }
    box.innerHTML = h; document.body.appendChild(box);
    setTimeout(() => box.remove(), 5600);
  }

  const thaiDate = d => d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  const roomParam = r => encodeURIComponent(r);

  function demoBar() {
    if (!DEMO) return;
    const b = document.createElement('div');
    b.className = 'demo no-print';
    b.textContent = 'โหมดตัวอย่าง: ข้อมูลเป็นของสมมติและไม่ถูกบันทึกจริง (ใส่ API_URL ใน config.js เพื่อใช้งานจริง)';
    document.body.prepend(b);
  }

  /* =========== โหมดตัวอย่าง (ยังไม่ได้ใส่ API_URL) =========== */
  const Demo = (function () {
    const NICK = ['กาย', 'แก้ม', 'จีน', 'ต้นกล้า', 'น้ำหวาน', 'บอส', 'ปลาย', 'พลอย', 'ฟ้าใส', 'มิว', 'ยิม', 'ภูมิ', 'วิว', 'ใบเตย', 'อิง', 'ไอซ์'];
    const FIRST = ['กฤษดา', 'กนกวรรณ', 'จิราพร', 'ธนกร', 'นภัสสร', 'บดินทร์', 'ปาริฉัตร', 'พิมพ์ชนก', 'ฟ้าใส', 'มิลิน', 'ยศพล', 'ภูมิพัฒน์', 'วิวรรณ', 'เบญจมาศ', 'อิงลดา', 'ไอศูรย์'];
    const LAST = ['ศรีสุข', 'พรมมา', 'แก้วดี', 'บุญมี', 'ทองดี', 'สายทอง', 'ใจดี', 'วงศ์ไชย', 'ศรีบุญ', 'คำแก้ว', 'ภูผา', 'แสนสุข', 'ดวงดี', 'สีดา', 'มณีวงศ์', 'ทองคำ'];
    const MALE = [0, 3, 5, 10, 11, 15];
    const MSG = ['ขอบคุณทุกความวุ่นวายของห้องนี้', 'เจอกันใหม่ในวันที่เราโตกว่านี้', '', 'ห้องเราที่สุดแล้ว!', 'คิดถึงโต๊ะริมหน้าต่างแน่ ๆ', 'อย่าลืมกันนะทุกคน', 'ขอบคุณครูทุกท่านค่ะ', 'ขอให้ทุกคนสอบติดที่ฝัน', '', 'สามปีที่ผ่านไปเร็วมาก', 'แล้วเจอกันงานคืนสู่เหย้า', 'ขอบคุณที่ทำให้ทุกเช้าวันจันทร์ไม่น่าเบื่อ'];
    const rooms = ['ม.6/1', 'ม.6/2', 'ม.6/3', 'ม.3/1', 'ม.3/2'];
    const S = [], N = [], R = {}, IMG = {};
    let seq = 0;
    rooms.forEach((room, ri) => {
      for (let i = 0; i < 12; i++) {
        const k = (i + ri * 3) % 16;
        S.push({ room, no: i + 1, fullName: (MALE.includes(k) ? 'นาย' : 'นางสาว') + FIRST[k] + ' ' + LAST[(k + ri) % 16], nickname: NICK[k],
          code: room === 'ม.6/3' && i === 11 ? 'K7Q-4PX' : 'D' + ri + String.fromCharCode(65 + i) + '-' + 'X' + (i < 9 ? 'Y' : 'Z') + (i % 9 + 1),
          photoId: i === 6 ? '' : 'demo:' + room + ':' + (i + 1), message: MSG[i], msgStatus: MSG[i] ? 'approved' : '', lastLogin: i % 4 ? '2569-12-15' : '' });
      }
      R[room] = { teacher1: 'ครูประจำชั้นคนที่ 1', teacher2: 'ครูประจำชั้นคนที่ 2', teacherMsg: 'ขอให้ลูกศิษย์ทุกคนเดินตามความฝันอย่างมั่นใจ ครูภูมิใจในตัวพวกเธอเสมอ', group: 'demo:' + room + ':group', t1: 'demo:' + room + ':t1', t2: ri % 2 ? '' : 'demo:' + room + ':t2', teacher3: ri === 2 ? 'ครูประจำชั้นคนที่ 3' : '', t3: ri === 2 ? 'demo:' + room + ':t3' : '' };
    });
    N.push({ id: 'n1', toRoom: 'ม.6/3', toNo: 12, fromRoom: 'ม.6/3', fromNo: 2, fromName: 'แก้ม', text: 'เป็นหัวหน้าห้องที่ใจดีที่สุด ไปเรียนต่อก็อย่าลืมกันนะ', status: 'approved' });
    N.push({ id: 'n2', toRoom: 'ม.6/3', toNo: 12, fromRoom: 'ม.6/3', fromNo: 1, fromName: 'กาย', text: 'ขอบคุณที่ให้ลอกการบ้านคณิต (แค่ครั้งเดียวจริง ๆ)', status: 'approved' });
    N.push({ id: 'n3', toRoom: 'ม.6/3', toNo: 4, fromRoom: 'ม.6/3', fromNo: 8, fromName: 'พลอย', text: 'สู้ ๆ นะ เจอกันที่มหาลัย', status: 'pending' });

    function img(id) {
      if (IMG[id]) return IMG[id];
      const m = String(id).match(/:(\d+|group)$/);
      const n = m && m[1] !== 'group' ? Number(m[1]) : 0;
      const group = m && m[1] === 'group';
      const c = document.createElement('canvas'); c.width = group ? 900 : 480; c.height = group ? 600 : 600;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, c.width, c.height);
      grd.addColorStop(0, TINTS[n % 4]); grd.addColorStop(1, '#2a3c60');
      g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(255,255,255,.4)';
      const people = group ? 7 : 1;
      for (let p = 0; p < people; p++) {
        const cx = group ? 90 + p * 120 : 240, sc = group ? .45 : 1, base = c.height;
        g.beginPath(); g.arc(cx, base - 330 * sc, 95 * sc, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(cx, base + 30 * sc, 190 * sc, 230 * sc, 0, Math.PI, 0); g.fill();
      }
      IMG[id] = c.toDataURL('image/jpeg', .8);
      return IMG[id];
    }
    const fail = (m, code) => ({ ok: false, error: m, code });
    const norm = r => { const m = String(r || '').replace(/\s/g, '').match(/^(?:ม\.?)?(\d+)\/(\d+)$/); return m ? 'ม.' + Number(m[1]) + '/' + Number(m[2]) : String(r || ''); };
    const ncode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const vis = s => s.message && s.msgStatus === 'approved';
    const sortR = list => list.sort((a, b) => { const x = a.match(/(\d+)\/(\d+)/), y = b.match(/(\d+)\/(\d+)/); return (y[1] - x[1]) || (x[2] - y[2]); });
    const pub = s => ({ no: s.no, fullName: s.fullName, nickname: s.nickname, photo: s.photoId, thumb: s.photoId, message: vis(s) ? s.message : '' });
    const info = room => { const r = R[room] || {}; return { teacher1: r.teacher1 || '', teacher2: r.teacher2 || '', teacherMsg: r.teacherMsg || '', group: r.group || '', groupThumb: r.group || '', t1: r.t1 || '', t1Thumb: r.t1 || '', t2: r.t2 || '', t2Thumb: r.t2 || '', teacher3: r.teacher3 || '', t3: r.t3 || '', t3Thumb: r.t3 || '' }; };
    const of = room => S.filter(s => s.room === room).sort((a, b) => a.no - b.no);
    const who = tok => { const m = String(tok || '').match(/^demo-s:(.+)#(\d+)$/); return m && S.find(s => s.room === m[1] && s.no === Number(m[2])); };
    const meOf = s => ({ room: s.room, no: s.no, fullName: s.fullName, nickname: s.nickname, photo: s.photoId, thumb: s.photoId, message: s.message, msgStatus: s.msgStatus });
    const cfg = () => {
      const m = {};
      S.forEach(s => { const x = m[s.room] || (m[s.room] = { room: s.room, total: 0, photos: 0, wrote: 0 }); x.total++; if (s.photoId) x.photos++; if (vis(s)) x.wrote++; });
      return { school: C.SCHOOL, year: C.YEAR, moderate: true, allowNotes: true, open: true, msgMax: 150, noteMax: 200, rooms: sortR(Object.keys(m)).map(r => m[r]) };
    };
    function handle(b) {
      const a = b.action;
      if (a === 'config') return Object.assign({ ok: true }, cfg());
      if (a === 'room') { const room = norm(b.room), l = of(room); return l.length ? { ok: true, room, info: info(room), students: l.map(pub) } : fail('ไม่พบห้อง ' + room); }
      if (a === 'photos') { const data = {}; (b.ids || []).forEach(id => { data[id] = img(id); }); return { ok: true, data }; }
      if (a === 'login') { const s = S.find(x => ncode(x.code) === ncode(b.code)); return s ? { ok: true, token: 'demo-s:' + s.room + '#' + s.no, me: meOf(s) } : fail('ไม่พบรหัสนี้ (โหมดตัวอย่างลองรหัส K7Q-4PX)'); }
      if (a === 'adminLogin') return b.password === '1234' ? { ok: true, token: 'demo-a' } : fail('รหัสผ่านไม่ถูกต้อง (โหมดตัวอย่างใช้ 1234)');
      if (STUDENT_ACTIONS.includes(a)) {
        const me = who(b.token);
        if (!me) return fail('กรุณาเข้าสู่ระบบใหม่', 'AUTH');
        if (a === 'me') return { ok: true, me: meOf(me) };
        if (a === 'roomS') {
          const room = norm(b.room), l = of(room);
          if (!l.length) return fail('ไม่พบห้อง');
          return { ok: true, room, info: info(room), students: l.map(s => { const p = pub(s); if (s === me) { p.message = s.message; p.msgStatus = s.msgStatus; p.mine = true; } p.notes = N.filter(n => n.toRoom === room && n.toNo === s.no && n.status === 'approved').length; return p; }) };
        }
        if (a === 'notes') return { ok: true, notes: N.filter(n => n.toRoom === norm(b.room) && n.toNo === Number(b.no) && (n.status === 'approved' || (n.fromRoom === me.room && n.fromNo === me.no && n.status !== 'hidden'))).map(n => ({ id: n.id, text: n.text, fromName: n.fromName, fromRoom: n.fromRoom, fromNo: n.fromNo, mine: n.fromRoom === me.room && n.fromNo === me.no, pending: n.status !== 'approved' })) };
        if (a === 'saveMessage') { const t = String(b.text || '').trim(); if (t.length > 150) return fail('ข้อความยาวเกิน 150 ตัวอักษร'); me.message = t; me.msgStatus = t ? 'pending' : ''; return { ok: true, me: meOf(me) }; }
        if (a === 'addNote') { const t = String(b.text || '').trim(); if (!t) return fail('ยังไม่ได้เขียนข้อความ'); if (norm(b.room) === me.room && Number(b.no) === me.no) return fail('เขียนถึงตัวเองที่ช่องข้อความใต้รูปได้เลย'); const n = { id: 'n' + (++seq + 10), toRoom: norm(b.room), toNo: Number(b.no), fromRoom: me.room, fromNo: me.no, fromName: me.nickname, text: t, status: 'pending' }; N.push(n); return { ok: true, note: { id: n.id, text: t, fromName: n.fromName, mine: true, pending: true } }; }
        if (a === 'deleteNote') { const i = N.findIndex(n => n.id === b.id && n.fromRoom === me.room && n.fromNo === me.no); if (i < 0) return fail('ลบได้เฉพาะข้อความที่ตัวเองเขียน'); N.splice(i, 1); return { ok: true }; }
      }
      if (/^a[A-Z]/.test(a)) {
        if (b.token !== 'demo-a') return fail('กรุณาเข้าสู่ระบบใหม่', 'AUTH');
        const room = norm(b.room);
        const find = () => S.find(s => s.room === room && s.no === Number(b.no));
        const aRoom = () => ({ ok: true, room, info: info(room), students: of(room).map(s => ({ no: s.no, fullName: s.fullName, nickname: s.nickname, code: s.code || '', photo: s.photoId, thumb: s.photoId, message: s.message, msgStatus: s.msgStatus, lastLogin: s.lastLogin })) });
        if (a === 'aRooms') { const m = {}; S.forEach(s => { const x = m[s.room] || (m[s.room] = { room: s.room, total: 0, photos: 0, codes: 0, logins: 0, wrote: 0, pending: 0 }); x.total++; if (s.photoId) x.photos++; if (s.code) x.codes++; if (s.lastLogin) x.logins++; if (s.message) x.wrote++; if (s.msgStatus === 'pending') x.pending++; }); return { ok: true, rooms: sortR(Object.keys(m)).map(r => m[r]), pending: S.filter(s => s.msgStatus === 'pending').length + N.filter(n => n.status === 'pending').length, config: cfg() }; }
        if (a === 'aRoom') return aRoom();
        if (a === 'aImport') { let added = 0, updated = 0; const bad = []; (b.rows || []).forEach((r, i) => { const rm = norm(r.room), no = Number(r.no); if (!rm || !(no > 0) || !r.fullName) return bad.push(i + 1); const ex = S.find(s => s.room === rm && s.no === no); if (ex) { ex.fullName = r.fullName; ex.nickname = r.nickname || ''; updated++; } else { S.push({ room: rm, no, fullName: r.fullName, nickname: r.nickname || '', code: '', photoId: '', message: '', msgStatus: '', lastLogin: '' }); added++; } }); return { ok: true, added, updated, bad }; }
        if (a === 'aDeleteStudent') { const s = find(); if (s) S.splice(S.indexOf(s), 1); return { ok: true }; }
        if (a === 'aDeleteRoom') { if (b.confirm !== room) return fail('พิมพ์ชื่อห้องให้ตรงเพื่อยืนยันการลบ'); const l = of(room); l.forEach(s => S.splice(S.indexOf(s), 1)); return { ok: true, deleted: l.length }; }
        if (a === 'aUpload') { const id = 'up' + (++seq); IMG[id] = b.full; if (b.kind === 'student' || !b.kind) { const s = find(); if (!s) return fail('ไม่พบนักเรียน'); s.photoId = id; return { ok: true, no: s.no, photo: id, thumb: id }; } R[room] = R[room] || {}; R[room][b.kind] = id; return { ok: true, kind: b.kind, photo: id, thumb: id }; }
        if (a === 'aRemovePhoto') { if (b.kind && b.kind !== 'student') { if (R[room]) R[room][b.kind] = ''; } else { const s = find(); if (s) s.photoId = ''; } return { ok: true }; }
        if (a === 'aGenCodes') { let made = 0; of(room).forEach(s => { if (s.code && !b.all) return; const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 6; i++) c += ch[Math.floor(Math.random() * 32)]; s.code = c.slice(0, 3) + '-' + c.slice(3); made++; }); return Object.assign(aRoom(), { made }); }
        if (a === 'aRegenCode') { const s = find(); const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 6; i++) c += ch[Math.floor(Math.random() * 32)]; s.code = c.slice(0, 3) + '-' + c.slice(3); s.lastLogin = ''; return { ok: true, no: s.no, code: s.code }; }
        if (a === 'aSaveRoom') { R[room] = Object.assign(R[room] || {}, { teacher1: b.teacher1, teacher2: b.teacher2, teacher3: b.teacher3, teacherMsg: b.teacherMsg }); return { ok: true, info: info(room) }; }
        if (a === 'aPending') {
          const msgs = S.filter(s => s.message && (b.status === 'all' || s.msgStatus === (b.status || 'pending'))).map(s => ({ type: 'msg', room: s.room, no: s.no, name: s.fullName, nickname: s.nickname, text: s.message, status: s.msgStatus, at: '2569-12-16' }));
          const notes = N.filter(n => b.status === 'all' || n.status === (b.status || 'pending')).map(n => ({ type: 'note', id: n.id, room: n.fromRoom, no: n.fromNo, name: n.fromName, toRoom: n.toRoom, toNo: n.toNo, toName: (S.find(s => s.room === n.toRoom && s.no === n.toNo) || {}).nickname || '', text: n.text, status: n.status, at: '2569-12-16' }));
          return { ok: true, items: msgs.concat(notes) };
        }
        if (a === 'aModerate') {
          if (b.type === 'msg') { const s = find(); if (!s) return fail('ไม่พบข้อความ'); if (b.op === 'delete') { s.message = ''; s.msgStatus = ''; } else s.msgStatus = b.op === 'approve' ? 'approved' : 'hidden'; return { ok: true }; }
          const n = N.find(x => x.id === b.id); if (!n) return fail('ไม่พบข้อความ');
          if (b.op === 'delete') N.splice(N.indexOf(n), 1); else n.status = b.op === 'approve' ? 'approved' : 'hidden';
          return { ok: true };
        }
      }
      return fail('ไม่รู้จักคำสั่ง ' + a);
    }
    return { handle, img };
  })();

  window.YB = { C, DEMO, $, $$, esc, sleep, store, toast, reveal, play, confetti, calm, api, photoUrl, polaroid, teacherSection, resizeImage, thaiDate, roomParam, demoBar, ICON, SIL, TINTS };
})();
