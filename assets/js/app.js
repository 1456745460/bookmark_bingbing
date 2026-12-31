(() => {
  const STORAGE = {
    theme: "startpage.theme",
    engine: "startpage.engine",
    pins: "startpage.pins",
    freq: "startpage.freq",
    override: "startpage.override",
    paused: "startpage.paused",
    locked: "startpage.locked",
    remoteIcons: "startpage.remoteIcons",
  };

  const ENGINES = [
    { id: "bookmarks", label: "书签", url: null },
    { id: "google", label: "Google", url: "https://www.google.com/search?q=" },
    { id: "baidu", label: "百度", url: "https://www.baidu.com/s?wd=" },
    { id: "bing", label: "Bing", url: "https://www.bing.com/search?q=" },
  ];

  const TITLE_SEPS = [" | ", " – ", " — ", " - ", " · ", " –", " |"];
  const PNG_ICON = /^data:image\/png;base64,[a-z0-9+/]+=*$/i;

  const $ = (id) => document.getElementById(id);
  const els = {
    clock: $("clock"),
    motionBtn: $("motionBtn"),
    mobileCats: $("mobileCats"),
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
    category: "all",
    folders: [],
    groups: [],
    icons: new Map(),
    paused: localStorage.getItem(STORAGE.paused) === "1",
    pins: readJson(STORAGE.pins, []),
    freq: readJson(STORAGE.freq, {}),
    query: "",
    selected: -1,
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

  function setIconButton(button, icon, label) {
    button.querySelector("use").setAttribute("href", "#" + icon);
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function applyTheme() {
    const theme = resolvedTheme();
    document.documentElement.dataset.theme = theme;
    els.themeSelect.value = state.theme;
    const light = theme === "light";
    setIconButton(els.themeBtn, light ? "moon" : "sun", light ? "切换深色" : "切换浅色");
    document.querySelector('meta[name="theme-color"]').content = light ? "#fffaf0" : "#242226";
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function applyMotion() {
    document.body.classList.toggle("paused", state.paused || reducedMotion.matches);
    els.motionBtn.hidden = reducedMotion.matches;
    setIconButton(els.motionBtn, state.paused ? "play" : "pause", state.paused ? "播放动效" : "暂停动效");
  }

  function tick() {
    const now = new Date();
    const h = now.getHours();
    els.clock.dateTime = now.toISOString();
    els.clock.textContent = String(h).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    els.dateText.textContent = (now.getMonth() + 1) + "月" + now.getDate() + "日　星期" + "日一二三四五六"[now.getDay()];
    const greeting = h < 5 ? "夜深了" : h < 11 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好";
    els.greeting.textContent = greeting + "，冰冰！";
    window.setTimeout(tick, 60000 - Date.now() % 60000);
  }

  function icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#" + name);
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    return svg;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function safeUrl(url) {
    return url && !/^(javascript|data|vbscript|place):/i.test(url.replace(/[\s\u0000-\u001f]/g, ""));
  }

  // 旧数据只有平级 categories，缺少 parentId 时作为独立的顶层目录。
  function indexFolders() {
    // 本地覆盖数据也可以复用密文中同一主机的图标，避免重复存入 localStorage。
    state.icons.clear();
    const sources = state.usingOverride ? [state.repoData, state.data] : [state.data];
    for (const source of sources) {
      for (const folder of source.categories) {
        for (const item of folder.items) {
          if (item.host && PNG_ICON.test(item.icon)) state.icons.set(item.host, item.icon);
        }
      }
    }
    const folders = state.data.categories.map((folder) => ({ ...folder, children: [] }));
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    const roots = [];
    for (const folder of folders) {
      const parent = byId.get(folder.parentId);
      (parent ? parent.children : roots).push(folder);
    }
    state.folders = [];
    state.groups = [];
    function visit(folder, ancestors) {
      folder.path = [...ancestors, folder];
      state.folders.push(folder);
      let start = 0;
      function addLinks(end) {
        const items = folder.items.slice(start, end).filter((item) => safeUrl(item.url));
        if (items.length) state.groups.push({ folder, items });
        start = end;
      }
      for (const child of folder.children) {
        addLinks(child.offset ?? folder.items.length);
        visit(child, folder.path);
      }
      addLinks(folder.items.length);
    }
    for (const folder of roots) visit(folder, []);
    state.category = roots.length === 1 ? roots[0].id : "all";
    state.query = els.q.value = "";
  }

  function currentGroups() {
    const query = state.query.trim().toLowerCase();
    if (query) {
      return state.groups.map(({ folder, items }) => {
        const path = folder.path.map((part) => part.label).join(" /");
        return { folder, items: items.filter((item) =>
          [item.title, item.shortTitle, item.url, path].join(" ").toLowerCase().includes(query)
        ) };
      }).filter((group) => group.items.length);
    }
    if (state.category === "freq") {
      const unique = new Map();
      for (const { items } of state.groups) {
        for (const item of items) {
          if (state.pins.includes(item.id) || state.freq[item.id]) unique.set(item.id, item);
        }
      }
      const items = [...unique.values()].sort((a, b) => {
        const pin = Number(state.pins.includes(b.id)) - Number(state.pins.includes(a.id));
        return pin || (state.freq[b.id] || 0) - (state.freq[a.id] || 0);
      });
      return [{ items }];
    }
    if (state.category === "all") return state.groups;
    return state.groups.filter(({ folder }) => folder.path.some((part) => part.id === state.category));
  }

  function renderEngines() {
    const selected = ENGINES.find((engine) => engine.id === state.engine) || ENGINES[0];
    state.engine = selected.id;
    for (const select of [els.engines, els.engineSelect]) {
      if (!select.options.length) {
        for (const engine of ENGINES) select.add(new Option(engine.label, engine.id));
      }
      select.value = state.engine;
    }
    $("engineLabel").textContent = selected.label;
  }

  function renderCats() {
    els.cats.replaceChildren();
    const searchOption = new Option("搜索结果", "");
    searchOption.disabled = true;
    searchOption.hidden = true;
    els.mobileCats.replaceChildren(searchOption);
    function addCategory(parent, id, label, symbol, depth) {
      const button = element("button", "category");
      button.type = "button";
      button.dataset.cat = id;
      button.append(icon(symbol), element("span", "", label));
      parent.append(button);
      els.mobileCats.add(new Option("　".repeat(depth) + label, id));
    }
    addCategory(els.cats, "freq", "常用", "star", 0);
    const roots = state.folders.filter((folder) => folder.path.length === 1);
    if (roots.length > 1) addCategory(els.cats, "all", "全部", "bookmark", 0);
    function addFolder(parent, folder) {
      const depth = folder.path.length - 1;
      addCategory(parent, folder.id, folder.label, depth ? "folder" : "bookmark", depth);
      if (folder.children.length) {
        const children = element("div", "children");
        parent.append(children);
        for (const child of folder.children) addFolder(children, child);
      }
    }
    for (const root of roots) addFolder(els.cats, root);
  }

  function siteIcon(item) {
    const embedded = PNG_ICON.test(item.icon) ? item.icon : state.icons.get(item.host);
    const remote = state.remoteIcons && item.host;
    if (!embedded && !remote) return icon("web");
    const img = new Image(32, 32);
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(icon("web"));
    img.src = embedded || "https://icons.duckduckgo.com/ip3/" + encodeURIComponent(item.host) + ".ico";
    return img;
  }

  function makeCard(item, index) {
    const card = element("div", "card color-" + (index % 12));
    const link = element("a", "site");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.dataset.index = index;
    link.title = item.title + (item.host ? " · " + item.host : "");
    const label = item.shortTitle || item.title || item.host;
    link.append(siteIcon(item), element("span", "site-name", label));
    const pin = element("button", "pin");
    pin.type = "button";
    pin.dataset.pin = item.id;
    pin.append(icon("star"));
    const pinned = state.pins.includes(item.id);
    pin.title = pinned ? "取消固定" : "固定到常用";
    pin.setAttribute("aria-label", pin.title + " · " + label);
    pin.setAttribute("aria-pressed", String(pinned));
    card.append(link, pin);
    return card;
  }

  function renderGrid(animate = false) {
    const groups = currentGroups();
    const query = state.query.trim();
    for (const button of els.cats.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(!query && button.dataset.cat === state.category));
    }
    els.mobileCats.value = query ? "" : state.category;
    state.visible = [];
    state.selected = -1;
    const content = document.createDocumentFragment();
    for (const { folder, items } of groups) {
      if (!items.length) continue;
      if (folder && (query || folder.id !== state.category)) {
        const heading = element("h2", "group-title");
        const path = folder.path.map((part) => part.label).join(" / ");
        const jump = element("button", "", query ? path : folder.label);
        jump.dataset.cat = folder.id;
        jump.title = path;
        jump.prepend(icon("folder"));
        heading.append(jump, element("small", "", items.length));
        content.append(heading);
      }
      const grid = element("div", "tiles");
      for (const item of items) {
        grid.append(makeCard(item, state.visible.length));
        state.visible.push(item);
      }
      content.append(grid);
    }
    if (!state.visible.length) {
      let msg = "此文件夹中没有书签";
      if (query) msg = "没有匹配的书签，按回车搜索网页";
      else if (state.category === "freq") msg = "点击书签上的星星固定到这里，打开过的书签也会出现在这里。";
      content.append(element("p", "empty", msg));
    }
    els.status.textContent = query ? "找到 " + state.visible.length + " 条书签" : "";
    els.grid.replaceChildren(content);
    if (animate && !document.body.classList.contains("paused")) {
      [...els.grid.querySelectorAll(".card")].slice(0,12).forEach((card, i) => {
        card.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
          { duration: 300, delay: i * 22, easing: "ease-out", fill: "backwards" });
      });
    }
  }

  function renderMeta() {
    const local = state.usingOverride ? " · 当前为本地导入" : "";
    els.sourceHint.textContent = `${state.data.total} 条书签${state.usingOverride ? " · 本地导入" : ""}`;
    els.dataMeta.textContent = `数据来源 ${state.data.sourceFile || "bookmarks.html"} · ${state.data.generatedAt || ""}${local}`;
  }

  function render() {
    indexFolders();
    renderEngines();
    renderCats();
    renderGrid(true);
    renderMeta();
  }

  function recordVisit(item) {
    state.freq[item.id] = (state.freq[item.id] || 0) + 1;
    writeJson(STORAGE.freq, state.freq);
  }

  function searchWeb(query) {
    const engine = ENGINES.find((e) => e.id === state.engine && e.url) || ENGINES.find((e) => e.id === "google");
    window.open(engine.url + encodeURIComponent(query), "_blank", "noopener,noreferrer");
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
    renderGrid();
    [...els.grid.querySelectorAll(".pin")].find((button) => button.dataset.pin === id)?.focus({ preventScroll: true });
  }

  function setEngine(id) {
    state.engine = id;
    localStorage.setItem(STORAGE.engine, id);
    renderEngines();
  }

  function setCategory(id) {
    state.category = id;
    state.query = els.q.value = "";
    renderGrid(true);
    if (document.querySelector(".library").getBoundingClientRect().top < 0) {
      document.querySelector(".library").scrollIntoView({ block: "start" });
    }
  }

  function cycleTheme() {
    state.theme = resolvedTheme() === "light" ? "dark" : "light";
    localStorage.setItem(STORAGE.theme, state.theme);
    applyTheme();
  }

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
    if (!saved || sessionStorage.getItem(STORAGE.locked)) return false;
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
    const saved = Boolean(code && window.STARTPAGE_LOCK?.readSavedKey());
    els.lockHint.textContent = saved ? "本机保存的私钥无法解锁，请输入新的私钥" : "使用本机的 RSA 私钥打开启页";
    setLockMessage(lockMessage(code));
    if (!isCoarsePointer()) requestAnimationFrame(() => els.keyInput.focus());
  }

  function unlockUI() {
    delete document.documentElement.dataset.savedKey;
    document.body.classList.remove("locked");
    els.lock.hidden = true;
    sessionStorage.removeItem(STORAGE.locked);
    document.querySelector(".hero").append(document.querySelector(".kitty"));
    tick();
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

  async function unlockWith(pem) {
    if (els.unlockBtn.disabled) return;
    if (!window.STARTPAGE_LOCK?.supports() || !window.BOOKMARKS_LOCKED) {
      setLockMessage(lockMessage(state.unlockError));
      return;
    }
    const key = window.STARTPAGE_LOCK.normalize(pem);
    if (!key) {
      setLockMessage("请粘贴私钥 PEM，或选择 .pem 文件。");
      return;
    }
    if (!/-----BEGIN (?:RSA )?PRIVATE KEY-----/.test(key)) {
      setLockMessage(lockMessage("BAD_PEM"));
      return;
    }
    els.unlockBtn.disabled = els.keyFileBtn.disabled = true;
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
      if (!document.body.classList.contains("paused")) {
        await els.lock.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-12px)" }], { duration: 160 }).finished;
      }
      unlockUI();
      render();
      if (!isCoarsePointer()) els.q.focus();
    } catch (error) {
      setLockMessage(lockMessage(error.code) || "解锁失败，请检查私钥。");
    } finally {
      els.unlockBtn.disabled = els.keyFileBtn.disabled = false;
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

  async function parseNetscape(htmlText) {
    const tokenRe = /<DT>\s*<H3\b[^>]*>(?<folder>.*?)<\/H3>|<DT>\s*<A\b(?<attrs>[^>]*)>(?<name>.*?)<\/A>|(?<open><DL\b[^>]*>)|<\/DL>/gis;
    const stack = [];
    const root = { id: "root", label: "未分类", items: [] };
    const categories = [];
    let pending = null;
    let total = 0;
    for (const match of htmlText.matchAll(tokenRe)) {
      const { folder, open, attrs, name } = match.groups;
      const parent = stack[stack.length - 1] || root;
      if (folder !== undefined) {
        pending = cleanText(folder) || "未命名文件夹";
      } else if (open) {
        if (pending === null) {
          stack.push(parent);
          continue;
        }
        const child = {
          id: "folder-" + categories.length,
          label: pending,
          parentId: parent.id,
          offset: parent.items.length,
          items: [],
        };
        categories.push(child);
        stack.push(child);
        pending = null;
      } else if (attrs !== undefined) {
        const data = parseAttrs(attrs);
        const url = decodeHtml(data.HREF || "").trim();
        if (!safeUrl(url)) continue;
        const title = cleanText(name);
        const host = hostOf(url);
        const item = {
          id: await sha1(url), title: title || host || url,
          shortTitle: shortTitle(title, host), url, host,
          addDate: /^\d+$/.test(data.ADD_DATE) ? Number(data.ADD_DATE) : null,
        };
        if (PNG_ICON.test(data.ICON)) item.icon = data.ICON;
        parent.items.push(item);
        total++;
      } else {
        pending = null;
        stack.pop();
      }
    }
    if (root.items.length) categories.unshift(root);
    return { generatedAt: new Date().toISOString(), sourceFile: "local-import.html", total, categories };
  }

  let importing = false;
  async function importHtmlFile(file) {
    if (state.locked || importing) return;
    importing = true;
    $("importBtn").disabled = true;
    try {
      const payload = await parseNetscape(await file.text());
      if (!payload.total) {
        alert("没有解析到书签，请选择浏览器导出的 HTML 文件。");
        return;
      }
      writeJson(STORAGE.override, payload);
      applyOverride();
      render();
      els.drawer.close();
      window.scrollTo(0, 0);
    } catch {
      alert("导入失败，请检查文件内容和浏览器可用存储空间。");
    } finally {
      importing = false;
      $("importBtn").disabled = false;
    }
  }

  function moveSelection(direction) {
    if (!state.visible.length) return;
    const links = els.grid.querySelectorAll(".site");
    links[state.selected]?.classList.remove("selected");
    state.selected = Math.min(links.length - 1, Math.max(0, state.selected + direction));
    const link = links[state.selected];
    link.classList.add("selected");
    link.scrollIntoView({ block: "nearest" });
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
      els.keyFile.value = "";
      try {
        await unlockWith(await file.text());
      } catch {
        setLockMessage("无法读取私钥文件，请重新选择。");
      }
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
      const link = els.grid.querySelector(".site.selected") || els.grid.querySelector(".site");
      if (query && (state.engine !== "bookmarks" || !link)) {
        searchWeb(query);
      } else {
        link?.click();
      }
    });
    els.q.addEventListener("input", () => {
      state.query = els.q.value;
      renderGrid();
    });
    els.engines.addEventListener("change", () => {
      setEngine(els.engines.value);
      els.q.focus();
    });
    els.mobileCats.addEventListener("change", () => setCategory(els.mobileCats.value));
    document.querySelector(".library").addEventListener("click", (event) => {
      const category = event.target.closest("[data-cat]");
      if (category) return setCategory(category.dataset.cat);
      const pin = event.target.closest("[data-pin]");
      if (pin) return togglePin(pin.dataset.pin, event);
      const link = event.target.closest(".site");
      if (link) recordVisit(state.visible[Number(link.dataset.index)]);
    });

    els.motionBtn.addEventListener("click", () => {
      state.paused = !state.paused;
      localStorage.setItem(STORAGE.paused, state.paused ? "1" : "0");
      applyMotion();
    });
    reducedMotion.addEventListener("change", applyMotion);
    els.themeBtn.addEventListener("click", cycleTheme);
    $("lockBtn").addEventListener("click", () => {
      sessionStorage.setItem(STORAGE.locked, "1");
      window.location.reload();
    });
    els.settingsBtn.addEventListener("click", () => els.drawer.showModal());
    els.closeDrawer.addEventListener("click", () => els.drawer.close());
    els.drawer.addEventListener("click", (event) => {
      if (event.target === els.drawer) els.drawer.close();
    });
    $("importBtn").addEventListener("click", () => els.fileInput.click());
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
      if (state.locked || els.drawer.open || event.isComposing || event.keyCode === 229) return;
      const mod = event.metaKey || event.ctrlKey;
      if ((event.key === "/" && !mod && event.target !== els.q) || (mod && event.key.toLowerCase() === "k")) {
        event.preventDefault();
        els.q.focus();
        els.q.select();
      } else if (event.key === "Escape") {
        if (els.q.value) {
          state.query = els.q.value = "";
          renderGrid();
        }
        els.q.blur();
      } else if (event.target === els.q || event.target === document.body) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          moveSelection(event.key === "ArrowDown" ? 1 : -1);
        } else if (event.key === "Enter" && event.target === document.body && state.selected >= 0) {
          els.form.requestSubmit();
        }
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
  }

  function isCoarsePointer() {
    return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 720px)").matches;
  }

  async function init() {
    els.remoteIcons.checked = state.remoteIcons;
    applyTheme();
    bind();
    applyMotion();
    const unlocked = await loadData();
    if (unlocked) {
      unlockUI();
      render();
      if (!isCoarsePointer()) els.q.focus();
    } else {
      showLock(state.unlockError);
    }
  }

  init();
})();
