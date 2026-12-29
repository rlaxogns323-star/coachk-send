/* 코치K 식단 보내기
   사진과 기록은 이 휴대폰(IndexedDB)에만 저장합니다. 서버로 보내는 코드는 없습니다.
   하루 식단을 이미지 한 장으로 복사해 주고, 회원이 카카오톡 채팅방에 직접 붙여 넣습니다. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MEALS = ['아침', '점심', '저녁', '간식'], WEEK = '일월화수목금토', NAME = 'coachk_send_name', HINT = 'coachk_send_hint';
  const z = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  const dateOf = (k) => { const a = k.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
  const add = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const today = () => keyOf(new Date());
  const label = (k) => { const d = dateOf(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEK[d.getDay()] + '요일'; };
  const store = { get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let name = store.get(NAME), day = today(), lastToday = day;

  /* ── 알림 (열려 있는 창보다 위에 보이게 popover 사용) ── */
  let toastT;
  const hush = () => { const t = $('toast'); if (t.hidePopover) { if (t.matches(':popover-open')) t.hidePopover(); } else t.hidden = true; };
  if (!$('toast').showPopover) $('toast').hidden = true;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg;
    if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } else { ($('editor').open ? $('editor') : document.body).appendChild(t); t.hidden = false; }
    clearTimeout(toastT); toastT = setTimeout(hush, 4000);
  }

  /* ── 저장소 ── */
  let dbP;
  const db = () => dbP || (dbP = new Promise((ok, no) => {
    const r = indexedDB.open('coachk_send', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('meals', { keyPath: 'id' }).createIndex('date', 'date');
    r.onsuccess = () => { r.result.onclose = () => { dbP = null; }; ok(r.result); };
    r.onerror = () => { dbP = null; no(r.error); };
  }));
  // 저장이 완전히 끝난 뒤(oncomplete)에만 성공으로 봄
  const run = (mode, f) => db().then((d) => new Promise((ok, no) => {
    const t = d.transaction('meals', mode), r = f(t.objectStore('meals'));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error || r.error);
  }));
  const between = (a, b) => run('readonly', (s) => s.index('date').getAll(IDBKeyRange.bound(a, b)));

  /* ── 첫 화면 ── */
  let urls = [], turn = 0;
  async function paint() {
    const me = ++turn, now = today(), start = add(day, -((dateOf(day).getDay() + 6) % 7));
    $('hello').textContent = name ? name + '님의 식단' : '식단 보내기';
    let recs = [], bad = false;
    try { recs = await between(start, add(start, 6)); } catch (e) { bad = true; }
    if (me !== turn) return;
    const box = $('days'); box.textContent = '';
    for (let i = 0; i < 7; i++) {
      const k = add(start, i), n = recs.filter((r) => r.date === k).length;
      const b = el('button', 'day' + (n ? ' has' : '')); b.type = 'button'; b.disabled = k > now;
      b.setAttribute('aria-pressed', k === day); b.setAttribute('aria-label', label(k) + (n ? ', 사진 ' + n + '장' : ''));
      b.append(el('span', '', WEEK[dateOf(k).getDay()]), el('b', '', dateOf(k).getDate()), el('i'));
      b.onclick = () => { day = k; paint(); }; box.append(b);
    }
    $('next').disabled = add(start, 7) > now;
    $('dayTitle').textContent = (day === now ? '오늘, ' : '') + label(day);
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    const list = $('meals'); list.textContent = '';
    if (bad) { $('btnDay').hidden = true; list.append(el('p', 'none', '저장된 기록을 불러오지 못했습니다. 비공개(시크릿) 창이라면 일반 창에서 열어 주세요.')); return; }
    const now1 = recs.filter((r) => r.date === day), left = now1.filter((r) => r.sent !== 'copy').length;
    $('btnDay').hidden = !now1.length; $('btnDay').classList.toggle('done', !left);
    $('btnDay').textContent = left ? '하루 식단 한 번에 복사하기 (사진 ' + now1.length + '장)' : '복사함, 다시 복사하기';
    MEALS.forEach((m) => {
      const s = el('section', 'meal'), mine = recs.filter((r) => r.date === day && r.meal === m).sort((a, b) => a.at - b.at);
      s.append(el('h3', '', m));
      if (!mine.length) s.append(el('p', 'none', '아직 사진이 없습니다'));
      mine.forEach((r) => {
        const b = el('button', 'rec'), im = el('img'), t = el('span'), u = URL.createObjectURL(r.photo); urls.push(u);
        b.type = 'button'; im.src = u; im.alt = m + ' 사진';
        t.append(el('span', 'memo', r.memo || '한마디 없음'), el('span', 'st' + (r.sent ? ' ok' : ''), r.sent === 'copy' ? '복사함' : r.sent ? '공유함' : '아직 복사하지 않음'));
        b.append(im, t); b.onclick = () => { if (!picking) open(r); }; s.append(b);
      });
      list.append(s);
    });
  }
  $('prev').onclick = () => { day = add(day, -7); paint(); };
  $('next').onclick = () => { day = add(day, 7); if (day > today()) day = today(); paint(); };

  /* ── 사진 ── */
  const image = (blob) => new Promise((ok, no) => {
    const u = URL.createObjectURL(blob), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('image')); }; i.src = u;
  });
  const jpeg = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('jpeg'))), 'image/jpeg', 0.88));
  // 용량을 줄이고, 사진에 숨어 있는 위치 정보도 함께 지움
  async function shrink(file) {
    const i = await image(file), k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
    return jpeg(c);
  }
  function lines(g, text, max) {
    const out = [];
    text.split('\n').forEach((p) => {
      let line = '';
      p.split(/(\s+)/).forEach((w) => {
        if (g.measureText(line + w).width <= max) { line += w; return; }
        if (line.trim()) out.push(line.trimEnd());
        line = '';
        for (const ch of w.trimStart()) { if (g.measureText(line + ch).width > max) { out.push(line); line = ''; } line += ch; }
      });
      out.push(line.trimEnd());
    });
    return out;
  }
  const order = (a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal) || a.at - b.at;
  // 하루 식단을 이미지 한 장으로 그림. 이름·날짜·한마디도 함께 넣음
  async function card(date, recs) {
    const W = 1080, P = 48, PW = 500, GAP = 36, TW = W - P * 2 - PW - GAP, c = document.createElement('canvas'), g = c.getContext('2d');
    const font = (s, w) => { g.font = w + ' ' + s + "px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif"; };
    const rows = [];
    for (const r of recs) { // 메모리를 아끼려고 사진을 하나씩 작게 줄여 둠
      const i = await image(r.photo), k = Math.min(PW / i.naturalWidth, 660 / i.naturalHeight), t = document.createElement('canvas');
      t.width = Math.max(1, Math.round(i.naturalWidth * k)); t.height = Math.max(1, Math.round(i.naturalHeight * k));
      const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(i, 0, 0, t.width, t.height);
      font(34, 400); const memo = r.memo ? lines(g, r.memo, TW) : [];
      rows.push({ meal: r.meal, pic: t, memo, h: Math.max(t.height, 66 + memo.length * 48) });
    }
    font(52, 700); const title = lines(g, name + '님의 하루 식단', W - P * 2), top = 170 + title.length * 66;
    const H = top + rows.reduce((n, r) => n + r.h + P, 0), z = Math.min(1, 14000 / H); // 아이폰이 그릴 수 있는 크기 안으로
    c.width = Math.round(W * z); c.height = Math.round(H * z); g.scale(z, z);
    g.fillStyle = '#0E0D0B'; g.fillRect(0, 0, W, H); g.textBaseline = 'top';
    g.fillStyle = '#E3B341'; font(30, 700); g.fillText('COACH K 식단', P, 40);
    g.fillStyle = '#F7F2E6'; font(52, 700); title.forEach((t, n) => g.fillText(t, P, 86 + n * 66));
    g.fillStyle = '#B8AE99'; font(32, 400); g.fillText(label(date) + ', 사진 ' + recs.length + '장', P, 92 + title.length * 66);
    let y = top;
    rows.forEach((r) => {
      g.drawImage(r.pic, P + (PW - r.pic.width) / 2, y); r.pic.width = 0; // 다 그린 사진은 메모리에서 비움
      const x = P + PW + GAP;
      g.fillStyle = '#E3B341'; font(42, 700); g.fillText(r.meal, x, y + 4);
      g.fillStyle = '#F7F2E6'; font(34, 400); r.memo.forEach((t, n) => g.fillText(t, x, y + 66 + n * 48));
      y += r.h + P;
    });
    // 휴대폰 복사는 PNG 이미지만 받아 줌
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'));
  }

  /* ── 사진 저장 창 ── */
  let E = null, photoUrl = '', busy = false;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const guess = () => { const h = new Date().getHours(); return h >= 4 && h < 11 ? '아침' : h >= 11 && h < 15 ? '점심' : h >= 17 && h < 22 ? '저녁' : '간식'; };
  const current = () => Object.assign({}, E.rec, { memo: E.rec.memo.trim() });
  const sign = (r) => [r.date, r.meal, r.memo].join('\u0001');
  const changed = () => E.isNew || sign(current()) !== E.first;

  function open(rec, isNew) {
    E = { rec: Object.assign({}, rec), isNew: !!isNew, first: sign(rec) };
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    $('edPhoto').src = photoUrl = URL.createObjectURL(rec.photo);
    $('edTitle').textContent = isNew ? '식단 저장' : '저장한 식단';
    $('edDate').max = today(); $('edDate').value = rec.date; $('edMemo').value = rec.memo; $('edDel').hidden = !!isNew;
    chips(); $('editor').showModal(); $('editor').querySelector('.dbody').scrollTop = 0;
  }
  function chips() {
    const box = $('edMeals'); box.textContent = '';
    MEALS.forEach((m) => { const b = el('button', '', m); b.type = 'button'; b.setAttribute('aria-pressed', E.rec.meal === m); b.onclick = () => { E.rec.meal = m; [...box.children].forEach((x) => x.setAttribute('aria-pressed', x === b)); }; box.append(b); });
  }
  $('edMemo').oninput = (ev) => { E.rec.memo = ev.target.value; };
  $('edDate').onchange = (ev) => { const v = ev.target.value; if (!v || v > today()) { ev.target.value = E.rec.date; toast('오늘까지의 날짜를 골라 주세요'); return; } E.rec.date = v; };

  function shut() { $('editor').close(); E = null; }
  function askClose() { if (busy) return; if (!changed() || confirm('저장하지 않고 닫을까요?')) shut(); }
  $('edClose').onclick = askClose;
  $('editor').addEventListener('cancel', (ev) => { ev.preventDefault(); askClose(); });
  const lock = (on) => { busy = on; ['edSave', 'edClose', 'edDel'].forEach((i) => { $(i).disabled = on; }); $('editor').querySelector('.dbody').inert = on; };
  const put = (r) => run('readwrite', (s) => s.put(r));
  // 그사이 다른 창에서 고치거나 지운 기록은 건드리지 않고 '복사함' 표시만 바꿈
  const markSent = (r) => run('readwrite', (s) => { const g = s.get(r.id); g.onsuccess = () => { const n = g.result; if (n && n.date === r.date && n.meal === r.meal && n.memo === r.memo) { n.sent = 'copy'; s.put(n); } }; return g; });
  const FAIL = '저장하지 못했습니다. 휴대폰 저장 공간을 확인해 주세요';

  $('edSave').onclick = async () => {
    if (busy) return; lock(true);
    const r = current(); if (changed()) r.sent = false;
    try { await put(r); day = r.date; shut(); toast('저장했습니다'); keep(); } catch (e) { toast(FAIL); }
    lock(false); paint();
  };

  /* ── 하루 식단 복사 창 ── */
  let D = null, copying = false, dayUrl = '';
  $('btnDay').onclick = async () => {
    if (picking || D) return;
    const d = D = { date: day, recs: [], file: null };
    $('dsTitle').textContent = label(d.date) + ' 식단'; $('dsImg').hidden = true; $('dsWait').hidden = false;
    $('dsWait').textContent = '사진을 한 장으로 모으고 있습니다'; $('dsCopy').disabled = $('dsSave').disabled = true; $('dsCopy').textContent = '이미지 복사하기'; $('dsHint').textContent = HOW; $('daySend').showModal();
    try {
      d.recs = (await between(d.date, d.date)).sort(order);
      if (D !== d) return;
      if (!d.recs.length) { $('daySend').close(); toast('복사할 사진이 없습니다'); paint(); return; }
      const f = await card(d.date, d.recs);
      if (D !== d) return;
      d.file = f; $('dsImg').src = dayUrl = URL.createObjectURL(f); $('dsImg').hidden = false; $('dsWait').hidden = true; $('dsCopy').disabled = $('dsSave').disabled = false;
    } catch (e) { if (D === d) $('dsWait').textContent = '이미지를 만들지 못했습니다. 창을 닫고 다시 시도해 주세요.'; }
  };
  $('dsClose').onclick = () => { if (!copying) $('daySend').close(); };
  $('daySend').addEventListener('cancel', (ev) => { if (copying) ev.preventDefault(); });
  $('daySend').addEventListener('close', () => { D = null; $('dsImg').removeAttribute('src'); if (dayUrl) URL.revokeObjectURL(dayUrl); dayUrl = ''; });
  const HOW = '복사한 뒤 코치K 채팅방의 글 쓰는 칸을 길게 눌러 붙여 넣어 주세요.';
  // 이미지는 미리 만들어져 있음: 아이폰은 누른 직후가 아니면 복사를 막음
  $('dsCopy').onclick = async () => {
    const d = D; if (!d || !d.file || copying) return;
    copying = true; $('dsCopy').disabled = $('dsClose').disabled = true;
    let ok = false;
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': d.file })]); ok = true; } catch (e) { /* 아래에서 안내 */ }
    const marked = ok ? await Promise.all(d.recs.map(markSent)).then(() => true, () => false) : true;
    copying = false; $('dsCopy').disabled = $('dsClose').disabled = false;
    if (ok) { $('dsCopy').textContent = '복사했습니다. 다시 복사하기'; $('dsHint').textContent = '이제 카카오톡에서 코치K 채팅방을 열고, 글 쓰는 칸을 길게 눌러 붙여 넣어 주세요.'; hush(); } else { $('dsCopy').textContent = '이미지 복사하기'; $('dsHint').textContent = HOW; toast('복사하지 못했습니다. 한 번 더 누르거나 이미지로 저장해 주세요'); }
    if (!marked) toast('복사했지만 복사함 표시는 저장하지 못했습니다');
    paint();
  };
  $('dsSave').onclick = () => {
    const d = D; if (!d || !d.file) return;
    if (ios) { toast('위 이미지를 길게 눌러 ‘사진에 저장’을 고른 뒤 카톡에 첨부해 주세요'); return; } // 아이폰은 내려받으면 사진 앱이 아닌 파일 앱에 들어감
    const a = el('a'), u = URL.createObjectURL(d.file); a.href = u; a.download = '식단_' + d.date + '.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    toast('이미지 저장을 요청했습니다. 카톡에서 사진으로 첨부해 주세요');
  };

  $('edDel').onclick = async () => {
    if (busy || !confirm('이 기록을 지울까요? 지운 사진은 되살릴 수 없습니다.')) return;
    lock(true);
    try { await run('readwrite', (s) => s.delete(E.rec.id)); shut(); toast('기록을 지웠습니다'); } catch (e) { toast('지우지 못했습니다. 다시 시도해 주세요'); }
    lock(false); paint();
  };

  let picking = false;
  async function pick(ev) {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f || picking) return; picking = true; roll(); const date = day; toast('사진을 준비하고 있습니다');
    try { const photo = await shrink(f); open({ id: newId(), at: Date.now(), date, meal: guess(), memo: '', sent: false, photo }, true); hush(); } catch (e) { toast('이 사진은 열 수 없습니다. 다른 사진을 골라 주세요'); }
    picking = false;
  }
  ['cam', 'album'].forEach((i) => { $(i).onchange = pick; $(i).onclick = (ev) => { if (!name) { ev.preventDefault(); setup(); } }; });

  /* ── 이름, 안내 ── */
  const setup = () => { $('suName').value = name; $('setup').showModal(); };
  $('btnSet').onclick = setup;
  $('setup').addEventListener('cancel', (ev) => { if (!name) ev.preventDefault(); });
  $('suForm').onsubmit = (ev) => { ev.preventDefault(); const v = $('suName').value.trim(); if (!v) { $('suName').value = ''; $('suName').reportValidity(); return; } name = v; const ok = store.set(NAME, v); $('setup').close(); paint(); if (!ok) toast('이름을 저장하지 못했습니다. 다음에 열 때 다시 적어 주세요'); };
  // 휴대폰이 기록을 마음대로 비우지 않게 요청 (허용 여부는 휴대폰이 정함)
  const keep = () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); };

  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inKakao = /KAKAOTALK/i.test(ua), installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  $('kakao').hidden = !inKakao;
  $('btnOut').onclick = () => { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); };
  $('install').hidden = inKakao || installed || !(ios || /Android/.test(ua)) || !!store.get(HINT);
  $('installHow').textContent = ios ? '사파리 아래쪽 공유 버튼을 누르고 ‘홈 화면에 추가’를 고르시면 됩니다. 추가한 뒤에는 홈 화면의 앱에서만 기록해 주세요.' : '크롬 오른쪽 위 메뉴에서 ‘홈 화면에 추가’를 고르시면 됩니다.';
  $('btnInstall').onclick = () => { store.set(HINT, '1'); $('install').hidden = true; };

  // 밤사이 날짜가 바뀌면 오늘로 옮김
  function roll() { const t = today(); if (t !== lastToday) { if (day === lastToday) day = t; lastToday = t; } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; roll(); paint(); });
  // 글씨를 크게 쓰는 휴대폰에서도 아래 버튼이 기록을 가리지 않게 함
  if (window.ResizeObserver) new ResizeObserver(() => { document.body.style.paddingBottom = document.querySelector('.bar').offsetHeight + 20 + 'px'; }).observe(document.querySelector('.bar'));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  if (!$('editor').showModal) { $('meals').textContent = '휴대폰 소프트웨어가 오래되어 앱을 쓸 수 없습니다. 설정에서 업데이트한 뒤 다시 열어 주세요.'; document.querySelector('.bar').hidden = true; $('btnSet').hidden = true; return; }
  paint(); if (!name) setup();
})();
