(() => {
  const STORAGE = {
    theme: "startpage.theme",
    engine: "startpage.engine",
    pins: "startpage.pins",
    freq: "startpage.freq",
    override: "startpage.override",
    category: "startpage.category",
    remoteIcons: "startpage.remoteIcons",
  };

  const ENGINES = [
    { id: "bookmarks", label: "书签", url: null },
    { id: "google", label: "Google", url: "https://www.google.com/search?q=" },
    { id: "baidu", label: "百度", url: "https://www.baidu.com/s?wd=" },
    { id: "bing", label: "Bing", url: "https://www.bing.com/search?q=" },
  ];

  const CATEGORY_META = {
    书签栏: { label: "书签栏", icon: "📌", order: 10 },
    home: { label: "日常", icon: "🏠", order: 20 },
    公司: { label: "公司", icon: "🏢", order: 30 },
    影视: { label: "影视", icon: "🎬", order: 40 },
    技术: { label: "技术", icon: "🛠️", order: 50 },
    游戏: { label: "游戏", icon: "🎮", order: 60 },
    AI: { label: "AI", icon: "✨", order: 70 },
    机场: { label: "机场", icon: "✈️", order: 80 },
  };
  const FALLBACK_META = { label: "其他", icon: "📦", order: 90 };
  const TITLE_SEPS = [" | ", " – ", " — ", " - ", " · "];

  const $ = (id) => document.getElementById(id);
  const els = {
    clock: $("clock"),
    clockRow: $("clockRow"),
    dateText: $("dateText"),
    greeting: $("greeting"),
    q: $("q"),
    form: $("searchForm"),
    engines: $("engines"),
    cats: $("cats"),
    grid: $("grid"),
    status: $("status"),
    themeBtn: $("themeBtn"),
    settingsBtn: $("settingsBtn"),
    drawer: $("drawer"),
    closeDrawer: $("closeDrawer"),
    engineSelect: $("engineSelect"),
    themeSelect: $("themeSelect"),
    fileInput: $("fileInput"),
    resetOverride: $("resetOverride"),
    dataMeta: $("dataMeta"),
    sourceHint: $("sourceHint"),
    dropMask: $("dropMask"),
    lock: $("lock"),
    unlockForm: $("unlockForm"),
    keyInput: $("keyInput"),
    keyFile: $("keyFile"),
    keyFileBtn: $("keyFileBtn"),
    unlockBtn: $("unlockBtn"),
    lockMsg: $("lockMsg"),
    lockHint: $("lockHint"),
    lockFp: $("lockFp"),
    keyState: $("keyState"),
    keyFp: $("keyFp"),
    forgetKey: $("forgetKey"),
    remoteIcons: $("remoteIcons"),
  };

  const state = {
    engine: localStorage.getItem(STORAGE.engine) || "bookmarks",
    theme: localStorage.getItem(STORAGE.theme) || "system",
    category: "书签栏",
    pins: readJson(STORAGE.pins, []),
    freq: readJson(STORAGE.freq, {}),
    query: "",
    selected: 0,
    visible: [],
    data: null,
    repoData: null,
    usingOverride: false,
    locked: true,
    unlockError: "",
    remoteIcons: localStorage.getItem(STORAGE.remoteIcons) === "1",
  };

  function readJson(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function resolvedTheme() {
    if (state.theme === "dark" || state.theme === "light") return state.theme;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme() {
    const theme = resolvedTheme();
    document.documentElement.dataset.theme = theme;
    els.themeSelect.value = state.theme;
    const isLight = theme === "light";
    els.themeBtn.textContent = isLight ? "☾" : "☀";
    els.themeBtn.title = isLight ? "切换深色" : "切换浅色";
    els.themeBtn.setAttribute("aria-label", els.themeBtn.title);
  }

  function ensureClock() {
    if (els.clockRow.childElementCount) return;
    ["h", "h", ":", "m", "m", ":", "s", "s"].forEach((kind) => {
      if (kind === ":") {
        const colon = document.createElement("span");
        colon.className = "clock-colon";
        colon.setAttribute("aria-hidden", "true");
        colon.textContent = ":";
        els.clockRow.appendChild(colon);
        return;
      }
      const digit = document.createElement("span");
      digit.className = "clock-digit";
      digit.innerHTML = '<span class="digit-now">0</span><span class="digit-next" aria-hidden="true">0</span>';
      els.clockRow.appendChild(digit);
    });
  }

  function setDigit(el, value) {
    const current = el.querySelector(".digit-now");
    if (current.dataset.v === value) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!current.dataset.v || reduce) {
      current.textContent = value;
      current.dataset.v = value;
      return;
    }
    const next = el.querySelector(".digit-next");
    next.textContent = value;
    el.classList.remove("is-flip");
    void el.offsetWidth;
    el.classList.add("is-flip");
    window.clearTimeout(el._flipTimer);
    el._flipTimer = window.setTimeout(() => {
      current.textContent = value;
      current.dataset.v = value;
      el.classList.remove("is-flip");
    }, 420);
  }

  function tick() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    ensureClock();
    els.clock.dateTime = now.toISOString();
    const stamp = `${hh}${mm}${ss}`;
    [...els.clockRow.querySelectorAll(".clock-digit")].forEach((el, index) => {
      setDigit(el, stamp[index]);
    });
    const week = "日一二三四五六"[now.getDay()];
    els.dateText.textContent = `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`;
    const h = now.getHours();
    els.greeting.textContent = h < 5 ? "夜深了" : h < 11 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好";
  }

  function allItems(data) {
    return data.categories.flatMap((cat) =>
      cat.items.map((item) => ({ ...item, categoryId: cat.id, categoryLabel: cat.label, categoryIcon: cat.icon }))
    );
  }

  function flatten(data) {
    return allItems(data);
  }

  function iconUrl(host) {
    return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`;
  }

  function letterOf(item) {
    return (item.shortTitle || item.title || "?").trim().charAt(0).toUpperCase();
  }

  function currentList() {
    const items = flatten(state.data);
    const q = state.query.trim().toLowerCase();
    let list;
    if (q) {
      list = items.filter((item) =>
        [item.title, item.shortTitle, item.host, item.url, item.categoryLabel]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    } else if (state.category === "freq") {
      list = items
        .filter((item) => state.pins.includes(item.id) || state.freq[item.id])
        .sort((a, b) => {
          const pin = Number(state.pins.includes(b.id)) - Number(state.pins.includes(a.id));
          if (pin) return pin;
          return (state.freq[b.id] || 0) - (state.freq[a.id] || 0);
        });
    } else if (state.category !== "all") {
      list = items.filter((item) => item.categoryId === state.category);
    } else {
      list = items;
    }
    return list;
  }

  function renderEngines() {
    els.engines.innerHTML = ENGINES.map(
      (engine) =>
        `<button type="button" class="engine${engine.id === state.engine ? " active" : ""}" data-engine="${engine.id}">${engine.label}</button>`
    ).join("");
    els.engineSelect.innerHTML = ENGINES.map(
      (engine) => `<option value="${engine.id}">${engine.label}</option>`
    ).join("");
    els.engineSelect.value = state.engine;
  }

  function renderCats() {
    const cats = [
      { id: "all", label: "全部", icon: "✦", count: state.data.total },
      { id: "freq", label: "常用", icon: "★", count: flatten(state.data).filter((i) => state.pins.includes(i.id) || state.freq[i.id]).length },
      ...state.data.categories,
    ];
    if (!cats.some((c) => c.id === state.category)) {
      state.category = cats.some((c) => c.id === "书签栏") ? "书签栏" : "all";
    }
    els.cats.innerHTML = cats
      .map(
        (cat) =>
          `<button type="button" class="chip${cat.id === state.category ? " active" : ""}" data-cat="${cat.id}">${cat.icon || ""} ${cat.label}<span> ${cat.count ?? cat.items?.length ?? ""}</span></button>`
      )
      .join("");
    queueMicrotask(() => {
      els.cats.querySelector(".chip.active")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    });
  }

  function renderGrid() {
    const list = currentList();
    state.visible = list;
    if (state.selected >= list.length) state.selected = Math.max(0, list.length - 1);
    if (!list.length) {
      els.grid.innerHTML = `<div class="empty">没有匹配的书签。回车可以用当前引擎搜索网页。</div>`;
      els.status.textContent = state.query ? `未找到「${state.query}」` : "这个分类还是空的";
      return;
    }
    els.status.textContent = state.query
      ? `找到 ${list.length} 条`
      : `${list.length} 个站点`;
    els.grid.innerHTML = list
      .map((item, index) => {
        const pinned = state.pins.includes(item.id);
        const host = item.host || "";
        const icon =
          state.remoteIcons && host
            ? `<img class="favicon" src="${iconUrl(host)}" alt="" data-letter="${escapeHtml(letterOf(item))}" referrerpolicy="no-referrer">`
            : `<span class="letter">${escapeHtml(letterOf(item))}</span>`;
        return `<a class="card${index === state.selected ? " active" : ""}" href="${item.url}" data-id="${item.id}" data-index="${index}" title="${escapeHtml(item.title)}">
          ${icon}
          <span class="card-text">
            <b>${escapeHtml(item.shortTitle || item.title)}</b>
            <small>${escapeHtml(host || item.categoryLabel)}</small>
          </span>
          <button class="pin${pinned ? " on" : ""}" type="button" data-pin="${item.id}" title="固定到常用" aria-label="固定">${pinned ? "★" : "☆"}</button>
        </a>`;
      })
      .join("");
  }

  function escapeHtml(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function renderMeta() {
    const local = state.usingOverride ? " · 当前为本地导入" : "";
    els.sourceHint.textContent = `${state.data.total} 条书签${state.usingOverride ? " · 本地导入" : ""}`;
    els.dataMeta.textContent = `数据来源 ${state.data.sourceFile || "bookmarks.html"} · ${state.data.generatedAt || ""}${local}`;
  }

  function render() {
    renderEngines();
    renderCats();
    renderGrid();
    renderMeta();
  }

  function openItem(item) {
    if (!item) return;
    state.freq[item.id] = (state.freq[item.id] || 0) + 1;
    writeJson(STORAGE.freq, state.freq);
    window.location.href = item.url;
  }

  function searchWeb(query) {
    const engine = ENGINES.find((e) => e.id === state.engine && e.url) || ENGINES.find((e) => e.id === "google");
    window.location.href = engine.url + encodeURIComponent(query);
  }

  function togglePin(id, event) {
    event.preventDefault();
    event.stopPropagation();
    if (state.pins.includes(id)) {
      state.pins = state.pins.filter((x) => x !== id);
    } else {
      state.pins.unshift(id);
    }
    writeJson(STORAGE.pins, state.pins);
    render();
  }

  function setEngine(id) {
    state.engine = id;
    localStorage.setItem(STORAGE.engine, id);
    renderEngines();
  }

  function setCategory(id) {
    state.category = id;
    localStorage.setItem(STORAGE.category, id);
    state.selected = 0;
    render();
  }

  function cycleTheme() {
    state.theme = resolvedTheme() === "light" ? "dark" : "light";
    localStorage.setItem(STORAGE.theme, state.theme);
    applyTheme();
  }

  let clockStarted = false;

  function applyOverride() {
    const override = readJson(STORAGE.override, null);
    if (override?.categories) {
      state.data = override;
      state.usingOverride = true;
      return;
    }
    if (state.repoData) state.data = state.repoData;
    state.usingOverride = false;
  }

  async function loadData() {
    if (!window.BOOKMARKS_LOCKED) {
      state.unlockError = window.BOOKMARKS ? "PLAIN" : "MISSING";
      return false;
    }
    if (!window.STARTPAGE_LOCK?.supports()) {
      state.unlockError = "UNSUPPORTED";
      return false;
    }
    const saved = window.STARTPAGE_LOCK.readSavedKey();
    if (!saved) return false;
    try {
      const data = await window.STARTPAGE_LOCK.decryptData(saved, window.BOOKMARKS_LOCKED);
      state.data = data;
      state.repoData = data;
      state.locked = false;
      state.unlockError = "";
      return true;
    } catch (error) {
      state.unlockError = error.code || "MISMATCH";
      return false;
    }
  }

  function lockMessage(code) {
    switch (code) {
      case "PLAIN":
        return "当前部署的书签数据仍是明文，已拒绝显示。请重新运行加密脚本并发布。";
      case "MISSING":
        return "没有找到书签数据文件，请先运行 python3 scripts/update.py。";
      case "UNSUPPORTED":
        return "浏览器不支持 WebCrypto，请用 HTTPS 或 localhost 打开本页。";
      case "BAD_PEM":
        return "这不是有效的 RSA 私钥（需要 PEM 格式）。";
      case "MISMATCH":
        return "私钥与当前数据不匹配，请确认用的是最新导出的私钥。";
      case "DATA_INVALID":
        return "加密数据不完整或格式不正确。";
      default:
        return "";
    }
  }

  function setLockMessage(text) {
    els.lockMsg.textContent = text || "";
    els.lockMsg.hidden = !text;
  }

  function showLock(code) {
    delete document.documentElement.dataset.savedKey;
    state.locked = true;
    document.body.classList.add("locked");
    els.lock.hidden = false;
    if (window.BOOKMARKS_LOCKED?.keyFingerprint) {
      els.lockFp.textContent = window.BOOKMARKS_LOCKED.keyFingerprint;
    }
    const saved = Boolean(window.STARTPAGE_LOCK?.readSavedKey());
    els.lockHint.textContent = saved ? "本机保存的私钥无法解锁，请输入新的私钥" : "输入 RSA 私钥解锁本页";
    setLockMessage(lockMessage(code));
    if (!isCoarsePointer()) requestAnimationFrame(() => els.keyInput.focus());
  }

  function unlockUI() {
    delete document.documentElement.dataset.savedKey;
    document.body.classList.remove("locked");
    els.lock.hidden = true;
    applyOverride();
    renderSecurity();
  }

  function renderSecurity() {
    const saved = Boolean(window.STARTPAGE_LOCK.readSavedKey());
    const fingerprint = window.BOOKMARKS_LOCKED?.keyFingerprint || "";
    els.lockFp.textContent = fingerprint || "—";
    els.keyFp.textContent = fingerprint ? `公钥指纹：${fingerprint}` : "";
    els.keyState.textContent = saved
      ? "私钥已保存在本机，下次打开自动解锁。"
      : "本机未保存私钥，刷新页面后需要重新输入。";
    els.forgetKey.hidden = !saved;
  }

  function startClock() {
    if (clockStarted) return;
    clockStarted = true;
    loopClock();
  }

  async function unlockWith(pem) {
    const key = window.STARTPAGE_LOCK.normalize(pem);
    if (!key) {
      setLockMessage("请粘贴私钥 PEM，或选择 .pem 文件。");
      return;
    }
    if (!/-----BEGIN (?:RSA )?PRIVATE KEY-----/.test(key)) {
      setLockMessage(lockMessage("BAD_PEM"));
      return;
    }
    els.unlockBtn.disabled = true;
    const label = els.unlockBtn.textContent;
    els.unlockBtn.textContent = "解锁中…";
    setLockMessage("");
    try {
      const data = await window.STARTPAGE_LOCK.decryptData(key, window.BOOKMARKS_LOCKED);
      window.STARTPAGE_LOCK.saveKey(key);
      state.data = data;
      state.repoData = data;
      state.locked = false;
      state.unlockError = "";
      els.keyInput.value = "";
      unlockUI();
      startClock();
      render();
      if (!isCoarsePointer()) els.q.focus();
    } catch (error) {
      setLockMessage(lockMessage(error.code) || "解锁失败，请检查私钥。");
    } finally {
      els.unlockBtn.disabled = false;
      els.unlockBtn.textContent = label;
    }
  }

  async function sha1(text) {
    const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
  }

  function parseAttrs(raw) {
    const out = {};
    const re = /([A-Z_]+)\s*=\s*"([^"]*)"/gi;
    let match;
    while ((match = re.exec(raw || ""))) out[match[1].toUpperCase()] = match[2];
    return out;
  }

  function cleanText(raw) {
    return decodeHtml((raw || "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  }

  function decodeHtml(text) {
    const area = document.createElement("textarea");
    area.innerHTML = text;
    return area.value;
  }

  function shortTitle(title, host) {
    let text = (title || "").trim();
    if (!text) return host || "未命名";
    for (const sep of TITLE_SEPS) {
      if (text.includes(sep)) {
        const left = text.split(sep)[0].trim();
        if (left.length > 1 && left.length <= 32) {
          text = left;
          break;
        }
      }
    }
    return text.length > 22 ? `${text.slice(0, 21)}…` : text;
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  }

  function categoryMeta(path) {
    if (!path.length) return { id: "other", ...FALLBACK_META };
    const leaf = path[path.length - 1];
    const meta = CATEGORY_META[leaf];
    if (meta) return { id: leaf === "home" ? "home" : leaf, ...meta };
    return { id: leaf.replace(/[^\w\u4e00-\u9fff]+/g, "-") || "other", label: leaf, icon: FALLBACK_META.icon, order: FALLBACK_META.order };
  }

  async function parseNetscape(htmlText) {
    const tokenRe =
      /(?<folder><DT>\s*<H3(?<folder_attrs>[^>]*)>(?<folder_name>.*?)<\/H3>)|(?<link><DT>\s*<A(?<link_attrs>[^>]*)>(?<link_name>.*?)<\/A>)|(?<dl_open><DL\b[^>]*>)|(?<dl_close><\/DL>)/gi;
    const folderStack = [];
    let pending = null;
    const grouped = new Map();
    const seen = new Set();
    let match;
    while ((match = tokenRe.exec(htmlText))) {
      const g = match.groups;
      if (g.folder) pending = cleanText(g.folder_name);
      else if (g.dl_open) {
        if (pending) {
          folderStack.push(pending);
          pending = null;
        }
      } else if (g.dl_close) {
        pending = null;
        folderStack.pop();
      } else if (g.link) {
        const attrs = parseAttrs(g.link_attrs);
        const url = decodeHtml(attrs.HREF || "").trim();
        if (!url || url.toLowerCase().startsWith("javascript:") || url.toLowerCase().startsWith("place:")) continue;
        const title = cleanText(g.link_name);
        const host = hostOf(url);
        const id = await sha1(url);
        if (seen.has(id)) continue;
        seen.add(id);
        const meta = categoryMeta(folderStack);
        if (!grouped.has(meta.id)) {
          grouped.set(meta.id, { id: meta.id, label: meta.label, icon: meta.icon, order: meta.order, count: 0, items: [] });
        }
        const cat = grouped.get(meta.id);
        cat.items.push({
          id,
          title: title || host || url,
          shortTitle: shortTitle(title, host),
          url,
          host,
          addDate: /^\d+$/.test(attrs.ADD_DATE || "") ? Number(attrs.ADD_DATE) : null,
        });
        cat.count += 1;
      }
    }
    const categories = [...grouped.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "zh"));
    return {
      generatedAt: new Date().toISOString(),
      sourceFile: "local-import.html",
      total: categories.reduce((sum, cat) => sum + cat.count, 0),
      categories,
    };
  }

  async function importHtmlFile(file) {
    if (state.locked || !state.data) return;
    const text = await file.text();
    if (!text.includes("<DT>") && !text.includes("NETSCAPE-Bookmark-file")) {
      alert("这不像浏览器导出的书签 HTML。请在浏览器里：书签管理器 → 导出。");
      return;
    }
    const payload = await parseNetscape(text);
    if (!payload.total) {
      alert("没有解析到书签。");
      return;
    }
    writeJson(STORAGE.override, payload);
    applyOverride();
    state.category = payload.categories.some((c) => c.id === "书签栏") ? "书签栏" : "all";
    render();
    els.drawer.hidden = true;
  }

  function bind() {
    els.unlockForm.addEventListener("submit", (event) => {
      event.preventDefault();
      unlockWith(els.keyInput.value);
    });
    els.keyFileBtn.addEventListener("click", () => els.keyFile.click());
    els.keyFile.addEventListener("change", async () => {
      const file = els.keyFile.files?.[0];
      if (!file) return;
      els.keyInput.value = await file.text();
      els.keyFile.value = "";
      unlockWith(els.keyInput.value);
    });
    els.keyInput.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        els.unlockForm.requestSubmit();
      }
    });
    els.forgetKey.addEventListener("click", () => {
      if (!window.confirm("清除本机保存的私钥？下次打开需要重新输入。")) return;
      window.STARTPAGE_LOCK.forgetKey();
      state.data = null;
      state.repoData = null;
      state.locked = true;
      window.location.reload();
    });
    els.remoteIcons.addEventListener("change", () => {
      state.remoteIcons = els.remoteIcons.checked;
      localStorage.setItem(STORAGE.remoteIcons, state.remoteIcons ? "1" : "0");
      if (state.data) renderGrid();
    });

    els.form.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = els.q.value.trim();
      const item = state.visible[state.selected];
      if (state.engine === "bookmarks") {
        if (item) openItem(item);
        else if (query) searchWeb(query);
      } else if (query) {
        searchWeb(query);
      } else if (item) {
        openItem(item);
      }
    });

    els.q.addEventListener("input", () => {
      state.query = els.q.value;
      state.selected = 0;
      renderGrid();
    });

    els.engines.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-engine]");
      if (btn) setEngine(btn.dataset.engine);
    });

    els.cats.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-cat]");
      if (btn) setCategory(btn.dataset.cat);
    });

    els.grid.addEventListener("click", (event) => {
      const pin = event.target.closest("[data-pin]");
      if (pin) return togglePin(pin.dataset.pin, event);
      const card = event.target.closest(".card");
      if (!card) return;
      const item = state.visible[Number(card.dataset.index)];
      if (item) {
        event.preventDefault();
        openItem(item);
      }
    });

    els.grid.addEventListener("error", (event) => {
      const img = event.target;
      if (img.classList.contains("favicon")) {
        const letter = document.createElement("span");
        letter.className = "letter";
        letter.textContent = img.dataset.letter || "#";
        img.replaceWith(letter);
      }
    }, true);

    els.themeBtn.addEventListener("click", cycleTheme);
    els.settingsBtn.addEventListener("click", () => {
      els.drawer.hidden = false;
    });
    els.closeDrawer.addEventListener("click", () => {
      els.drawer.hidden = true;
    });
    els.drawer.addEventListener("click", (event) => {
      if (event.target === els.drawer) els.drawer.hidden = true;
    });
    els.engineSelect.addEventListener("change", () => setEngine(els.engineSelect.value));
    els.themeSelect.addEventListener("change", () => {
      state.theme = els.themeSelect.value;
      localStorage.setItem(STORAGE.theme, state.theme);
      applyTheme();
    });
    els.fileInput.addEventListener("change", () => {
      const file = els.fileInput.files?.[0];
      if (file) importHtmlFile(file);
      els.fileInput.value = "";
    });
    els.resetOverride.addEventListener("click", () => {
      localStorage.removeItem(STORAGE.override);
      applyOverride();
      render();
    });

    document.addEventListener("keydown", (event) => {
      if (state.locked) return;
      if (event.key === "/" && document.activeElement !== els.q && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        els.q.focus();
        els.q.select();
      } else if (event.key === "Escape") {
        els.drawer.hidden = true;
        els.q.blur();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        state.selected = Math.min(state.visible.length - 1, state.selected + 1);
        renderGrid();
        els.grid.querySelector(".card.active")?.scrollIntoView({ block: "nearest" });
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        state.selected = Math.max(0, state.selected - 1);
        renderGrid();
        els.grid.querySelector(".card.active")?.scrollIntoView({ block: "nearest" });
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        els.q.focus();
        els.q.select();
      }
    });

    let dragDepth = 0;
    const hasFile = (event) => [...(event.dataTransfer?.types || [])].includes("Files");
    document.addEventListener("dragenter", (event) => {
      if (state.locked || !hasFile(event)) return;
      event.preventDefault();
      dragDepth += 1;
      els.dropMask.hidden = false;
    });
    document.addEventListener("dragover", (event) => {
      if (state.locked || !hasFile(event)) return;
      event.preventDefault();
    });
    document.addEventListener("dragleave", (event) => {
      if (!hasFile(event)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) els.dropMask.hidden = true;
    });
    document.addEventListener("drop", (event) => {
      event.preventDefault();
      dragDepth = 0;
      els.dropMask.hidden = true;
      if (state.locked) return;
      const file = event.dataTransfer?.files?.[0];
      if (file && /\.html?$/i.test(file.name)) importHtmlFile(file);
      else if (file) alert("请拖入 .html 书签导出文件。");
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
    window.matchMedia("(max-width: 720px)").addEventListener("change", setPlaceholder);
  }

  function isCoarsePointer() {
    return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 720px)").matches;
  }

  function setPlaceholder() {
    els.q.placeholder = isCoarsePointer() ? "搜索书签或网页" : "搜索书签，或直接回车搜索网页";
  }

  function loopClock() {
    tick();
    window.setTimeout(loopClock, 1000 - (Date.now() % 1000));
  }

  async function init() {
    els.remoteIcons.checked = state.remoteIcons;
    applyTheme();
    bind();
    setPlaceholder();
    const unlocked = await loadData();
    if (unlocked) {
      unlockUI();
      startClock();
      render();
      if (!isCoarsePointer()) els.q.focus();
    } else {
      showLock(state.unlockError);
    }
  }

  init();
})();
