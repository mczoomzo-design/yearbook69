/* หน้าห้องแบบสมุด: ปกน้ำตาลปิดอยู่ แตะแล้วเปิด พลิกดูรูปโพลารอยด์ทีละหน้า (หน้าละ 4 คน) */
(function () {
  const { esc, polaroid, calm } = YB;
  const PER = 4;
  const EASE = 'cubic-bezier(.5,0,.25,1)';

  function card(s) {
    let h = polaroid(s);
    if (!s.nickname) h = h.replace('<span class="q', '<span class="nick rb-nonick" aria-hidden="true"></span><span class="q');
    return h;
  }

  YB.roomBook = function (stage) {
    let room = '', year = '', students = [], pages = [], pageOf = {}, pos = 0, mode = '', state = 'closed', busy = false;
    let q = '', hits = [], hitAt = 0, el = {};

    /* ---------- สร้างหน้า ---------- */
    function build(teacherHtml) {
      pages = []; pageOf = {};
      if (teacherHtml) pages.push({ kind: 'teacher', html: '<div class="rb-tsec">' + teacherHtml + '</div>' });
      for (let i = 0; i < students.length; i += PER) {
        const part = students.slice(i, i + PER);
        part.forEach(s => { pageOf[s.no] = pages.length; });
        pages.push({ kind: 'kids', html: '<div class="rb-grid">' + part.map(card).join('') + '</div>' });
      }
      if (!pages.length) pages.push({ kind: 'empty', html: '<div class="rb-empty hand">ยังไม่มีรายชื่อนักเรียนในห้องนี้</div>' });
    }
    function pageHtml(i, side) {
      if (i === 'inside') return '<div class="rb-page rb-end side-' + side + '"><div class="hand" style="font-size:24px">ด้วยรักและคิดถึง</div><div class="hand rb-end-room">ห้อง ' + esc(room) + '</div><div class="muted">ปีการศึกษา ' + esc(year) + '</div></div>';
      if (i === 'end' || i == null || !pages[i]) return '<div class="rb-page rb-end side-' + side + '"><div class="hand" style="font-size:24px">แล้วพบกันใหม่นะ</div><div class="muted">ห้อง ' + esc(room) + '</div></div>';
      const p = pages[i];
      return '<div class="rb-page rb-paper side-' + side + (p.kind === 'teacher' ? ' rb-tpage' : '') + '">' + p.html + '<div class="rb-num">' + (i + 1) + '</div></div>';
    }

    /* มุมมอง: สมุดคู่ (คอม) หรือทีละหน้า (มือถือ) */
    const views = () => mode === 'spread' ? Math.floor(pages.length / 2) + 1 : pages.length;
    const viewOf = i => mode === 'spread' ? Math.floor((i + 1) / 2) : i;
    function sides(v) {
      if (mode !== 'spread') return { r: v };
      return { l: v === 0 ? 'inside' : 2 * v - 1, r: pages[2 * v] ? 2 * v : 'end' };
    }
    const firstOf = v => mode === 'spread' ? Math.max(0, 2 * v - 1) : v;

    function paint(slot, i, side) {
      slot.innerHTML = pageHtml(i, side);
      mark(slot);
    }
    function mark(root) {
      root.querySelectorAll('.pol').forEach(p => {
        const n = p.dataset.name || '';
        p.classList.toggle('hit', !!q && n.includes(q));
      });
    }
    function show(v) {
      const s = sides(v);
      if (mode === 'spread') paint(el.l, s.l, 'l');
      paint(el.r, s.r, 'r');
      pos = firstOf(v);
      nav();
    }
    function nav() {
      const v = viewOf(pos), n = views(), s = sides(v), tot = pages.length;
      el.prev.disabled = v <= 0; el.next.disabled = v >= n - 1;
      let t;
      if (mode === 'spread') {
        const a = typeof s.l === 'number' ? s.l + 1 : null, b = typeof s.r === 'number' ? s.r + 1 : null;
        t = a && b ? 'หน้า ' + a + '–' + b : 'หน้า ' + (a || b);
      } else t = 'หน้า ' + (pos + 1);
      el.at.textContent = t + ' จาก ' + tot;
    }

    /* ---------- ความสูงหน้า: วัดหน้าที่สูงที่สุดให้ทุกหน้าเท่ากัน ---------- */
    function measure() {
      if (!el.book) return;
      const w = el.r.getBoundingClientRect().width;
      if (!w) return;
      const m = document.createElement('div');
      m.className = 'rb-measure'; m.style.width = w + 'px';
      m.innerHTML = pages.map((p, i) => p.kind === 'teacher' ? '' : pageHtml(i, 'r')).join('');
      el.book.appendChild(m);
      let h = 0;
      m.querySelectorAll('.rb-page').forEach(p => { h = Math.max(h, p.offsetHeight); });
      m.remove();
      el.book.style.setProperty('--ph', Math.max(h, mode === 'spread' ? 520 : 420) + 'px');
    }
    function setMode() {
      const want = stage.getBoundingClientRect().width >= 760 ? 'spread' : 'single';
      if (want === mode) { measure(); return; }
      mode = want;
      if (el.rb) el.rb.dataset.mode = mode;
      measure();
      if (el.rb) show(viewOf(pos));
    }

    /* ---------- เปิด / ปิดสมุด ---------- */
    function anim(node, frames, ms) {
      if (calm() || !node.animate) return Promise.resolve();
      const a = node.animate(frames, { duration: ms, easing: EASE });
      return a.finished.catch(() => {});
    }
    async function open(how) {
      if (state === 'open' || busy) return;
      busy = true;
      show(viewOf(pos));
      el.rb.classList.add('opening');
      el.cover.classList.add('anim');
      state = 'open'; el.rb.dataset.state = 'open';
      el.cover.setAttribute('aria-expanded', 'true');
      if (mode === 'spread') {
        await Promise.all([
          anim(el.book, [{ transform: 'translateX(-25%)' }, { transform: 'translateX(0)' }], 950),
          anim(el.cover, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], 950)
        ]);
      } else {
        await anim(el.cover, [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(-150deg)', opacity: 1, offset: .8 }, { transform: 'rotateY(-180deg)', opacity: 0 }], 900);
      }
      el.rb.classList.remove('opening');
      el.cover.classList.remove('anim');
      busy = false;
      if (how === 'key') el.next.focus();
    }
    async function close() {
      if (state !== 'open' || busy) return;
      busy = true;
      show(0);
      el.cover.classList.add('anim');
      state = 'closed'; el.rb.dataset.state = 'closed';
      el.cover.setAttribute('aria-expanded', 'false');
      if (mode === 'spread') {
        el.rb.classList.add('closing');
        await Promise.all([
          anim(el.book, [{ transform: 'translateX(0)' }, { transform: 'translateX(-25%)' }], 950),
          anim(el.cover, [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], 950)
        ]);
        el.rb.classList.remove('closing');
      } else {
        await anim(el.cover, [{ transform: 'rotateY(-180deg)', opacity: 0 }, { transform: 'rotateY(-150deg)', opacity: 1, offset: .2 }, { transform: 'rotateY(0deg)', opacity: 1 }], 900);
      }
      el.cover.classList.remove('anim');
      busy = false;
      el.cover.focus({ preventScroll: true });
    }

    /* ---------- พลิกหน้า ---------- */
    function leaf(cls, front, back) {
      const d = document.createElement('div');
      d.className = 'rb-leaf ' + cls;
      d.setAttribute('aria-hidden', 'true');
      d.innerHTML = '<div class="rb-face">' + front + '</div><div class="rb-face back">' + back + '</div>';
      el.book.appendChild(d);
      return d;
    }
    async function turn(dir, instant) {
      if (state !== 'open' || busy) return;
      const from = viewOf(pos), to = from + dir;
      if (to < 0 || to >= views()) return;
      if (instant || calm()) { show(to); return; }
      busy = true;
      const a = sides(from), b = sides(to);
      if (mode === 'spread') {
        if (dir > 0) {
          const lf = leaf('r', pageHtml(a.r, 'r'), pageHtml(b.l, 'l'));
          mark(lf); paint(el.r, b.r, 'r');
          await anim(lf, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], 750);
          paint(el.l, b.l, 'l'); lf.remove();
        } else {
          const lf = leaf('l', pageHtml(a.l, 'l'), pageHtml(b.r, 'r'));
          mark(lf); paint(el.l, b.l, 'l');
          await anim(lf, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], 750);
          paint(el.r, b.r, 'r'); lf.remove();
        }
      } else {
        const blank = '<div class="rb-page rb-back side-l"></div>';
        if (dir > 0) {
          const lf = leaf('one', pageHtml(a.r, 'r'), blank);
          mark(lf); paint(el.r, b.r, 'r');
          await anim(lf, [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(-140deg)', opacity: 1, offset: .75 }, { transform: 'rotateY(-180deg)', opacity: 0 }], 700);
          lf.remove();
        } else {
          const lf = leaf('one', pageHtml(b.r, 'r'), blank);
          mark(lf);
          await anim(lf, [{ transform: 'rotateY(-180deg)', opacity: 0 }, { transform: 'rotateY(-140deg)', opacity: 1, offset: .25 }, { transform: 'rotateY(0deg)', opacity: 1 }], 700);
          paint(el.r, b.r, 'r'); lf.remove();
        }
      }
      pos = firstOf(to); nav();
      busy = false;
    }

    /* ---------- ค้นหาเพื่อน: พลิกไปหน้าที่มีคนนั้น ---------- */
    function goPage(i) {
      if (state !== 'open') { pos = i; openInstant(); }
      show(viewOf(i));
    }
    function openInstant() {
      state = 'open'; el.rb.dataset.state = 'open';
      el.cover.setAttribute('aria-expanded', 'true');
    }
    function search(text) {
      q = (text || '').trim().toLowerCase();
      hits = q ? students.filter(s => (s.fullName + ' ' + s.nickname + ' ' + s.no).toLowerCase().includes(q)) : [];
      hitAt = 0;
      if (hits.length && !busy) goPage(pageOf[hits[0].no]);
      else if (el.rb) { mark(el.l); mark(el.r); }
      return hits.length;
    }
    function nextHit() {
      if (!hits.length || busy) return;
      hitAt = (hitAt + 1) % hits.length;
      goPage(pageOf[hits[hitAt].no]);
    }

    /* ---------- วาดสมุดของห้อง ---------- */
    function set(o) {
      room = o.room; year = o.year || ''; students = o.students || [];
      pos = 0; state = 'closed'; busy = false; q = ''; hits = [];
      build(o.teacherHtml);
      stage.innerHTML =
        '<div class="rb" data-state="closed" data-mode="' + (mode || 'single') + '">' +
          '<div class="rb-book" role="region" aria-label="สมุดห้อง ' + esc(room) + '">' +
            '<div class="rb-slot rb-l"></div><div class="rb-slot rb-r"></div>' +
            '<button type="button" class="rb-cover" aria-expanded="false" aria-label="เปิดสมุดห้อง ' + esc(room) + '">' +
              '<span class="rb-cvf book" style="--rot:0deg"><span class="ribbon"></span>' +
                '<span class="label"><span class="hand rb-room">ห้อง ' + esc(room) + '</span>' +
                '<span class="rb-meta">ปีการศึกษา ' + esc(year) + '</span>' +
                '<span class="rb-meta">นักเรียน ' + students.length + ' คน</span></span>' +
                '<span class="rb-tap hand">แตะเพื่อเปิด</span></span>' +
              '<span class="rb-cvb rb-end"><span class="hand" style="font-size:24px">ด้วยรักและคิดถึง</span><span class="hand rb-end-room">ห้อง ' + esc(room) + '</span></span>' +
            '</button>' +
          '</div>' +
          '<div class="rb-nav">' +
            '<button type="button" class="rb-btn rb-prev" aria-label="หน้าก่อน">‹</button>' +
            '<span class="rb-at" aria-live="polite"></span>' +
            '<button type="button" class="rb-btn rb-next" aria-label="หน้าถัดไป">›</button>' +
            '<button type="button" class="rb-shut">ปิดสมุด</button>' +
          '</div>' +
          '<div class="rb-hint">ปัดหน้าจอหรือกดลูกศรเพื่อพลิกหน้า</div>' +
        '</div>';
      el = {
        rb: stage.querySelector('.rb'), book: stage.querySelector('.rb-book'), l: stage.querySelector('.rb-l'), r: stage.querySelector('.rb-r'),
        cover: stage.querySelector('.rb-cover'), prev: stage.querySelector('.rb-prev'), next: stage.querySelector('.rb-next'),
        at: stage.querySelector('.rb-at'), shut: stage.querySelector('.rb-shut')
      };
      mode = ''; setMode();
      el.cover.addEventListener('click', e => open(e.detail === 0 ? 'key' : 'tap'));
      el.prev.onclick = () => turn(-1);
      el.next.onclick = () => turn(1);
      el.shut.onclick = close;
      let sx = null, sy = 0;
      el.book.addEventListener('pointerdown', e => { if (state === 'open') { sx = e.clientX; sy = e.clientY; } });
      el.book.addEventListener('pointerup', e => {
        if (sx == null) return;
        const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) turn(dx < 0 ? 1 : -1);
      });
      el.book.addEventListener('pointercancel', () => { sx = null; });
    }

    document.addEventListener('keydown', e => {
      if (!el.rb || state !== 'open' || !el.rb.isConnected) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') turn(1);
      else if (e.key === 'ArrowLeft') turn(-1);
    });
    let rt;
    if ('ResizeObserver' in window) new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { if (el.rb && !busy) setMode(); }, 120); }).observe(stage);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (el.rb) measure(); });

    return { set, search, nextHit, open, close, turn, state: () => ({ state, mode, pos, pages: pages.length, busy }) };
  };
})();
