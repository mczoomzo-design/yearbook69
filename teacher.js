// ห้องครู: แปะรูปตามเลขที่ · รหัสนักเรียน · ตรวจข้อความ · รายชื่อและข้อมูลห้อง
(function () {
  const { $, $$, api, esc, store, toast, photoUrl, resizeImage, ICON, C, demoBar } = YB;
  demoBar();
  $('#school').textContent = C.SCHOOL || '';
  $('#year').textContent = C.YEAR || '';

  const S = { tab: 'photos', room: store.get('yb_t_room', true) || '', rooms: [], pending: 0, data: null, newFiles: {}, unmatched: [], msgFilter: 'pending' };
  let busy = false;

  /* ---------------- เข้าระบบ ---------------- */
  function showLogin() {
    store.del('yb_admin', true);
    $('#login').hidden = false; $('#work').hidden = true; $('#tabs').hidden = true;
    $('#pw').focus();
  }
  $('#login').addEventListener('submit', async e => {
    e.preventDefault();
    $('#loginBtn').disabled = true; $('#loginErr').textContent = '';
    try {
      const r = await api('adminLogin', { password: $('#pw').value });
      store.set('yb_admin', r.token, true); $('#pw').value = '';
      start();
    } catch (err) { $('#loginErr').textContent = err.message; }
    $('#loginBtn').disabled = false;
  });
  $('#logout').onclick = () => { if (!busy && confirm('ออกจากห้องครู?')) showLogin(); };
  function handle(err) {
    if (err && err.code === 'AUTH') { toast(err.message, true); showLogin(); return; }
    toast(err.message || String(err), true);
  }

  /* ---------------- ห้องด้านซ้าย ---------------- */
  async function loadRooms() {
    const r = await api('aRooms');
    S.rooms = r.rooms; S.pending = r.pending;
    $('#pend').hidden = !S.pending; $('#pend').textContent = S.pending;
    if (!S.rooms.some(x => x.room === S.room)) S.room = S.rooms[0] ? S.rooms[0].room : '';
    drawSide();
  }
  function drawSide() {
    if (S.tab === 'messages') { $('#side').hidden = true; return; }
    $('#side').hidden = false;
    const lv = {};
    S.rooms.forEach(r => { const k = (r.room.match(/^ม\.\d+/) || ['อื่น ๆ'])[0]; (lv[k] = lv[k] || []).push(r); });
    let h = '<div class="hand" style="font-size:22px;margin-bottom:4px">เลือกห้อง</div>';
    if (!S.rooms.length) h += '<p class="muted" style="font-size:14px">ยังไม่มีรายชื่อ ไปที่แท็บ "รายชื่อและครูประจำชั้น" เพื่อวางรายชื่อจาก Excel</p>';
    Object.keys(lv).forEach(k => {
      h += '<div class="muted" style="font-size:14px;margin-top:8px">' + esc(k) + '</div>';
      lv[k].forEach(r => {
        let c, col;
        if (S.tab === 'photos') { c = r.photos === r.total ? 'ครบ' : r.photos + '/' + r.total; col = r.photos === r.total ? 'var(--ok)' : '#7a2a1e'; }
        else if (S.tab === 'codes') { c = r.codes < r.total ? 'ยังไม่มีรหัส ' + (r.total - r.codes) : 'เข้าแล้ว ' + r.logins + '/' + r.total; col = r.codes < r.total ? '#7a2a1e' : 'var(--pencil)'; }
        else if (S.tab === 'video') { c = 'รูป ' + r.photos + '/' + r.total; col = 'var(--pencil)'; }
        else { c = r.total + ' คน'; col = 'var(--pencil)'; }
        h += '<a href="#' + S.tab + '" data-room="' + esc(r.room) + '" aria-current="' + (r.room === S.room) + '"><span>' + esc(r.room) + '</span><small style="color:' + (r.room === S.room ? '#2b2210' : col) + '">' + esc(c) + '</small></a>';
      });
    });
    $('#side').innerHTML = h;
    $$('#side a[data-room]').forEach(a => a.onclick = e => {
      e.preventDefault();
      if (busy) return toast('รอให้ส่งรูปเสร็จก่อน', true);
      if (Object.keys(S.newFiles).length && !confirm('มีรูปใหม่ที่ยังไม่ได้บันทึก จะเปลี่ยนห้องเลยไหม?')) return;
      S.room = a.dataset.room; store.set('yb_t_room', S.room, true); clearNew(); drawSide(); openTab();
    });
  }

  /* ---------------- แท็บ ---------------- */
  function setTab() {
    const t = (location.hash.slice(1) || 'photos');
    S.tab = ['photos', 'codes', 'messages', 'roster', 'video'].includes(t) ? t : 'photos';
    $$('#tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === S.tab ? 'page' : 'false'));
  }
  window.addEventListener('hashchange', () => {
    if (busy) { toast('รอให้ส่งรูปเสร็จก่อน', true); return; }
    setTab(); drawSide(); openTab();
  });
  async function openTab() {
    const m = $('#main');
    m.innerHTML = '<div class="loading" style="color:var(--pencil)"><span class="spin"></span> กำลังโหลด...</div>';
    try {
      if (S.tab === 'messages') return await tabMessages();
      if (!S.room && S.tab !== 'roster') { m.innerHTML = '<h2>ยังไม่มีรายชื่อนักเรียน</h2><p>เริ่มจากแท็บ <a href="#roster">รายชื่อและครูประจำชั้น</a> วางรายชื่อจาก Excel หรือ Google Sheets</p>'; return; }
      if (S.room) S.data = await api('aRoom', { room: S.room });
      if (S.tab === 'photos') tabPhotos();
      else if (S.tab === 'codes') tabCodes();
      else if (S.tab === 'video') tabVideo();
      else tabRoster();
    } catch (err) { handle(err); m.innerHTML = '<p class="err">' + esc(err.message) + '</p>'; }
  }

  /* ================= แปะรูป ================= */
  function clearNew() { Object.values(S.newFiles).forEach(f => URL.revokeObjectURL(f.url)); S.newFiles = {}; S.unmatched = []; }
  function numFromName(name) { const m = String(name).replace(/\.[^.]+$/, '').match(/\d+/); return m ? Number(m[0]) : 0; }
  function addFiles(files, forceNo) {
    const nos = S.data.students.map(s => s.no);
    Array.from(files).forEach(f => {
      if (!/^image\//.test(f.type)) { S.unmatched.push(f.name + ' (ไม่ใช่ไฟล์รูป)'); return; }
      const no = forceNo || numFromName(f.name);
      if (!nos.includes(no)) { S.unmatched.push(f.name); return; }
      if (S.newFiles[no]) URL.revokeObjectURL(S.newFiles[no].url);
      S.newFiles[no] = { file: f, url: URL.createObjectURL(f) };
    });
    drawPhotos();
  }
  function tabPhotos() {
    S.unmatched = [];
    $('#main').innerHTML =
      '<div class="row between" style="align-items:baseline"><h2 style="font-size:32px">ห้อง ' + esc(S.room) + '</h2><div style="color:var(--ink-soft)" id="pstat"></div></div>' +
      '<div class="drop" id="drop"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#1c3478" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>' +
      '<div class="stack" style="flex:1 1 280px;gap:2px"><div style="font-size:18px">ลากรูปทั้งห้องมาวางที่นี่</div><div class="muted" style="font-size:14px;line-height:1.6">ตั้งชื่อไฟล์เป็นเลขที่ เช่น 01.jpg 02.jpg ระบบจะแปะให้ตรงเลขที่เอง หรือแตะช่องของนักเรียนเพื่อเลือกรูปทีละคน</div></div>' +
      '<button type="button" class="btn" style="background:var(--ink);color:#fff" id="pickMany">เลือกไฟล์</button></div>' +
      '<div id="tslots"></div><div id="unm"></div><div class="hand" style="font-size:22px">นักเรียน</div><div class="slots" id="slots"></div>' +
      '<div class="row" style="justify-content:flex-end;border-top:1px dashed rgba(28,52,120,.3);padding-top:16px">' +
      '<div class="muted" style="font-size:14px;flex:1 1 240px" id="saveHint"></div>' +
      '<a class="btn line" href="download.html?room=' + encodeURIComponent(S.room) + '" target="_blank" rel="noopener">' + ICON.down + 'ดาวน์โหลด PDF ห้องนี้</a>' +
      '<button type="button" class="btn line" id="cancelNew">ยกเลิกรูปใหม่</button>' +
      '<button type="button" class="btn red" id="saveNew"></button></div>';
    $('#pickMany').onclick = () => { $('#multiFile').value = ''; $('#multiFile').click(); };
    $('#multiFile').onchange = e => addFiles(e.target.files);
    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
    $('#cancelNew').onclick = () => { clearNew(); drawPhotos(); };
    $('#saveNew').onclick = saveNew;
    drawTeachers();
    drawPhotos();
  }
  function drawTeachers() {
    const inf = S.data.info || {};
    const t = [['t1', inf.teacher1, inf.t1Thumb || inf.t1], ['t2', inf.teacher2, inf.t2Thumb || inf.t2], ['t3', inf.teacher3, inf.t3Thumb || inf.t3]];
    $('#tslots').innerHTML = '<div class="hand" style="font-size:22px">ครูประจำชั้น</div>' +
      '<div class="slots" style="margin-top:8px">' + t.map(([k, name, id], i) =>
        '<div class="slot' + (id ? '' : ' empty') + '"><button type="button" class="pic" data-tup="' + k + '" aria-label="เลือกรูปครูประจำชั้นคนที่ ' + (i + 1) + '">' +
        (id ? '<img alt="" src="' + esc(photoUrl(id, 400)) + '">' : '<span>+ รูปครู<br>คนที่ ' + (i + 1) + '</span>') + '<span class="tag" data-tst="' + k + '" hidden></span></button>' +
        '<div class="nm">' + (name ? esc(name) : '<span class="muted">ยังไม่ได้ใส่ชื่อ</span>') + '</div>' +
        '<div class="act">' + (id ? '<button type="button" data-trm="' + k + '">ลบรูป</button>' : '') + '</div></div>').join('') +
      '<div class="muted" style="font-size:13px;align-self:center;line-height:1.6">ชื่อครูและข้อความจากครูใส่ได้ที่แท็บ <a href="#roster">รายชื่อและครูประจำชั้น</a><br>รูปครูขึ้นทันทีที่เลือก ไม่ต้องกดบันทึก</div></div>';
    $$('#tslots [data-tup]').forEach(b => b.onclick = () => {
      if (busy) return;
      const k = b.dataset.tup;
      $('#oneFile').value = '';
      $('#oneFile').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        const tag = $('[data-tst="' + k + '"]'); tag.hidden = false; tag.textContent = 'กำลังส่ง';
        try {
          const r = await uploadImage(f, { room: S.room, kind: k });
          S.data.info[k] = r.photo; S.data.info[k + 'Thumb'] = r.thumb;
          drawTeachers(); toast('บันทึกรูปครูแล้ว');
        } catch (err) { handle(err); tag.textContent = 'ไม่สำเร็จ'; }
      };
      $('#oneFile').click();
    });
    $$('#tslots [data-trm]').forEach(b => b.onclick = async () => {
      if (!confirm('ลบรูปครูประจำชั้นคนนี้?')) return;
      const k = b.dataset.trm; b.disabled = true;
      try { await api('aRemovePhoto', { room: S.room, kind: k }); S.data.info[k] = S.data.info[k + 'Thumb'] = ''; drawTeachers(); toast('ลบรูปแล้ว'); }
      catch (err) { handle(err); b.disabled = false; }
    });
  }
  function drawPhotos() {
    const st = S.data.students;
    const nNew = Object.keys(S.newFiles).length;
    $('#pstat').textContent = 'มีรูปแล้ว ' + st.filter(s => s.photo).length + ' จาก ' + st.length + ' คน' + (nNew ? ' · รอบันทึก ' + nNew + ' รูป' : '');
    $('#unm').innerHTML = S.unmatched.length ? '<div class="warn" role="alert">ไฟล์เหล่านี้ไม่ตรงกับเลขที่ไหนในห้องนี้ จึงยังไม่ได้แปะ: ' + esc(S.unmatched.join(', ')) + '</div>' : '';
    $('#slots').innerHTML = st.map(s => {
      const nf = S.newFiles[s.no];
      const src = nf ? nf.url : (s.thumb || s.photo ? photoUrl(s.thumb || s.photo, 400) : '');
      const cls = nf ? ' new' : (src ? '' : ' empty');
      return '<div class="slot' + cls + '" data-no="' + s.no + '"><button type="button" class="pic" data-pick="' + s.no + '" aria-label="เลือกรูปเลขที่ ' + s.no + '">' +
        (src ? '<img alt="" src="' + esc(src) + '">' : '<span>+ วางรูป<br>เลขที่ ' + s.no + '</span>') +
        '<span class="n">' + s.no + '</span>' + (nf ? '<span class="tag">ใหม่</span>' : '') + '<span class="tag" data-st="' + s.no + '" hidden></span></button>' +
        '<div class="nm">' + esc(s.fullName) + (s.nickname ? ' <span class="muted">(' + esc(s.nickname) + ')</span>' : '') + '</div>' +
        '<div class="act">' + (nf ? '<button type="button" data-undo="' + s.no + '">ไม่เอารูปนี้</button>' : (s.photo ? '<button type="button" data-del="' + s.no + '">ลบรูป</button>' : '')) + '</div></div>';
    }).join('');
    $('#saveNew').innerHTML = 'บันทึกรูปห้องนี้' + (nNew ? ' (' + nNew + ' รูป)' : '');
    $('#saveNew').disabled = !nNew || busy;
    $('#cancelNew').disabled = !nNew || busy;
    $('#saveHint').textContent = nNew ? 'นักเรียนจะเห็นรูปหลังกดบันทึก' : 'รูปที่แปะแล้วนักเรียนเห็นทันที';
    $$('#slots [data-pick]').forEach(b => b.onclick = () => {
      if (busy) return;
      const no = Number(b.dataset.pick);
      $('#oneFile').value = ''; $('#oneFile').onchange = e => addFiles(e.target.files, no); $('#oneFile').click();
    });
    $$('#slots .slot').forEach(sl => {
      sl.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); sl.classList.add('over'); });
      sl.addEventListener('dragleave', () => sl.classList.remove('over'));
      sl.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); sl.classList.remove('over'); if (!busy && e.dataTransfer.files[0]) addFiles([e.dataTransfer.files[0]], Number(sl.dataset.no)); });
    });
    $$('#slots [data-undo]').forEach(b => b.onclick = () => { const no = b.dataset.undo; URL.revokeObjectURL(S.newFiles[no].url); delete S.newFiles[no]; drawPhotos(); });
    $$('#slots [data-del]').forEach(b => b.onclick = async () => {
      const s = S.data.students.find(x => x.no === Number(b.dataset.del));
      if (!confirm('ลบรูปของเลขที่ ' + s.no + ' ' + s.fullName + '?')) return;
      b.disabled = true;
      try { await api('aRemovePhoto', { room: S.room, no: s.no }); s.photo = s.thumb = ''; drawPhotos(); loadRooms(); toast('ลบรูปแล้ว'); }
      catch (err) { handle(err); b.disabled = false; }
    });
  }
  async function uploadImage(file, extra) {
    const full = await resizeImage(file, 1600, .85);
    const thumb = await resizeImage(file, 600, .82);
    let tries = 0;
    while (true) {
      try { return await api('aUpload', Object.assign({ full, thumb }, extra)); }
      catch (err) { if (err.code === 'AUTH' || ++tries > 2) throw err; await YB.sleep(1500 * tries); }
    }
  }
  async function saveNew() {
    const nos = Object.keys(S.newFiles).map(Number).sort((a, b) => a - b);
    if (!nos.length) return;
    busy = true; drawPhotos();
    let ok = 0; const bad = [];
    for (let i = 0; i < nos.length; i++) {
      const no = nos[i], tag = $('[data-st="' + no + '"]');
      $('#saveHint').textContent = 'กำลังส่งรูป ' + (i + 1) + ' / ' + nos.length + ' อย่าปิดหน้านี้';
      if (tag) { tag.hidden = false; tag.textContent = 'กำลังส่ง'; tag.classList.add('sending'); }
      try {
        const r = await uploadImage(S.newFiles[no].file, { room: S.room, no, kind: 'student' });
        const s = S.data.students.find(x => x.no === no); s.photo = r.photo; s.thumb = r.thumb;
        if (tag) { tag.classList.remove('sending'); tag.textContent = 'ส่งแล้ว ✓'; }
        ok++;
      } catch (err) {
        if (err.code === 'AUTH') { busy = false; handle(err); return; }
        bad.push(no + ' (' + err.message + ')'); if (tag) { tag.classList.remove('sending'); tag.textContent = 'ไม่สำเร็จ'; }
      }
    }
    // เก็บเฉพาะรูปที่ส่งไม่สำเร็จไว้ให้ลองใหม่
    nos.forEach(no => { if (!bad.some(b => b.startsWith(no + ' '))) { URL.revokeObjectURL(S.newFiles[no].url); delete S.newFiles[no]; } });
    S.unmatched = [];
    busy = false; drawPhotos(); loadRooms();
    if (bad.length) { $('#unm').innerHTML = '<div class="warn" role="alert">ส่งไม่สำเร็จ: เลขที่ ' + esc(bad.join(', ')) + ' กดบันทึกอีกครั้งเพื่อลองใหม่</div>'; }
    else { toast('บันทึกรูปแล้ว ' + ok + ' รูป'); YB.confetti(40); }
  }
  window.addEventListener('beforeunload', e => { if (busy || Object.keys(S.newFiles).length || $$('.nm-in').some(i => i.style.background)) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= รหัสนักเรียน ================= */
  function tabCodes() {
    const st = S.data.students;
    const withCode = st.filter(s => s.code).length, logged = st.filter(s => s.code && s.lastLogin).length;
    $('#main').innerHTML =
      '<div class="row between"><h2 style="font-size:30px">รหัสนักเรียน ห้อง ' + esc(S.room) + '</h2><div class="row">' +
      '<button type="button" class="btn line" id="genMissing"' + (withCode === st.length ? ' disabled' : '') + '>สร้างรหัสให้คนที่ยังไม่มี</button>' +
      '<button type="button" class="btn red" id="printCards"' + (withCode ? '' : ' disabled') + '>' + ICON.print + 'พิมพ์บัตรรหัสทั้งห้อง</button></div></div>' +
      '<div class="row"><div class="stat"><small class="muted">นักเรียนทั้งห้อง</small><div>' + st.length + '</div></div>' +
      '<div class="stat"><small class="muted">เข้าใช้แล้ว</small><div style="color:var(--ok)">' + logged + '</div></div>' +
      '<div class="stat"><small class="muted">ยังไม่เข้า</small><div style="color:#7a2a1e">' + (withCode - logged) + '</div></div>' +
      (withCode < st.length ? '<div class="stat"><small class="muted">ยังไม่มีรหัส</small><div style="color:#7a2a1e">' + (st.length - withCode) + '</div></div>' : '') + '</div>' +
      '<div class="scroll-x"><table class="t"><thead><tr><th scope="col" style="width:10%">เลขที่</th><th scope="col" style="width:34%">ชื่อ-นามสกุล</th><th scope="col" style="width:20%">รหัส</th><th scope="col" style="width:18%">สถานะ</th><th scope="col" style="width:18%">จัดการ</th></tr></thead><tbody>' +
      st.map(s => '<tr><th scope="row">' + s.no + '</th><td>' + esc(s.fullName) + (s.nickname ? '<br><span class="muted" style="font-size:13px">(' + esc(s.nickname) + ')</span>' : '') + '</td>' +
        '<td style="letter-spacing:2px">' + (s.code ? esc(s.code) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (!s.code ? '<span style="color:#7a2a1e">ยังไม่มีรหัส</span>' : s.lastLogin ? '<span style="color:var(--ok)">● เข้าใช้แล้ว</span>' : '<span class="muted">○ ยังไม่เข้า</span>') + '</td>' +
        '<td>' + (s.code ? '<button type="button" class="btn line small" data-regen="' + s.no + '">สร้างใหม่</button>' : '') + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<div class="muted" style="font-size:14px;line-height:1.6">รหัสสุ่ม 6 ตัว ไม่ใช้ตัวที่สับสนง่าย เช่น 0 กับ O หรือ 1 กับ I · กด "สร้างใหม่" แล้วรหัสเดิมใช้ไม่ได้ทันที (ใช้ตอนนักเรียนทำบัตรหาย) · บัตรรหัสมี QR สแกนแล้วเข้าระบบได้เลย</div>';
    $('#genMissing').onclick = async () => {
      $('#genMissing').disabled = true;
      try { const r = await api('aGenCodes', { room: S.room }); S.data = r; toast('สร้างรหัสแล้ว ' + r.made + ' คน'); tabCodes(); loadRooms(); }
      catch (err) { handle(err); $('#genMissing').disabled = false; }
    };
    $('#printCards').onclick = printCards;
    $$('[data-regen]').forEach(b => b.onclick = async () => {
      const s = st.find(x => x.no === Number(b.dataset.regen));
      if (!confirm('สร้างรหัสใหม่ให้เลขที่ ' + s.no + ' ' + s.fullName + '?\nรหัสเดิมจะใช้ไม่ได้ทันที และนักเรียนต้องเข้าระบบใหม่')) return;
      b.disabled = true;
      try { const r = await api('aRegenCode', { room: S.room, no: s.no }); s.code = r.code; s.lastLogin = ''; tabCodes(); toast('รหัสใหม่ของเลขที่ ' + s.no + ': ' + r.code); }
      catch (err) { handle(err); b.disabled = false; }
    });
  }
  const TRAIN = '<svg viewBox="0 0 26 17"><path d="M3 3h14a6 6 0 0 1 6 6v3H3z" fill="#7d1f26"/><rect x="5" y="5" width="4" height="3" fill="#f4ead3"/><rect x="11" y="5" width="4" height="3" fill="#f4ead3"/><path d="M17 5h2.5a3 3 0 0 1 2.5 3H17z" fill="#f4ead3"/><circle cx="7" cy="14" r="2" fill="#2a2622"/><circle cx="17" cy="14" r="2" fill="#2a2622"/><rect x="1" y="12" width="24" height=".8" fill="#2a2622"/></svg>';
  let qrLoad;
  function loadQr() {
    if (!qrLoad) qrLoad = new Promise(res => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = () => res(true); s.onerror = () => { qrLoad = null; res(false); }; document.head.appendChild(s); });
    return qrLoad;
  }
  async function printCards() {
    const st = S.data.students.filter(s => s.code);
    const hasQr = await loadQr();
    const base = new URL('index.html', location.href).href;
    $('#printArea').innerHTML = st.map(s => {
      let qr = '';
      if (hasQr && window.qrcode) { try { const q = qrcode(0, 'M'); q.addData(base + '?code=' + s.code.replace('-', '')); q.make(); qr = '<img alt="" src="' + q.createDataURL(4, 0) + '">'; } catch (e) { } }
      const nick = s.nickname ? ' (' + esc(s.nickname) + ')' : '';
      return '<div class="card"><div class="tk">' +
        '<div class="tk-main"><div class="tk-top"><span>LAST TRAIN · ขบวนสุดท้าย</span><b>รุ่น ' + esc(C.YEAR) + '</b></div>' +
        '<div class="tk-body"><div class="tk-route"><div><small>จากสถานี</small><b>' + esc(S.room) + '</b></div>' +
        '<span class="tk-rail" aria-hidden="true">' + TRAIN + '</span>' +
        '<div class="to"><small>ปลายทาง</small><b>ความฝัน</b></div></div>' +
        '<div class="tk-pax"><small>ผู้โดยสาร</small><b>' + esc(s.fullName) + nick + '</b></div>' +
        '<div class="tk-info"><div class="seat"><small>ที่นั่ง</small><b>' + s.no + '</b></div>' +
        '<div><small>เที่ยว</small><b>ไม่มีขากลับ</b></div></div>' +
        '<div class="tk-url">' + esc(base.replace(/^https?:\/\//, '').replace(/index\.html$/, '')) + '</div></div>' +
        '<div class="tk-stamp">ขบวน<br>สุดท้าย</div></div>' +
        '<div class="tk-stub"><small>รหัสตั๋ว</small><div class="cd">' + esc(s.code) + '</div>' + qr + '<small>สแกนเพื่อขึ้นรถ</small></div>' +
        '</div></div>';
    }).join('');
    await YB.sleep(300);
    window.print();
  }

  /* ================= ตรวจข้อความ ================= */
  async function tabMessages() {
    const r = await api('aPending', { status: S.msgFilter });
    const items = r.items;
    const label = { pending: 'รอตรวจ', approved: 'อนุมัติแล้ว', hidden: 'ซ่อนแล้ว', all: 'ทั้งหมด' };
    $('#main').innerHTML =
      '<div class="row between"><h2 style="font-size:30px">ตรวจข้อความ</h2><div class="row" role="tablist">' +
      ['pending', 'approved', 'hidden', 'all'].map(k => '<button type="button" role="tab" class="btn small ' + (k === S.msgFilter ? '' : 'line') + '" data-f="' + k + '" aria-selected="' + (k === S.msgFilter) + '">' + label[k] + '</button>').join('') + '</div></div>' +
      (S.msgFilter === 'pending' && items.length ? '<div class="row"><button type="button" class="btn red" id="approveAll">อนุมัติทั้ง ' + items.length + ' ข้อความ</button><span class="muted" style="font-size:14px">อ่านให้ครบก่อนกดนะครับ</span></div>' : '') +
      (items.length ? '' : '<p class="muted">ไม่มีข้อความ' + (S.msgFilter === 'pending' ? 'ที่รอตรวจ' : '') + '</p>') +
      '<div class="stack" style="gap:10px" id="items">' + items.map((it, i) =>
        '<div class="item" data-i="' + i + '"><div class="row" style="gap:8px;font-size:14px">' +
        (it.type === 'msg' ? '<span class="kind">ข้อความใต้รูป</span><span>' + esc(it.room) + ' เลขที่ ' + it.no + ' ' + esc(it.name) + '</span>'
          : '<span class="kind note">ถึงเพื่อน</span><span>' + esc(it.name) + ' (' + esc(it.room) + ' เลขที่ ' + it.no + ') → ' + esc(it.toName) + ' (' + esc(it.toRoom) + ' เลขที่ ' + it.toNo + ')</span>') +
        '<span class="muted" style="margin-left:auto">' + esc(label[it.status] || it.status) + '</span></div>' +
        '<div class="txt">' + esc(it.text) + '</div><div class="row" style="gap:6px">' +
        (it.status !== 'approved' ? '<button type="button" class="btn small" data-op="approve">อนุมัติ</button>' : '') +
        (it.status !== 'hidden' ? '<button type="button" class="btn line small" data-op="hide">ซ่อน</button>' : '') +
        '<button type="button" class="btn line small" data-op="delete" style="color:var(--err);border-color:var(--err)">ลบ</button></div></div>').join('') + '</div>';
    $$('[data-f]').forEach(b => b.onclick = () => { S.msgFilter = b.dataset.f; openTab(); });
    const mod = (it, op) => api('aModerate', it.type === 'msg' ? { type: 'msg', room: it.room, no: it.no, op } : { type: 'note', id: it.id, op });
    $$('#items [data-op]').forEach(b => b.onclick = async () => {
      const box = b.closest('.item'), it = items[Number(box.dataset.i)], op = b.dataset.op;
      if (op === 'delete' && !confirm('ลบข้อความนี้ถาวร?')) return;
      $$('button', box).forEach(x => x.disabled = true);
      try { await mod(it, op); box.style.opacity = .45; toast(op === 'approve' ? 'อนุมัติแล้ว' : op === 'hide' ? 'ซ่อนแล้ว' : 'ลบแล้ว'); loadRooms(); }
      catch (err) { handle(err); $$('button', box).forEach(x => x.disabled = false); }
    });
    if ($('#approveAll')) $('#approveAll').onclick = async () => {
      if (!confirm('อนุมัติทั้ง ' + items.length + ' ข้อความ?')) return;
      $('#approveAll').disabled = true;
      let n = 0;
      for (const it of items) { try { await mod(it, 'approve'); n++; $('#approveAll').textContent = 'อนุมัติแล้ว ' + n + ' / ' + items.length; } catch (err) { if (err.code === 'AUTH') return handle(err); } }
      toast('อนุมัติแล้ว ' + n + ' ข้อความ'); loadRooms(); openTab();
    };
  }

  /* ================= รายชื่อและข้อมูลห้อง ================= */
  function parsePaste(text, defRoom) {
    const rows = [], bad = [];
    text.split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      const c = (line.includes('\t') ? line.split('\t') : line.split(/,|\s{2,}/)).map(x => x.trim());
      let room, no, full, nick;
      if (/\d+\s*\/\s*\d+/.test(c[0])) [room, no, full, nick] = c; else { room = defRoom; [no, full, nick] = c; }
      if (/^(ห้อง|เลขที่|ลำดับ)/.test(String(c[0]))) return; // แถวหัวตาราง
      if (!room || !(Number(no) > 0) || !full) { bad.push(i + 1); return; }
      rows.push({ room: room.replace(/\s/g, ''), no: Number(no), fullName: full, nickname: nick || '' });
    });
    return { rows, bad };
  }
  function tabRoster() {
    const d = S.data, inf = d ? d.info : {};
    let h = '<h2 style="font-size:30px">วางรายชื่อนักเรียน</h2>' +
      '<div class="muted" style="font-size:15px;line-height:1.7">คัดลอกจาก Excel หรือ Google Sheets มาวางได้เลย เรียงคอลัมน์เป็น <b>ห้อง · เลขที่ · ชื่อ-นามสกุล · ชื่อเล่น</b> (ไม่มีชื่อเล่นก็ได้) ถ้าไม่มีคอลัมน์ห้อง ให้ใส่ห้องในช่องด้านล่าง ถ้าเลขที่ซ้ำกับที่มีอยู่ ระบบจะแก้ชื่อให้ รหัสและรูปเดิมยังอยู่</div>' +
      '<div class="row"><label for="defRoom" class="lbl">ห้อง (ใช้เมื่อไม่มีคอลัมน์ห้อง)</label><input id="defRoom" class="box-field" style="max-width:160px" placeholder="เช่น ม.6/3" value="' + esc(S.room) + '"></div>' +
      '<textarea id="paste" class="box-field" rows="7" placeholder="ม.6/3&#9;1&#9;นายกฤษดา ศรีสุข&#9;กาย&#10;ม.6/3&#9;2&#9;นางสาวกนกวรรณ พรมมา&#9;แก้ม"></textarea>' +
      '<div id="pv" class="muted" style="font-size:14px"></div>' +
      '<div class="row"><button type="button" class="btn red" id="imp" disabled>บันทึกรายชื่อ</button></div>';
    if (d) {
      h += '<hr style="border:0;border-top:1px dashed rgba(28,52,120,.3);width:100%">' +
        '<h2 style="font-size:30px">ครูประจำชั้นและข้อมูลห้อง ' + esc(S.room) + '</h2>' +
        '<div class="muted" style="font-size:14px">ครูประจำชั้นจะขึ้นด้านบนของหน้าห้องทุกหน้า (นักเรียน บุคคลทั่วไป) และในหน้า "ห้องของเรา" ของ PDF</div>' +
        '<div class="row" style="align-items:flex-start;gap:16px">' +
        '<div class="stack" style="flex:1 1 280px;gap:8px">' +
        '<label class="lbl" for="t1">ครูประจำชั้นคนที่ 1</label><input id="t1" class="box-field" value="' + esc(inf.teacher1) + '">' +
        '<label class="lbl" for="t2">ครูประจำชั้นคนที่ 2</label><input id="t2" class="box-field" value="' + esc(inf.teacher2) + '">' +
        '<label class="lbl" for="t3">ครูประจำชั้นคนที่ 3 <span class="muted" style="font-size:13px">(ถ้ามี)</span></label><input id="t3" class="box-field" value="' + esc(inf.teacher3) + '">' +
        '<label class="lbl" for="tm">ข้อความจากครูประจำชั้น</label><textarea id="tm" class="box-field" rows="4" maxlength="600">' + esc(inf.teacherMsg) + '</textarea>' +
        '<div><button type="button" class="btn red" id="saveRoom">บันทึกข้อมูลห้อง</button></div></div>' +
        '<div class="row" style="flex:1 1 320px;align-items:flex-start;gap:12px">' +
        [['group', 'รูปหมู่ทั้งห้อง', inf.groupThumb || inf.group], ['t1', 'รูปครูคนที่ 1', inf.t1Thumb || inf.t1], ['t2', 'รูปครูคนที่ 2', inf.t2Thumb || inf.t2], ['t3', 'รูปครูคนที่ 3', inf.t3Thumb || inf.t3]].map(([k, label, id]) =>
          '<div class="rp"><div class="pic" style="' + (k === 'group' ? 'aspect-ratio:3/2' : '') + '">' + (id ? '<img alt="" src="' + esc(photoUrl(id, 400)) + '">' : 'ยังไม่มีรูป') + '</div>' +
          '<div style="font-size:14px">' + label + '</div><div class="row" style="gap:4px"><button type="button" class="btn line small" data-up="' + k + '">' + (id ? 'เปลี่ยน' : 'เลือกรูป') + '</button>' +
          (id ? '<button type="button" class="btn line small" data-rm="' + k + '">ลบ</button>' : '') + '</div></div>').join('') + '</div></div>' +
        '<hr style="border:0;border-top:1px dashed rgba(28,52,120,.3);width:100%">' +
        '<h2 style="font-size:26px">นักเรียนห้อง ' + esc(S.room) + ' (' + d.students.length + ' คน)</h2>' +
        '<div class="muted" style="font-size:14px;line-height:1.6">แก้ชื่อหรือเติมชื่อเล่นในช่องได้เลย แล้วกด "บันทึกชื่อที่แก้" รหัส รูป และข้อความของนักเรียนยังอยู่เหมือนเดิม' +
        (d.students.some(s => !s.nickname) ? ' · ยังไม่มีชื่อเล่น ' + d.students.filter(s => !s.nickname).length + ' คน' : '') + '</div>' +
        '<div class="row" style="gap:8px"><button type="button" class="btn red" id="saveNames" disabled>บันทึกชื่อที่แก้</button><span class="muted" style="font-size:14px" id="nameStat"></span></div>' +
        '<div class="scroll-x"><table class="t"><thead><tr><th scope="col" style="width:10%">เลขที่</th><th scope="col" style="width:50%">ชื่อ-นามสกุล</th><th scope="col" style="width:26%">ชื่อเล่น</th><th scope="col" style="width:14%">จัดการ</th></tr></thead><tbody>' +
        d.students.map(s => '<tr><th scope="row">' + s.no + '</th>' +
          '<td><input class="box-field nm-in" style="width:100%;min-width:180px;font-size:16px" data-no="' + s.no + '" data-f="fullName" value="' + esc(s.fullName) + '" aria-label="ชื่อ-นามสกุล เลขที่ ' + s.no + '"></td>' +
          '<td><input class="box-field nm-in" style="width:100%;min-width:90px;font-size:16px" data-no="' + s.no + '" data-f="nickname" value="' + esc(s.nickname) + '" placeholder="ยังไม่มี" aria-label="ชื่อเล่น เลขที่ ' + s.no + '"></td>' +
          '<td><button type="button" class="btn line small" data-delst="' + s.no + '">ลบ</button></td></tr>').join('') +
        '</tbody></table></div>' +
        '<div class="row" style="gap:8px"><button type="button" class="btn red" id="saveNames2" disabled>บันทึกชื่อที่แก้</button></div>' +
        '<details style="margin-top:8px"><summary style="cursor:pointer;color:var(--err)">ลบทั้งห้อง</summary><div class="stack" style="gap:8px;margin-top:8px">' +
        '<div class="muted" style="font-size:14px">ลบรายชื่อ รหัส ข้อความ และรูปทั้งหมดของห้องนี้ ย้อนกลับไม่ได้ พิมพ์ <b>' + esc(S.room) + '</b> เพื่อยืนยัน</div>' +
        '<div class="row"><input id="delConfirm" class="box-field" style="max-width:160px" aria-label="พิมพ์ชื่อห้องเพื่อยืนยัน"><button type="button" class="btn small" style="background:var(--err);color:#fff" id="delRoom">ลบห้องนี้</button></div></div></details>';
    }
    $('#main').innerHTML = h;
    const preview = () => {
      const p = parsePaste($('#paste').value, $('#defRoom').value.trim());
      $('#pv').innerHTML = $('#paste').value.trim() ? 'พร้อมบันทึก ' + p.rows.length + ' คน' + (p.rows.length ? ' (เช่น ' + esc(p.rows[0].room + ' เลขที่ ' + p.rows[0].no + ' ' + p.rows[0].fullName) + ')' : '') + (p.bad.length ? ' · <span style="color:var(--err)">อ่านไม่ได้บรรทัดที่ ' + p.bad.join(', ') + '</span>' : '') : '';
      $('#imp').disabled = !p.rows.length;
      return p;
    };
    $('#paste').addEventListener('input', preview); $('#defRoom').addEventListener('input', preview);
    $('#imp').onclick = async () => {
      const p = preview(); $('#imp').disabled = true;
      try {
        const r = await api('aImport', { rows: p.rows });
        toast('เพิ่ม ' + r.added + ' คน แก้ ' + r.updated + ' คน');
        $('#paste').value = ''; preview();
        if (!S.room) S.room = p.rows[0].room;
        await loadRooms(); openTab();
      } catch (err) { handle(err); $('#imp').disabled = false; }
    };
    if (!d) return;
    $('#saveRoom').onclick = async () => {
      $('#saveRoom').disabled = true;
      try { const r = await api('aSaveRoom', { room: S.room, teacher1: $('#t1').value, teacher2: $('#t2').value, teacher3: $('#t3').value, teacherMsg: $('#tm').value }); d.info = r.info; toast('บันทึกข้อมูลห้องแล้ว'); }
      catch (err) { handle(err); }
      $('#saveRoom').disabled = false;
    };
    $$('[data-up]').forEach(b => b.onclick = () => {
      $('#oneFile').value = '';
      $('#oneFile').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        b.disabled = true; b.textContent = 'กำลังส่ง...';
        try { await uploadImage(f, { room: S.room, kind: b.dataset.up }); toast('บันทึกรูปแล้ว'); openTab(); }
        catch (err) { handle(err); b.disabled = false; b.textContent = 'ลองใหม่'; }
      };
      $('#oneFile').click();
    });
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      if (!confirm('ลบรูปนี้?')) return;
      try { await api('aRemovePhoto', { room: S.room, kind: b.dataset.rm }); openTab(); } catch (err) { handle(err); }
    });
    /* แก้ชื่อ / เติมชื่อเล่น: ส่งเฉพาะคนที่แก้ ผ่านการบันทึกรายชื่อเดิม (เลขที่ซ้ำ = แก้ชื่อ รหัสและรูปอยู่เหมือนเดิม) */
    const changed = () => {
      const m = {};
      $$('.nm-in').forEach(inp => {
        const s = d.students.find(x => x.no === Number(inp.dataset.no)), v = inp.value.trim();
        const diff = v !== String(s[inp.dataset.f] || '').trim();
        inp.style.background = diff ? '#fff3cf' : '';
        if (diff) m[s.no] = true;
      });
      return d.students.filter(s => m[s.no]).map(s => ({
        room: S.room, no: s.no,
        fullName: $('.nm-in[data-no="' + s.no + '"][data-f="fullName"]').value.trim(),
        nickname: $('.nm-in[data-no="' + s.no + '"][data-f="nickname"]').value.trim()
      }));
    };
    const refreshNames = () => {
      const rows = changed(), n = rows.length;
      ['#saveNames', '#saveNames2'].forEach(id => { $(id).disabled = !n; $(id).textContent = n ? 'บันทึกชื่อที่แก้ (' + n + ' คน)' : 'บันทึกชื่อที่แก้'; });
      $('#nameStat').textContent = n ? 'แก้แล้ว ' + n + ' คน ยังไม่ได้บันทึก' : '';
      return rows;
    };
    $$('.nm-in').forEach(inp => {
      inp.addEventListener('input', refreshNames);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!$('#saveNames').disabled) saveNames(); } });
    });
    async function saveNames() {
      const rows = refreshNames();
      if (!rows.length) return;
      const empty = rows.find(r => !r.fullName);
      if (empty) return toast('เลขที่ ' + empty.no + ' ยังไม่มีชื่อ-นามสกุล', true);
      ['#saveNames', '#saveNames2'].forEach(id => { $(id).disabled = true; $(id).textContent = 'กำลังบันทึก...'; });
      try {
        const r = await api('aImport', { rows });
        if (r.bad && r.bad.length) toast('บันทึกบางคนไม่ได้ ลองตรวจชื่ออีกครั้ง', true);
        else toast('บันทึกชื่อแล้ว ' + rows.length + ' คน');
        rows.forEach(x => { const s = d.students.find(y => y.no === x.no); if (s) { s.fullName = x.fullName; s.nickname = x.nickname; } });
        await loadRooms(); openTab();
      } catch (err) { handle(err); refreshNames(); }
    }
    $('#saveNames').onclick = saveNames; $('#saveNames2').onclick = saveNames;
    $$('[data-delst]').forEach(b => b.onclick = async () => {
      const s = d.students.find(x => x.no === Number(b.dataset.delst));
      if (!confirm('ลบเลขที่ ' + s.no + ' ' + s.fullName + ' ออกจากระบบ? รูป รหัส และข้อความจะหายด้วย')) return;
      b.disabled = true;
      try { await api('aDeleteStudent', { room: S.room, no: s.no }); toast('ลบแล้ว'); await loadRooms(); openTab(); } catch (err) { handle(err); b.disabled = false; }
    });
    $('#delRoom').onclick = async () => {
      if ($('#delConfirm').value.trim() !== S.room) return toast('พิมพ์ชื่อห้องให้ตรงก่อน', true);
      if (!confirm('ลบห้อง ' + S.room + ' ทั้งหมดจริงไหม? ย้อนกลับไม่ได้')) return;
      try { const r = await api('aDeleteRoom', { room: S.room, confirm: S.room }); toast('ลบแล้ว ' + r.deleted + ' คน'); S.room = ''; await loadRooms(); openTab(); } catch (err) { handle(err); }
    };
  }

  /* ================= ดาวน์โหลดไปทำวิดีโอ ================= */
  const V = { fmt: 'png', withMsg: false, cards: null, room: '', msgScope: 'approved' };
  const vStatus = { approved: 'อนุมัติแล้ว', pending: 'รอตรวจ', hidden: 'ซ่อนแล้ว', '': '' };
  function vNClear() { if (V.notes) V.notes.forEach(c => URL.revokeObjectURL(c.url)); V.notes = null; if ($('#vNGrid')) $('#vNGrid').innerHTML = ''; if ($('#vNZip')) $('#vNZip').hidden = true; }
  function vClear() { if (V.cards) V.cards.forEach(c => URL.revokeObjectURL(c.url)); V.cards = null; }

  function tabVideo() {
    if (V.room !== S.room) { vClear(); vNClear(); V.room = S.room; }
    const d = S.data, inf = d.info || {};
    const nT = [inf.teacher1 || inf.t1, inf.teacher2 || inf.t2, inf.teacher3 || inf.t3].filter(Boolean).length;
    $('#main').innerHTML =
      '<div class="row between" style="align-items:baseline"><h2 style="font-size:32px">ห้อง ' + esc(S.room) + ' · ไฟล์ทำวิดีโอ</h2><div style="color:var(--ink-soft)">นักเรียน ' + d.students.length + ' คน' + (nT ? ' · ครูประจำชั้น ' + nT + ' คน' : '') + '</div></div>' +
      '<div class="item" style="gap:12px"><div class="hand" style="font-size:24px">1. รูปโพลารอยด์รายคน</div>' +
      '<div class="muted" style="font-size:14px;line-height:1.6">ได้รูป 1 ไฟล์ต่อ 1 คน มีรูป ชื่อเล่น และชื่อ-นามสกุล ครูประจำชั้นได้ของตัวเองด้วย คนที่ยังไม่มีรูปจะได้การ์ดเงาคนแทน</div>' +
      '<div class="row" style="gap:8px" role="radiogroup" aria-label="แบบไฟล์">' +
      '<button type="button" class="btn small ' + (V.fmt === 'png' ? '' : 'line') + '" data-vf="png" aria-pressed="' + (V.fmt === 'png') + '">PNG พื้นหลังโปร่งใส</button>' +
      '<button type="button" class="btn small ' + (V.fmt === 'jpg' ? '' : 'line') + '" data-vf="jpg" aria-pressed="' + (V.fmt === 'jpg') + '">JPG ไฟล์เล็ก</button></div>' +
      '<label class="row" style="gap:8px;font-size:15px;cursor:pointer"><input type="checkbox" id="vMsg"' + (V.withMsg ? ' checked' : '') + ' style="width:20px;height:20px"> ใส่ข้อความใต้รูปที่นักเรียนเขียนถึงตัวเองด้วย (เฉพาะที่อนุมัติแล้ว)</label>' +
      '<div class="row" style="gap:8px"><button type="button" class="btn red" id="vMake">' + ICON.eye + 'สร้างรูปทั้งห้อง</button>' +
      '<button type="button" class="btn" id="vZip" hidden>' + ICON.down + 'บันทึกทั้งห้อง (.zip)</button></div>' +
      '<div class="muted" style="font-size:14px" id="vProg" role="status"></div>' +
      '<div class="slots" id="vGrid"></div></div>' +
      '<div class="item" style="gap:12px"><div class="hand" style="font-size:24px">2. ข้อความที่นักเรียนเขียน</div>' +
      '<div class="muted" style="font-size:14px;line-height:1.6">มีทั้งข้อความใต้รูปที่เขียนถึงตัวเอง และข้อความที่เขียนถึงเพื่อน บอกว่าใครเขียน ถึงใคร</div>' +
      '<label class="lbl" for="vScope">เอาข้อความไหน</label><select id="vScope" class="field" style="font-size:16px;min-height:40px;max-width:420px">' +
      '<option value="approved"' + (V.msgScope === 'approved' ? ' selected' : '') + '>เฉพาะที่อนุมัติแล้ว</option>' +
      '<option value="all"' + (V.msgScope === 'all' ? ' selected' : '') + '>ทุกข้อความ (รวมที่รอตรวจและที่ซ่อน)</option></select>' +
      '<div class="row" style="gap:8px">' +
      '<button type="button" class="btn red" id="vNotes">' + ICON.eye + 'สร้างรูปข้อความห้องนี้</button>' +
      '<button type="button" class="btn" id="vNZip" hidden>' + ICON.down + 'บันทึกรูปข้อความทั้งหมด (.zip)</button></div>' +
      '<div class="muted" style="font-size:14px" id="vMProg" role="status"></div><div class="slots" id="vNGrid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))"></div>' +
      '<div class="row" style="gap:8px">' +
      '<button type="button" class="btn line small" id="vCsvRoom">' + ICON.down + 'ตารางข้อความห้องนี้ (.csv)</button>' +
      '<button type="button" class="btn line small" id="vCsvAll">' + ICON.down + 'ตารางข้อความทุกห้อง (.csv)</button></div>' +
      '<div class="muted" style="font-size:13px;line-height:1.6">ไฟล์ .csv เปิดด้วย Excel หรือ Google Sheets ได้ รูปข้อความได้ 1 รูปต่อ 1 ข้อความ เป็น PNG หรือ JPG ตามที่เลือกในข้อ 1</div></div>';

    $$('[data-vf]').forEach(b => b.onclick = () => { if (busy) return; V.fmt = b.dataset.vf; vClear(); vNClear(); tabVideo(); });
    $('#vMsg').onchange = e => { V.withMsg = e.target.checked; vClear(); $('#vGrid').innerHTML = ''; $('#vZip').hidden = true; $('#vProg').textContent = ''; };
    $('#vScope').onchange = e => { V.msgScope = e.target.value; vNClear(); $('#vMProg').textContent = ''; };
    $('#vMake').onclick = vMake;
    $('#vZip').onclick = vZip;
    $('#vCsvRoom').onclick = () => vMessages('csvRoom');
    $('#vCsvAll').onclick = () => vMessages('csvAll');
    $('#vNotes').onclick = () => vMessages('cards');
    $('#vNZip').onclick = vNZip;
    if (V.cards) vDrawGrid();
    if (V.notes) vDrawNotes();
  }

  function vSetBusy(on) {
    busy = on;
    ['#vMake', '#vZip', '#vCsvRoom', '#vCsvAll', '#vNotes', '#vNZip'].forEach(s => { if ($(s)) $(s).disabled = on; });
    $$('[data-vf]').forEach(b => b.disabled = on);
    if ($('#vMsg')) $('#vMsg').disabled = on;
  }

  async function vMake() {
    const P = YBPola, d = S.data, inf = d.info || {}, room = S.room, png = V.fmt === 'png';
    vClear(); $('#vGrid').innerHTML = ''; $('#vZip').hidden = true;
    vSetBusy(true);
    const prog = t => { if (V.room === room && $('#vProg')) $('#vProg').textContent = t; };
    try {
      prog('กำลังเตรียมตัวอักษร...');
      await P.fontsReady();
      const img = await P.fetchImages(d.students.map(s => s.photo || s.thumb), (i, n) => prog('กำลังโหลดรูปนักเรียน ' + i + ' / ' + n));
      prog('กำลังโหลดรูปครูประจำชั้น...');
      const timg = await P.fetchTeacherImages(inf);
      const people = [];
      [['t1', inf.teacher1], ['t2', inf.teacher2], ['t3', inf.teacher3]].forEach(([k, name], i) => {
        if (!name && !inf[k]) return;
        people.push({ key: k, label: name || 'ครูประจำชั้น', src: timg[k] || '', p: { fullName: name || 'ครูประจำชั้น', top: 'ครูประจำชั้น ' + room, foot: room, tint: P.TINTS[(i + 3) % 4], seed: 100 + i, year: C.YEAR || '' },
          file: P.roomTag(room) + '-00-teacher' + (i + 1) + '-' + P.safe(name || 'ครู') });
      });
      d.students.forEach(s => {
        const msg = s.msgStatus === 'approved' ? s.message : '';
        people.push({ key: 'n' + s.no, no: s.no, label: (s.nickname || s.fullName), src: img[s.photo] || img[s.thumb] || '',
          p: { nickname: s.nickname, fullName: s.fullName, foot: room + ' · เลขที่ ' + s.no, message: msg, tint: P.TINTS[s.no % 4], seed: s.no, year: C.YEAR || '' },
          file: P.roomTag(room) + '-' + P.pad2(s.no) + '-' + P.safe(s.nickname || s.fullName) });
      });
      const out = [];
      for (let i = 0; i < people.length; i++) {
        prog('กำลังวาดรูป ' + (i + 1) + ' / ' + people.length);
        const it = people[i];
        it.p.img = await P.loadImg(it.src);
        const c = P.polaroid(it.p, { png, withMsg: V.withMsg });
        const blob = await P.toBlob(c, png);
        c.width = c.height = 0;
        out.push({ label: it.label, no: it.no, name: it.file + (png ? '.png' : '.jpg'), blob, url: URL.createObjectURL(blob), noPhoto: !it.src });
        await new Promise(r => setTimeout(r, 0));
      }
      if (V.room !== room) { out.forEach(c => URL.revokeObjectURL(c.url)); return; }
      V.cards = out;
      const miss = out.filter(c => c.noPhoto).length;
      prog('เสร็จแล้ว ' + out.length + ' รูป' + (miss ? ' · ยังไม่มีรูป ' + miss + ' คน (ได้การ์ดเงาคน)' : '') + ' · แตะรูปเพื่อบันทึกทีละคน');
      vDrawGrid();
      $('#vZip').hidden = false;
    } catch (err) { handle(err); prog(''); }
    vSetBusy(false);
  }

  function vDrawGrid() {
    $('#vGrid').innerHTML = V.cards.map((c, i) =>
      '<div class="slot"><a class="pic" href="' + c.url + '" download="' + esc(c.name) + '" title="บันทึกรูปของ ' + esc(c.label) + '" style="aspect-ratio:auto;background:transparent;cursor:pointer">' +
      '<img src="' + c.url + '" alt="โพลารอยด์ของ ' + esc(c.label) + '" style="position:static;width:100%;height:auto;object-fit:contain"></a>' +
      '<div class="nm">' + (c.no ? c.no + '. ' : '') + esc(c.label) + '</div>' +
      '<div class="act"><a class="btn line small" style="min-height:30px;font-size:12px;padding:0 10px" href="' + c.url + '" download="' + esc(c.name) + '">บันทึก</a></div></div>').join('');
    $('#vZip').hidden = false;
  }

  async function vZip() {
    if (!V.cards) return;
    vSetBusy(true);
    try {
      $('#vProg').textContent = 'กำลังรวมไฟล์ .zip ...';
      await YBPola.loadZip();
      const zip = new JSZip(), dir = YBPola.roomTag(S.room) + '-polaroid';
      V.cards.forEach(c => zip.file(dir + '/' + c.name, c.blob, { compression: 'STORE' }));
      const blob = await zip.generateAsync({ type: 'blob' }, m => { $('#vProg').textContent = 'กำลังรวมไฟล์ .zip ' + Math.round(m.percent) + '%'; });
      YBPola.save(blob, 'yearbook-' + (C.YEAR || '') + '-' + dir + '.zip');
      $('#vProg').textContent = 'บันทึกไฟล์ .zip แล้ว ' + V.cards.length + ' รูป · ' + (blob.size / 1048576).toFixed(1) + ' MB';
    } catch (err) { handle(err); }
    vSetBusy(false);
  }

  function vDrawNotes() {
    $('#vNGrid').innerHTML = V.notes.map(c =>
      '<div class="slot"><a class="pic" href="' + c.url + '" download="' + esc(c.name) + '" title="บันทึกรูปข้อความ ' + esc(c.label) + '" style="aspect-ratio:auto;background:transparent;cursor:pointer">' +
      '<img src="' + c.url + '" alt="ข้อความ ' + esc(c.label) + '" style="position:static;width:100%;height:auto;object-fit:contain"></a>' +
      '<div class="nm">' + esc(c.label) + '</div>' +
      '<div class="act"><a class="btn line small" style="min-height:30px;font-size:12px;padding:0 10px" href="' + c.url + '" download="' + esc(c.name) + '">บันทึก</a></div></div>').join('');
    $('#vNZip').hidden = false;
  }
  async function vNZip() {
    if (!V.notes) return;
    vSetBusy(true);
    const prog = t => { $('#vMProg').textContent = t; };
    try {
      prog('กำลังรวมไฟล์ .zip ...');
      await YBPola.loadZip();
      const zip = new JSZip(), dir = YBPola.roomTag(V.notesRoom) + '-messages';
      V.notes.forEach(c => zip.file(dir + '/' + c.name, c.blob, { compression: 'STORE' }));
      const blob = await zip.generateAsync({ type: 'blob' });
      YBPola.save(blob, 'yearbook-' + (C.YEAR || '') + '-' + dir + '.zip');
      prog('บันทึกรูปข้อความแล้ว ' + V.notes.length + ' รูป · ' + (blob.size / 1048576).toFixed(1) + ' MB');
    } catch (err) { handle(err); }
    vSetBusy(false);
  }

  /* ข้อความ: ดึงทั้งหมดจากหน้าตรวจข้อความ แล้วเติมชื่อจริง ชื่อเล่น จากรายชื่อแต่ละห้อง */
  const vRoster = {};
  async function rosterOf(room) {
    if (!room) return {};
    if (!vRoster[room]) vRoster[room] = api('aRoom', { room }).then(r => { const m = {}; r.students.forEach(s => { m[s.no] = s; }); return m; }).catch(e => { delete vRoster[room]; if (e.code === 'AUTH') throw e; return {}; });
    return vRoster[room];
  }
  async function vMessages(kind) {
    const P = YBPola, room = S.room, png = V.fmt === 'png';
    const prog = t => { if ($('#vMProg')) $('#vMProg').textContent = t; };
    vSetBusy(true);
    try {
      prog('กำลังโหลดข้อความ...');
      const r = await api('aPending', { status: V.msgScope === 'all' ? 'all' : 'approved' });
      let items = (r.items || []).filter(it => it.text);
      if (kind !== 'csvAll') items = items.filter(it => it.type === 'msg' ? it.room === room : (it.toRoom === room || (kind === 'csvRoom' && it.room === room)));
      if (!items.length) { prog('ไม่มีข้อความ' + (kind === 'csvAll' ? '' : 'ของห้อง ' + room) + (V.msgScope === 'approved' ? 'ที่อนุมัติแล้ว' : '')); vSetBusy(false); return; }
      prog('กำลังเติมชื่อ...');
      const rooms = new Set();
      items.forEach(it => { rooms.add(it.room); if (it.toRoom) rooms.add(it.toRoom); });
      const R = {};
      for (const rm of rooms) R[rm] = await rosterOf(rm);
      const rows = items.map(it => {
        const self = it.type === 'msg';
        const from = (R[it.room] || {})[it.no] || {}, to = self ? from : ((R[it.toRoom] || {})[it.toNo] || {});
        return {
          self, status: it.status || '', at: it.at || '', text: it.text,
          toRoom: self ? it.room : it.toRoom, toNo: self ? it.no : it.toNo,
          toNick: to.nickname || (self ? it.nickname : it.toName) || '', toName: to.fullName || (self ? it.name : '') || '',
          fromRoom: it.room, fromNo: it.no, fromNick: from.nickname || (self ? it.nickname : it.name) || '', fromName: from.fullName || (self ? it.name : '') || ''
        };
      });
      const num = rm => { const m = String(rm).match(/(\d+)\/(\d+)/); return m ? [-Number(m[1]), Number(m[2])] : [0, 0]; };
      rows.sort((a, b) => { const x = num(a.toRoom), y = num(b.toRoom); return (x[0] - y[0]) || (x[1] - y[1]) || (a.toNo - b.toNo) || (b.self - a.self); });

      if (kind === 'cards') {
        await P.fontsReady();
        vNClear();
        const out = [], seen = {};
        for (let i = 0; i < rows.length; i++) {
          prog('กำลังวาดการ์ดข้อความ ' + (i + 1) + ' / ' + rows.length);
          const m = rows[i];
          const c = P.noteCard({ kind: m.self ? 'self' : 'note', toNick: m.toNick, toName: m.toName, toRoom: m.toRoom + ' · เลขที่ ' + m.toNo, fromNick: m.fromNick, fromName: m.fromName, fromRoom: m.fromRoom + ' · เลขที่ ' + m.fromNo, text: m.text }, { png, i });
          const key = P.pad2(m.toNo); seen[key] = (seen[key] || 0) + 1;
          const name = P.roomTag(room) + '-' + key + '-' + P.safe(m.toNick || m.toName) + '-' + (m.self ? 'self' : P.pad2(seen[key]) + '-from-' + P.safe(m.fromNick || m.fromName)) + (png ? '.png' : '.jpg');
          const blob = await P.toBlob(c, png);
          c.width = c.height = 0;
          out.push({ name, blob, url: URL.createObjectURL(blob), label: m.self ? (m.toNick || m.toName) + ' ถึงตัวเอง' : (m.fromNick || m.fromName) + ' → ' + (m.toNick || m.toName) });
          await new Promise(res => setTimeout(res, 0));
        }
        if (S.room !== room || S.tab !== 'video') { out.forEach(c => URL.revokeObjectURL(c.url)); vSetBusy(false); return; }
        V.notes = out; V.notesRoom = room;
        vDrawNotes();
        prog('เสร็จแล้ว ' + out.length + ' ข้อความ (1 รูปต่อ 1 ข้อความ) · แตะรูปเพื่อบันทึกทีละใบ หรือกดบันทึกทั้งหมดเป็น .zip');
      } else {
        const head = ['ประเภท', 'ถึงห้อง', 'ถึงเลขที่', 'ถึง (ชื่อเล่น)', 'ถึง (ชื่อ-นามสกุล)', 'จากห้อง', 'จากเลขที่', 'จาก (ชื่อเล่น)', 'จาก (ชื่อ-นามสกุล)', 'ข้อความ', 'สถานะ', 'วันที่'];
        const data = rows.map(m => [m.self ? 'เขียนถึงตัวเอง (ใต้รูป)' : 'เขียนถึงเพื่อน', m.toRoom, m.toNo, m.toNick, m.toName, m.fromRoom, m.fromNo, m.fromNick, m.fromName, m.text, vStatus[m.status] != null ? vStatus[m.status] : m.status, m.at]);
        const tag = kind === 'csvAll' ? 'all-rooms' : P.roomTag(room);
        P.save(P.csv([head].concat(data)), 'yearbook-' + (C.YEAR || '') + '-' + tag + '-messages.csv');
        prog('บันทึกตารางแล้ว ' + rows.length + ' ข้อความ');
      }
    } catch (err) { handle(err); prog(''); }
    vSetBusy(false);
  }

  /* ---------------- เริ่ม ---------------- */
  async function start() {
    $('#login').hidden = true; $('#work').hidden = false; $('#tabs').hidden = false;
    setTab();
    try { await loadRooms(); openTab(); } catch (err) { handle(err); }
  }
  if (store.get('yb_admin', true)) start(); else showLogin();
})();
