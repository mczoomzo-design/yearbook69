// รูปโพลารอยด์รายคน + การ์ดข้อความ สำหรับเอาไปตัดต่อวิดีโอ
// วาดด้วย canvas ในเบราว์เซอร์ทั้งหมด PNG มีพื้นหลังโปร่งใส (มีเงาการ์ด) JPG เป็นการ์ดเต็มภาพ
(function () {
  const { api, sleep } = YB;
  const ZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  let zipP;
  function loadZip() {
    if (window.JSZip) return Promise.resolve();
    if (!zipP) zipP = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = ZIP; s.onload = res;
      s.onerror = () => { zipP = null; rej(new Error('โหลดเครื่องมือทำไฟล์ .zip ไม่สำเร็จ ลองตรวจอินเทอร์เน็ตแล้วลองใหม่')); };
      document.head.appendChild(s);
    });
    return zipP;
  }

  const INK = '#1c3478', SOFT = '#4a5c93', PENCIL = '#6b6457', SEAL = '#a3242b', WHITE = '#fffdf8';
  const TINTS = ['#5f6f96', '#7a6a8f', '#4f7a8a', '#8a6f5c'];
  const F_TEXT = "'Itim', sans-serif", F_HAND = "'Sriracha', cursive";

  async function fontsReady() {
    try {
      await Promise.all([document.fonts.load("40px 'Itim'", 'หนังสือรุ่นกขค'), document.fonts.load("40px 'Sriracha'", 'หนังสือรุ่นกขค')]);
      await document.fonts.ready;
    } catch (e) { }
  }

  /** โหลดรูปจากระบบ (คืน {id: dataURL}) ทีละ 6 รูป ลองซ้ำเมื่อเน็ตสะดุด */
  async function fetchImages(ids, progress) {
    const out = {};
    ids = Array.from(new Set(ids.filter(Boolean)));
    for (let i = 0; i < ids.length; i += 6) {
      if (progress) progress(i, ids.length);
      let tries = 0;
      while (true) {
        try { const r = await api('photos', { ids: ids.slice(i, i + 6) }); Object.assign(out, r.data || {}); break; }
        catch (e) { if (e.code === 'AUTH' || ++tries > 3) throw e; await sleep(1500 * tries); }
      }
    }
    if (progress) progress(ids.length, ids.length);
    return out;
  }
  /** รูปครู: ลองรูปเต็มก่อน ถ้าระบบไม่ให้ ใช้รูปย่อแทน */
  async function fetchTeacherImages(info) {
    const out = {};
    for (const k of ['t1', 't2']) {
      const full = info[k], th = info[k + 'Thumb'];
      for (const id of [full, th]) {
        if (!id) continue;
        try { const r = await api('photos', { ids: [id] }); if (r.data && r.data[id]) { out[k] = r.data[id]; break; } } catch (e) { if (e.code === 'AUTH') throw e; }
      }
    }
    return out;
  }

  const imgCache = new Map();
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (!imgCache.has(src)) imgCache.set(src, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }));
    return imgCache.get(src);
  }

  /* ---------- ตัดคำภาษาไทย ---------- */
  function segments(text) {
    try {
      if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(text), s => s.segment);
    } catch (e) { }
    return Array.from(text);
  }
  function wrap(g, text, maxW) {
    const lines = [];
    String(text || '').split(/\r?\n/).forEach(par => {
      let line = '';
      segments(par).forEach(seg => {
        const t = line + seg;
        if (g.measureText(t).width <= maxW || !line) {
          if (g.measureText(t).width > maxW && !line) {
            // คำเดียวยาวเกินบรรทัด ตัดทีละตัว
            let cur = '';
            Array.from(seg).forEach(ch => { if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; });
            line = cur;
          } else line = t;
        } else { lines.push(line.replace(/\s+$/, '')); line = seg.replace(/^\s+/, ''); }
      });
      lines.push(line.replace(/\s+$/, ''));
    });
    return lines;
  }
  function clamp(g, lines, maxLines, maxW) {
    if (lines.length <= maxLines) return lines;
    const out = lines.slice(0, maxLines);
    let last = out[maxLines - 1] + '…';
    while (g.measureText(last).width > maxW && last.length > 1) last = last.slice(0, -2) + '…';
    out[maxLines - 1] = last;
    return out;
  }
  /** ตั้งขนาดตัวอักษรให้พอดีความกว้าง (ลดได้ถึง min) */
  function fitFont(g, text, family, size, min, maxW) {
    let s = size;
    g.font = s + 'px ' + family;
    while (s > min && g.measureText(text).width > maxW) { s -= 2; g.font = s + 'px ' + family; }
    return s;
  }

  function drawCover(g, im, x, y, w, h, focusY) {
    const r = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const sw = w / r, sh = h / r;
    const sx = (im.naturalWidth - sw) / 2;
    const sy = Math.max(0, Math.min(im.naturalHeight - sh, (im.naturalHeight - sh) * (focusY == null ? .35 : focusY)));
    g.drawImage(im, sx, sy, sw, sh, x, y, w, h);
  }
  function silhouette(g, x, y, w, h, tint) {
    g.fillStyle = tint; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,.35)';
    const cx = x + w / 2;
    g.beginPath(); g.arc(cx, y + h * .4, w * .2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx, y + h * 1.02, w * .4, h * .4, 0, Math.PI, 0); g.fill();
  }
  /** กระดาษสีขาวนวลมีลายละเอียดเล็กน้อย */
  function paperFill(g, x, y, w, h, base) {
    g.fillStyle = base; g.fillRect(x, y, w, h);
    const grd = g.createLinearGradient(x, y, x + w, y + h);
    grd.addColorStop(0, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(x, y, w, h);
  }
  function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /**
   * โพลารอยด์ 1 ใบ
   * p = { img: HTMLImageElement|null, nickname, fullName, top (บรรทัดเล็กบนสุดใต้รูป เช่น ครูประจำชั้น), foot (บรรทัดล่าง เช่น ม.6/1 · เลขที่ 5), message, tint }
   * o = { png: true|false, withMsg: bool }
   */
  function polaroid(p, o) {
    o = o || {};
    const CW = 1000, PAD = 50, PH = Math.round((CW - PAD * 2) * 1.25);
    const bottom = 300 + (o.withMsg ? 170 : 0);
    const CH = PAD + PH + bottom;
    const M = o.png ? 44 : 0;
    const c = canvasOf(CW + M * 2, CH + M * 2), g = c.getContext('2d');
    const x0 = M, y0 = M;
    if (o.png) {
      g.save(); g.shadowColor = 'rgba(0,0,0,.32)'; g.shadowBlur = 34; g.shadowOffsetY = 14;
      g.fillStyle = WHITE; g.fillRect(x0, y0, CW, CH); g.restore();
    }
    paperFill(g, x0, y0, CW, CH, WHITE);
    const px = x0 + PAD, py = y0 + PAD, pw = CW - PAD * 2;
    if (p.img) drawCover(g, p.img, px, py, pw, PH, .35);
    else {
      silhouette(g, px, py, pw, PH, p.tint || TINTS[0]);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '40px ' + F_TEXT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ยังไม่มีรูป', px + pw / 2, py + PH * .82);
    }
    // ขอบในรูปบาง ๆ ให้ดูเป็นรูปถ่ายจริง
    g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 2; g.strokeRect(px + 1, py + 1, pw - 2, PH - 2);

    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const cx = x0 + CW / 2, maxW = CW - PAD * 2 - 20;
    let y = py + PH + 18;
    if (p.top) { g.fillStyle = PENCIL; g.font = '30px ' + F_TEXT; y += 34; g.fillText(p.top, cx, y); y += 4; }
    const big = p.nickname || p.fullName || '';
    const bs = fitFont(g, big, F_HAND, p.top ? 80 : 96, 44, maxW);
    g.fillStyle = p.nickname ? SEAL : INK;
    y += Math.round(bs * 1.02); g.fillText(big, cx, y);
    if (p.nickname && p.fullName) {
      const fs = fitFont(g, p.fullName, F_TEXT, 50, 28, maxW);
      g.fillStyle = INK; y += Math.round(fs * 1.35); g.fillText(p.fullName, cx, y);
    }
    if (o.withMsg) {
      g.font = '36px ' + F_HAND; g.fillStyle = SOFT;
      const lines = p.message ? clamp(g, wrap(g, p.message, maxW), 3, maxW) : [];
      let my = Math.max(py + PH + 300 + 30, y + 60);
      lines.forEach(l => { g.fillText(l, cx, my); my += 50; });
    }
    if (p.foot) {
      g.fillStyle = PENCIL; g.font = '26px ' + F_TEXT; g.textAlign = 'right';
      g.fillText(p.foot, x0 + CW - PAD, y0 + CH - 22);
    }
    return c;
  }

  /**
   * การ์ดข้อความ 1 ใบ (กระดาษโน้ตสี)
   * m = { kind: 'self'|'note', toNick, toName, toRoom, fromNick, fromName, fromRoom, text }
   */
  const NOTE_BG = ['#fdf3c8', '#e3f0e9', '#f8e2df', '#e5e9f5'];
  function noteCard(m, o) {
    o = o || {};
    const W = 1080, H = 1080, M = o.png ? 44 : 0;
    const c = canvasOf(W + M * 2, H + M * 2), g = c.getContext('2d');
    const x0 = M, y0 = M, bg = NOTE_BG[(o.i || 0) % 4];
    if (o.png) { g.save(); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = bg; g.fillRect(x0, y0, W, H); g.restore(); }
    paperFill(g, x0, y0, W, H, bg);
    // เทปกาวด้านบน
    g.save(); g.translate(x0 + W / 2, y0 + 8); g.rotate(-.03); g.fillStyle = 'rgba(214,179,130,.6)'; g.fillRect(-120, -26, 240, 56); g.restore();
    const PADX = 90, maxW = W - PADX * 2;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const head = m.kind === 'self' ? (m.toNick || m.toName) + ' ฝากไว้' : 'ถึง ' + (m.toNick || m.toName);
    let y = y0 + 150;
    const hs = fitFont(g, head, F_HAND, 72, 40, maxW);
    g.fillStyle = SEAL; g.fillText(head, x0 + PADX, y);
    const sub = m.kind === 'self' ? [m.toName, m.toRoom].filter(Boolean).join(' · ') : [m.toNick ? m.toName : '', m.toRoom].filter(Boolean).join(' · ');
    if (sub) { g.fillStyle = PENCIL; g.font = '30px ' + F_TEXT; y += 52; g.fillText(sub, x0 + PADX, y); }
    y += 26;
    g.strokeStyle = 'rgba(28,52,120,.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + PADX, y); g.lineTo(x0 + W - PADX, y); g.stroke();
    // เนื้อความ: ลดขนาดตัวอักษรจนพอดีพื้นที่
    const top = y + 30, bottomY = y0 + H - (m.kind === 'self' ? 90 : 190);
    let fs = 60, lines, lh;
    for (; fs >= 30; fs -= 4) {
      g.font = fs + 'px ' + F_HAND; lh = Math.round(fs * 1.55);
      lines = wrap(g, m.text, maxW);
      if (lines.length * lh <= bottomY - top) break;
    }
    lines = clamp(g, lines, Math.max(1, Math.floor((bottomY - top) / lh)), maxW);
    const blockH = lines.length * lh;
    let ty = top + Math.max(0, (bottomY - top - blockH) / 2) + fs;
    g.fillStyle = INK;
    lines.forEach(l => { g.fillText(l, x0 + PADX, ty); ty += lh; });
    if (m.kind !== 'self') {
      g.textAlign = 'right';
      const from = 'จาก ' + (m.fromNick || m.fromName || '');
      fitFont(g, from, F_HAND, 54, 34, maxW);
      g.fillStyle = SEAL; g.fillText(from, x0 + W - PADX, y0 + H - 120);
      const fsub = [m.fromNick ? m.fromName : '', m.fromRoom].filter(Boolean).join(' · ');
      if (fsub) { g.fillStyle = PENCIL; g.font = '28px ' + F_TEXT; g.fillText(fsub, x0 + W - PADX, y0 + H - 70); }
    }
    return c;
  }

  const toBlob = (c, png) => new Promise(res => c.toBlob(res, png ? 'image/png' : 'image/jpeg', .92));
  /** ชื่อไฟล์ภายใน zip (ภาษาไทยได้) ตัดอักขระที่ใช้ในชื่อไฟล์ไม่ได้ */
  const safe = s => String(s || '').replace(/[\\/:*?"<>|#&']/g, '-').replace(/\s+/g, ' ').trim();
  /** ม.6/1 → M6-1 */
  const roomTag = r => String(r || '').replace(/^ม\.?/, 'M').replace(/[^A-Za-z0-9]+/g, '-');
  const pad2 = n => String(n).padStart(2, '0');

  /** บันทึก blob ลงเครื่อง */
  function save(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /** CSV ที่ Excel เปิดภาษาไทยได้ (มี BOM) */
  function csv(rows) {
    const cell = v => { const s = String(v == null ? '' : v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  }

  window.YBPola = { loadZip, fontsReady, fetchImages, fetchTeacherImages, loadImg, polaroid, noteCard, toBlob, safe, roomTag, pad2, save, csv, TINTS, _wrap: wrap };
})();
