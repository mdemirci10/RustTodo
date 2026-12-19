/* Yalnızca tarayıcıda önizleme için sahte arka uç (kurulum paketine girmez).
   Rust komutlarının davranışını taklit eder, verileri localStorage'da tutar. */
(() => {
  'use strict';
  const KEY = 'yapilacaklar.mock.v2';
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nowStr = () => {
    const d = new Date();
    return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const today = () => ymd(new Date());
  const dayOffset = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return ymd(d);
  };
  const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
  const fold = (s) =>
    String(s || '')
      .replace(/[İIı]/g, 'i')
      .toLocaleLowerCase('tr-TR');

  let db = null;
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (v && v.lists) return v;
    } catch {}
    return seed();
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const nextId = () => db.seq++;

  function seed() {
    db = { seq: 1, lists: [], groups: [], tasks: [], steps: [], attachments: [], settings: {}, vault: null, vault_entries: [] };
    const list = (o) => {
      const l = { id: nextId(), name: '', theme: 'blue', group_id: null, position: db.lists.length, sort_by: 'manual', sort_asc: true, show_completed: true, is_default: false, ...o };
      db.lists.push(l);
      return l;
    };
    const def = list({ name: 'Görevler', is_default: true, position: 0 });
    const grp = { id: nextId(), name: 'İş', position: 3, collapsed: false };
    db.groups.push(grp);
    const market = list({ name: '🛒 Market', theme: 'green', position: 1 });
    const ev = list({ name: 'Ev', theme: 'teal', position: 2 });
    const proje = list({ name: 'Proje Atlas', theme: 'purple', group_id: grp.id, position: 4 });
    const top = list({ name: 'Toplantılar', theme: 'orange', group_id: grp.id, position: 5 });
    let pos = 0;
    const task = (o) => {
      const t = { id: nextId(), list_id: def.id, title: '', note: '', completed: false, completed_at: null, important: false, my_day: null, due_date: null, reminder_at: null, reminder_fired: false, repeat_rule: null, categories: [], position: pos++, created_at: nowStr(), updated_at: nowStr(), ...o };
      db.tasks.push(t);
      return t;
    };
    const step = (t, title, completed = false) => db.steps.push({ id: nextId(), task_id: t.id, title, completed, position: db.steps.length });
    const T = today();
    task({ title: 'Sabah koşusu', my_day: T, due_date: T, repeat_rule: '1|day|' });
    const r = task({ title: 'Çeyrek raporunu yöneticime gönder', list_id: proje.id, my_day: T, important: true, due_date: T, reminder_at: `${T}T15:00`, categories: ['red'], note: 'Satış tablosunu da ekle.' });
    step(r, 'Verileri topla', true);
    step(r, 'Grafikleri hazırla');
    step(r, 'Özet yaz');
    const m = task({ title: 'Süt, ekmek, yumurta', list_id: market.id, my_day: T });
    step(m, 'Tam yağlı süt');
    step(m, 'Ekşi mayalı ekmek');
    task({ title: 'Faturaları öde', list_id: ev.id, due_date: dayOffset(-1), categories: ['orange'] });
    task({ title: 'Diş hekimi randevusu', due_date: dayOffset(1), reminder_at: `${dayOffset(1)}T10:00` });
    task({ title: 'Sunum taslağını hazırla', list_id: proje.id, important: true, due_date: dayOffset(4) });
    task({ title: 'Haftalık değerlendirme', list_id: top.id, due_date: dayOffset(6), repeat_rule: '1|week|' });
    task({ title: 'Bitkileri sula', list_id: ev.id, my_day: T, completed: true, completed_at: nowStr() });
    task({ title: 'Kitap: Suç ve Ceza', completed: true, completed_at: `${dayOffset(-2)}T20:00:00` });
    task({ title: 'Kira sözleşmesini yenile', list_id: ev.id, due_date: dayOffset(20) });
    save();
    return db;
  }

  const byPos = (a, b) => a.position - b.position || a.id - b.id;
  const list = (id) => db.lists.find((l) => l.id === id);
  const task = (id) => {
    const t = db.tasks.find((x) => x.id === id);
    if (!t) throw 'Görev bulunamadı.';
    return t;
  };
  function out(t) {
    const l = list(t.list_id);
    const steps = db.steps.filter((s) => s.task_id === t.id);
    return {
      ...t,
      list_name: l.name,
      list_theme: l.theme,
      in_my_day: t.my_day === today(),
      steps_total: steps.length,
      steps_done: steps.filter((s) => s.completed).length,
      attachment_count: db.attachments.filter((a) => a.task_id === t.id).length,
    };
  }
  const listsOut = () =>
    db.lists
      .slice()
      .sort(byPos)
      .map((l) => ({ ...l, count: db.tasks.filter((t) => t.list_id === l.id && !t.completed).length }));
  function counts() {
    const T = today();
    const open = db.tasks.filter((t) => !t.completed);
    const dueToday = db.settings.myday_due_today === '1';
    return {
      my_day: open.filter((t) => t.my_day === T || (dueToday && t.due_date === T)).length,
      important: open.filter((t) => t.important).length,
      planned: open.filter((t) => t.due_date || t.reminder_at).length,
      all: open.length,
      completed: db.tasks.length - open.length,
    };
  }
  const newPos = () => {
    const ps = db.tasks.map((t) => t.position);
    if (!ps.length) return 0;
    return db.settings.add_to_top === '0' ? Math.max(...ps) + 1 : Math.min(...ps) - 1;
  };
  const sidebarPos = () => Math.max(0, ...db.lists.filter((l) => !l.is_default).map((l) => l.position), ...db.groups.map((g) => g.position)) + 1;
  const uniqueName = (arr, base) => {
    if (!arr.some((x) => x.name === base)) return base;
    for (let i = 1; ; i++) if (!arr.some((x) => x.name === `${base} (${i})`)) return `${base} (${i})`;
  };

  function nextDate(rule, from) {
    const [n0, unit, days0 = ''] = rule.split('|');
    const n = Math.max(1, parseInt(n0, 10) || 1);
    const days = days0 ? days0.split(',').map(Number) : [];
    const [y, m, d] = from.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (unit === 'day') dt.setDate(dt.getDate() + n);
    else if (unit === 'week' && !days.length) dt.setDate(dt.getDate() + 7 * n);
    else if (unit === 'week') {
      do dt.setDate(dt.getDate() + 1);
      while (!days.includes(((dt.getDay() + 6) % 7) + 1));
    } else if (unit === 'month') dt.setMonth(dt.getMonth() + n);
    else dt.setFullYear(dt.getFullYear() + n);
    return ymd(dt);
  }

  // Parola kasası. Önizlemede gerçek şifreleme YOKTUR: ana parola ve kayıtlar
  // localStorage'da düz metin durur. Önizlemeye gerçek parolalarınızı girmeyin.
  // Uygulamada olduğu gibi kasa her açılışta kilitli başlar.
  let vaultOpen = false;
  const chars = (s, n) => [...String(s ?? '')].slice(0, n).join('');
  const vaultStatus = () => ({ initialized: !!db.vault, unlocked: vaultOpen && !!db.vault });
  const needOpen = () => {
    if (!vaultOpen || !db.vault) throw 'Parola kasası kilitli.';
  };
  const checkMaster = (m) => {
    if ([...String(m || '')].length < 8) throw 'Ana parola en az 8 karakter olmalı.';
  };
  function vaultClean(f) {
    const title = chars(String(f.title ?? '').trim(), 255);
    if (!title) throw 'Ad boş olamaz.';
    return {
      title,
      username: chars(String(f.username ?? '').trim(), 255),
      password: chars(f.password, 1024),
      url: chars(String(f.url ?? '').trim(), 2048),
      note: chars(f.note, 20000),
    };
  }

  // Yedekleme: önizlemede dosya iletişim kutusu yoktur. "Yedek al" yedeği
  // localStorage'a (BACKUP_KEY) yazar; "Geri yükle" her zaman son alınan yedeği
  // seçilmiş sayar. Geri yüklemeden önceki veri SAFETY_KEY'de tutulur.
  const BACKUP_KEY = 'yapilacaklar.mock.yedek';
  const SAFETY_KEY = 'yapilacaklar.mock.geri-yukleme-oncesi';
  let pendingRestore = null;
  // Örnek yollar, Rust'taki gibi platforma uygun gösterilir.
  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const DATA_DIR = IS_MAC
    ? '/Users/kullanici/Library/Application Support/tr.yerel.yapilacaklar'
    : 'C:\\Users\\Kullanıcı\\AppData\\Roaming\\tr.yerel.yapilacaklar';
  const docPath = (name) => (IS_MAC ? `/Users/kullanici/Documents/${name}` : `C:\\Users\\Kullanıcı\\Documents\\${name}`);
  const backupInfo = (d, name) => ({
    path: docPath(name),
    file_name: name,
    saved_at: d.settings.last_backup ?? null,
    lists: d.lists.length,
    tasks: d.tasks.length,
    attachments: d.attachments.length,
    vault: !!d.vault,
    vault_entries: (d.vault_entries || []).length,
  });

  const H = {
    get_state: () => ({
      today: today(),
      lists: listsOut(),
      groups: db.groups.slice().sort(byPos),
      counts: counts(),
      settings: { ...db.settings },
      user_name: (db.settings.user_name || '').trim() || 'Kullanıcı',
      data_dir: DATA_DIR,
    }),
    get_tasks({ view, list_id, query }) {
      const T = today();
      let ts = db.tasks.slice().sort(byPos);
      if (view === 'myday') ts = ts.filter((t) => t.my_day === T || (db.settings.myday_due_today === '1' && !t.completed && t.due_date === T));
      else if (view === 'important') ts = ts.filter((t) => t.important);
      else if (view === 'planned') ts = ts.filter((t) => !t.completed && (t.due_date || t.reminder_at));
      else if (view === 'completed') ts = ts.filter((t) => t.completed);
      else if (view === 'list') ts = ts.filter((t) => t.list_id === list_id);
      else if (view === 'search') {
        const q = fold(query).trim();
        ts = q
          ? ts.filter((t) => fold(t.title).includes(q) || fold(t.note).includes(q) || db.steps.some((s) => s.task_id === t.id && fold(s.title).includes(q)))
          : [];
      }
      return ts.map(out);
    },
    get_task({ id }) {
      return {
        ...out(task(id)),
        steps: db.steps.filter((s) => s.task_id === id).sort(byPos),
        attachments: db.attachments.filter((a) => a.task_id === id),
      };
    },
    create_task({ input }) {
      const title = String(input.title || '').trim();
      if (!title) throw 'Ad boş olamaz.';
      const listId = input.list_id ?? db.lists.find((l) => l.is_default).id;
      const t = {
        id: nextId(), list_id: listId, title, note: '', completed: false, completed_at: null,
        important: !!input.important, my_day: input.my_day ? today() : null,
        due_date: input.due_date || (input.repeat_rule ? today() : null), reminder_at: input.reminder_at || null,
        reminder_fired: false, repeat_rule: input.repeat_rule || null, categories: [], position: newPos(),
        created_at: nowStr(), updated_at: nowStr(),
      };
      db.tasks.push(t);
      return out(t);
    },
    update_task({ id, patch }) {
      const t = task(id);
      let spawned = null;
      if (patch.title != null) t.title = patch.title.trim() || t.title;
      if (patch.note != null) t.note = patch.note;
      if (patch.important != null) t.important = patch.important;
      if (patch.my_day != null) t.my_day = patch.my_day ? today() : null;
      if ('due_date' in patch) t.due_date = patch.due_date;
      if ('reminder_at' in patch) {
        t.reminder_at = patch.reminder_at;
        t.reminder_fired = false;
      }
      if ('repeat_rule' in patch) {
        t.repeat_rule = patch.repeat_rule;
        if (t.repeat_rule && !t.due_date) t.due_date = today();
      }
      if (patch.categories) t.categories = patch.categories;
      if (patch.list_id != null && patch.list_id !== t.list_id) {
        t.position = newPos();
        t.list_id = patch.list_id;
      }
      if (patch.completed === true && !t.completed) {
        t.completed = true;
        t.completed_at = nowStr();
        if (t.repeat_rule) {
          const base = t.due_date || today();
          const next = nextDate(t.repeat_rule, base);
          const n = { ...t, id: nextId(), completed: false, completed_at: null, my_day: null, due_date: next, created_at: nowStr() };
          if (t.reminder_at) n.reminder_at = `${next}${t.reminder_at.slice(10)}`;
          db.tasks.push(n);
          db.steps.filter((s) => s.task_id === t.id).forEach((s) => db.steps.push({ ...s, id: nextId(), task_id: n.id, completed: false }));
          spawned = out(n);
        }
      } else if (patch.completed === false) {
        t.completed = false;
        t.completed_at = null;
      }
      t.updated_at = nowStr();
      return { task: out(t), spawned };
    },
    delete_task({ id }) {
      db.tasks = db.tasks.filter((t) => t.id !== id);
      db.steps = db.steps.filter((s) => s.task_id !== id);
      db.attachments = db.attachments.filter((a) => a.task_id !== id);
    },
    reorder_tasks({ ids }) {
      const slots = ids.map((id) => task(id).position).sort((a, b) => a - b);
      for (let i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1e-6;
      ids.forEach((id, i) => (task(id).position = slots[i]));
    },
    add_step({ task_id, title }) {
      const s = { id: nextId(), task_id, title: title.trim(), completed: false, position: db.steps.length };
      db.steps.push(s);
      return s;
    },
    update_step({ id, title, completed }) {
      const s = db.steps.find((x) => x.id === id);
      if (title != null) s.title = title;
      if (completed != null) s.completed = completed;
      return s;
    },
    delete_step({ id }) {
      db.steps = db.steps.filter((s) => s.id !== id);
    },
    promote_step({ id }) {
      const s = db.steps.find((x) => x.id === id);
      const parent = task(s.task_id);
      const t = H.create_task({ input: { list_id: parent.list_id, title: s.title } });
      db.steps = db.steps.filter((x) => x.id !== id);
      return t;
    },
    reorder_steps({ ids }) {
      ids.forEach((id, i) => (db.steps.find((s) => s.id === id).position = i));
    },
    add_attachment({ task_id, name, mime, data }) {
      const a = { id: nextId(), task_id, name, mime, size: Math.floor((data.length * 3) / 4), created_at: nowStr() };
      db.attachments.push(a);
      return a;
    },
    open_attachment() {
      console.info('Önizlemede dosya açılamaz.');
    },
    delete_attachment({ id }) {
      db.attachments = db.attachments.filter((a) => a.id !== id);
    },
    create_list({ name }) {
      const l = {
        id: nextId(), name: (name || '').trim() || uniqueName(db.lists, 'Adsız liste'), theme: 'blue', group_id: null,
        position: sidebarPos(), sort_by: 'manual', sort_asc: true, show_completed: true, is_default: false,
      };
      db.lists.push(l);
      return { ...l, count: 0 };
    },
    update_list({ id, patch }) {
      const l = list(id);
      for (const k of ['theme', 'sort_by', 'sort_asc', 'show_completed']) if (patch[k] != null) l[k] = patch[k];
      if (patch.name && !l.is_default) l.name = patch.name.trim();
      if ('group_id' in patch && !l.is_default) l.group_id = patch.group_id;
      return { ...l, count: 0 };
    },
    delete_list({ id }) {
      if (list(id).is_default) throw 'Varsayılan "Görevler" listesi silinemez.';
      const ids = db.tasks.filter((t) => t.list_id === id).map((t) => t.id);
      ids.forEach((tid) => H.delete_task({ id: tid }));
      db.lists = db.lists.filter((l) => l.id !== id);
    },
    duplicate_list({ id }) {
      const src = list(id);
      const l = { ...src, id: nextId(), name: uniqueName(db.lists, `${src.name} kopyası`), is_default: false, position: src.is_default ? sidebarPos() : src.position + 0.5 };
      db.lists.push(l);
      db.tasks.filter((t) => t.list_id === id).forEach((t) => {
        const n = { ...t, id: nextId(), list_id: l.id };
        db.tasks.push(n);
        db.steps.filter((s) => s.task_id === t.id).forEach((s) => db.steps.push({ ...s, id: nextId(), task_id: n.id }));
      });
      return { ...l, count: 0 };
    },
    create_group({ name }) {
      const g = { id: nextId(), name: (name || '').trim() || uniqueName(db.groups, 'Adsız grup'), position: sidebarPos(), collapsed: false };
      db.groups.push(g);
      return g;
    },
    update_group({ id, name, collapsed }) {
      const g = db.groups.find((x) => x.id === id);
      if (name) g.name = name;
      if (collapsed != null) g.collapsed = collapsed;
      return g;
    },
    delete_group({ id }) {
      db.lists.forEach((l) => {
        if (l.group_id === id) l.group_id = null;
      });
      db.groups = db.groups.filter((g) => g.id !== id);
    },
    reorder_sidebar({ items }) {
      items.forEach((it, i) => {
        if (it.kind === 'group') db.groups.find((g) => g.id === it.id).position = i + 1;
        else {
          const l = list(it.id);
          l.position = i + 1;
          l.group_id = it.group_id;
        }
      });
    },
    set_setting({ key, value }) {
      db.settings[key] = value;
    },
    open_data_folder() {},

    vault_status: vaultStatus,
    vault_setup({ master }) {
      if (db.vault) throw 'Parola kasası zaten oluşturulmuş.';
      checkMaster(master);
      db.vault = { master, created_at: nowStr() };
      db.vault_entries = [];
      vaultOpen = true;
      return vaultStatus();
    },
    vault_unlock({ master }) {
      if (!db.vault) throw 'Parola kasası henüz oluşturulmadı.';
      if (master !== db.vault.master) throw 'Ana parola yanlış.';
      vaultOpen = true;
      return vaultStatus();
    },
    vault_lock() {
      vaultOpen = false;
    },
    vault_change_master({ old_master, new_master }) {
      if (!db.vault) throw 'Parola kasası henüz oluşturulmadı.';
      if (old_master !== db.vault.master) throw 'Mevcut ana parola yanlış.';
      checkMaster(new_master);
      db.vault.master = new_master;
    },
    vault_reset() {
      db.vault = null;
      db.vault_entries = [];
      vaultOpen = false;
    },
    vault_list() {
      needOpen();
      return db.vault_entries.slice().sort((a, b) => a.id - b.id);
    },
    vault_create({ entry }) {
      needOpen();
      const e = { id: nextId(), ...vaultClean(entry), created_at: nowStr(), updated_at: nowStr() };
      db.vault_entries.push(e);
      return e;
    },
    vault_update({ id, entry }) {
      needOpen();
      const e = db.vault_entries.find((x) => x.id === id);
      if (!e) throw 'Kayıt bulunamadı.';
      Object.assign(e, vaultClean(entry), { updated_at: nowStr() });
      return e;
    },
    vault_delete({ id }) {
      needOpen();
      db.vault_entries = db.vault_entries.filter((e) => e.id !== id);
    },

    backup_export() {
      db.settings.last_backup = nowStr();
      const name = `Yapilacaklar-yedek-${today()}.db`;
      localStorage.setItem(BACKUP_KEY, JSON.stringify({ app: 'yapilacaklar', name, db }));
      return backupInfo(db, name);
    },
    backup_import_prepare() {
      pendingRestore = null;
      let b = null;
      try {
        b = JSON.parse(localStorage.getItem(BACKUP_KEY));
      } catch {}
      if (!b) throw 'Önizlemede önce "Yedek al" ile bir yedek oluşturun.';
      if (b.app !== 'yapilacaklar' || !b.db?.lists) throw 'Seçilen dosya bir Yapılacaklar yedeği değil.';
      pendingRestore = b.db;
      return backupInfo(b.db, b.name);
    },
    backup_import_finish({ apply }) {
      const d = pendingRestore;
      pendingRestore = null;
      if (!apply) return;
      if (!d) throw 'Önce geri yüklenecek yedeği seçin.';
      localStorage.setItem(SAFETY_KEY, JSON.stringify(db));
      db = { vault: null, vault_entries: [], ...d };
      vaultOpen = false;
    },
    open_backup_folder() {},
  };

  db = load();
  window.__MOCK_INVOKE__ = async (cmd, args) => {
    const f = H[cmd];
    if (!f) throw `Sahte arka uçta "${cmd}" yok.`;
    const r = f(clone(args || {}));
    save();
    return clone(r);
  };
  window.__MOCK_RESET__ = () => {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BACKUP_KEY);
    localStorage.removeItem(SAFETY_KEY);
    vaultOpen = false;
    pendingRestore = null;
    db = seed();
  };
})();
