/* Yapılacaklar — arayüz mantığı.
   Veriler Rust tarafındaki SQLite katmanından `invoke` ile alınır. */
'use strict';

(() => {
  // =====================================================================
  // Yardımcılar
  // =====================================================================
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };
  // Platform: macOS'ta kısayollar Ctrl yerine ⌘ (Command) ile çalışır ve
  // metinlerde macOS adları kullanılır. Tarayıcı önizlemesinde de aynı kural
  // geçerlidir (Mac'teki tarayıcıda ⌘ kısayolları görünür).
  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const modKey = (e) => (IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
  const kbd = (key) => (IS_MAC ? '⌘' + key : 'Ctrl+' + key);
  const DEL_KEY = IS_MAC ? '⌫' : 'Delete';
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('ypl.' + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('ypl.' + k, JSON.stringify(v));
      } catch {}
    },
  };

  // Segoe Fluent Icons karakterleri
  const G = {
    menu: '\uE700', sun: '\uE706', star: '\uE734', starFill: '\uE735', calendar: '\uE787',
    calDay: '\uE8BF', calWeek: '\uE8C0', home: '\uE80F', list: '\uE8FD', add: '\uE710',
    close: '\uE711', more: '\uE712', settings: '\uE713', search: '\uE721', attach: '\uE723',
    check: '\uE73E', del: '\uE74D', sort: '\uE8CB', repeat: '\uE8EE', tag: '\uE8EC',
    chevDown: '\uE70D', chevUp: '\uE70E', chevRight: '\uE76C', chevLeft: '\uE76B',
    group: '\uF168', edit: '\uE70F', bulb: '\uEA80', bell: '\uEA8F', completed: '\uE930',
    all: '\uE8A9', print: '\uE749', up: '\uE74A', copy: '\uE8C8', note: '\uE70B',
    moveTo: '\uE8DE', clock: '\uE823', paneClose: '\uE89F', view: '\uE890', hide: '\uED1A',
    info: '\uE946', doc: '\uE8A5', ungroup: '\uF169', folderOpen: '\uE838',
    key: '\uE8D7', lock: '\uE72E', contact: '\uE77B', globe: '\uE774', shuffle: '\uE8B1',
  };
  const ic = (g, cls = '') => `<i class="ic ${cls}" aria-hidden="true">${g}</i>`;

  // =====================================================================
  // Tarih yardımcıları (Türkçe)
  // =====================================================================
  const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const DAYS_S = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const MONTHS_S = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const fmtDt = (d) => `${ymd(d)}T${hm(d)}`;
  const parseYmd = (s) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const parseDt = (s) => {
    const d = parseYmd(s);
    const [h, mi] = (s.slice(11, 16) || '00:00').split(':').map(Number);
    d.setHours(h || 0, mi || 0, 0, 0);
    return d;
  };
  const today0 = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const dayDiff = (a, b) =>
    Math.round(
      (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5
    );
  const nextMonday = () => {
    const t = today0();
    return addDays(t, (8 - t.getDay()) % 7 || 7);
  };

  function relDay(s) {
    const d = parseYmd(s);
    const t = today0();
    const diff = dayDiff(t, d);
    if (diff === 0) return 'Bugün';
    if (diff === 1) return 'Yarın';
    if (diff === -1) return 'Dün';
    let out = `${DAYS_S[d.getDay()]}, ${d.getDate()} ${MONTHS_S[d.getMonth()]}`;
    if (d.getFullYear() !== t.getFullYear()) out += ` ${d.getFullYear()}`;
    return out;
  }
  function relDayLong(s) {
    const r = relDay(s);
    if (r === 'Bugün' || r === 'Yarın' || r === 'Dün') return r;
    const d = parseYmd(s);
    let out = `${DAYS_S[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
    if (d.getFullYear() !== today0().getFullYear()) out += ` ${d.getFullYear()}`;
    return out;
  }
  const longDate = (s) => {
    const d = parseYmd(s);
    return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };
  function relStamp(ts) {
    const d = new Date(ts);
    const sec = (Date.now() - d.getTime()) / 1000;
    if (sec < 60) return 'birkaç saniye önce';
    if (sec < 3600) return `${Math.floor(sec / 60)} dakika önce`;
    if (ymd(d) === ymd(new Date())) return `${Math.floor(sec / 3600)} saat önce`;
    return relDayLong(ymd(d));
  }

  // =====================================================================
  // Yineleme, kategoriler, temalar
  // =====================================================================
  function parseRule(rule) {
    const [n, unit, days = ''] = (rule || '').split('|');
    return {
      n: Math.max(1, parseInt(n, 10) || 1),
      unit: unit || 'day',
      days: days ? days.split(',').map(Number).filter((x) => x >= 1 && x <= 7) : [],
    };
  }
  function repeatText(rule) {
    if (!rule) return '';
    const { n, unit, days } = parseRule(rule);
    if (n === 1 && unit === 'week' && days.join(',') === '1,2,3,4,5') return 'Hafta içi';
    const base =
      n === 1
        ? { day: 'Günlük', week: 'Haftalık', month: 'Aylık', year: 'Yıllık' }[unit]
        : `Her ${n} ${{ day: 'günde', week: 'haftada', month: 'ayda', year: 'yılda' }[unit]} bir`;
    return unit === 'week' && days.length ? `${base}: ${days.map((d) => DAYS_S[d % 7]).join(', ')}` : base;
  }

  const CATS = [
    { key: 'blue', name: 'Mavi kategori' },
    { key: 'green', name: 'Yeşil kategori' },
    { key: 'orange', name: 'Turuncu kategori' },
    { key: 'purple', name: 'Mor kategori' },
    { key: 'red', name: 'Kırmızı kategori' },
    { key: 'yellow', name: 'Sarı kategori' },
  ];
  const catName = (k) => CATS.find((c) => c.key === k)?.name || k;

  const THEMES = [
    { key: 'blue', name: 'Mavi', color: '#4a6fbd' },
    { key: 'red', name: 'Kırmızı', color: '#c2564f' },
    { key: 'purple', name: 'Mor', color: '#8462b6' },
    { key: 'green', name: 'Yeşil', color: '#3e8a5b' },
    { key: 'teal', name: 'Turkuaz', color: '#2b8a86' },
    { key: 'pink', name: 'Pembe', color: '#c3527c' },
    { key: 'orange', name: 'Turuncu', color: '#c96a3b' },
    { key: 'slate', name: 'Gri', color: '#5d6b78' },
    { key: 'indigo', name: 'Çivit', color: '#5558af' },
    { key: 'brown', name: 'Kahverengi', color: '#8b6a52' },
    { key: 'photo-dawn', name: 'Şafak', img: 'themes/dawn.svg' },
    { key: 'photo-lake', name: 'Göl', img: 'themes/lake.svg' },
    { key: 'photo-forest', name: 'Orman', img: 'themes/forest.svg' },
    { key: 'photo-desert', name: 'Çöl', img: 'themes/desert.svg' },
    { key: 'photo-night', name: 'Gece', img: 'themes/night.svg' },
  ];
  const themeIconColor = (key) => {
    const t = THEMES.find((x) => x.key === key);
    return t && t.color ? t.color : '#2564cf';
  };

  const SMART = [
    { key: 'myday', name: 'Günüm', glyph: G.sun, color: 'var(--text-2)', theme: 'photo-dawn' },
    { key: 'important', name: 'Önemli', glyph: G.star, color: '#c4314b', theme: 'pink', def: true },
    { key: 'planned', name: 'Planlanan', glyph: G.calendar, color: '#03787c', theme: 'teal', def: true },
    { key: 'all', name: 'Tümü', glyph: G.all, color: '#8764b8', theme: 'slate', def: false },
    { key: 'completed', name: 'Tamamlanan', glyph: G.completed, color: '#107c10', theme: 'green', def: false },
  ];
  const COUNT_KEY = { myday: 'my_day', important: 'important', planned: 'planned', all: 'all' };
  // Parola kasası görünümü. Akıllı liste değildir ama başlık ve tema için aynı biçimi kullanır.
  const VAULT = { key: 'vault', name: 'Parolalar', glyph: G.key, color: '#b38600', theme: 'indigo' };

  const SORTS = [
    { key: 'important', label: 'Önem derecesi', glyph: G.star, chip: 'Önem derecesine göre sıralandı' },
    { key: 'due', label: 'Son tarih', glyph: G.calendar, chip: 'Son tarihe göre sıralandı' },
    { key: 'myday', label: "Günüm'e eklenme", glyph: G.sun, chip: "Günüm'e eklenmeye göre sıralandı" },
    { key: 'alpha', label: 'Alfabetik', text: 'AZ', chip: 'Alfabetik olarak sıralandı' },
    { key: 'created', label: 'Oluşturulma tarihi', glyph: G.clock, chip: 'Oluşturulma tarihine göre sıralandı' },
  ];

  const EMOJI_RE = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
  function splitEmoji(name) {
    const m = name.match(EMOJI_RE);
    return m && name.length > m[0].length ? { emoji: m[1], text: name.slice(m[0].length) } : { emoji: null, text: name };
  }
  const initials = (name) =>
    (name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toLocaleUpperCase('tr-TR');

  // =====================================================================
  // Durum ve arka uç
  // =====================================================================
  const S = {
    today: '',
    lists: [],
    groups: [],
    counts: {},
    settings: {},
    userName: '',
    dataDir: '',
    view: { type: 'myday', listId: null },
    prevView: null,
    query: '',
    tasks: [],
    selectedId: null,
    detail: null,
    panel: null, // 'detail' | 'suggest' | 'settings' | 'vault'
    suggest: [],
    addOpts: {},
    openSections: store.get('openSections', {}),
    // Parola kasası: kayıtlar yalnızca kasa açıkken bellekte tutulur.
    vault: { initialized: false, unlocked: false, entries: [] },
    vaultSel: null,
    vaultShowPass: false,
    vaultQuery: '',
  };

  let invoke = null;
  async function call(cmd, args = {}) {
    try {
      return await invoke(cmd, args);
    } catch (err) {
      const msg = typeof err === 'string' ? err : err?.message || String(err);
      toast({ title: 'Bir sorun oluştu', text: msg, kind: 'error' });
      throw err;
    }
  }

  const setting = (k, def) => (S.settings[k] ?? def);
  const flag = (k, def = true) => {
    const v = S.settings[k];
    return v === undefined ? def : v === '1';
  };
  async function setSetting(k, v) {
    S.settings[k] = v;
    await call('set_setting', { key: k, value: v });
  }

  const currentList = () => (S.view.type === 'list' ? S.lists.find((l) => l.id === S.view.listId) || null : null);
  const smartDef = (k) => SMART.find((s) => s.key === k) || (k === VAULT.key ? VAULT : undefined);
  const viewKey = () => (S.view.type === 'list' ? `list:${S.view.listId}` : S.view.type);

  function viewPrefs() {
    const l = currentList();
    if (l) return { theme: l.theme, sort_by: l.sort_by, sort_asc: l.sort_asc, show_completed: l.show_completed };
    const def = { theme: smartDef(S.view.type)?.theme || 'blue', sort_by: 'manual', sort_asc: true, show_completed: true };
    if (S.view.type === 'search') return def;
    try {
      return { ...def, ...JSON.parse(S.settings['view_' + S.view.type] || '{}') };
    } catch {
      return def;
    }
  }
  async function setViewPrefs(patch) {
    const l = currentList();
    if (l) {
      Object.assign(l, patch);
      await call('update_list', { id: l.id, patch });
    } else {
      await setSetting('view_' + S.view.type, JSON.stringify({ ...viewPrefs(), ...patch }));
    }
    renderAll();
  }

  function sidebarTree() {
    const lists = S.lists.filter((l) => !l.is_default);
    const byPos = (a, b) => a.position - b.position || a.id - b.id;
    const groupIds = new Set(S.groups.map((g) => g.id));
    return [
      ...S.groups.map((g) => ({
        kind: 'group',
        id: g.id,
        group: g,
        position: g.position,
        children: lists.filter((l) => l.group_id === g.id).sort(byPos),
      })),
      ...lists
        .filter((l) => l.group_id == null || !groupIds.has(l.group_id))
        .map((l) => ({ kind: 'list', id: l.id, list: l, position: l.position })),
    ].sort(byPos);
  }
  function orderedLists() {
    const out = S.lists.filter((l) => l.is_default);
    for (const e of sidebarTree()) {
      if (e.kind === 'group') out.push(...e.children);
      else out.push(e.list);
    }
    return out;
  }

  async function refreshState() {
    const st = await call('get_state');
    S.today = st.today;
    S.lists = st.lists;
    S.groups = st.groups;
    S.counts = st.counts;
    S.settings = st.settings || {};
    S.userName = st.user_name;
    S.dataDir = st.data_dir;
    if (S.view.type === 'list' && !S.lists.some((l) => l.id === S.view.listId)) {
      S.view = { type: 'myday', listId: null };
    }
  }
  async function loadTasks() {
    const v = S.view;
    if (v.type === 'vault') {
      S.tasks = [];
      await loadVault();
    } else if (v.type === 'search') {
      S.tasks = S.query.trim() ? await call('get_tasks', { view: 'search', list_id: null, query: S.query }) : [];
    } else {
      S.tasks = await call('get_tasks', { view: v.type, list_id: v.listId ?? null, query: null });
    }
  }
  async function loadDetail() {
    if (S.selectedId == null) {
      S.detail = null;
      return;
    }
    try {
      S.detail = await invoke('get_task', { id: S.selectedId });
    } catch {
      S.detail = null;
      S.selectedId = null;
      if (S.panel === 'detail') S.panel = null;
    }
  }
  async function loadSuggest() {
    const all = await call('get_tasks', { view: 'all', list_id: null, query: null });
    const t0 = S.today;
    const used = new Set();
    const groups = [];
    const open = all.filter((t) => !t.completed && !t.in_my_day);
    const byDue = (a, b) => (a.due_date || '').localeCompare(b.due_date || '');
    const add = (title, arr) => {
      const items = arr.filter((t) => !used.has(t.id));
      items.forEach((t) => used.add(t.id));
      if (items.length) groups.push({ title, items });
    };
    add('Önceki günlerden', open.filter((t) => t.my_day && t.my_day < t0).sort((a, b) => b.my_day.localeCompare(a.my_day)));
    add('Gecikmiş', open.filter((t) => t.due_date && t.due_date < t0).sort(byDue));
    add('Bugün', open.filter((t) => t.due_date === t0 || (t.reminder_at || '').startsWith(t0)));
    const in7 = ymd(addDays(today0(), 7));
    add('Yaklaşan', open.filter((t) => t.due_date && t.due_date > t0 && t.due_date <= in7).sort(byDue));
    const ago = ymd(addDays(today0(), -3));
    add(
      'Son eklenenler',
      open
        .filter((t) => t.created_at.slice(0, 10) >= ago)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 10)
    );
    S.suggest = groups;
  }
  async function refresh() {
    await Promise.all([refreshState(), loadTasks(), loadDetail(), S.panel === 'suggest' ? loadSuggest() : null]);
    renderAll();
  }

  const findTask = (id) => S.tasks.find((t) => t.id === id) || (S.detail && S.detail.id === id ? S.detail : null);

  // =====================================================================
  // Görünüm: genel
  // =====================================================================
  function renderAll() {
    applyMode();
    $('#app').dataset.theme = viewPrefs().theme;
    renderSidebar();
    renderHeader();
    renderTasks();
    renderAddBar();
    renderPanel();
  }

  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function applyMode() {
    const m = setting('theme_mode', 'system');
    document.body.classList.toggle('dark', m === 'dark' || (m === 'system' && darkQuery.matches));
  }

  // Dar pencerede kenar çubuğu içeriğin üstüne açılan bir katmandır: varsayılan
  // olarak kapalıdır ve açık/kapalı durumu geniş pencere tercihini değiştirmez.
  const narrowQuery = window.matchMedia('(max-width: 760px)');
  function setSidebar(open, persist = !narrowQuery.matches) {
    $('#app').classList.toggle('sidebar-collapsed', !open);
    if (persist) store.set('sidebarOpen', open);
  }
  function fitSidebar() {
    setSidebar(narrowQuery.matches ? false : store.get('sidebarOpen', true), false);
  }

  // =====================================================================
  // Kenar çubuğu
  // =====================================================================
  function navItemHtml({ attrs, glyph, color, emoji, name, count, active, draggable }) {
    const icon = emoji
      ? `<span class="emoji">${esc(emoji)}</span>`
      : `<i class="ic" style="color:${color}" aria-hidden="true">${glyph}</i>`;
    return `<div class="nav-item${active ? ' active' : ''}" ${attrs} ${draggable ? 'draggable="true"' : ''} tabindex="0" role="button">
      <span class="nav-ic">${icon}</span>
      <span class="nav-label">${esc(name)}</span>
      ${count ? `<span class="nav-count">${count}</span>` : ''}
    </div>`;
  }
  function listItemHtml(l) {
    const { emoji, text } = splitEmoji(l.name);
    return navItemHtml({
      attrs: `data-list="${l.id}"`,
      glyph: G.list,
      color: themeIconColor(l.theme),
      emoji,
      name: text,
      count: l.count,
      active: S.view.type === 'list' && S.view.listId === l.id,
      draggable: true,
    });
  }
  function renderSidebar() {
    $('#profileName').textContent = S.userName;
    $('#avatar').textContent = initials(S.userName);
    const c = S.counts || {};
    const autoHide = flag('auto_hide_empty', false);
    const smart = SMART.filter((s) => {
      if (s.key === 'myday') return true;
      if (!flag('smart_' + s.key, s.def)) return false;
      if (autoHide && s.key !== 'completed' && !c[COUNT_KEY[s.key]] && S.view.type !== s.key) return false;
      return true;
    })
      .map((s) =>
        navItemHtml({
          attrs: `data-smart="${s.key}"`,
          glyph: s.glyph,
          color: s.color,
          name: s.name,
          count: COUNT_KEY[s.key] ? c[COUNT_KEY[s.key]] : 0,
          active: S.view.type === s.key,
        })
      )
      .join('');
    const def = S.lists.find((l) => l.is_default);
    const defHtml = def
      ? navItemHtml({
          attrs: `data-list="${def.id}" data-default="1"`,
          glyph: G.home,
          color: themeIconColor(def.theme),
          name: def.name,
          count: def.count,
          active: S.view.type === 'list' && S.view.listId === def.id,
        })
      : '';
    const vaultHtml = flag('show_vault', true)
      ? navItemHtml({
          attrs: 'data-vault="1"',
          glyph: VAULT.glyph,
          color: VAULT.color,
          name: VAULT.name,
          active: S.view.type === 'vault',
        })
      : '';
    $('#smartLists').innerHTML = smart + defHtml + vaultHtml;

    $('#userLists').innerHTML = sidebarTree()
      .map((e) => {
        if (e.kind === 'list') return listItemHtml(e.list);
        const g = e.group;
        return `<div class="nav-group${g.collapsed ? ' collapsed' : ''}" data-group="${g.id}">
          <div class="nav-group-head" data-group-head="${g.id}" draggable="true" tabindex="0" role="button" aria-expanded="${!g.collapsed}">
            <span class="nav-ic">${ic(G.group, 'grp-ic')}</span><span class="nav-label">${esc(g.name)}</span>${ic(G.chevDown, 'chev')}
          </div>
          <div class="nav-group-body">${
            e.children.length ? e.children.map(listItemHtml).join('') : '<div class="nav-group-empty">Listeleri buraya sürükleyin</div>'
          }</div>
        </div>`;
      })
      .join('');
  }

  // =====================================================================
  // Başlık
  // =====================================================================
  function viewTitle() {
    if (S.view.type === 'search') return `"${S.query.trim()}" aranıyor`;
    const l = currentList();
    return l ? l.name : smartDef(S.view.type)?.name || '';
  }
  function renderHeader() {
    const vt = S.view.type;
    const l = currentList();
    const title = viewTitle();
    const { emoji, text } = l ? splitEmoji(l.name) : { emoji: null, text: title };
    const h = $('#listTitle');
    h.innerHTML = (emoji ? `<span class="title-emoji">${esc(emoji)}</span>` : '') + esc(text);
    h.classList.toggle('editable', !!(l && !l.is_default));
    h.title = l && !l.is_default ? 'Yeniden adlandırmak için tıklayın' : '';
    $('#listSubtitle').textContent = vt === 'myday' ? longDate(S.today) : vt === 'vault' ? vaultSubtitle() : '';
    $('#btnSuggestions').classList.toggle('hidden', vt !== 'myday');
    $('#btnSort').classList.toggle('hidden', ['search', 'completed', 'planned', 'all', 'vault'].includes(vt));
    $('#btnLock').classList.toggle('hidden', !(vt === 'vault' && S.vault.unlocked));
    $('#btnListMenu').classList.toggle('hidden', vt === 'search');
    document.title = `${text} - Yapılacaklar`;

    const prefs = viewPrefs();
    const s = SORTS.find((x) => x.key === prefs.sort_by);
    const chip = $('#sortChip');
    const show = !!s && !['search', 'completed', 'planned', 'all', 'vault'].includes(vt);
    chip.classList.toggle('hidden', !show);
    chip.innerHTML = show
      ? `<span>${esc(s.chip)}</span>
         <button data-chip="reverse" title="Sıralama düzenini tersine çevir" aria-label="Sıralama düzenini tersine çevir">${ic(prefs.sort_asc ? G.chevUp : G.chevDown)}</button>
         <button data-chip="clear" title="Sıralamayı kaldır" aria-label="Sıralamayı kaldır">${ic(G.close)}</button>`
      : '';
  }

  function startTitleEdit() {
    const l = currentList();
    if (!l || l.is_default) return;
    const inp = $('#titleInput');
    $('#listTitle').classList.add('hidden');
    inp.classList.remove('hidden');
    inp.value = l.name;
    inp.focus();
    inp.select();
  }
  async function finishTitleEdit(save) {
    const inp = $('#titleInput');
    if (inp.classList.contains('hidden')) return;
    const l = currentList();
    const v = inp.value.trim();
    inp.classList.add('hidden');
    $('#listTitle').classList.remove('hidden');
    if (save && l && v && v !== l.name) {
      await call('update_list', { id: l.id, patch: { name: v } });
      await refresh();
    }
  }

  // =====================================================================
  // Görev listesi
  // =====================================================================
  function sortTasks(tasks, prefs) {
    const arr = tasks.slice();
    const by = prefs.sort_by || 'manual';
    const byPos = (a, b) => a.position - b.position || a.id - b.id;
    if (by === 'manual') {
      arr.sort(byPos);
      if (flag('star_to_top', true)) arr.sort((a, b) => b.important - a.important);
      return arr;
    }
    const fns = {
      important: (a, b) => b.important - a.important,
      due: (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'),
      myday: (a, b) => b.in_my_day - a.in_my_day,
      alpha: (a, b) => a.title.localeCompare(b.title, 'tr', { sensitivity: 'base' }),
      created: (a, b) => b.created_at.localeCompare(a.created_at),
    };
    const f = fns[by] || (() => 0);
    arr.sort((a, b) => f(a, b) || byPos(a, b));
    if (!prefs.sort_asc) arr.reverse();
    return arr;
  }
  const canReorder = () =>
    ['list', 'myday', 'important'].includes(S.view.type) && (viewPrefs().sort_by || 'manual') === 'manual';

  const checkHtml = (checked, act) => {
    const t = checked ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle';
    return `<button class="check${checked ? ' checked' : ''}" data-act="${act}" title="${t}" aria-label="${t}"><span class="ring">${ic(G.check, 'tick')}</span></button>`;
  };
  const starHtml = (on, act) => {
    const t = on ? 'Önemli işaretini kaldır' : 'Önemli olarak işaretle';
    return `<button class="star${on ? ' on' : ''}" data-act="${act}" title="${t}" aria-label="${t}">${ic(on ? G.starFill : G.star)}</button>`;
  };

  function taskHtml(t, showList) {
    const meta = [];
    if (showList) meta.push(`<span>${esc(t.list_name)}</span>`);
    if (t.in_my_day && S.view.type !== 'myday') meta.push(`<span class="m-myday">${ic(G.sun)}Günüm</span>`);
    if (t.steps_total) meta.push(`<span>${t.steps_done} / ${t.steps_total}</span>`);
    if (t.due_date) {
      const diff = dayDiff(today0(), parseYmd(t.due_date));
      const cls = t.completed ? '' : diff < 0 ? 'overdue' : diff === 0 ? 'today' : '';
      meta.push(
        `<span class="m-due ${cls}">${ic(G.calendar)}${esc(relDay(t.due_date))}${
          t.repeat_rule ? `&nbsp;${ic(G.repeat)}` : ''
        }</span>`
      );
    } else if (t.repeat_rule) {
      meta.push(`<span>${ic(G.repeat)}${esc(repeatText(t.repeat_rule))}</span>`);
    }
    if (t.reminder_at) {
      meta.push(`<span>${ic(G.bell)}${esc(relDay(t.reminder_at.slice(0, 10)))} ${esc(t.reminder_at.slice(11, 16))}</span>`);
    }
    if (t.attachment_count) meta.push(`<span>${ic(G.attach)}Dosya eklendi</span>`);
    if (t.note && t.note.trim()) meta.push(`<span>${ic(G.note)}Not</span>`);
    for (const c of t.categories) meta.push(`<span class="m-cat cat-${esc(c)}">${esc(catName(c))}</span>`);

    return `<div class="task${t.completed ? ' done' : ''}${t.id === S.selectedId ? ' selected' : ''}" data-id="${t.id}" draggable="true" tabindex="0" role="button">
      ${checkHtml(t.completed, 'check')}
      <div class="task-body">
        <div class="task-title">${esc(t.title)}</div>
        ${meta.length ? `<div class="task-meta">${meta.join('<span class="dot">•</span>')}</div>` : ''}
      </div>
      ${starHtml(t.important, 'star')}
    </div>`;
  }

  function sectionHtml(key, title, tasks, showList, defaultOpen = true) {
    const k = `${viewKey()}:${key}`;
    const open = S.openSections[k] ?? defaultOpen;
    return `<div class="section${open ? ' open' : ''}" data-sec="${esc(k)}">
      <button class="section-head" aria-expanded="${open}">${ic(G.chevRight, 'chev')}<span>${esc(title)}</span><span class="sec-count">${tasks.length}</span></button>
      <div class="section-body">${tasks.map((t) => taskHtml(t, showList)).join('')}</div>
    </div>`;
  }

  function groupByList(tasks, showCompletedInside) {
    return orderedLists()
      .map((l) => {
        const ts = tasks.filter((t) => t.list_id === l.id);
        return ts.length ? sectionHtml('l' + l.id, l.name, showCompletedInside ? ts : ts, false) : '';
      })
      .join('');
  }

  function renderPlanned(tasks) {
    const t0 = today0();
    const endOfWeek = addDays(t0, (7 - t0.getDay()) % 7);
    const g = { earlier: [], today: [], tomorrow: [], week: [], later: [] };
    const dateOf = (t) => t.due_date || (t.reminder_at || '').slice(0, 10);
    for (const t of tasks) {
      const d = parseYmd(dateOf(t));
      const diff = dayDiff(t0, d);
      if (diff < 0) g.earlier.push(t);
      else if (diff === 0) g.today.push(t);
      else if (diff === 1) g.tomorrow.push(t);
      else if (d <= endOfWeek) g.week.push(t);
      else g.later.push(t);
    }
    const byDate = (a, b) => dateOf(a).localeCompare(dateOf(b)) || a.position - b.position;
    return [
      ['earlier', 'Daha önce'],
      ['today', 'Bugün'],
      ['tomorrow', 'Yarın'],
      ['week', 'Bu hafta'],
      ['later', 'Daha sonra'],
    ]
      .filter(([k]) => g[k].length)
      .map(([k, n]) => sectionHtml(k, n, g[k].sort(byDate), true))
      .join('');
  }

  const EMPTY = {
    myday: { art: 'myday', title: 'Gününüze odaklanın', text: 'Günüm ile işlerinizi halledin; her gün yenilenen bir liste.' },
    important: { art: 'star', title: 'Önemli görevler', text: 'Görevleri yıldızla işaretleyin; burada görünsünler.' },
    planned: { art: 'calendar', title: 'Planlanan görevler', text: 'Son tarihi veya anımsatıcısı olan görevler burada görünür.' },
    all: { art: 'list', title: 'Henüz görev yok', text: 'Eklediğiniz tüm görevler burada listelenir.' },
    completed: { art: 'check', title: 'Henüz tamamlanmış görev yok', text: 'Tamamladığınız görevler burada toplanır.' },
    search: { art: 'search', title: 'Aradığınızı bulamadık', text: 'Farklı bir anahtar sözcük deneyin.' },
    vault: {
      art: 'key',
      title: 'Henüz parola yok',
      text: 'Aşağıdan bir kayıt ekleyin. Kayıtlar ana parolanızla şifrelenip yalnızca bu bilgisayarda saklanır.',
    },
  };
  function emptyArt(kind) {
    const bg = '<circle cx="66" cy="66" r="58" style="fill:var(--accent);opacity:.13"/>';
    const stroke = 'stroke:var(--accent);stroke-width:4;stroke-linecap:round;stroke-linejoin:round';
    const card = `fill:var(--card);${stroke}`;
    const arts = {
      myday: `<rect x="32" y="38" width="68" height="60" rx="8" style="${card}"/><path d="M32 55h68M50 30v14M82 30v14" style="fill:none;${stroke}"/><circle cx="66" cy="77" r="8" style="fill:#f2b33d"/><path d="M66 63v-3M66 94v-3M52 77h-3M83 77h-3M56 67l-2-2M78 89l-2-2M56 87l-2 2M78 65l-2 2" style="fill:none;stroke:#f2b33d;stroke-width:3;stroke-linecap:round"/>`,
      star: `<path d="M66 30l10.6 21.5 23.7 3.4-17.2 16.7 4.1 23.6L66 84 44.8 95.2l4.1-23.6-17.2-16.7 23.7-3.4z" style="${card}"/>`,
      calendar: `<rect x="32" y="38" width="68" height="60" rx="8" style="${card}"/><path d="M32 55h68M50 30v14M82 30v14" style="fill:none;${stroke}"/><path d="M48 70h6M63 70h6M78 70h6M48 83h6M63 83h6" style="fill:none;${stroke}"/>`,
      check: `<circle cx="66" cy="66" r="32" style="${card}"/><path d="M52 67l10 10 19-21" style="fill:none;${stroke};stroke-width:5"/>`,
      search: `<circle cx="60" cy="60" r="24" style="${card}"/><path d="M78 78l18 18" style="fill:none;${stroke};stroke-width:6"/>`,
      list: `<rect x="38" y="30" width="56" height="72" rx="6" style="${card}"/><path d="M50 50h32M50 64h32M50 78h20" style="fill:none;${stroke}"/>`,
      bulb: `<path d="M66 32c-14 0-25 11-25 25 0 9 5 15 10 20 3 3 4 6 4 10h22c0-4 1-7 4-10 5-5 10-11 10-20 0-14-11-25-25-25z" style="${card}"/><path d="M56 97h20M59 104h14" style="fill:none;${stroke}"/>`,
      key: `<circle cx="48" cy="66" r="17" style="${card}"/><circle cx="48" cy="66" r="5" style="fill:none;${stroke}"/><path d="M65 66h36M92 66v11M82 66v8" style="fill:none;${stroke}"/>`,
      lock: `<path d="M50 60V48a16 16 0 0 1 32 0v12" style="fill:none;${stroke}"/><rect x="38" y="58" width="56" height="42" rx="7" style="${card}"/><circle cx="66" cy="76" r="5" style="fill:var(--accent)"/><path d="M66 80v9" style="fill:none;${stroke}"/>`,
    };
    return `<svg viewBox="0 0 132 132" aria-hidden="true">${bg}${arts[kind] || arts.list}</svg>`;
  }

  function renderTasks() {
    const vt = S.view.type;
    if (vt === 'vault') return renderVault();
    delete $('#taskList').dataset.vmode;
    const prefs = viewPrefs();
    const tasks = S.tasks;
    let html = '';

    if (vt === 'planned') {
      html = renderPlanned(tasks);
    } else if (vt === 'all') {
      html = groupByList(tasks.filter((t) => !t.completed));
      const done = tasks.filter((t) => t.completed);
      if (done.length && prefs.show_completed) html += sectionHtml('completed', 'Tamamlanan', done, true, false);
    } else if (vt === 'completed') {
      html = groupByList(tasks);
    } else {
      const showList = vt !== 'list';
      const open = sortTasks(tasks.filter((t) => !t.completed), prefs);
      const done = tasks
        .filter((t) => t.completed)
        .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
      html = open.map((t) => taskHtml(t, showList)).join('');
      if (done.length && (prefs.show_completed || vt === 'search')) {
        html += sectionHtml('completed', 'Tamamlanan', done, showList, true);
      }
    }

    $('#taskList').innerHTML = html;
    const empty = $('#emptyState');
    const e = !html && EMPTY[vt];
    empty.classList.toggle('hidden', !e);
    empty.innerHTML = e
      ? `<div class="empty-card">${emptyArt(e.art)}<div class="empty-title">${esc(e.title)}</div><div class="empty-text">${esc(e.text)}</div></div>`
      : '';
  }

  function markSelection() {
    $$('.task').forEach((r) => r.classList.toggle('selected', +r.dataset.id === S.selectedId));
  }

  // =====================================================================
  // Görev ekleme çubuğu
  // =====================================================================
  function renderAddBar() {
    const vt = S.view.type;
    const vault = vt === 'vault';
    $('#addWrap').classList.toggle('hidden', vt === 'completed' || vt === 'search' || (vault && !S.vault.unlocked));
    const addInput = $('#addInput');
    addInput.placeholder = vault ? 'Parola ekle (ör. site veya uygulama adı)' : 'Görev ekle';
    addInput.setAttribute('aria-label', vault ? 'Parola ekle' : 'Görev ekle');
    $('.add-tool-group').classList.toggle('hidden', vault);
    const o = S.addOpts;
    const set = (k, label) => {
      const b = $(`.add-tool[data-add="${k}"]`);
      b.classList.toggle('set', !!label);
      $('.add-tool-label', b).textContent = label || '';
    };
    set('due', o.due_date ? relDay(o.due_date) : '');
    set('reminder', o.reminder_at ? `${relDay(o.reminder_at.slice(0, 10))} ${o.reminder_at.slice(11, 16)}` : '');
    set('repeat', o.repeat_rule ? repeatText(o.repeat_rule) : '');
    $('#addTask').classList.toggle('has-opts', !!(o.due_date || o.reminder_at || o.repeat_rule));
    $('#addSubmit').disabled = !$('#addInput').value.trim();
  }

  async function submitAdd() {
    const input = $('#addInput');
    const title = input.value.trim().replace(/\s+/g, ' ');
    if (!title) return;
    const vt = S.view.type;
    if (vt === 'vault') {
      input.value = '';
      renderAddBar();
      const e = await call('vault_create', { entry: { title } });
      await loadVault();
      renderAll();
      await selectVault(e.id);
      $('#vf-username')?.focus();
      return;
    }
    const o = S.addOpts;
    const payload = {
      list_id: vt === 'list' ? S.view.listId : null,
      title,
      important: vt === 'important',
      my_day: vt === 'myday',
      due_date: o.due_date ?? (vt === 'planned' ? S.today : null),
      reminder_at: o.reminder_at ?? null,
      repeat_rule: o.repeat_rule ?? null,
    };
    input.value = '';
    S.addOpts = {};
    renderAddBar();
    await call('create_task', { input: payload });
    await refresh();
    input.focus();
  }

  // =====================================================================
  // Sağ panel
  // =====================================================================
  function renderPanel() {
    const p = $('#panel');
    const kind = S.panel;
    p.classList.toggle('hidden', !kind);
    p.dataset.kind = kind || '';
    if (kind === 'detail') renderDetail(p);
    else if (kind === 'suggest') renderSuggest(p);
    else if (kind === 'settings') renderSettings(p);
    else if (kind === 'vault') renderVaultDetail(p);
    else p.innerHTML = '';
    $('#btnSuggestions').classList.toggle('active', kind === 'suggest');
  }

  function withFocusKept(root, fn) {
    const a = document.activeElement;
    let key = null;
    let val = null;
    let sel = null;
    if (a && root.contains(a) && a.dataset && a.dataset.fk) {
      key = a.dataset.fk;
      val = a.value;
      try {
        sel = [a.selectionStart, a.selectionEnd];
      } catch {}
    }
    fn();
    if (key) {
      const n = root.querySelector(`[data-fk="${CSS.escape(key)}"]`);
      if (n) {
        if (val != null) n.value = val;
        n.focus();
        if (sel && n.setSelectionRange) {
          try {
            n.setSelectionRange(sel[0], sel[1]);
          } catch {}
        }
      }
    }
  }
  const autosize = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  };

  function dRow(act, glyph, label, { sub = '', cls = '', clear = '', clearTitle = '' } = {}) {
    return `<div class="d-row ${cls}" role="button" tabindex="0" data-act="${act}">
      ${ic(glyph)}
      <span class="d-lbls"><span>${esc(label)}</span>${sub ? `<span class="d-sub">${esc(sub)}</span>` : ''}</span>
      ${clear ? `<button class="d-x" data-act="${clear}" title="${esc(clearTitle)}" aria-label="${esc(clearTitle)}">${ic(G.close)}</button>` : ''}
    </div>`;
  }
  const fmtSize = (n) =>
    n < 1024
      ? `${n} B`
      : n < 1048576
        ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',')} KB`
        : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;

  function renderDetail(p) {
    const d = S.detail;
    if (!d) {
      p.innerHTML = '';
      return;
    }
    const reminder = d.reminder_at
      ? dRow('reminder', G.bell, `Anımsat: ${d.reminder_at.slice(11, 16)}`, {
          sub: relDayLong(d.reminder_at.slice(0, 10)),
          cls: parseDt(d.reminder_at) < new Date() ? '' : 'active',
          clear: 'reminder-clear',
          clearTitle: 'Anımsatıcıyı kaldır',
        })
      : dRow('reminder', G.bell, 'Bana anımsat');
    let due = dRow('due', G.calendar, 'Son tarih ekle');
    if (d.due_date) {
      const diff = dayDiff(today0(), parseYmd(d.due_date));
      due = dRow('due', G.calendar, `Son tarih: ${relDayLong(d.due_date)}`, {
        cls: !d.completed && diff < 0 ? 'overdue' : 'active',
        clear: 'due-clear',
        clearTitle: 'Son tarihi kaldır',
      });
    }
    const repeat = d.repeat_rule
      ? dRow('repeat', G.repeat, repeatText(d.repeat_rule), { cls: 'active', clear: 'repeat-clear', clearTitle: 'Yinelemeyi kaldır' })
      : dRow('repeat', G.repeat, 'Yinele');
    const myDay = d.in_my_day
      ? `<div class="d-row active">${ic(G.sun)}<span class="d-lbls">Günüm'e eklendi</span><button class="d-x" data-act="myday-off" title="Günüm'den kaldır" aria-label="Günüm'den kaldır">${ic(G.close)}</button></div>`
      : dRow('myday-on', G.sun, "Günüm'e ekle");
    const cats = d.categories.length
      ? `<div class="d-row" role="button" tabindex="0" data-act="category">${ic(G.tag)}<span class="d-cats">${d.categories
          .map((c) => `<span class="cat-pill cat-${esc(c)}">${esc(catName(c))}</span>`)
          .join('')}</span></div>`
      : dRow('category', G.tag, 'Kategori seçin');
    const atts = d.attachments
      .map((a) => {
        const dot = a.name.lastIndexOf('.');
        const ext = dot > 0 ? a.name.slice(dot + 1, dot + 5) : '';
        return `<div class="att" data-att="${a.id}" title="Açmak için tıklayın">
          <div class="att-badge">${ext ? esc(ext) : ic(G.doc)}</div>
          <div class="att-info"><div class="att-name">${esc(a.name)}</div><div class="att-size">${fmtSize(a.size)}</div></div>
          <button class="d-x" data-act="att-del" title="Dosyayı kaldır" aria-label="Dosyayı kaldır">${ic(G.close)}</button>
        </div>`;
      })
      .join('');
    const steps = d.steps
      .map(
        (s) => `<div class="step${s.completed ? ' done' : ''}" data-step="${s.id}">
          ${checkHtml(s.completed, 'step-toggle')}
          <input class="step-title" data-fk="step-${s.id}" value="${esc(s.title)}" maxlength="255" spellcheck="false" aria-label="Adım">
          <button class="icon-btn" data-act="step-menu" title="Adım seçenekleri" aria-label="Adım seçenekleri">${ic(G.more)}</button>
        </div>`
      )
      .join('');
    const footer = d.completed && d.completed_at
      ? `Tamamlandı: ${relDayLong(d.completed_at.slice(0, 10))}`
      : `Oluşturulma: ${relDayLong(d.created_at.slice(0, 10))}`;

    withFocusKept(p, () => {
      p.innerHTML = `
        <div class="p-scroll">
          <div class="p-card">
            <div class="d-title-row">
              ${checkHtml(d.completed, 'complete')}
              <textarea class="d-title${d.completed ? ' done' : ''}" data-fk="title" rows="1" maxlength="255" spellcheck="false" aria-label="Görev adı">${esc(d.title)}</textarea>
              ${starHtml(d.important, 'important')}
            </div>
            <div class="d-steps">${steps}</div>
            <div class="d-add-step">${ic(G.add)}<input class="add-step-input" data-fk="addstep" placeholder="${d.steps.length ? 'Sonraki adım' : 'Adım ekle'}" maxlength="255" spellcheck="false" aria-label="Adım ekle"></div>
          </div>
          <div class="p-card">${myDay}</div>
          <div class="p-card">${reminder}${due}${repeat}</div>
          <div class="p-card">${cats}</div>
          <div class="p-card">${atts}${dRow('file', G.attach, 'Dosya ekle')}</div>
          <div class="p-card d-note">
            <textarea class="note-input" data-fk="note" placeholder="Not ekle" maxlength="20000" aria-label="Not">${esc(d.note)}</textarea>
            ${d.note ? `<div class="d-note-meta">Güncelleştirme: ${esc(relStamp(d.updated_at))}</div>` : ''}
          </div>
        </div>
        <div class="p-footer">
          <button class="icon-btn" data-act="close" title="Ayrıntı görünümünü gizle" aria-label="Ayrıntı görünümünü gizle">${ic(G.paneClose)}</button>
          <span>${esc(footer)}</span>
          <button class="icon-btn danger" data-act="delete" title="Görevi sil" aria-label="Görevi sil">${ic(G.del)}</button>
        </div>`;
    });
    autosize($('.d-title', p));
  }

  function renderSuggest(p) {
    const groups = S.suggest || [];
    const item = (t) => `<div class="sg-item" data-id="${t.id}">
        <div class="sg-body">
          <div class="sg-name">${esc(t.title)}</div>
          <div class="sg-meta">${esc(t.list_name)}${
            t.due_date ? ` · <span class="${t.due_date < S.today ? 'overdue' : ''}">${esc(relDay(t.due_date))}</span>` : ''
          }</div>
        </div>
        <button class="icon-btn sg-add" data-act="sg-add" title="Günüm'e ekle" aria-label="Günüm'e ekle">${ic(G.add)}</button>
      </div>`;
    p.innerHTML = `
      <div class="p-head-row"><h2>Öneriler</h2><button class="icon-btn" data-act="close" title="Kapat" aria-label="Kapat">${ic(G.close)}</button></div>
      <div class="p-scroll">${
        groups.length
          ? groups.map((g) => `<div class="sg-group"><div class="sg-title">${esc(g.title)}</div>${g.items.map(item).join('')}</div>`).join('')
          : `<div class="sg-empty">${emptyArt('bulb').replace('<svg', '<svg width="110" height="110"')}<br><b>Şimdilik öneri yok</b><br>Son tarihi yaklaşan, gecikmiş veya yakın zamanda eklenen görevler burada görünür.</div>`
      }</div>`;
  }

  function renderSettings(p) {
    const sw = (key, label, def) => `<div class="st-row">
        <label for="st-${key}">${esc(label)}</label>
        <span class="toggle"><input type="checkbox" id="st-${key}" data-setting="${key}" ${flag(key, def) ? 'checked' : ''}><span></span></span>
      </div>`;
    const mode = setting('theme_mode', 'system');
    const radio = (v, label) =>
      `<label class="st-radio"><input type="radio" name="theme_mode" value="${v}" ${mode === v ? 'checked' : ''}><span>${esc(label)}</span></label>`;
    const lockMin = vaultLockMinutes();
    const lockOpts = [
      [1, '1 dakika sonra'],
      [5, '5 dakika sonra'],
      [15, '15 dakika sonra'],
      [30, '30 dakika sonra'],
      [0, 'Hiçbir zaman'],
    ]
      .map(([v, label]) => `<option value="${v}" ${v === lockMin ? 'selected' : ''}>${esc(label)}</option>`)
      .join('');
    // Ayarlar zaten açıksa yeniden çizimde kaydırma konumu korunsun.
    const scroll = $('.st-section', p) ? $('.p-scroll', p)?.scrollTop || 0 : 0;
    withFocusKept(p, () => {
      p.innerHTML = `
      <div class="p-head-row"><h2>Ayarlar</h2><button class="icon-btn" data-act="close" title="Kapat" aria-label="Kapat">${ic(G.close)}</button></div>
      <div class="p-scroll">
        <div class="st-section"><h3>Profil</h3><div class="p-card">
          <div class="st-row"><input class="st-input" id="st-name" data-fk="st-name" value="${esc(setting('user_name', '') || S.userName)}" maxlength="60" placeholder="Adınız" aria-label="Adınız"></div>
        </div></div>
        <div class="st-section"><h3>Genel</h3><div class="p-card">
          ${sw('confirm_delete', 'Silmeden önce onayla', true)}
          ${sw('add_to_top', 'Yeni görevleri en üste ekle', true)}
          ${sw('star_to_top', 'Yıldızlı görevleri en üste taşı', true)}
          ${sw('play_sound', 'Tamamlama sesini çal', true)}
          ${sw('myday_due_today', "Bugün son tarihli görevleri Günüm'de göster", false)}
        </div></div>
        <div class="st-section"><h3>Tema</h3><div class="p-card">
          ${radio('light', 'Açık tema')}${radio('dark', 'Koyu tema')}${radio('system', IS_MAC ? 'macOS temamı kullan' : 'Windows temamı kullan')}
        </div></div>
        <div class="st-section"><h3>Akıllı listeler</h3><div class="p-card">
          ${sw('smart_important', 'Önemli', true)}
          ${sw('smart_planned', 'Planlanan', true)}
          ${sw('smart_all', 'Tümü', false)}
          ${sw('smart_completed', 'Tamamlanan', false)}
          ${sw('auto_hide_empty', 'Boş akıllı listeleri otomatik olarak gizle', false)}
        </div></div>
        <div class="st-section"><h3>Bildirimler</h3><div class="p-card">
          ${sw('reminders', 'Anımsatıcı bildirimleri', true)}
        </div></div>
        <div class="st-section"><h3>Parolalar</h3><div class="p-card">
          ${sw('show_vault', 'Kenar çubuğunda göster', true)}
          <div class="st-row"><label for="st-vault-lock">Otomatik kilitle</label>
            <select class="st-select" id="st-vault-lock" data-setting-select="vault_lock_minutes">${lockOpts}</select></div>
          ${S.vault.initialized ? '<div class="st-row"><span>Ana parola</span><button class="btn" data-act="vault-master">Değiştir</button></div>' : ''}
        </div></div>
        <div class="st-section"><h3>Yedekleme</h3><div class="p-card">
          <div class="st-row"><span>Tüm verileri yedekle</span><button class="btn" data-act="backup-export">Yedek al</button></div>
          <div class="st-row"><span>Yedekten geri yükle</span><button class="btn" data-act="backup-import">Geri yükle</button></div>
          <div class="st-note"><b>${S.settings.last_backup ? `Son yedek: ${esc(fmtStamp(S.settings.last_backup))}` : 'Henüz yedek alınmadı.'}</b><br>
            Yedek; listeleri, görevleri, ekleri, ayarları ve parolaları (şifreli olarak) içerir. Başka bir bilgisayarda geri yükleyerek kaldığınız yerden devam edebilirsiniz.</div>
        </div></div>
        <div class="st-section"><h3>Veriler</h3><div class="p-card">
          <div class="st-row"><span>Yerel SQLite veritabanı</span><button class="btn" data-act="open-data">Klasörü aç</button></div>
          <div class="st-path">${esc(S.dataDir)}${S.dataDir.includes('\\') ? '\\' : '/'}yapilacaklar.db</div>
        </div></div>
        <div class="st-section"><h3>Hakkında</h3><div class="p-card"><div class="st-about">
          <b>Yapılacaklar 1.2.0</b><br>Rust, Tauri ve SQLite ile geliştirildi. Verileriniz yalnızca bu bilgisayarda saklanır.<br><br>
          <b>Klavye kısayolları</b><br>${kbd('N')}: Yeni görev · ${kbd('L')}: Yeni liste · ${kbd('F')}: Ara<br>${kbd('D')}: Tamamla · ${kbd('T')}: Günüm · ${kbd('I')}: Önemli<br>${DEL_KEY}: Görevi sil · Esc: Paneli kapat · ${kbd('P')}: Yazdır
        </div></div></div>
      </div>`;
    });
    $('.p-scroll', p).scrollTop = scroll;
  }

  async function selectTask(id) {
    S.selectedId = id;
    S.panel = 'detail';
    await loadDetail();
    markSelection();
    renderPanel();
  }
  function clearVaultSel() {
    S.vaultSel = null;
    S.vaultShowPass = false;
    markVaultSelection();
  }
  function closePanel() {
    S.panel = null;
    S.selectedId = null;
    S.detail = null;
    clearVaultSel();
    markSelection();
    renderPanel();
  }
  async function toggleSuggest() {
    if (S.panel === 'suggest') return closePanel();
    S.selectedId = null;
    S.detail = null;
    clearVaultSel();
    await loadSuggest();
    S.panel = 'suggest';
    markSelection();
    renderPanel();
  }
  function toggleSettings() {
    if (S.panel === 'settings') return closePanel();
    S.selectedId = null;
    S.detail = null;
    clearVaultSel();
    S.panel = 'settings';
    markSelection();
    renderPanel();
  }

  // =====================================================================
  // İşlemler
  // =====================================================================
  async function navigate(view) {
    await finishTitleEdit(true);
    S.view = { type: view.type, listId: view.listId ?? null };
    if (view.type !== 'search') {
      $('#searchInput').value = '';
      S.query = '';
      updateSearchBtn();
    }
    S.selectedId = null;
    S.detail = null;
    S.vaultSel = null;
    S.vaultShowPass = false;
    S.vaultQuery = '';
    if (S.panel === 'detail' || S.panel === 'vault' || (S.panel === 'suggest' && view.type !== 'myday')) S.panel = null;
    S.addOpts = {};
    if (view.type !== 'search') store.set('lastView', S.view);
    await loadTasks();
    renderAll();
    $('#taskArea').scrollTop = 0;
    if (narrowQuery.matches) setSidebar(false);
  }

  async function patchTask(id, patch) {
    const r = await call('update_task', { id, patch });
    await refresh();
    return r;
  }

  async function toggleComplete(id) {
    const t = findTask(id);
    if (!t) return;
    const done = !t.completed;
    if (done) {
      if (flag('play_sound', true)) playDing();
      const row = $(`#taskList .task[data-id="${id}"]`);
      if (row) {
        row.classList.add('completing');
        await sleep(320);
      }
    }
    await patchTask(id, { completed: done });
  }

  async function deleteTask(id) {
    const t = findTask(id);
    if (!t) return;
    if (flag('confirm_delete', true)) {
      const ok = await confirmDialog({
        title: `"${t.title}" kalıcı olarak silinecek.`,
        message: 'Bu işlemi geri alamazsınız.',
        ok: 'Görevi sil',
      });
      if (!ok) return;
    }
    await call('delete_task', { id });
    if (S.selectedId === id) {
      S.selectedId = null;
      S.detail = null;
      if (S.panel === 'detail') S.panel = null;
    }
    await refresh();
  }

  async function newList(groupId = null) {
    const l = await call('create_list', { name: null });
    await refreshState();
    if (groupId != null) await applySidebarMove({ kind: 'list', id: l.id }, { type: 'into', id: groupId }, false);
    await refreshState();
    await navigate({ type: 'list', listId: l.id });
    startTitleEdit();
  }

  async function newGroup() {
    const g = await call('create_group', { name: null });
    await refresh();
    startGroupRename(g.id);
  }

  async function deleteList(id) {
    const l = S.lists.find((x) => x.id === id);
    if (!l) return;
    const ok = await confirmDialog({
      title: `"${l.name}" kalıcı olarak silinecek.`,
      message: 'Bu listeyi ve içindeki tüm görevleri silme işlemini geri alamazsınız.',
      ok: 'Listeyi sil',
    });
    if (!ok) return;
    await call('delete_list', { id });
    if (S.view.type === 'list' && S.view.listId === id) S.view = { type: 'myday', listId: null };
    S.selectedId = null;
    S.detail = null;
    if (S.panel === 'detail') S.panel = null;
    await refresh();
  }

  async function duplicateList(id) {
    const l = await call('duplicate_list', { id });
    await refreshState();
    await navigate({ type: 'list', listId: l.id });
  }

  async function toggleGroup(id) {
    const g = S.groups.find((x) => x.id === id);
    if (!g) return;
    g.collapsed = !g.collapsed;
    renderSidebar();
    await call('update_group', { id, name: null, collapsed: g.collapsed });
  }

  async function ungroup(id) {
    await call('delete_group', { id });
    await refresh();
  }

  function startGroupRename(id) {
    const head = $(`[data-group-head="${id}"]`);
    const g = S.groups.find((x) => x.id === id);
    if (!head || !g) return;
    head.draggable = false;
    const label = $('.nav-label', head);
    const inp = document.createElement('input');
    inp.className = 'nav-rename';
    inp.value = g.name;
    inp.maxLength = 255;
    label.replaceWith(inp);
    inp.focus();
    inp.select();
    let done = false;
    const finish = async (save) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (save && v && v !== g.name) await call('update_group', { id, name: v, collapsed: null });
      await refresh();
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', (e) => e.stopPropagation());
  }

  async function addStep(input) {
    const title = input.value.trim();
    if (!title || !S.detail) return;
    input.value = '';
    await call('add_step', { task_id: S.detail.id, title });
    await refresh();
    const inp = $('#panel .add-step-input');
    if (inp) inp.focus();
  }

  const readB64 = (f) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(f);
    });
  async function attachFiles(files) {
    if (!S.detail || !files.length) return;
    const taskId = S.detail.id;
    for (const f of files) {
      if (f.size > 25 * 1024 * 1024) {
        toast({ title: 'Dosya çok büyük', text: `"${f.name}" 25 MB sınırını aşıyor.`, kind: 'error' });
        continue;
      }
      const data = await readB64(f);
      await call('add_attachment', { task_id: taskId, name: f.name, mime: f.type || '', data });
    }
    await refresh();
  }

  const autosaveNote = debounce(async (id, value) => {
    if (!S.detail || S.detail.id !== id || S.detail.note === value) return;
    await call('update_task', { id, patch: { note: value } });
    if (S.detail && S.detail.id === id) S.detail.note = value;
    await loadTasks();
    renderTasks();
  }, 1200);

  async function reorderTask(dragId, targetId, after) {
    const visible = sortTasks(S.tasks.filter((t) => !t.completed), viewPrefs()).map((t) => t.id);
    const ids = visible.filter((id) => id !== dragId);
    let idx = ids.indexOf(targetId);
    if (idx < 0) return;
    if (after) idx++;
    ids.splice(idx, 0, dragId);
    await call('reorder_tasks', { ids });
    await refresh();
  }

  async function dropTaskOnNav(id, nav) {
    const s = nav.dataset.smart;
    if (s === 'myday') return patchTask(id, { my_day: true });
    if (s === 'important') return patchTask(id, { important: true });
    if (s === 'planned') return patchTask(id, { due_date: S.today });
    return patchTask(id, { list_id: +nav.dataset.list });
  }

  async function applySidebarMove(d, target, doRefresh = true) {
    const tree = sidebarTree().map((e) =>
      e.kind === 'group' ? { kind: 'group', id: e.id, children: e.children.map((l) => l.id) } : { kind: 'list', id: e.id }
    );
    if (d.kind === 'list') {
      tree.forEach((e) => {
        if (e.kind === 'group') e.children = e.children.filter((x) => x !== d.id);
      });
      const i = tree.findIndex((e) => e.kind === 'list' && e.id === d.id);
      if (i >= 0) tree.splice(i, 1);
      if (target.type === 'into') {
        const g = tree.find((e) => e.kind === 'group' && e.id === target.id);
        if (g) g.children.push(d.id);
      } else if (target.type === 'end') {
        tree.push({ kind: 'list', id: d.id });
      } else {
        const off = target.type === 'after' ? 1 : 0;
        const g = tree.find((e) => e.kind === 'group' && e.children.includes(target.id));
        if (g) g.children.splice(g.children.indexOf(target.id) + off, 0, d.id);
        else {
          const k = tree.findIndex((e) => e.kind === 'list' && e.id === target.id);
          tree.splice(k < 0 ? tree.length : k + off, 0, { kind: 'list', id: d.id });
        }
      }
    } else {
      const i = tree.findIndex((e) => e.kind === 'group' && e.id === d.id);
      if (i < 0) return;
      const [g] = tree.splice(i, 1);
      const k = tree.findIndex((e) => e.kind === target.kind && e.id === target.id);
      tree.splice(k < 0 ? tree.length : k + (target.type === 'after' ? 1 : 0), 0, g);
    }
    const items = [];
    for (const e of tree) {
      if (e.kind === 'group') {
        items.push({ kind: 'group', id: e.id, group_id: null });
        e.children.forEach((id) => items.push({ kind: 'list', id, group_id: e.id }));
      } else items.push({ kind: 'list', id: e.id, group_id: null });
    }
    await call('reorder_sidebar', { items });
    if (doRefresh) await refresh();
  }

  // =====================================================================
  // Menüler
  // =====================================================================
  let menuStack = [];
  function closeMenus() {
    menuStack.forEach((m) => m.remove());
    menuStack = [];
  }
  function closeMenusAfter(m) {
    const i = menuStack.indexOf(m);
    if (i >= 0) menuStack.splice(i + 1).forEach((x) => x.remove());
    $$('.menu-item.sub-open', m).forEach((b) => b.classList.remove('sub-open'));
  }
  function positionMenu(m, pos) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = m.getBoundingClientRect();
    let x;
    let y;
    if (pos.anchor) {
      const a = pos.anchor.getBoundingClientRect();
      x = pos.align === 'right' ? a.right - r.width : a.left;
      y = a.bottom + 4;
      if (y + r.height > vh - 8) y = a.top - r.height - 4;
    } else {
      x = pos.x;
      y = pos.y;
      if (x + r.width > vw - 8) x = pos.altX != null ? pos.altX - r.width : vw - r.width - 8;
      if (y + r.height > vh - 8) y = vh - r.height - 8;
    }
    m.style.left = Math.max(8, Math.min(x, vw - r.width - 8)) + 'px';
    m.style.top = Math.max(8, y) + 'px';
  }
  function openMenu(items, pos, parent = null) {
    if (!parent) closeMenus();
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    for (const it of items) {
      if (!it) continue;
      if (it.sep) {
        m.insertAdjacentHTML('beforeend', '<div class="menu-sep"></div>');
        continue;
      }
      if (it.header) {
        m.insertAdjacentHTML('beforeend', `<div class="menu-header">${esc(it.header)}</div>`);
        continue;
      }
      if (it.el) {
        m.appendChild(it.el);
        continue;
      }
      const b = document.createElement('button');
      b.className = 'menu-item' + (it.danger ? ' danger' : '');
      b.setAttribute('role', 'menuitem');
      const lead = it.glyph
        ? ic(it.glyph)
        : it.cat
          ? `<span class="cat-dot cat-${it.cat}"></span>`
          : it.text
            ? `<span style="font-size:10px;font-weight:700;letter-spacing:-.5px">${esc(it.text)}</span>`
            : '';
      b.innerHTML = `<span class="mi-ic">${lead}</span><span class="mi-label">${esc(it.label)}</span>${
        it.hint ? `<span class="mi-hint">${esc(it.hint)}</span>` : ''
      }${it.submenu ? ic(G.chevRight, 'mi-sub') : ''}${it.checked ? ic(G.check, 'mi-check') : ''}`;
      if (it.disabled) b.disabled = true;
      b.addEventListener('mousedown', (e) => e.preventDefault());
      if (it.submenu) {
        const openSub = () => {
          if (b.classList.contains('sub-open')) return;
          closeMenusAfter(m);
          b.classList.add('sub-open');
          const r = b.getBoundingClientRect();
          const sub = typeof it.submenu === 'function' ? it.submenu() : it.submenu;
          openMenu(sub, { x: r.right + 2, y: r.top - 5, altX: r.left - 2 }, m);
        };
        b.addEventListener('mouseenter', openSub);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          openSub();
        });
      } else {
        b.addEventListener('mouseenter', () => closeMenusAfter(m));
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!it.keepOpen) closeMenus();
          it.onClick?.(b);
        });
      }
      m.appendChild(b);
    }
    $('#menuLayer').appendChild(m);
    positionMenu(m, pos);
    menuStack.push(m);
    return m;
  }
  function openPopup(el, pos) {
    closeMenus();
    return openMenu([{ el }], pos);
  }

  function datePickerEl({ initial, withTime, onSave }) {
    let sel = initial ? parseYmd(initial) : today0();
    let view = new Date(sel.getFullYear(), sel.getMonth(), 1);
    let time = withTime
      ? initial && initial.length >= 16
        ? initial.slice(11, 16)
        : (() => {
            const n = new Date();
            n.setMinutes(0, 0, 0);
            n.setHours(n.getHours() + 1);
            return hm(n);
          })()
      : null;
    const el = document.createElement('div');
    el.className = 'datepicker';
    const draw = () => {
      const offset = (view.getDay() + 6) % 7;
      const start = addDays(view, -offset);
      const t = ymd(today0());
      let cells = '';
      for (let i = 0; i < 42; i++) {
        const d = addDays(start, i);
        const cls = [d.getMonth() !== view.getMonth() ? 'other' : '', ymd(d) === ymd(sel) ? 'sel' : '', ymd(d) === t ? 'today' : '']
          .filter(Boolean)
          .join(' ');
        cells += `<button class="dp-day ${cls}" data-d="${ymd(d)}">${d.getDate()}</button>`;
      }
      el.innerHTML = `
        <div class="dp-head">
          <span class="dp-month">${MONTHS[view.getMonth()]} ${view.getFullYear()}</span>
          <button class="icon-btn" data-nav="-1" title="Önceki ay" aria-label="Önceki ay">${ic(G.chevUp)}</button>
          <button class="icon-btn" data-nav="1" title="Sonraki ay" aria-label="Sonraki ay">${ic(G.chevDown)}</button>
        </div>
        <div class="dp-grid">${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => `<span class="dp-dow">${d}</span>`).join('')}${cells}</div>
        ${withTime ? `<div class="dp-time"><label for="dpTime">Saat</label><input id="dpTime" type="time" value="${time}" step="300"></div>` : ''}
        <div class="dp-actions"><button class="btn" data-dp="cancel">İptal</button><button class="btn primary" data-dp="save">Kaydet</button></div>`;
    };
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        view = new Date(view.getFullYear(), view.getMonth() + Number(nav.dataset.nav), 1);
        return draw();
      }
      const day = e.target.closest('.dp-day');
      if (day) {
        sel = parseYmd(day.dataset.d);
        if (sel.getMonth() !== view.getMonth()) view = new Date(sel.getFullYear(), sel.getMonth(), 1);
        return draw();
      }
      const act = e.target.closest('[data-dp]');
      if (act) {
        closeMenus();
        if (act.dataset.dp === 'save') onSave(withTime ? `${ymd(sel)}T${time || '09:00'}` : ymd(sel));
      }
    });
    el.addEventListener('input', (e) => {
      if (e.target.type === 'time' && e.target.value) time = e.target.value;
    });
    el.addEventListener('dblclick', (e) => {
      const day = e.target.closest('.dp-day');
      if (day && !withTime) {
        closeMenus();
        onSave(day.dataset.d);
      }
    });
    draw();
    return el;
  }

  function repeatEditorEl(current, onSave) {
    const r = current ? parseRule(current) : { n: 1, unit: 'week', days: [((today0().getDay() + 6) % 7) + 1] };
    let days = r.days.slice();
    const el = document.createElement('div');
    el.className = 'repeat-editor';
    el.innerHTML = `
      <div class="re-row"><span>Her</span>
        <input type="number" class="re-n" min="1" max="999" value="${r.n}" aria-label="Aralık">
        <select class="re-unit" aria-label="Birim">
          <option value="day">gün</option><option value="week">hafta</option><option value="month">ay</option><option value="year">yıl</option>
        </select>
      </div>
      <div class="re-days">${[1, 2, 3, 4, 5, 6, 7]
        .map((d) => `<button class="re-day${days.includes(d) ? ' on' : ''}" data-d="${d}">${DAYS_S[d % 7]}</button>`)
        .join('')}</div>
      <div class="dp-actions"><button class="btn" data-re="cancel">İptal</button><button class="btn primary" data-re="save">Kaydet</button></div>`;
    const unitSel = $('.re-unit', el);
    unitSel.value = r.unit;
    const syncDays = () => $('.re-days', el).classList.toggle('hidden', unitSel.value !== 'week');
    syncDays();
    unitSel.addEventListener('change', syncDays);
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const day = e.target.closest('.re-day');
      if (day) {
        const d = +day.dataset.d;
        days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
        day.classList.toggle('on');
        return;
      }
      const act = e.target.closest('[data-re]');
      if (!act) return;
      closeMenus();
      if (act.dataset.re !== 'save') return;
      const n = Math.min(999, Math.max(1, parseInt($('.re-n', el).value, 10) || 1));
      const unit = unitSel.value;
      onSave(`${n}|${unit}|${unit === 'week' ? days.join(',') : ''}`);
    });
    return el;
  }

  function dueMenu(anchor, current, onPick) {
    const t = today0();
    const tm = addDays(t, 1);
    const nw = nextMonday();
    openMenu(
      [
        { header: 'Son tarih' },
        { glyph: G.calDay, label: 'Bugün', hint: DAYS_S[t.getDay()], onClick: () => onPick(ymd(t)) },
        { glyph: G.calWeek, label: 'Yarın', hint: DAYS_S[tm.getDay()], onClick: () => onPick(ymd(tm)) },
        { glyph: G.calWeek, label: 'Gelecek hafta', hint: DAYS_S[nw.getDay()], onClick: () => onPick(ymd(nw)) },
        { sep: true },
        {
          glyph: G.calendar,
          label: 'Tarih seçin',
          keepOpen: true,
          onClick: () => openPopup(datePickerEl({ initial: current, withTime: false, onSave: onPick }), { anchor }),
        },
        current && { sep: true },
        current && { glyph: G.del, label: 'Son tarihi kaldır', danger: true, onClick: () => onPick(null) },
      ],
      { anchor }
    );
  }
  function reminderMenu(anchor, current, onPick) {
    const now = new Date();
    const later = new Date(now);
    later.setMinutes(0, 0, 0);
    later.setHours(later.getHours() + 3);
    const tm = addDays(today0(), 1);
    tm.setHours(9, 0, 0, 0);
    const nw = nextMonday();
    nw.setHours(9, 0, 0, 0);
    openMenu(
      [
        { header: 'Anımsatıcı' },
        ymd(later) === ymd(now) && { glyph: G.clock, label: 'Bugün daha sonra', hint: hm(later), onClick: () => onPick(fmtDt(later)) },
        { glyph: G.calWeek, label: 'Yarın', hint: `${DAYS_S[tm.getDay()]} ${hm(tm)}`, onClick: () => onPick(fmtDt(tm)) },
        { glyph: G.calWeek, label: 'Gelecek hafta', hint: `${DAYS_S[nw.getDay()]} ${hm(nw)}`, onClick: () => onPick(fmtDt(nw)) },
        { sep: true },
        {
          glyph: G.calendar,
          label: 'Tarih ve saat seçin',
          keepOpen: true,
          onClick: () => openPopup(datePickerEl({ initial: current, withTime: true, onSave: onPick }), { anchor }),
        },
        current && { sep: true },
        current && { glyph: G.del, label: 'Anımsatıcıyı kaldır', danger: true, onClick: () => onPick(null) },
      ],
      { anchor }
    );
  }
  function repeatMenu(anchor, current, onPick) {
    const presets = [
      ['1|day|', 'Günlük', G.calDay],
      ['1|week|1,2,3,4,5', 'Hafta içi', G.calWeek],
      ['1|week|', 'Haftalık', G.calWeek],
      ['1|month|', 'Aylık', G.calendar],
      ['1|year|', 'Yıllık', G.calendar],
    ];
    openMenu(
      [
        { header: 'Yinele' },
        ...presets.map(([r, label, glyph]) => ({ glyph, label, checked: current === r, onClick: () => onPick(r) })),
        { sep: true },
        { glyph: G.edit, label: 'Özel', keepOpen: true, onClick: () => openPopup(repeatEditorEl(current, onPick), { anchor }) },
        current && { sep: true },
        current && { glyph: G.del, label: 'Yinelemeyi kaldır', danger: true, onClick: () => onPick(null) },
      ],
      { anchor }
    );
  }
  function categoryMenu(anchor, d) {
    const sel = new Set(d.categories);
    openMenu(
      [
        { header: 'Kategoriler' },
        ...CATS.map((c) => ({
          cat: c.key,
          label: c.name,
          checked: sel.has(c.key),
          keepOpen: true,
          onClick: async (btn) => {
            if (sel.has(c.key)) sel.delete(c.key);
            else sel.add(c.key);
            $('.mi-check', btn)?.remove();
            if (sel.has(c.key)) btn.insertAdjacentHTML('beforeend', ic(G.check, 'mi-check'));
            await patchTask(d.id, { categories: CATS.map((x) => x.key).filter((k) => sel.has(k)) });
          },
        })),
      ],
      { anchor }
    );
  }
  function stepMenu(anchor, sid) {
    const s = S.detail?.steps.find((x) => x.id === sid);
    if (!s) return;
    openMenu(
      [
        {
          glyph: G.completed,
          label: s.completed ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle',
          onClick: async () => {
            await call('update_step', { id: sid, title: null, completed: !s.completed });
            await refresh();
          },
        },
        {
          glyph: G.up,
          label: 'Görev olarak yükselt',
          onClick: async () => {
            await call('promote_step', { id: sid });
            await refresh();
          },
        },
        { sep: true },
        {
          glyph: G.del,
          label: 'Adımı sil',
          danger: true,
          onClick: async () => {
            await call('delete_step', { id: sid });
            await refresh();
          },
        },
      ],
      { anchor, align: 'right' }
    );
  }
  function taskMenu(id, x, y) {
    const t = findTask(id);
    if (!t) return;
    const T = today0();
    const targets = orderedLists().filter((l) => l.id !== t.list_id);
    openMenu(
      [
        { glyph: G.sun, label: t.in_my_day ? "Günüm'den kaldır" : "Günüm'e ekle", onClick: () => patchTask(id, { my_day: !t.in_my_day }) },
        {
          glyph: t.important ? G.starFill : G.star,
          label: t.important ? 'Önemli işaretini kaldır' : 'Önemli olarak işaretle',
          onClick: () => patchTask(id, { important: !t.important }),
        },
        {
          glyph: G.completed,
          label: t.completed ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle',
          onClick: () => toggleComplete(id),
        },
        { sep: true },
        { glyph: G.calDay, label: 'Bugün son tarih', onClick: () => patchTask(id, { due_date: ymd(T) }) },
        { glyph: G.calWeek, label: 'Yarın son tarih', onClick: () => patchTask(id, { due_date: ymd(addDays(T, 1)) }) },
        {
          glyph: G.calendar,
          label: 'Tarih seçin',
          keepOpen: true,
          onClick: () =>
            openPopup(datePickerEl({ initial: t.due_date, withTime: false, onSave: (v) => patchTask(id, { due_date: v }) }), { x, y }),
        },
        t.due_date && { glyph: G.close, label: 'Son tarihi kaldır', onClick: () => patchTask(id, { due_date: null }) },
        { sep: true },
        targets.length && {
          glyph: G.moveTo,
          label: 'Görevi şuraya taşı',
          submenu: () =>
            targets.map((l) => ({
              glyph: l.is_default ? G.home : G.list,
              label: l.name,
              onClick: () => patchTask(id, { list_id: l.id }),
            })),
        },
        { sep: true },
        { glyph: G.del, label: 'Görevi sil', danger: true, onClick: () => deleteTask(id) },
      ],
      { x, y }
    );
  }
  function themePickerEl() {
    const cur = viewPrefs().theme;
    const el = document.createElement('div');
    el.className = 'theme-picker';
    el.innerHTML = `<div class="tp-title">Tema</div><div class="tp-grid">${THEMES.map(
      (t) =>
        `<button class="tp-sw${t.key === cur ? ' on' : ''}" data-theme-key="${t.key}" title="${esc(t.name)}" aria-label="${esc(t.name)}" style="${
          t.img ? `background-image:url('${t.img}')` : `background:${t.color}`
        }"></button>`
    ).join('')}</div>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-theme-key]');
      if (!b) return;
      e.stopPropagation();
      $$('.tp-sw', el).forEach((x) => x.classList.toggle('on', x === b));
      setViewPrefs({ theme: b.dataset.themeKey });
    });
    return el;
  }
  function sortItems() {
    const prefs = viewPrefs();
    return SORTS.filter((s) => !(s.key === 'myday' && S.view.type === 'myday')).map((s) => ({
      glyph: s.glyph,
      text: s.text,
      label: s.label,
      checked: prefs.sort_by === s.key,
      onClick: () => setViewPrefs({ sort_by: s.key, sort_asc: true }),
    }));
  }
  function listMenu(anchor) {
    const l = currentList();
    const vt = S.view.type;
    const prefs = viewPrefs();
    const items = [];
    if (vt === 'vault') {
      if (S.vault.unlocked) {
        items.push({ glyph: G.lock, label: 'Kasayı kilitle', onClick: () => lockVault() });
        items.push({ glyph: G.edit, label: 'Ana parolayı değiştir', onClick: changeMasterDialog });
      }
      items.push({ el: themePickerEl() });
      return openMenu(items, { anchor });
    }
    if (l && !l.is_default) items.push({ glyph: G.edit, label: 'Listeyi yeniden adlandır', onClick: startTitleEdit });
    if (!['planned', 'all', 'completed'].includes(vt)) items.push({ glyph: G.sort, label: 'Sıralama ölçütü', submenu: sortItems });
    items.push({ el: themePickerEl() });
    if (['list', 'myday', 'important', 'all'].includes(vt)) {
      items.push({
        glyph: prefs.show_completed ? G.hide : G.view,
        label: prefs.show_completed ? 'Tamamlanan görevleri gizle' : 'Tamamlanan görevleri göster',
        onClick: () => setViewPrefs({ show_completed: !prefs.show_completed }),
      });
    }
    items.push({ sep: true });
    items.push({ glyph: G.print, label: 'Listeyi yazdır', onClick: () => setTimeout(() => window.print(), 120) });
    if (l) items.push({ glyph: G.copy, label: 'Listeyi çoğalt', onClick: () => duplicateList(l.id) });
    if (l && !l.is_default && S.groups.length) items.push({ glyph: G.moveTo, label: 'Listeyi şuraya taşı', submenu: () => groupTargets(l) });
    if (l && !l.is_default) items.push({ sep: true }, { glyph: G.del, label: 'Listeyi sil', danger: true, onClick: () => deleteList(l.id) });
    openMenu(items, { anchor });
  }
  function groupTargets(l) {
    const items = S.groups
      .filter((g) => g.id !== l.group_id)
      .map((g) => ({ glyph: G.group, label: g.name, onClick: () => applySidebarMove({ kind: 'list', id: l.id }, { type: 'into', id: g.id }) }));
    if (l.group_id != null) {
      items.push({ sep: true }, { glyph: G.close, label: 'Gruptan çıkar', onClick: () => applySidebarMove({ kind: 'list', id: l.id }, { type: 'end' }) });
    }
    return items;
  }
  function listCtxMenu(id, x, y) {
    const l = S.lists.find((v) => v.id === id);
    if (!l) return;
    const items = [];
    if (!l.is_default) {
      items.push({
        glyph: G.edit,
        label: 'Listeyi yeniden adlandır',
        onClick: async () => {
          await navigate({ type: 'list', listId: id });
          startTitleEdit();
        },
      });
    }
    items.push({ glyph: G.copy, label: 'Listeyi çoğalt', onClick: () => duplicateList(id) });
    if (!l.is_default && S.groups.length) items.push({ glyph: G.moveTo, label: 'Listeyi şuraya taşı', submenu: () => groupTargets(l) });
    items.push({
      glyph: G.print,
      label: 'Listeyi yazdır',
      onClick: async () => {
        await navigate({ type: 'list', listId: id });
        setTimeout(() => window.print(), 150);
      },
    });
    if (!l.is_default) items.push({ sep: true }, { glyph: G.del, label: 'Listeyi sil', danger: true, onClick: () => deleteList(id) });
    openMenu(items, { x, y });
  }
  function groupCtxMenu(id, x, y) {
    const empty = !S.lists.some((l) => l.group_id === id);
    openMenu(
      [
        { glyph: G.edit, label: 'Grubu yeniden adlandır', onClick: () => startGroupRename(id) },
        { glyph: G.add, label: 'Bu grupta yeni liste', onClick: () => newList(id) },
        { sep: true },
        empty
          ? { glyph: G.del, label: 'Grubu sil', danger: true, onClick: () => ungroup(id) }
          : { glyph: G.ungroup, label: 'Grubu çöz', onClick: () => ungroup(id) },
      ],
      { x, y }
    );
  }

  // =====================================================================
  // Parola kasası
  // Şifreleme Rust tarafındadır (`vault.rs`); arayüz yalnızca kasa açıkken
  // çözülmüş kayıtları tutar ve kilitlenince bellekten siler.
  // =====================================================================
  const fold = (s) =>
    String(s || '')
      .replace(/[İIı]/g, 'i')
      .toLocaleLowerCase('tr-TR');
  const vaultLockMinutes = () => {
    const n = parseInt(setting('vault_lock_minutes', '5'), 10);
    return Number.isFinite(n) && n >= 0 ? n : 5;
  };
  const sortEntries = (arr) =>
    arr.slice().sort((a, b) => a.title.localeCompare(b.title, 'tr', { sensitivity: 'base' }) || a.id - b.id);
  const vaultEntry = (id) => S.vault.entries.find((e) => e.id === id) || null;
  const errText = (err) => (typeof err === 'string' ? err : err?.message || String(err));

  async function loadVaultStatus() {
    const st = await call('vault_status');
    S.vault.initialized = st.initialized;
    S.vault.unlocked = st.unlocked;
    if (!st.unlocked) S.vault.entries = [];
  }
  async function loadVault() {
    await loadVaultStatus();
    if (S.vault.unlocked) S.vault.entries = sortEntries(await call('vault_list'));
    if (S.vaultSel != null && !vaultEntry(S.vaultSel)) {
      S.vaultSel = null;
      S.vaultShowPass = false;
      if (S.panel === 'vault') S.panel = null;
    }
  }
  function vaultSubtitle() {
    if (!S.vault.initialized) return '';
    if (!S.vault.unlocked) return 'Kilitli';
    const n = S.vault.entries.length;
    return n ? `${n} kayıt` : '';
  }

  const AV_COLORS = THEMES.filter((t) => t.color).map((t) => t.color);
  function avatarHtml(e, cls = '') {
    const first = Array.from(e.title.trim())[0] || '?';
    let h = 0;
    for (const c of e.title) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return `<span class="v-avatar ${cls}" style="--av:${AV_COLORS[h % AV_COLORS.length]}" aria-hidden="true">${esc(
      first.toLocaleUpperCase('tr-TR')
    )}</span>`;
  }
  function hostOf(url) {
    if (!url) return '';
    try {
      return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `https://${url}`).hostname || url;
    } catch {
      return url;
    }
  }

  function vaultLockHtml(mode) {
    const setup = mode === 'setup';
    const pw = (name, ph, ac) =>
      `<input class="st-input" type="password" name="${name}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="${ac}" spellcheck="false">`;
    return `<div class="empty v-lock"><div class="empty-card">
      ${emptyArt('lock')}
      <div class="empty-title">${setup ? 'Parola kasası oluşturun' : 'Parolalar kilitli'}</div>
      <div class="empty-text">${
        setup
          ? 'Parolalarınız bir ana parolayla şifrelenip yalnızca bu bilgisayarda saklanır. Ana parolayı unutursanız kayıtlar kurtarılamaz.'
          : 'Devam etmek için ana parolanızı girin.'
      }</div>
      <form class="v-form" data-vform="${mode}" autocomplete="off" novalidate>
        ${setup ? pw('master', 'Ana parola (en az 8 karakter)', 'new-password') + pw('confirm', 'Ana parolayı yinele', 'new-password') : pw('master', 'Ana parola', 'current-password')}
        <div class="v-err" role="alert"></div>
        <button class="btn primary" type="submit">${setup ? 'Kasayı oluştur' : 'Kilidi aç'}</button>
        ${setup ? '' : '<button class="v-link" type="button" data-vact="forgot">Ana parolamı unuttum</button>'}
      </form>
    </div></div>`;
  }

  function vaultRowHtml(e) {
    const meta = [e.username ? `<span>${esc(e.username)}</span>` : '<span class="v-muted">Kullanıcı adı yok</span>'];
    if (e.url) meta.push(`<span>${esc(hostOf(e.url))}</span>`);
    return `<div class="v-row${e.id === S.vaultSel ? ' selected' : ''}" data-vid="${e.id}" tabindex="0" role="button">
      ${avatarHtml(e)}
      <div class="task-body">
        <div class="task-title">${esc(e.title)}</div>
        <div class="task-meta">${meta.join('<span class="dot">•</span>')}</div>
      </div>
      <button class="icon-btn" data-vact="copy-user" title="Kullanıcı adını kopyala" aria-label="Kullanıcı adını kopyala">${ic(G.contact)}</button>
      <button class="icon-btn" data-vact="copy-pass" title="Parolayı kopyala" aria-label="Parolayı kopyala">${ic(G.key)}</button>
    </div>`;
  }

  function renderVault() {
    const list = $('#taskList');
    const empty = $('#emptyState');
    const v = S.vault;
    const mode = !v.initialized ? 'setup' : v.unlocked ? 'open' : 'locked';
    if (mode !== 'open') {
      empty.classList.add('hidden');
      empty.innerHTML = '';
      // Yeniden çizim, yazılmakta olan ana parolayı silmesin.
      if (list.dataset.vmode === mode) return;
      list.dataset.vmode = mode;
      list.innerHTML = vaultLockHtml(mode);
      $('input', list)?.focus();
      return;
    }
    list.dataset.vmode = mode;
    const q = fold(S.vaultQuery.trim());
    const shown = q
      ? v.entries.filter((e) => fold(e.title).includes(q) || fold(e.username).includes(q) || fold(e.url).includes(q))
      : v.entries;
    withFocusKept(list, () => {
      list.innerHTML = v.entries.length
        ? `<div class="v-search">${ic(G.search)}<input class="v-filter" data-fk="vfilter" value="${esc(S.vaultQuery)}" placeholder="Parolalarda ara" aria-label="Parolalarda ara" autocomplete="off" spellcheck="false"></div>
           ${shown.map(vaultRowHtml).join('') || '<div class="v-none">Eşleşen kayıt yok.</div>'}`
        : '';
    });
    const e = !v.entries.length && EMPTY.vault;
    empty.classList.toggle('hidden', !e);
    empty.innerHTML = e
      ? `<div class="empty-card">${emptyArt(e.art)}<div class="empty-title">${esc(e.title)}</div><div class="empty-text">${esc(e.text)}</div></div>`
      : '';
  }

  function markVaultSelection() {
    $$('#taskList .v-row').forEach((r) => r.classList.toggle('selected', +r.dataset.vid === S.vaultSel));
  }
  function selectVault(id) {
    if (S.vaultSel !== id) S.vaultShowPass = false;
    S.vaultSel = id;
    S.selectedId = null;
    S.detail = null;
    S.panel = 'vault';
    markVaultSelection();
    renderPanel();
  }

  const vBtn = (act, glyph, title, extra = '') =>
    `<button class="icon-btn" data-act="${act}" ${extra} title="${esc(title)}" aria-label="${esc(title)}">${ic(glyph)}</button>`;
  function vField(name, label, glyph, value, buttons, { type = 'text', cls = '', max = 255 } = {}) {
    return `<div class="v-field">
      <label class="v-label" for="vf-${name}">${ic(glyph)}<span>${esc(label)}</span></label>
      <div class="v-input-row">
        <input id="vf-${name}" class="v-input ${cls}" data-fk="vf-${name}" data-vf="${name}" type="${type}" value="${esc(value)}" maxlength="${max}" autocomplete="off" spellcheck="false">
        ${buttons}
      </div>
    </div>`;
  }

  function renderVaultDetail(p) {
    const e = vaultEntry(S.vaultSel);
    if (!e) {
      p.innerHTML = '';
      return;
    }
    const show = S.vaultShowPass;
    const scroll = $('.p-scroll', p)?.scrollTop || 0;
    withFocusKept(p, () => {
      p.innerHTML = `
        <div class="p-scroll">
          <div class="p-card">
            <div class="d-title-row v-title-row">
              ${avatarHtml(e, 'big')}
              <textarea class="d-title" data-fk="vf-title" data-vf="title" rows="1" maxlength="255" spellcheck="false" aria-label="Ad">${esc(e.title)}</textarea>
            </div>
          </div>
          <div class="p-card">
            ${vField('username', 'Kullanıcı adı veya e-posta', G.contact, e.username, vBtn('v-copy', G.copy, 'Kullanıcı adını kopyala', 'data-field="username"'))}
            ${vField(
              'password',
              'Parola',
              G.key,
              e.password,
              vBtn('v-toggle', show ? G.hide : G.view, show ? 'Parolayı gizle' : 'Parolayı göster') +
                vBtn('v-gen', G.shuffle, 'Güçlü parola oluştur') +
                vBtn('v-copy', G.copy, 'Parolayı kopyala', 'data-field="password"'),
              { type: show ? 'text' : 'password', cls: 'mono', max: 1024 }
            )}
            ${vField('url', 'Web sitesi', G.globe, e.url, vBtn('v-copy', G.copy, 'Adresi kopyala', 'data-field="url"'), { max: 2048 })}
          </div>
          <div class="p-card d-note">
            <textarea class="note-input" data-fk="vf-note" data-vf="note" placeholder="Not ekle" maxlength="20000" aria-label="Not">${esc(e.note)}</textarea>
          </div>
        </div>
        <div class="p-footer">
          ${vBtn('close', G.paneClose, 'Ayrıntı görünümünü gizle')}
          <span>Güncelleştirme: ${esc(relStamp(e.updated_at))}</span>
          <button class="icon-btn danger" data-act="v-delete" title="Kaydı sil" aria-label="Kaydı sil">${ic(G.del)}</button>
        </div>`;
    });
    $('.p-scroll', p).scrollTop = scroll;
    autosize($('.d-title', p));
  }

  /** Değişiklik önce yerel kayda uygulanır; böylece art arda kaydedilen alanlar birbirini ezmez. */
  async function saveVaultEntry(id, patch, { redraw = true } = {}) {
    const e = vaultEntry(id);
    if (!e) return;
    Object.assign(e, patch);
    const { title, username, password, url, note } = e;
    try {
      Object.assign(e, await call('vault_update', { id, entry: { title, username, password, url, note } }));
    } catch {
      await loadVault();
    }
    S.vault.entries = sortEntries(S.vault.entries);
    renderVault();
    renderHeader();
    if (redraw && S.panel === 'vault') renderPanel();
  }
  const autosaveVaultNote = debounce((id, value) => {
    const e = vaultEntry(id);
    if (e && e.note !== value) saveVaultEntry(id, { note: value }, { redraw: false });
  }, 1200);

  async function deleteVaultEntry(id) {
    const e = vaultEntry(id);
    if (!e) return;
    const ok = await confirmDialog({
      title: `"${e.title}" kalıcı olarak silinecek.`,
      message: 'Bu kayıttaki parola ve diğer bilgiler geri alınamaz.',
      ok: 'Kaydı sil',
    });
    if (!ok) return;
    await call('vault_delete', { id });
    if (S.vaultSel === id) {
      S.vaultSel = null;
      S.vaultShowPass = false;
      if (S.panel === 'vault') S.panel = null;
    }
    await loadVault();
    renderAll();
  }

  // Otomatik kilit: son kullanıcı etkinliğinden belirlenen süre sonra.
  let vaultTimer = null;
  let vaultActive = 0;
  function armVaultLock() {
    clearTimeout(vaultTimer);
    vaultTimer = null;
    vaultActive = Date.now();
    const min = vaultLockMinutes();
    if (S.vault.unlocked && min > 0) vaultTimer = setTimeout(() => lockVault(), min * 60000);
  }
  // Pencere arka plandayken zamanlayıcı gecikebilir; geri dönüldüğünde süreyi ayrıca denetle.
  const vaultIdle = () => {
    const min = vaultLockMinutes();
    return S.vault.unlocked && min > 0 && Date.now() - vaultActive >= min * 60000;
  };
  function onVaultActivity() {
    if (!S.vault.unlocked) return;
    if (vaultIdle()) return lockVault();
    if (Date.now() - vaultActive > 2000) armVaultLock();
  }

  async function lockVault() {
    clearTimeout(vaultTimer);
    vaultTimer = null;
    // Çözülmüş kayıtları hemen bellekten ve ekrandan kaldır.
    S.vault.unlocked = false;
    S.vault.entries = [];
    S.vaultSel = null;
    S.vaultShowPass = false;
    S.vaultQuery = '';
    if (S.panel === 'vault') S.panel = null;
    if (S.view.type === 'vault') renderAll();
    try {
      await call('vault_lock');
    } catch {}
  }

  async function onVaultSubmit(form) {
    const f = form.elements;
    const err = $('.v-err', form);
    const btn = $('button[type=submit]', form);
    const setup = form.dataset.vform === 'setup';
    const master = f.master.value;
    const fail = (msg, field = 'master') => {
      err.textContent = msg;
      f[field].focus();
      f[field].select();
    };
    if (!master) return fail('Ana parolayı girin.');
    if (setup) {
      if ([...master].length < 8) return fail('Ana parola en az 8 karakter olmalı.');
      if (master !== f.confirm.value) return fail('Parolalar eşleşmiyor.', 'confirm');
    }
    err.textContent = '';
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = setup ? 'Oluşturuluyor…' : 'Açılıyor…';
    try {
      await invoke(setup ? 'vault_setup' : 'vault_unlock', { master });
    } catch (x) {
      btn.disabled = false;
      btn.textContent = label;
      return fail(errText(x));
    }
    await loadVault();
    armVaultLock();
    renderAll();
    if (setup) toast({ title: 'Parola kasası oluşturuldu', text: 'Ana parolanızı unutmayın; kurtarılamaz.', glyph: G.key });
  }

  async function resetVault() {
    const ok = await confirmDialog({
      title: 'Parola kasası sıfırlansın mı?',
      message:
        'Ana parola olmadan kayıtlar açılamaz. Sıfırlarsanız kasadaki tüm kayıtlar kalıcı olarak silinir ve yeni bir ana parola belirlersiniz.',
      ok: 'Kasayı sıfırla',
    });
    if (!ok) return;
    await call('vault_reset');
    await loadVault();
    renderAll();
  }

  function changeMasterDialog() {
    closeMenus();
    const layer = $('#modalLayer');
    const pw = (name, label, ac) =>
      `<label class="v-mlabel">${esc(label)}<input class="st-input" type="password" name="${name}" autocomplete="${ac}" spellcheck="false"></label>`;
    layer.innerHTML = `<div class="modal-backdrop"><form class="modal" role="dialog" aria-modal="true" aria-label="Ana parolayı değiştir" autocomplete="off" novalidate>
        <h2>Ana parolayı değiştir</h2>
        <p>Kayıtlarınız yeni ana parolayla korunur. Yeni parolayı unutursanız kayıtlar kurtarılamaz.</p>
        ${pw('old', 'Mevcut ana parola', 'current-password')}
        ${pw('next', 'Yeni ana parola (en az 8 karakter)', 'new-password')}
        ${pw('confirm', 'Yeni ana parolayı yinele', 'new-password')}
        <div class="v-err" role="alert"></div>
        <div class="modal-actions"><button class="btn" type="button" data-r="0">İptal</button><button class="btn primary" type="submit">Değiştir</button></div>
      </form></div>`;
    const form = $('form', layer);
    const err = $('.v-err', form);
    const close = () => {
      layer.innerHTML = '';
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    layer.onclick = (e) => {
      if (e.target.closest('[data-r="0"]') || e.target.classList.contains('modal-backdrop')) close();
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = form.elements;
      const fail = (msg, field) => {
        err.textContent = msg;
        f[field].focus();
        f[field].select();
      };
      if (!f.old.value) return fail('Mevcut ana parolayı girin.', 'old');
      if ([...f.next.value].length < 8) return fail('Yeni ana parola en az 8 karakter olmalı.', 'next');
      if (f.next.value !== f.confirm.value) return fail('Yeni parolalar eşleşmiyor.', 'confirm');
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        await invoke('vault_change_master', { old_master: f.old.value, new_master: f.next.value });
      } catch (x) {
        btn.disabled = false;
        return fail(errText(x), 'old');
      }
      close();
      toast({ title: 'Ana parola değiştirildi', glyph: G.key, timeout: 3000 });
    });
    $('input', form).focus();
  }

  async function copyText(text, what) {
    if (!text) return toast({ title: `${what} boş`, timeout: 2500 });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast({ title: `${what} panoya kopyalandı`, glyph: G.copy, timeout: 2500 });
  }

  /** Karışması kolay karakterler (I, l, O, 0, 1) olmadan, her türden en az bir karakter içeren parola. */
  function genPassword(len = 20) {
    const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%^&*-_=+?'];
    const all = sets.join('');
    const buf = new Uint32Array(1);
    // Ret örneklemesi: mod alırken bazı karakterler daha sık çıkmasın.
    const rnd = (n) => {
      const lim = Math.floor(0x100000000 / n) * n;
      do crypto.getRandomValues(buf);
      while (buf[0] >= lim);
      return buf[0] % n;
    };
    for (;;) {
      let out = '';
      for (let i = 0; i < len; i++) out += all[rnd(all.length)];
      if (sets.every((s) => [...out].some((c) => s.includes(c)))) return out;
    }
  }

  function vaultRowMenu(id, x, y) {
    const e = vaultEntry(id);
    if (!e) return;
    openMenu(
      [
        { glyph: G.contact, label: 'Kullanıcı adını kopyala', onClick: () => copyText(e.username, 'Kullanıcı adı') },
        { glyph: G.key, label: 'Parolayı kopyala', onClick: () => copyText(e.password, 'Parola') },
        e.url && { glyph: G.globe, label: 'Adresi kopyala', onClick: () => copyText(e.url, 'Adres') },
        { sep: true },
        { glyph: G.del, label: 'Kaydı sil', danger: true, onClick: () => deleteVaultEntry(id) },
      ],
      { x, y }
    );
  }

  function onVaultListClick(e) {
    const act = e.target.closest('[data-vact]')?.dataset.vact;
    if (act === 'forgot') return resetVault();
    const row = e.target.closest('.v-row');
    const ent = row && vaultEntry(+row.dataset.vid);
    if (!ent) return;
    if (act === 'copy-user') return copyText(ent.username, 'Kullanıcı adı');
    if (act === 'copy-pass') return copyText(ent.password, 'Parola');
    selectVault(ent.id);
  }

  async function onVaultPanelClick(act, el) {
    const e = vaultEntry(S.vaultSel);
    if (!e || !act) return;
    const p = $('#panel');
    switch (act) {
      case 'v-copy': {
        const f = el.dataset.field;
        const val = $(`#vf-${f}`, p)?.value ?? e[f];
        return copyText(val, { username: 'Kullanıcı adı', password: 'Parola', url: 'Adres' }[f]);
      }
      case 'v-toggle':
        S.vaultShowPass = !S.vaultShowPass;
        return renderPanel();
      case 'v-gen': {
        if ($('#vf-password', p)?.value ?? e.password) {
          const ok = await confirmDialog({
            title: 'Parola değiştirilsin mi?',
            message: 'Mevcut parolanın yerine rastgele oluşturulmuş yeni bir parola yazılacak. Sitedeki parolanızı da değiştirmeyi unutmayın.',
            ok: 'Değiştir',
            danger: false,
          });
          if (!ok) return;
        }
        S.vaultShowPass = true;
        return saveVaultEntry(e.id, { password: genPassword() });
      }
      case 'v-delete':
        return deleteVaultEntry(e.id);
    }
  }

  // =====================================================================
  // Yedekleme
  // =====================================================================
  // `YYYY-MM-DDTHH:MM[:SS]` → "19 Aralık 2026, 14:30"
  const fmtStamp = (s) => `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}, ${s.slice(11, 16)}`;

  let backupBusy = false;
  async function withBackupBusy(fn) {
    if (backupBusy) return;
    backupBusy = true;
    $$('[data-act^="backup-"]').forEach((b) => (b.disabled = true));
    try {
      await fn();
    } catch {
      // Hata `call()` tarafından gösterildi.
    } finally {
      backupBusy = false;
      $$('[data-act^="backup-"]').forEach((b) => (b.disabled = false));
    }
  }

  // Kaydetme iletişim kutusu Rust tarafında açılır; vazgeçilirse sonuç `null`dır.
  const exportBackup = () =>
    withBackupBusy(async () => {
      const info = await call('backup_export');
      if (!info) return;
      await refreshState();
      if (S.panel === 'settings') renderPanel();
      toast({ title: 'Yedek kaydedildi', text: info.path, glyph: G.check });
    });

  function backupSummaryHtml(info) {
    const parts = [`${info.lists} liste`, `${info.tasks} görev`];
    if (info.attachments) parts.push(`${info.attachments} ek`);
    if (info.vault_entries) parts.push(`${info.vault_entries} parola`);
    return `<b>${esc(info.file_name)}</b><br>
      ${info.saved_at ? `Yedek tarihi: ${esc(fmtStamp(info.saved_at))}<br>` : ''}
      İçerik: ${esc(parts.join(', '))}<br><br>
      Bu bilgisayardaki tüm listeler, görevler, ekler, ayarlar ve parolalar yedektekilerle değiştirilecek.
      Mevcut verilerinizin bir kopyası önce veri klasörüne kaydedilir.
      ${info.vault ? '<br><br>Parolalara erişmek için yedeği aldığınızda kullandığınız ana parola gerekir.' : ''}`;
  }

  // Seçilen yedek önce doğrulanıp hazırlanır (mevcut veriye dokunulmaz), onaydan sonra geri yüklenir.
  const importBackup = () =>
    withBackupBusy(async () => {
      const info = await call('backup_import_prepare');
      if (!info) return;
      const ok = await confirmDialog({ title: 'Yedek geri yüklensin mi?', html: backupSummaryHtml(info), ok: 'Geri yükle' });
      if (!ok) {
        await invoke('backup_import_finish', { apply: false }).catch(() => {});
        return;
      }
      await call('backup_import_finish', { apply: true });
      // Arka uç kasayı kilitledi; çözülmüş kayıtlar da bellekten silinsin.
      await lockVault();
      await Promise.all([refreshState(), loadVaultStatus()]);
      await navigate({ type: 'myday' });
      toast({
        title: 'Yedek geri yüklendi',
        text: 'Önceki verilerinizin bir kopyası veri klasöründeki "yedekler" klasörüne kaydedildi.',
        glyph: G.check,
        actions: [{ label: 'Klasörü aç', onClick: () => call('open_backup_folder').catch(() => {}) }],
        timeout: 10000,
      });
    });

  // =====================================================================
  // İletişim kutusu, bildirim balonu, ses
  // =====================================================================
  // `html` verilirse `message` yerine kaçışlanmadan kullanılır; içeriği çağıran kaçışlamalıdır.
  function confirmDialog({ title, message = '', html = '', ok = 'Sil', cancel = 'İptal', danger = true }) {
    return new Promise((resolve) => {
      closeMenus();
      const layer = $('#modalLayer');
      const body = html || (message ? esc(message) : '');
      layer.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">
          <h2>${esc(title)}</h2>${body ? `<p>${body}</p>` : ''}
          <div class="modal-actions"><button class="btn" data-r="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div>
        </div></div>`;
      const done = (v) => {
        layer.innerHTML = '';
        document.removeEventListener('keydown', onKey, true);
        resolve(v);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          done(false);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          done(document.activeElement?.dataset?.r !== '0');
        }
      };
      document.addEventListener('keydown', onKey, true);
      layer.onclick = (e) => {
        const b = e.target.closest('[data-r]');
        if (b) done(b.dataset.r === '1');
        else if (e.target.classList.contains('modal-backdrop')) done(false);
      };
      $('[data-r="1"]', layer).focus();
    });
  }

  function toast({ title, text = '', kind = '', glyph = G.info, actions = [], timeout = 6000 }) {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    el.innerHTML = `${ic(glyph)}
      <div class="toast-body">
        <div class="toast-title">${esc(title)}</div>
        ${text ? `<div class="toast-text">${esc(text)}</div>` : ''}
        ${actions.length ? `<div class="toast-actions">${actions.map((a, i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}
      </div>
      <button class="icon-btn" data-close title="Kapat" aria-label="Kapat">${ic(G.close)}</button>`;
    const close = () => el.remove();
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (b) {
        actions[+b.dataset.i].onClick?.();
        close();
      } else if (e.target.closest('[data-close]')) close();
    });
    $('#toastLayer').appendChild(el);
    if (timeout) setTimeout(close, timeout);
  }

  let audioCtx = null;
  function tone(freqs, dur, gain) {
    try {
      audioCtx = audioCtx || new AudioContext();
      const t0 = audioCtx.currentTime;
      freqs.forEach((f, i) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const st = t0 + i * 0.085;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(gain, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
        o.connect(g).connect(audioCtx.destination);
        o.start(st);
        o.stop(st + dur + 0.05);
      });
    } catch {}
  }
  const playDing = () => tone([1318.5, 1975.5], 0.45, 0.09);
  const playChime = () => tone([784, 988, 1175], 0.7, 0.09);

  function onReminders(tasks) {
    if (!Array.isArray(tasks) || !tasks.length) return;
    if (flag('reminders', true)) {
      if (flag('play_sound', true)) playChime();
      for (const t of tasks) {
        toast({
          title: t.title,
          text: `Anımsatıcı · ${t.list_name}`,
          glyph: G.bell,
          timeout: 0,
          actions: [{ label: 'Tamamlandı', onClick: () => patchTask(t.id, { completed: true }) }, { label: 'Kapat' }],
        });
      }
    }
    refresh();
  }

  function updateSearchBtn() {
    $('#searchBtn').innerHTML = ic($('#searchInput').value ? G.close : G.search);
  }

  // =====================================================================
  // Olay bağlama
  // =====================================================================
  function bindAll() {
    // Kenar çubuğu
    $('#btnCollapse').addEventListener('click', () => setSidebar(false));
    $('#btnExpand').addEventListener('click', () => setSidebar(true));
    narrowQuery.addEventListener('change', fitSidebar);
    // Dar pencerede kenar çubuğunun dışına tıklanınca katmanı kapat.
    $('#app').addEventListener('mousedown', (e) => {
      if (!narrowQuery.matches || $('#app').classList.contains('sidebar-collapsed')) return;
      if (e.target.closest('.sidebar, #menuLayer, #modalLayer, #btnExpand')) return;
      setSidebar(false);
    });
    $('#btnSettings').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSettings();
    });
    $('#profile').addEventListener('click', toggleSettings);
    $('#btnNewList').addEventListener('click', () => newList());
    $('#btnNewList').title = `Yeni liste (${kbd('L')})`;
    $('#btnNewGroup').addEventListener('click', newGroup);

    const nav = $('#nav');
    nav.addEventListener('click', (e) => {
      if (e.target.closest('.nav-rename')) return;
      const gh = e.target.closest('[data-group-head]');
      if (gh) return toggleGroup(+gh.dataset.groupHead);
      const it = e.target.closest('.nav-item');
      if (!it) return;
      if (it.dataset.smart) navigate({ type: it.dataset.smart });
      else if (it.dataset.vault) navigate({ type: 'vault' });
      else navigate({ type: 'list', listId: +it.dataset.list });
    });
    nav.addEventListener('contextmenu', (e) => {
      const gh = e.target.closest('[data-group-head]');
      const it = e.target.closest('.nav-item[data-list]');
      if (gh) {
        e.preventDefault();
        groupCtxMenu(+gh.dataset.groupHead, e.clientX, e.clientY);
      } else if (it) {
        e.preventDefault();
        listCtxMenu(+it.dataset.list, e.clientX, e.clientY);
      }
    });
    nav.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.nav-item, .nav-group-head')) {
        e.preventDefault();
        e.target.click();
      }
    });

    // Arama
    const search = $('#searchInput');
    const runSearch = debounce(async () => {
      const q = search.value;
      updateSearchBtn();
      if (!q.trim()) {
        if (S.view.type === 'search') await navigate(S.prevView || { type: 'myday' });
        return;
      }
      if (S.view.type !== 'search') S.prevView = { ...S.view };
      S.query = q;
      S.view = { type: 'search', listId: null };
      S.selectedId = null;
      S.detail = null;
      S.vaultSel = null;
      S.vaultShowPass = false;
      if (S.panel === 'detail' || S.panel === 'suggest' || S.panel === 'vault') S.panel = null;
      await loadTasks();
      renderAll();
    }, 180);
    search.addEventListener('input', runSearch);
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        search.value = '';
        runSearch();
        search.blur();
      }
    });
    $('#searchBtn').addEventListener('click', () => {
      if (search.value) {
        search.value = '';
        runSearch();
      }
      search.focus();
    });

    // Başlık
    $('#listTitle').addEventListener('click', startTitleEdit);
    const ti = $('#titleInput');
    ti.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finishTitleEdit(true);
      if (e.key === 'Escape') finishTitleEdit(false);
    });
    ti.addEventListener('blur', () => finishTitleEdit(true));
    $('#btnListMenu').addEventListener('click', (e) => listMenu(e.currentTarget));
    $('#btnSort').addEventListener('click', (e) =>
      openMenu([{ header: 'Sıralama ölçütü' }, ...sortItems()], { anchor: e.currentTarget, align: 'right' })
    );
    $('#btnSuggestions').addEventListener('click', toggleSuggest);
    $('#btnLock').addEventListener('click', () => lockVault());
    $('#sortChip').addEventListener('click', (e) => {
      const b = e.target.closest('[data-chip]');
      if (!b) return;
      if (b.dataset.chip === 'reverse') setViewPrefs({ sort_asc: !viewPrefs().sort_asc });
      else setViewPrefs({ sort_by: 'manual', sort_asc: true });
    });

    // Görev listesi
    const list = $('#taskList');
    list.addEventListener('click', (e) => {
      if (S.view.type === 'vault') return onVaultListClick(e);
      const sh = e.target.closest('.section-head');
      if (sh) {
        const sec = sh.parentElement;
        const open = !sec.classList.contains('open');
        sec.classList.toggle('open', open);
        sh.setAttribute('aria-expanded', open);
        S.openSections[sec.dataset.sec] = open;
        store.set('openSections', S.openSections);
        return;
      }
      const row = e.target.closest('.task');
      if (!row) return;
      const id = +row.dataset.id;
      if (e.target.closest('.check')) return toggleComplete(id);
      if (e.target.closest('.star')) {
        const t = findTask(id);
        return t && patchTask(id, { important: !t.important });
      }
      selectTask(id);
    });
    list.addEventListener('contextmenu', (e) => {
      const vrow = e.target.closest('.v-row');
      if (vrow) {
        e.preventDefault();
        return vaultRowMenu(+vrow.dataset.vid, e.clientX, e.clientY);
      }
      const row = e.target.closest('.task');
      if (!row) return;
      e.preventDefault();
      taskMenu(+row.dataset.id, e.clientX, e.clientY);
    });
    // Parola kasası: kilit formu ve kayıt süzgeci
    list.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.target.closest('.v-form');
      if (form) onVaultSubmit(form);
    });
    list.addEventListener('input', (e) => {
      if (!e.target.classList.contains('v-filter')) return;
      S.vaultQuery = e.target.value;
      renderVault();
    });
    list.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t.classList.contains('v-filter') && e.key === 'Escape' && t.value) {
        e.stopPropagation();
        t.value = '';
        S.vaultQuery = '';
        renderVault();
        return;
      }
      if (t.classList.contains('v-row') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        selectVault(+t.dataset.vid);
      }
    });
    list.addEventListener('keydown', (e) => {
      const row = e.target.closest('.task');
      if (row && e.target === row && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        selectTask(+row.dataset.id);
      }
    });

    // Görev ekleme
    const addTask = $('#addTask');
    const addInput = $('#addInput');
    addInput.addEventListener('focus', () => addTask.classList.add('focused'));
    addInput.addEventListener('blur', () =>
      setTimeout(() => {
        if (!addTask.contains(document.activeElement) && !menuStack.length) addTask.classList.remove('focused');
      }, 150)
    );
    addInput.addEventListener('input', () => {
      $('#addSubmit').disabled = !addInput.value.trim();
    });
    addInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitAdd();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        addInput.value = '';
        S.addOpts = {};
        renderAddBar();
        addInput.blur();
      }
    });
    $('#addSubmit').addEventListener('mousedown', (e) => e.preventDefault());
    $('#addSubmit').addEventListener('click', submitAdd);
    $('#addLead').addEventListener('click', () => addInput.focus());
    $$('.add-tool').forEach((b) => {
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        const o = S.addOpts;
        const pick = (k) => (v) => {
          S.addOpts[k] = v || null;
          renderAddBar();
          addInput.focus();
        };
        addTask.classList.add('focused');
        if (b.dataset.add === 'due') dueMenu(b, o.due_date, pick('due_date'));
        else if (b.dataset.add === 'reminder') reminderMenu(b, o.reminder_at, pick('reminder_at'));
        else repeatMenu(b, o.repeat_rule, pick('repeat_rule'));
      });
    });

    // Sağ panel
    const panel = $('#panel');
    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('keydown', onPanelKey);
    panel.addEventListener('focusout', onPanelFocusOut);
    panel.addEventListener('input', onPanelInput);
    panel.addEventListener('change', onPanelChange);
    $('#fileInput').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      await attachFiles(files);
    });

    // Menülerin dışına tıklayınca kapat
    document.addEventListener(
      'mousedown',
      (e) => {
        if (menuStack.length && !e.target.closest('.menu')) closeMenus();
      },
      true
    );
    window.addEventListener('resize', closeMenus);
    $('#taskArea').addEventListener('scroll', closeMenus, { passive: true });

    // Varsayılan tarayıcı menüsünü kapat (metin alanları hariç)
    document.addEventListener('contextmenu', (e) => {
      if (!e.defaultPrevented && !e.target.closest('input, textarea')) e.preventDefault();
    });

    document.addEventListener('keydown', onGlobalKey);
    bindDragDrop();

    // Parola kasasının otomatik kilidi için kullanıcı etkinliği
    for (const ev of ['pointerdown', 'keydown', 'wheel']) {
      document.addEventListener(ev, onVaultActivity, { capture: true, passive: true });
    }
    const idleCheck = () => vaultIdle() && lockVault();
    window.addEventListener('focus', idleCheck);
    document.addEventListener('visibilitychange', idleCheck);

    darkQuery.addEventListener('change', applyMode);
    const dayCheck = () => {
      if (S.today && ymd(new Date()) !== S.today) refresh();
    };
    setInterval(dayCheck, 60000);
    window.addEventListener('focus', dayCheck);
  }

  async function onPanelClick(e) {
    const actEl = e.target.closest('[data-act]');
    const act = actEl?.dataset.act;
    if (act === 'close') return closePanel();

    if (S.panel === 'settings') {
      if (act === 'open-data') call('open_data_folder');
      if (act === 'vault-master') changeMasterDialog();
      if (act === 'backup-export') exportBackup();
      if (act === 'backup-import') importBackup();
      return;
    }
    if (S.panel === 'vault') return onVaultPanelClick(act, actEl);
    if (S.panel === 'suggest') {
      if (act === 'sg-add') {
        const id = +actEl.closest('.sg-item').dataset.id;
        await patchTask(id, { my_day: true });
      }
      return;
    }
    const d = S.detail;
    if (!d) return;
    const att = e.target.closest('.att');
    if (att && act !== 'att-del') return call('open_attachment', { id: +att.dataset.att });
    if (!act) return;
    switch (act) {
      case 'complete':
        return toggleComplete(d.id);
      case 'important':
        return patchTask(d.id, { important: !d.important });
      case 'myday-on':
        return patchTask(d.id, { my_day: true });
      case 'myday-off':
        return patchTask(d.id, { my_day: false });
      case 'reminder':
        return reminderMenu(actEl, d.reminder_at, (v) => patchTask(d.id, { reminder_at: v }));
      case 'reminder-clear':
        return patchTask(d.id, { reminder_at: null });
      case 'due':
        return dueMenu(actEl, d.due_date, (v) => patchTask(d.id, { due_date: v }));
      case 'due-clear':
        return patchTask(d.id, { due_date: null });
      case 'repeat':
        return repeatMenu(actEl, d.repeat_rule, (v) => patchTask(d.id, { repeat_rule: v }));
      case 'repeat-clear':
        return patchTask(d.id, { repeat_rule: null });
      case 'category':
        return categoryMenu(actEl, d);
      case 'file':
        return $('#fileInput').click();
      case 'att-del': {
        await call('delete_attachment', { id: +actEl.closest('.att').dataset.att });
        return refresh();
      }
      case 'step-toggle': {
        const sid = +actEl.closest('.step').dataset.step;
        const s = d.steps.find((x) => x.id === sid);
        if (!s) return;
        await call('update_step', { id: sid, title: null, completed: !s.completed });
        return refresh();
      }
      case 'step-menu':
        return stepMenu(actEl, +actEl.closest('.step').dataset.step);
      case 'delete':
        return deleteTask(d.id);
    }
  }

  function onPanelKey(e) {
    const t = e.target;
    if (S.panel === 'vault' && t.dataset.vf) {
      const note = t.dataset.vf === 'note';
      if (e.key === 'Enter' && !note) {
        e.preventDefault();
        t.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        const ent = vaultEntry(S.vaultSel);
        if (ent && !note) t.value = ent[t.dataset.vf];
        t.blur();
      }
      return;
    }
    if (t.classList.contains('d-title')) {
      if (e.key === 'Enter') {
        e.preventDefault();
        t.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        t.value = S.detail?.title || '';
        t.blur();
      }
    } else if (t.classList.contains('add-step-input')) {
      if (e.key === 'Enter') {
        e.preventDefault();
        addStep(t);
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        t.value = '';
        t.blur();
      }
    } else if (t.classList.contains('step-title')) {
      if (e.key === 'Enter') {
        e.preventDefault();
        t.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        t.blur();
      }
    } else if (t.id === 'st-name' && e.key === 'Enter') {
      t.blur();
    } else if (t.matches('[role=button]') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      t.click();
    } else if (e.key === 'Escape' && t.matches('textarea, input')) {
      e.stopPropagation();
      t.blur();
    }
  }

  async function onPanelFocusOut(e) {
    const t = e.target;
    if (S.panel === 'settings' && t.id === 'st-name') {
      const v = t.value.trim();
      if (v !== (S.settings.user_name || '')) {
        await setSetting('user_name', v);
        await refresh();
      }
      return;
    }
    if (S.panel === 'vault') {
      const f = t.dataset.vf;
      const ent = vaultEntry(S.vaultSel);
      if (!f || !ent) return;
      let v = t.value;
      if (f === 'title') {
        v = v.trim().replace(/\s+/g, ' ');
        if (!v) {
          t.value = ent.title;
          return;
        }
      }
      if (v !== ent[f]) await saveVaultEntry(ent.id, { [f]: v });
      return;
    }
    const d = S.detail;
    if (!d || S.panel !== 'detail') return;
    if (t.classList.contains('d-title')) {
      const v = t.value.trim().replace(/\s+/g, ' ');
      if (!v) t.value = d.title;
      else if (v !== d.title) await patchTask(d.id, { title: v });
    } else if (t.classList.contains('note-input')) {
      if (t.value !== d.note) await patchTask(d.id, { note: t.value });
    } else if (t.classList.contains('step-title')) {
      const sid = +t.closest('.step').dataset.step;
      const s = d.steps.find((x) => x.id === sid);
      if (!s) return;
      const v = t.value.trim();
      if (!v) {
        await call('delete_step', { id: sid });
        await refresh();
      } else if (v !== s.title) {
        await call('update_step', { id: sid, title: v, completed: null });
        await refresh();
      }
    }
  }

  function onPanelInput(e) {
    const t = e.target;
    if (S.panel === 'vault' && t.dataset.vf === 'note') return autosaveVaultNote(S.vaultSel, t.value);
    if (t.classList.contains('d-title')) autosize(t);
    else if (t.classList.contains('note-input') && S.detail) autosaveNote(S.detail.id, t.value);
  }

  async function onPanelChange(e) {
    const t = e.target;
    if (t.dataset.setting) {
      await setSetting(t.dataset.setting, t.checked ? '1' : '0');
      // Parolalar gizlenince kasa da kilitlenir.
      if (t.dataset.setting === 'show_vault' && !t.checked) {
        if (S.vault.unlocked) await lockVault();
        if (S.view.type === 'vault') await navigate({ type: 'myday' });
      }
      await refresh();
    } else if (t.dataset.settingSelect) {
      await setSetting(t.dataset.settingSelect, t.value);
      if (t.dataset.settingSelect === 'vault_lock_minutes') armVaultLock();
    } else if (t.name === 'theme_mode') {
      await setSetting('theme_mode', t.value);
      applyMode();
    }
  }

  function visibleTaskIds() {
    return $$('#taskList .task')
      .filter((r) => r.offsetParent !== null)
      .map((r) => +r.dataset.id);
  }

  function onGlobalKey(e) {
    const typing = e.target.matches('input, textarea, select, [contenteditable]');
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') {
      if (menuStack.length) return closeMenus();
      if (typing) return e.target.blur();
      if (S.panel) return closePanel();
      return;
    }
    if (e.key === 'F5') {
      e.preventDefault();
      return refresh();
    }
    if (modKey(e) && !e.altKey) {
      if (k === 'n') {
        e.preventDefault();
        const inp = $('#addInput');
        if ($('#addWrap').classList.contains('hidden')) navigate({ type: 'myday' }).then(() => $('#addInput').focus());
        else inp.focus();
        return;
      }
      if (k === 'l') {
        e.preventDefault();
        return newList();
      }
      if (k === 'f') {
        e.preventDefault();
        const vf = S.view.type === 'vault' && $('#taskList .v-filter');
        if (vf) return vf.focus();
        if (!$('#app').classList.contains('sidebar-collapsed')) $('#searchInput').focus();
        else {
          setSidebar(true);
          $('#searchInput').focus();
        }
        return;
      }
      if (k === 'p') {
        e.preventDefault();
        return window.print();
      }
      if (k === 'r') {
        e.preventDefault();
        return refresh();
      }
      if (S.selectedId && !typing) {
        const t = findTask(S.selectedId);
        if (k === 'd') {
          e.preventDefault();
          return toggleComplete(S.selectedId);
        }
        if (k === 't' && t) {
          e.preventDefault();
          return patchTask(t.id, { my_day: !t.in_my_day });
        }
        if (k === 'i' && t) {
          e.preventDefault();
          return patchTask(t.id, { important: !t.important });
        }
      }
    }
    if (typing) return;
    // Mac klavyelerindeki "delete" tuşu Backspace gönderir (⌘⌫ de kabul edilir).
    const del = e.key === 'Delete' || (IS_MAC && e.key === 'Backspace');
    if (del && S.view.type === 'vault' && S.vaultSel) return deleteVaultEntry(S.vaultSel);
    if (del && S.selectedId) return deleteTask(S.selectedId);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.ctrlKey && !e.metaKey) {
      const ids = visibleTaskIds();
      if (!ids.length) return;
      e.preventDefault();
      let i = ids.indexOf(S.selectedId);
      i = i < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      selectTask(ids[i]).then(() => $(`#taskList .task[data-id="${ids[i]}"]`)?.scrollIntoView({ block: 'nearest' }));
    }
  }

  // =====================================================================
  // Sürükle-bırak
  // =====================================================================
  let drag = null;
  const clearDropMarks = () =>
    $$('.drop-into, .drop-before, .drop-after').forEach((x) => x.classList.remove('drop-into', 'drop-before', 'drop-after'));

  function dropTarget(e) {
    const el = e.target instanceof Element ? e.target : null;
    if (!el || !drag) return null;
    const half = (node) => {
      const r = node.getBoundingClientRect();
      return e.clientY > r.top + r.height / 2;
    };
    if (drag.kind === 'task') {
      const nav = el.closest('.nav-item');
      if (nav?.dataset.vault) return null;
      if (nav) {
        const smart = nav.dataset.smart;
        if (smart && !['myday', 'important', 'planned'].includes(smart)) return null;
        if (!smart && S.view.type === 'list' && +nav.dataset.list === S.view.listId) return null;
        return { el: nav, cls: 'drop-into', apply: (d) => dropTaskOnNav(d.id, nav) };
      }
      const row = el.closest('#taskList .task');
      if (row && canReorder() && +row.dataset.id !== drag.id && !row.classList.contains('done')) {
        const after = half(row);
        return { el: row, cls: after ? 'drop-after' : 'drop-before', apply: (d) => reorderTask(d.id, +row.dataset.id, after) };
      }
      return null;
    }
    if (drag.kind === 'list') {
      const gh = el.closest('[data-group-head]');
      if (gh) return { el: gh, cls: 'drop-into', apply: (d) => applySidebarMove(d, { type: 'into', id: +gh.dataset.groupHead }) };
      const it = el.closest('.nav-item[data-list]');
      if (it && !it.dataset.default && +it.dataset.list !== drag.id) {
        const after = half(it);
        return {
          el: it,
          cls: after ? 'drop-after' : 'drop-before',
          apply: (d) => applySidebarMove(d, { type: after ? 'after' : 'before', kind: 'list', id: +it.dataset.list }),
        };
      }
      return null;
    }
    if (drag.kind === 'group') {
      let tgt = el.closest('[data-group-head]');
      let kind = 'group';
      let id;
      if (tgt) id = +tgt.dataset.groupHead;
      else {
        const it = el.closest('.nav-item[data-list]');
        if (!it || it.dataset.default) return null;
        const grp = it.closest('.nav-group');
        if (grp) {
          tgt = $('[data-group-head]', grp);
          id = +grp.dataset.group;
        } else {
          tgt = it;
          kind = 'list';
          id = +it.dataset.list;
        }
      }
      if (kind === 'group' && id === drag.id) return null;
      const after = half(tgt);
      return { el: tgt, cls: after ? 'drop-after' : 'drop-before', apply: (d) => applySidebarMove(d, { type: after ? 'after' : 'before', kind, id }) };
    }
    return null;
  }

  function bindDragDrop() {
    document.addEventListener('dragstart', (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el) return;
      if (el.closest('input, textarea')) return;
      const task = el.closest('#taskList .task');
      const li = el.closest('.nav-item[data-list]');
      const gh = el.closest('[data-group-head]');
      if (task) drag = { kind: 'task', id: +task.dataset.id, node: task };
      else if (li && !li.dataset.default) drag = { kind: 'list', id: +li.dataset.list, node: li };
      else if (gh && gh.draggable) drag = { kind: 'group', id: +gh.dataset.groupHead, node: gh };
      else {
        e.preventDefault();
        return;
      }
      closeMenus();
      drag.node.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(drag.id));
    });
    document.addEventListener('dragend', () => {
      drag?.node?.classList.remove('dragging');
      drag = null;
      clearDropMarks();
    });
    document.addEventListener('dragover', (e) => {
      if (!drag) {
        const isFile = e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
        if (!isFile) return;
        e.preventDefault();
        const inPanel = S.panel === 'detail' && e.target instanceof Element && !!e.target.closest('#panel');
        $('#panel').classList.toggle('file-over', inPanel);
        e.dataTransfer.dropEffect = inPanel ? 'copy' : 'none';
        return;
      }
      const t = dropTarget(e);
      clearDropMarks();
      if (!t) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      t.el.classList.add(t.cls);
    });
    document.addEventListener('dragleave', (e) => {
      if (!e.relatedTarget) $('#panel').classList.remove('file-over');
    });
    document.addEventListener('drop', (e) => {
      if (!drag) {
        e.preventDefault();
        $('#panel').classList.remove('file-over');
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length && S.panel === 'detail' && e.target instanceof Element && e.target.closest('#panel')) attachFiles(files);
        return;
      }
      const t = dropTarget(e);
      clearDropMarks();
      const d = drag;
      d.node?.classList.remove('dragging');
      drag = null;
      if (!t) return;
      e.preventDefault();
      t.apply(d);
    });
  }

  // =====================================================================
  // Başlatma
  // =====================================================================
  const loadScript = (src) =>
    new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = rej;
      document.head.appendChild(s);
    });

  async function boot() {
    if (window.__TAURI__?.core?.invoke) {
      invoke = window.__TAURI__.core.invoke;
      window.__TAURI__.event?.listen('reminders', (ev) => onReminders(ev.payload));
    } else {
      // Tarayıcıda önizleme: sahte arka uç (yalnızca geliştirme için).
      await loadScript('../dev/mock.js');
      invoke = window.__MOCK_INVOKE__;
    }
    bindAll();
    fitSidebar();
    await Promise.all([refreshState(), loadVaultStatus()]);
    const last = store.get('lastView', null);
    const lastOk =
      last &&
      last.type &&
      (last.type !== 'list' || S.lists.some((l) => l.id === last.listId)) &&
      (last.type !== 'vault' || flag('show_vault', true));
    if (lastOk) S.view = { type: last.type, listId: last.listId ?? null };
    await loadTasks();
    renderAll();
    updateSearchBtn();
  }

  // Geliştirme sırasında incelemek için
  window.__ypl = { S, refresh, navigate };

  boot().catch((err) => {
    console.error(err);
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div style="position:fixed;inset:auto 20px 20px auto;background:#c50f1f;color:#fff;padding:12px 16px;border-radius:8px;z-index:999">Uygulama başlatılamadı: ${esc(String(err))}</div>`
    );
  });
})();
