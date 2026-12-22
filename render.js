// สร้างไฟล์หนังสือรุ่น: PDF (A4) และรูปภาพ JPG ทั้งหมดทำในเบราว์เซอร์
// ใช้ html2canvas วาดแต่ละหน้า แล้วรวมเป็น PDF ด้วย jsPDF หรือรวมรูปเป็น .zip ด้วย JSZip
(function () {
  const { api, esc, C } = YB;
  const LIBS = {
    h2c: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    pdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    zip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    qr: 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'
  };
  const loaded = {};
  function loadScript(key) {
    if (!loaded[key]) loaded[key] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIBS[key]; s.onload = res;
      s.onerror = () => { delete loaded[key]; rej(new Error('โหลดเครื่องมือสร้างไฟล์ไม่สำเร็จ ลองตรวจอินเทอร์เน็ตแล้วลองใหม่')); };
      document.head.appendChild(s);
    });
    return loaded[key];
  }

  const A4 = { w: 794, h: 1123 }, POST = { w: 1080, h: 1350 };
  const PAPER = '#f6efdf', INK = '#1c3478', SOFT = '#4a5c93', PENCIL = '#6b6457', SEAL = '#a3242b', KRAFT = '#9c7745', WHITE = '#fffdf8';
  const TINTS = ['#5f6f96', '#7a6a8f', '#4f7a8a', '#8a6f5c'];
  const HAND = "font-family:'Sriracha',cursive;font-weight:400";
  const PER_PAGE = 10;

  const sealCircle = (size, text, fs) =>
    '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#d0434b,' + SEAL + ' 45%,#741a20);display:flex;align-items:center;justify-content:center;box-shadow:0 6px 14px rgba(0,0,0,.35)">' +
    '<div style="width:' + (size - 24) + 'px;height:' + (size - 24) + 'px;border-radius:50%;border:2px dashed rgba(255,220,210,.55);display:flex;align-items:center;justify-content:center;color:#f8d9c9;' + HAND + ';font-size:' + fs + 'px">' + esc(text) + '</div></div>';
  const photoBox = (src, style, no, i, noSize) =>
    '<div style="position:relative;background:' + TINTS[(i || 0) % 4] + (src ? ' url(' + src + ') center/cover no-repeat' : '') + ';' + style + '">' +
    (src ? '' : '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.85);font-size:' + Math.max(12, (noSize || 26) * .55) + 'px">ไม่มีรูป</div>') +
    (no ? '<div style="position:absolute;top:6px;left:6px;width:' + (noSize || 26) + 'px;height:' + (noSize || 26) + 'px;border-radius:50%;background:' + SEAL + ';color:#fff;font-size:' + Math.round((noSize || 26) / 2) + 'px;display:flex;align-items:center;justify-content:center">' + no + '</div>' : '') + '</div>';
  const header = (left, right) =>
    '<div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid rgba(28,52,120,.2);padding-bottom:8px;font-size:15px;color:' + PENCIL + '"><span>' + left + '</span><span>' + right + '</span></div>';
  const page = (w, h, style, inner) => '<div class="yb-page" style="position:relative;width:' + w + 'px;height:' + h + 'px;overflow:hidden;box-sizing:border-box;font-family:\'Itim\',sans-serif;color:' + INK + ';' + style + '">' + inner + '</div>';
  const ribbon = (right, w, h) =>
    '<div style="position:absolute;top:0;right:' + right + 'px;width:' + w + 'px;height:' + h + 'px;background:' + SEAL + '"><div style="position:absolute;left:0;bottom:-1px;width:0;height:0;border-left:' + (w / 2) + 'px solid transparent;border-right:' + (w / 2) + 'px solid transparent;border-bottom:' + Math.round(w * .65) + 'px solid ' + KRAFT + '"></div></div>';

  /* ---------------- หน้า PDF ---------------- */
  function pCover(d) {
    return page(A4.w, A4.h, 'background:linear-gradient(155deg,rgba(255,255,255,.14),rgba(255,255,255,0) 45%),' + KRAFT + ';color:#fdf3dc;padding:64px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center',
      '<div style="position:absolute;left:0;top:0;bottom:0;width:34px;background:rgba(0,0,0,.18)"></div>' + ribbon(120, 46, 210) +
      '<div style="font-size:22px">' + esc(d.school) + '</div>' +
      '<div style="border:3px solid rgba(253,243,220,.6);border-radius:10px;padding:56px 56px 48px;background:rgba(0,0,0,.08);display:flex;flex-direction:column;align-items:center;gap:10px">' +
      '<div style="font-size:24px">ปีการศึกษา ' + esc(d.year) + '</div><div style="' + HAND + ';font-size:92px;line-height:1.25">หนังสือรุ่น</div>' +
      '<div style="width:220px;border-top:2px dashed rgba(253,243,220,.55);margin:6px 0"></div>' +
      '<div style="' + HAND + ';font-size:52px;line-height:1.3">' + esc(d.title) + '</div><div style="font-size:22px">' + esc(d.subtitle) + '</div></div>' +
      '<div style="display:flex;flex-direction:column;align-items:center;gap:18px">' + sealCircle(130, d.sealText, 30) + '<div style="font-size:18px">ด้วยรักและคิดถึง</div></div>');
  }

  function pClass(d, pageNo) {
    const inf = d.info;
    let body;
    if (d.img[inf.groupThumb]) {
      body = '<div style="position:relative;background:' + WHITE + ';padding:14px 14px 12px;box-shadow:0 6px 16px rgba(0,0,0,.18);transform:rotate(-.6deg)">' +
        photoBox(d.img[inf.groupThumb], 'width:100%;height:425px') +
        '<div style="' + HAND + ';font-size:20px;text-align:center;margin-top:8px">พวกเราทั้ง ' + d.students.length + ' คน</div></div>';
    } else {
      const half = Math.ceil(d.students.length / 2);
      const col = list => '<div style="flex:1;display:flex;flex-direction:column;gap:2px">' + list.map(s => '<div style="font-size:15px;line-height:1.55;border-bottom:1px solid rgba(28,52,120,.12)"><span style="display:inline-block;width:34px;color:' + SEAL + '">' + s.no + '</span>' + esc(s.fullName) + '</div>').join('') + '</div>';
      body = '<div style="background:' + WHITE + ';padding:18px 22px;box-shadow:0 6px 16px rgba(0,0,0,.12)"><div style="' + HAND + ';font-size:22px;margin-bottom:8px">รายชื่อนักเรียน ' + d.students.length + ' คน</div>' +
        '<div style="display:flex;gap:26px">' + col(d.students.slice(0, half)) + col(d.students.slice(half)) + '</div></div>';
    }
    const teachers = [[inf.teacher1, inf.t1Thumb], [inf.teacher2, inf.t2Thumb], [inf.teacher3, inf.t3Thumb]].filter(t => t[0]);
    let tBlock = '';
    if (teachers.length || inf.teacherMsg) {
      tBlock = '<div style="display:flex;gap:22px;align-items:flex-start;margin-top:6px">' +
        (teachers.length ? '<div style="flex:none;display:flex;gap:14px;' + (teachers.some(t => d.img[t[1]]) ? '' : 'flex-direction:column;width:200px') + '">' + teachers.map((t, i) => d.img[t[1]]
          ? '<div style="background:' + WHITE + ';padding:8px 8px 10px;box-shadow:0 4px 10px rgba(0,0,0,.18);transform:rotate(' + [-2, 2, -1][i] + 'deg);width:122px">' +
            photoBox(d.img[t[1]], 'width:106px;height:132px') +
            '<div style="font-size:11px;color:' + PENCIL + ';text-align:center;margin-top:6px">ครูประจำชั้น</div><div style="font-size:13px;line-height:1.35;text-align:center">' + esc(t[0]) + '</div></div>'
          : '<div style="background:' + WHITE + ';padding:10px 14px;box-shadow:0 4px 10px rgba(0,0,0,.12);' + (teachers.some(x => d.img[x[1]]) ? 'width:122px;box-sizing:border-box;' : '') + '"><div style="font-size:12px;color:' + PENCIL + '">ครูประจำชั้น</div><div style="font-size:15px;line-height:1.4">' + esc(t[0]) + '</div></div>').join('') + '</div>' : '') +
        (inf.teacherMsg ? '<div style="flex:1;padding:4px 0 0 30px;border-left:1.5px solid rgba(190,50,60,.35)"><div style="' + HAND + ';font-size:24px;line-height:34px">ฝากถึงลูกศิษย์ ' + esc(d.room) + '</div>' +
          '<div style="font-size:17px;line-height:30px;color:' + SOFT + ';white-space:pre-wrap">' + esc(inf.teacherMsg) + '</div></div>' : '') + '</div>';
    }
    return page(A4.w, A4.h, 'background:' + PAPER + ';padding:56px 64px 52px;display:flex;flex-direction:column;gap:18px',
      header('หนังสือรุ่น ' + esc(d.year) + ' · ' + esc(d.school), 'ห้อง ' + esc(d.room)) +
      '<div style="' + HAND + ';font-size:52px;line-height:1.25;margin-top:4px">ห้อง ' + esc(d.room) + ' ของเรา</div>' + body + tBlock +
      '<div style="margin-top:auto;text-align:center;font-size:15px;color:' + PENCIL + '">— ' + pageNo + ' —</div>');
  }

  function pStudents(d, list, pageNo, first, last, nPages, idx) {
    const cards = list.map((s, i) =>
      '<div style="background:' + WHITE + ';padding:10px;box-shadow:0 3px 8px rgba(0,0,0,.15);transform:rotate(' + (i % 2 ? .5 : -.5) + 'deg);display:flex;gap:12px;height:172px;box-sizing:border-box">' +
      photoBox(d.img[s.thumb || s.photo] || '', 'flex:none;width:122px;height:152px', s.no, s.no) +
      '<div style="flex:1;display:flex;flex-direction:column;gap:2px;overflow:hidden">' +
      '<div style="font-size:15px;line-height:1.35">' + esc(s.fullName) + '</div>' +
      (s.nickname ? '<div style="' + HAND + ';font-size:20px;line-height:1.3;color:' + SEAL + '">(' + esc(s.nickname) + ')</div>' : '') +
      '<div style="font-size:13px;line-height:1.5;color:' + (s.message ? SOFT : PENCIL) + ';white-space:pre-wrap;overflow:hidden">' + (s.message ? esc(s.message) : '—') + '</div></div></div>').join('');
    return page(A4.w, A4.h, 'background:' + PAPER + ';padding:48px 56px 40px;display:flex;flex-direction:column;gap:20px',
      '<div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid rgba(28,52,120,.2);padding-bottom:8px"><span style="font-size:15px;color:' + PENCIL + '">หนังสือรุ่น ' + esc(d.year) + ' · ห้อง ' + esc(d.room) + '</span>' +
      '<span style="' + HAND + ';font-size:22px">เลขที่ ' + first + ' – ' + last + '</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px">' + cards + '</div>' +
      '<div style="margin-top:auto;display:flex;justify-content:space-between;font-size:14px;color:' + PENCIL + '"><span>หน้านักเรียน ' + idx + ' จาก ' + nPages + '</span><span>— ' + pageNo + ' —</span></div>');
  }

  function pSign(d, pageNo) {
    const BG = ['#fdf3c8', '#e3f0e9', '#f8e2df', '#e5e9f5'];
    const lines = '<div style="flex:1;display:flex;flex-direction:column;justify-content:space-evenly">' + [0, 1, 2].map(() => '<div style="border-bottom:1px solid rgba(28,52,120,.18)"></div>').join('') + '</div>';
    const boxes = [0, 1, 2, 3, 4, 5, 6, 7].map(i =>
      '<div style="height:176px;box-sizing:border-box;border:1.5px dashed #8a8f98;border-radius:6px;padding:12px 14px;background:' + BG[i % 4] + ';transform:rotate(' + ((i % 3) - 1) * .6 + 'deg);display:flex;flex-direction:column">' +
      '<div style="font-size:14px;color:' + PENCIL + '">ถึง ......................................</div>' + lines +
      '<div style="font-size:14px;color:' + PENCIL + ';text-align:right">จาก ...................................</div></div>').join('');
    return page(A4.w, A4.h, 'background:' + PAPER + ';padding:56px 64px 48px;display:flex;flex-direction:column;gap:18px',
      header('หนังสือรุ่น ' + esc(d.year) + ' · ' + esc(d.school), 'ห้อง ' + esc(d.room)) +
      '<div style="' + HAND + ';font-size:50px;line-height:1.25;margin-top:4px">ลายเซ็นเพื่อน ๆ</div>' +
      '<div style="font-size:17px;line-height:1.6;color:' + SOFT + '">พิมพ์หน้านี้แล้วส่งให้เพื่อนเขียนถึงกันด้วยลายมือ เก็บไว้อ่านตอนคิดถึงกัน</div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:4px">' + boxes + '</div>' +
      '<div style="margin-top:auto;text-align:center;font-size:15px;color:' + PENCIL + '">— ' + pageNo + ' —</div>');
  }

  function pBack(d) {
    const qr = d.qr ? '<div style="display:flex;align-items:center;gap:22px;background:rgba(0,0,0,.1);border-radius:12px;padding:18px 24px">' +
      '<div style="width:116px;height:116px;background:#fff url(' + d.qr + ') center/104px 104px no-repeat;border-radius:4px"></div>' +
      '<div style="text-align:left;font-size:17px;line-height:1.7">สแกนเพื่อดูรูปทุกห้อง<br>และข้อความล่าสุดบนเว็บ</div></div>' : '';
    return page(A4.w, A4.h, 'background:linear-gradient(205deg,rgba(255,255,255,.12),rgba(255,255,255,0) 45%),' + KRAFT + ';color:#fdf3dc;padding:72px 64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center',
      '<div style="position:absolute;right:0;top:0;bottom:0;width:34px;background:rgba(0,0,0,.18)"></div>' +
      '<div style="' + HAND + ';font-size:54px;line-height:1.3">ขอบคุณสำหรับ<br>ทุกความทรงจำ</div>' +
      '<div style="font-size:22px">รุ่นปีการศึกษา ' + esc(d.year) + ' · ' + esc(d.title) + '</div>' +
      '<div style="width:300px;border-top:2px dashed rgba(253,243,220,.5)"></div>' + qr +
      '<div style="position:absolute;left:64px;right:98px;bottom:56px;display:flex;justify-content:space-between;font-size:15px">' +
      '<span>' + esc(d.school) + '</span><span>สร้างไฟล์เมื่อ ' + esc(YB.thaiDate(new Date())) + '</span></div>');
  }

  /* ---------------- รายคน ---------------- */
  function personCard(d, s, big) {
    const w = big ? 760 : 560, ph = big ? 708 : 528;
    const src = d.img[s.photo] || d.img[s.thumb] || '';
    return '<div style="position:relative;width:' + w + 'px;background:' + WHITE + ';padding:' + (big ? '26px 26px 34px' : '18px 16px 24px') + ';box-sizing:border-box;box-shadow:0 ' + (big ? 30 : 14) + 'px ' + (big ? 50 : 26) + 'px rgba(0,0,0,' + (big ? .45 : .25) + ');transform:rotate(-2deg);display:flex;flex-direction:column;gap:' + (big ? 14 : 10) + 'px">' +
      photoBox(src, 'width:' + ph + 'px;height:' + (big ? ph : Math.round(ph * 1.15)) + 'px') +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px"><div style="font-size:' + (big ? 38 : 26) + 'px;line-height:1.3">' + esc(s.fullName) + '</div>' +
      (s.nickname ? '<div style="' + HAND + ';font-size:' + (big ? 44 : 32) + 'px;line-height:1.2;color:' + SEAL + ';white-space:nowrap">(' + esc(s.nickname) + ')</div>' : '') + '</div>' +
      (s.message ? '<div style="' + HAND + ';font-size:' + (big ? 32 : 24) + 'px;line-height:1.5;color:' + SOFT + ';white-space:pre-wrap">' + esc(s.message) + '</div>' : '') +
      '<div style="position:absolute;top:' + (big ? 46 : 32) + 'px;right:' + (big ? 46 : 30) + 'px">' + sealCircle(big ? 104 : 76, String(s.no), big ? 38 : 26) + '</div></div>';
  }
  function personImg(d, s) {
    return page(POST.w, POST.h, 'background:linear-gradient(160deg,#2a3c60,#1f2d4a);padding:70px 90px 64px;display:flex;flex-direction:column;align-items:center;gap:34px',
      '<div style="color:rgba(255,255,255,.85);font-size:30px">หนังสือรุ่น ' + esc(d.year) + ' · ห้อง ' + esc(d.room) + '</div>' + personCard(d, s, true) +
      '<div style="margin-top:auto;color:rgba(255,255,255,.7);font-size:26px">' + esc(d.school) + '</div>');
  }
  function personPdf(d, s) {
    return page(A4.w, A4.h, 'background:' + PAPER + ';padding:56px 64px 48px;display:flex;flex-direction:column;align-items:center;gap:26px',
      '<div style="align-self:stretch">' + header('หนังสือรุ่น ' + esc(d.year) + ' · ' + esc(d.school), 'ห้อง ' + esc(d.room) + ' · เลขที่ ' + s.no) + '</div>' +
      '<div style="flex:1;display:flex;align-items:center">' + personCard(d, s, false) + '</div>');
  }

  /* ---------------- กลุ่มเพื่อน ---------------- */
  function groupPage(d, list, w, h, dark) {
    const n = list.length;
    const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const padX = dark ? 100 : 64, gapX = cols >= 4 ? 22 : 34, gapY = cols >= 4 ? 22 : 30;
    const fsName = [0, 26, 26, 19, 16][cols], fsNick = [0, 32, 30, 23, 19][cols];
    const titleH = dark ? 80 : 70;
    const availW = w - padX * 2, availH = h - (dark ? 116 : 104) - titleH - 30 - 40 - 30;
    const textH = fsName * 1.35 * 2 + fsNick * 1.25 + 46;
    const photo = Math.floor(Math.min((availW - (cols - 1) * gapX) / cols - 32, (availH - (rows - 1) * gapY) / rows - textH));
    const title = 'แก๊งเรา ' + d.room;
    const cards = list.map((s, i) =>
      '<div style="width:' + (photo + 32) + 'px;box-sizing:border-box;background:' + WHITE + ';padding:16px 16px 18px;box-shadow:0 ' + (dark ? 18 : 8) + 'px ' + (dark ? 30 : 16) + 'px rgba(0,0,0,' + (dark ? .4 : .2) + ');transform:rotate(' + [-2, 1.6, 1.2, -1.8, .8, -1][i % 6] + 'deg);display:flex;flex-direction:column;gap:8px">' +
      photoBox(d.img[s.thumb || s.photo] || '', 'width:' + photo + 'px;height:' + photo + 'px', s.no, s.no, Math.max(28, Math.round(photo / 7))) +
      '<div style="font-size:' + fsName + 'px;line-height:1.35">' + esc(s.fullName) + '</div>' +
      (s.nickname ? '<div style="' + HAND + ';font-size:' + fsNick + 'px;line-height:1.2;color:' + SEAL + '">(' + esc(s.nickname) + ')</div>' : '') + '</div>').join('');
    return page(w, h, (dark ? 'background:linear-gradient(160deg,#2a3c60,#1f2d4a);' : 'background:' + PAPER + ';') + 'padding:' + (dark ? '56px ' + padX + 'px 60px' : '52px ' + padX + 'px 44px') + ';display:flex;flex-direction:column;align-items:center;gap:30px',
      '<div style="' + HAND + ';font-size:' + (dark ? 64 : 54) + 'px;line-height:1.25;color:' + (dark ? '#fff' : INK) + '">' + esc(title) + '</div>' +
      '<div style="width:100%;display:flex;flex-wrap:wrap;justify-content:center;align-content:flex-start;gap:' + gapY + 'px ' + gapX + 'px">' + cards + '</div>' +
      '<div style="margin-top:auto;color:' + (dark ? 'rgba(255,255,255,.72)' : PENCIL) + ';font-size:' + (dark ? 26 : 16) + 'px">หนังสือรุ่น ' + esc(d.year) + ' · ' + esc(d.school) + '</div>');
  }

  /* ---------------- สร้างไฟล์ ---------------- */
  async function fetchImages(ids, progress) {
    const out = {};
    ids = Array.from(new Set(ids.filter(Boolean)));
    for (let i = 0; i < ids.length; i += 6) {
      progress('กำลังโหลดรูป ' + Math.min(i + 6, ids.length) + ' / ' + ids.length, .05 + .45 * (i / Math.max(1, ids.length)));
      let tries = 0;
      while (true) {
        try { const r = await api('photos', { ids: ids.slice(i, i + 6) }); Object.assign(out, r.data); break; }
        catch (e) { if (++tries > 3) throw e; await YB.sleep(1500 * tries); }
      }
    }
    return out;
  }

  async function fontsReady() {
    try {
      await Promise.all([document.fonts.load("20px 'Itim'", 'หนังสือรุ่น'), document.fonts.load("20px 'Sriracha'", 'หนังสือรุ่น')]);
      await document.fonts.ready;
    } catch (e) { }
  }

  async function renderPages(htmls, scale, progress, from, to) {
    const stage = document.createElement('div');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;z-index:-1';
    document.body.appendChild(stage);
    const out = [];
    try {
      for (let i = 0; i < htmls.length; i++) {
        progress('กำลังจัดหน้า ' + (i + 1) + ' / ' + htmls.length, from + (to - from) * (i / htmls.length));
        stage.innerHTML = htmls[i];
        const el = stage.firstElementChild;
        await new Promise(r => requestAnimationFrame(() => r()));
        const c = await html2canvas(el, { scale: scale, backgroundColor: null, useCORS: true, logging: false, width: el.offsetWidth, height: el.offsetHeight, windowWidth: el.offsetWidth });
        out.push(c);
      }
    } finally { stage.remove(); }
    return out;
  }

  const toBlob = (canvas, q) => new Promise(res => canvas.toBlob(res, 'image/jpeg', q || .9));
  const safe = s => String(s).replace(/[\\/:*?"<>|#&']/g, '-').replace(/\s+/g, ' ').trim();

  /**
   * spec = { scope: 'room'|'person'|'group', fmt: 'pdf'|'img', room, nos: [..] }
   * คืนค่า { blob, name, type }
   */
  async function build(spec, progress) {
    progress = progress || function () { };
    progress('กำลังเตรียมเครื่องมือ', .02);
    const needs = [loadScript('h2c')];
    if (spec.fmt === 'pdf') needs.push(loadScript('pdf'));
    if (spec.scope === 'room' && spec.fmt === 'img') needs.push(loadScript('zip'));
    if (spec.scope === 'room') needs.push(loadScript('qr').catch(() => null));
    await Promise.all(needs);

    progress('กำลังโหลดรายชื่อ', .04);
    const r = await api('room', { room: spec.room });
    const d = { room: r.room, info: r.info, school: C.SCHOOL || '', year: C.YEAR || '', title: 'ห้อง ' + r.room, subtitle: 'นักเรียน ' + r.students.length + ' คน', sealText: r.room.replace(/^ม\./, '') };
    let list = r.students;
    if (spec.scope !== 'room') {
      const want = (spec.nos || []).map(Number);
      list = r.students.filter(s => want.includes(s.no));
      if (!list.length) throw new Error('ยังไม่ได้เลือกคน');
    }
    d.students = list;

    const ids = [];
    list.forEach(s => ids.push(spec.scope === 'person' ? (s.photo || s.thumb) : (s.thumb || s.photo)));
    if (spec.scope === 'room') ids.push(r.info.groupThumb, r.info.t1Thumb, r.info.t2Thumb, r.info.t3Thumb);
    d.img = await fetchImages(ids, progress);
    if (spec.scope === 'room' && window.qrcode) {
      try {
        const q = qrcode(0, 'M');
        q.addData(new URL('public.html#' + encodeURIComponent(r.room), location.href).href);
        q.make(); d.qr = q.createDataURL(4, 0);
      } catch (e) { d.qr = ''; }
    }
    await fontsReady();

    const pdf = spec.fmt === 'pdf';
    let htmls;
    if (spec.scope === 'room') {
      htmls = [pCover(d), pClass(d, 2)];
      const chunks = [];
      for (let i = 0; i < list.length; i += PER_PAGE) chunks.push(list.slice(i, i + PER_PAGE));
      chunks.forEach((c, i) => htmls.push(pStudents(d, c, 3 + i, c[0].no, c[c.length - 1].no, chunks.length, i + 1)));
      htmls.push(pSign(d, 3 + chunks.length), pBack(d));
    } else if (spec.scope === 'person') htmls = [pdf ? personPdf(d, list[0]) : personImg(d, list[0])];
    else htmls = [pdf ? groupPage(d, list, A4.w, A4.h, false) : groupPage(d, list, POST.w, POST.h, true)];

    const scale = pdf || spec.scope === 'room' ? 2 : 1;
    const canvases = await renderPages(htmls, scale, progress, .5, .92);
    progress('กำลังรวมไฟล์', .95);
    // ชื่อไฟล์ใช้ตัวอักษรอังกฤษ บางเครื่องไม่รับชื่อไฟล์ภาษาไทยแล้วตั้งชื่อเป็น download เฉย ๆ
    const roomTag = d.room.replace(/^ม\.?/, 'M').replace(/[^A-Za-z0-9]+/g, '-');
    const who = spec.scope === 'room' ? '' : spec.scope === 'person' ? '-no' + list[0].no : '-group-' + (list.length <= 4 ? list.map(s => s.no).join('-') : list.length + 'people');
    const base = safe('yearbook-' + d.year + '-' + roomTag + who);
    if (pdf) {
      const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
      for (let i = 0; i < canvases.length; i++) {
        if (i) doc.addPage('a4', 'portrait');
        doc.addImage(canvases[i].toDataURL('image/jpeg', .9), 'JPEG', 0, 0, 595.28, 841.89, undefined, 'FAST');
      }
      return { blob: doc.output('blob'), name: base + '.pdf', type: 'application/pdf', pages: canvases.length };
    }
    if (canvases.length === 1) return { blob: await toBlob(canvases[0], .92), name: base + '.jpg', type: 'image/jpeg', pages: 1 };
    const zip = new JSZip();
    for (let i = 0; i < canvases.length; i++) zip.file(base + '-page-' + String(i + 1).padStart(2, '0') + '.jpg', await toBlob(canvases[i], .9));
    return { blob: await zip.generateAsync({ type: 'blob' }), name: base + '.zip', type: 'application/zip', pages: canvases.length };
  }

  /** จำนวนหน้าของ PDF ทั้งห้อง: ปก + หน้าห้อง + หน้านักเรียน + ลายเซ็น + ปกหลัง */
  const roomPages = n => 4 + Math.max(1, Math.ceil(n / PER_PAGE));

  window.YBRender = { build, roomPages, PER_PAGE, _pages: { pCover, pClass, pStudents, pSign, pBack, personImg, personPdf, groupPage } };
})();
