/* ============================================================
   琉璃云盘 · 前端逻辑（原生 JS，无构建、无依赖）
   ============================================================ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  user: null,
  view: "files",          // files | recent | trash
  parentId: null,
  items: [],
  breadcrumb: [],
  usage: { used: 0, quota: 1, trash: 0 },
  q: "",
  sort: "name",
  cfg: { chunk_size: 8 * 1024 * 1024, max_file_bytes: 10 * 1024 ** 3, allow_signup: true },
  loading: false,
};

/* ------------------------------------------------------------ 图标 */

const ICONS = {
  folder: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h3.2c.7 0 1.3.3 1.8.8l1 1c.4.4 1 .7 1.6.7h5.4A2.5 2.5 0 0 1 21 11v6.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  image: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><circle cx="8.6" cy="10.4" r="1.5"/><path d="m4.5 16.5 4.4-4 3.4 3 2.6-2.2 4.6 4"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 11.2 4.2-2.4v6.4L16 12.8z"/>',
  audio: '<path d="M9 17V7l9-1.6v10"/><circle cx="7" cy="17.4" r="2"/><circle cx="16" cy="15.4" r="2"/>',
  doc: '<path d="M6 4.5h7l5 5v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M13 4.5v5h5"/><path d="M8.3 13.4h7M8.3 16.4h4.6"/>',
  pdf: '<path d="M6 4.5h7l5 5v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M13 4.5v5h5"/><path d="M8.6 12.8h1.2a1.1 1.1 0 0 1 0 2.2H8.6v-4.4M8.6 15v1.6"/>',
  sheet: '<rect x="4" y="4.5" width="16" height="15" rx="2.5"/><path d="M4 9.5h16M4 14.5h16M10 9.5v10"/>',
  archive: '<path d="M4 8.5h16v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><rect x="3" y="4.5" width="18" height="4" rx="1.2"/><path d="M10.5 12h3"/>',
  code: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>',
  file: '<path d="M6 4.5h7l5 5v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M13 4.5v5h5"/>',
  download: '<path d="M12 4.5v11"/><path d="m7.6 11.4 4.4 4.4 4.4-4.4"/><path d="M5 19.2h14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V5.6c0-.9.7-1.6 1.6-1.6h1.8c.9 0 1.6.7 1.6 1.6V7M6.5 7l.8 11.2c.1 1.3 1.1 2.3 2.4 2.3h4.6c1.3 0 2.3-1 2.4-2.3L17.5 7"/>',
  pencil: '<path d="M4.5 19.5h3.6L19 8.6a2 2 0 0 0-2.8-2.8L5.3 16.7z"/><path d="m14.6 7.4 2.6 2.6"/>',
  eye: '<path d="M2.8 12S6 6.4 12 6.4 21.2 12 21.2 12 18 17.6 12 17.6 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="3"/>',
  restore: '<path d="M4.2 10.4a8 8 0 1 1 .6 5.2"/><path d="M4 5.6v5h5"/>',
};

const EXT_MAP = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "heic", "avif", "ico"],
  video: ["mp4", "mov", "mkv", "avi", "webm", "m4v", "flv", "wmv"],
  audio: ["mp3", "wav", "flac", "aac", "ogg", "m4a", "wma"],
  pdf: ["pdf"],
  sheet: ["xls", "xlsx", "csv", "numbers", "ods"],
  doc: ["doc", "docx", "txt", "md", "rtf", "pages", "key", "ppt", "pptx", "odt"],
  archive: ["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "tgz"],
  code: ["js", "ts", "jsx", "tsx", "json", "html", "css", "py", "java", "go", "rs", "c", "cpp", "sh", "sql", "yml", "yaml", "toml", "xml"],
};

function kindOf(item) {
  if (item.is_dir) return "folder";
  const ext = (item.name.split(".").pop() || "").toLowerCase();
  for (const [k, list] of Object.entries(EXT_MAP)) if (list.includes(ext)) return k;
  return "file";
}

const KIND_LABEL = {
  folder: "文件夹", image: "图片", video: "视频", audio: "音频", pdf: "PDF",
  sheet: "表格", doc: "文档", archive: "压缩包", code: "代码", file: "文件",
};

/* ------------------------------------------------------------ 工具 */

function fmtSize(n) {
  if (n === null || n === undefined) return "—";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

function fmtTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts * 1000);
  const diff = Date.now() / 1000 - ts;
  if (diff < 60) return "刚刚";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`;
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function toast(msg, type = "") {
  const node = document.createElement("div");
  node.className = "toast " + type;
  node.textContent = msg;
  $("#toasts").appendChild(node);
  setTimeout(() => {
    node.style.transition = "opacity .35s, transform .35s";
    node.style.opacity = "0";
    node.style.transform = "translateY(-8px)";
    setTimeout(() => node.remove(), 380);
  }, 2600);
}

function errText(e) {
  if (!e) return "未知错误";
  if (Array.isArray(e.detail)) return e.detail[0]?.msg || "参数有误";
  return e.detail || e.message || String(e);
}

async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: "include", ...opts });
  if (res.status === 401) {
    state.user = null;
    showAuth();
    throw new Error("登录已过期");
  }
  const isJson = (res.headers.get("content-type") || "").includes("application/json");
  const data = isJson ? await res.json() : null;
  if (!res.ok) throw data || new Error(`HTTP ${res.status}`);
  return data;
}

const postJSON = (path, body, method = "POST") =>
  api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/* ------------------------------------------------------------ 登录 */

function setAuthTab(tab) {
  const seg = $("#authTabs");
  seg.dataset.active = tab;
  $$(".seg-item", seg).forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $$(".reg-only").forEach((n) => n.classList.toggle("hidden", tab !== "register"));
  $("#authSubmit").textContent = tab === "register" ? "创建账号" : "进入云盘";
  $("#authMsg").textContent = "";
  const pwd = $('input[name="password"]');
  pwd.autocomplete = tab === "register" ? "new-password" : "current-password";
}

function showAuth() {
  $("#appView").classList.add("hidden");
  $("#authView").classList.remove("hidden");
  $("#uploadDock").classList.add("hidden");
  setTimeout(() => $('input[name="email"]')?.focus(), 260);
}

function showApp() {
  $("#authView").classList.add("hidden");
  $("#appView").classList.remove("hidden");
  const name = state.user.name || state.user.email;
  $("#userName").textContent = name;
  $("#userEmail").textContent = state.user.email;
  $("#avatar").textContent = (name[0] || "U").toUpperCase();
  refresh();
}

$("#authTabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-item");
  if (btn) setAuthTab(btn.dataset.tab);
});

$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const tab = $("#authTabs").dataset.active || "login";
  const btn = $("#authSubmit");
  const msg = $("#authMsg");
  btn.disabled = true;
  msg.textContent = "";
  msg.className = "form-msg";
  try {
    const body = {
      email: form.get("email").trim(),
      password: form.get("password"),
    };
    if (tab === "register") body.name = (form.get("name") || "").trim();
    const data = await postJSON(tab === "register" ? "/api/auth/register" : "/api/auth/login", body);
    state.user = data.user;
    showApp();
  } catch (err) {
    msg.textContent = errText(err);
  } finally {
    btn.disabled = false;
  }
});

$("#logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", { method: "POST" }); } catch (e) {}
  state.user = null;
  state.items = [];
  showAuth();
});

/* ------------------------------------------------------------ 导航 */

$("#nav").addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-item");
  if (!btn) return;
  switchView(btn.dataset.view);
});

function switchView(view) {
  state.view = view;
  state.q = "";
  $("#searchInput").value = "";
  if (view === "files") state.parentId = null;
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  refresh();
}

/* ------------------------------------------------------------ 数据加载 */

async function refresh() {
  if (state.view === "trash") return loadTrash();
  if (state.view === "recent") return loadRecent();
  return loadFiles();
}

async function loadFiles() {
  state.loading = true;
  const params = new URLSearchParams({ sort: state.sort });
  if (state.parentId !== null) params.set("parent_id", state.parentId);
  if (state.q) params.set("q", state.q);
  try {
    const data = await api("/api/files?" + params.toString());
    state.items = data.items;
    state.breadcrumb = data.breadcrumb;
    state.parentId = data.parent_id;
    state.usage = data.usage;
    renderCrumbs();
    renderList();
    renderUsage();
  } catch (e) {
    toast(errText(e), "err");
  } finally {
    state.loading = false;
  }
}

async function loadRecent() {
  const data = await api("/api/files/recent?limit=40");
  state.items = data.items;
  state.breadcrumb = [];
  renderCrumbs();
  renderList();
  const st = await api("/api/stats");
  state.usage = { used: st.used, quota: st.quota, trash: st.trash };
  renderUsage();
}

async function loadTrash() {
  const data = await api("/api/trash");
  state.items = data.items;
  state.breadcrumb = [];
  renderCrumbs();
  renderList();
  state.usage = { used: data.usage.used, quota: state.usage.quota, trash: data.usage.trash };
  const st = await api("/api/stats").catch(() => null);
  if (st) state.usage.quota = st.quota;
  renderUsage();
}

/* ------------------------------------------------------------ 渲染 */

function renderCrumbs() {
  const box = $("#crumbs");
  box.innerHTML = "";
  if (state.view === "recent") {
    box.innerHTML = `<span class="crumb current">最近使用</span>`;
    return;
  }
  if (state.view === "trash") {
    box.innerHTML = `<span class="crumb current">回收站</span>`;
    return;
  }
  if (state.q) {
    box.innerHTML = `<span class="crumb" data-root>全部文件</span><span class="crumb-sep">›</span><span class="crumb current">搜索「${escapeHTML(state.q)}」</span>`;
    $("[data-root]", box).onclick = () => { state.q = ""; $("#searchInput").value = ""; state.parentId = null; refresh(); };
    return;
  }
  const root = document.createElement("span");
  root.className = "crumb" + (state.breadcrumb.length ? "" : " current");
  root.textContent = "全部文件";
  root.onclick = () => { state.parentId = null; refresh(); };
  box.appendChild(root);
  state.breadcrumb.forEach((c, i) => {
    const sep = document.createElement("span");
    sep.className = "crumb-sep";
    sep.textContent = "›";
    box.appendChild(sep);
    const el = document.createElement("span");
    const last = i === state.breadcrumb.length - 1;
    el.className = "crumb" + (last ? " current" : "");
    el.textContent = c.name;
    el.title = c.name;
    if (!last) el.onclick = () => { state.parentId = c.id; refresh(); };
    box.appendChild(el);
  });
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function renderList() {
  const list = $("#fileList");
  const empty = $("#emptyState");
  list.innerHTML = "";

  const head = $("#listHead");
  head.querySelectorAll(".col-size, .col-time").forEach((n) => n.classList.remove("hidden"));

  if (!state.items.length) {
    empty.classList.remove("hidden");
    const isTrash = state.view === "trash";
    const isSearch = !!state.q;
    empty.querySelector("b").textContent = isTrash ? "回收站是空的" : isSearch ? "没找到匹配的文件" : "这里空空如也";
    empty.querySelector("small").textContent = isTrash
      ? "删掉的文件会先放在这里，30 天内可还原"
      : isSearch ? "换个关键词试试" : "把文件拖进来，或者点右上角「上传」";
    $("#stageFoot").textContent = "共 0 项";
    return;
  }
  empty.classList.add("hidden");

  const frag = document.createDocumentFragment();
  state.items.forEach((item, idx) => {
    const kind = kindOf(item);
    const row = document.createElement("div");
    row.className = "row" + (item.is_dir ? " is-dir" : "");
    row.style.animationDelay = Math.min(idx * 18, 260) + "ms";
    row.dataset.id = item.id;

    const sub = item.is_dir
      ? (item.child_count ? `${item.child_count} 项` : "空文件夹")
      : KIND_LABEL[kind];

    row.innerHTML = `
      <div class="cell-name">
        <div class="file-icon ic-${kind}">
          <svg viewBox="0 0 24 24">${ICONS[kind] || ICONS.file}</svg>
        </div>
        <div class="name-block">
          <span class="name-text" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</span>
          <span class="name-sub">${sub}</span>
        </div>
      </div>
      <span class="cell-size col-size">${item.is_dir ? "—" : fmtSize(item.size)}</span>
      <span class="cell-time col-time">${fmtTime(state.view === "trash" ? item.deleted_at : item.updated_at)}</span>
      <div class="row-act"></div>`;
    frag.appendChild(row);

    const act = $(".row-act", row);
    if (state.view === "trash") {
      act.appendChild(iconBtn("restore", "还原", () => restoreItem(item)));
      act.appendChild(iconBtn("trash", "彻底删除", () => purgeItem(item), "del"));
    } else {
      if (!item.is_dir) {
        act.appendChild(iconBtn("download", "下载", () => downloadItem(item)));
        if (["image", "pdf", "doc", "code", "file", "video", "audio"].includes(kind))
          act.appendChild(iconBtn("eye", "预览", () => previewItem(item, kind)));
      }
      act.appendChild(iconBtn("pencil", "重命名", () => renameItem(item)));
      act.appendChild(iconBtn("trash", "删除", () => trashItem(item), "del"));
    }

    if (item.is_dir && state.view !== "trash") {
      row.addEventListener("dblclick", () => enterFolder(item));
      row.addEventListener("click", (e) => {
        if (e.target.closest(".icon-btn")) return;
        if (e.detail === 1) selectRow(row);
      });
      // 移动端单击即进入
      if (window.matchMedia("(max-width: 980px)").matches) {
        row.onclick = (e) => { if (!e.target.closest(".icon-btn")) enterFolder(item); };
      }
    } else {
      row.addEventListener("click", (e) => {
        if (e.target.closest(".icon-btn")) return;
        selectRow(row);
      });
    }
  });
  list.appendChild(frag);

  const total = state.items.reduce((s, i) => s + (i.is_dir ? 0 : i.size), 0);
  $("#stageFoot").innerHTML = `<span>共 ${state.items.length} 项</span><span>占用 ${fmtSize(total)}</span><span>${state.view === "trash" ? "回收站内容不计入配额" : "文件夹可直接进入"}</span>`;
}

function iconBtn(name, title, handler, extra = "") {
  const b = document.createElement("button");
  b.className = "icon-btn " + extra;
  b.title = title;
  b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;
  b.addEventListener("click", (e) => { e.stopPropagation(); handler(); });
  return b;
}

function selectRow(row) {
  $$(".row.selected").forEach((r) => r.classList.remove("selected"));
  row.classList.add("selected");
}

function renderUsage() {
  const { used, quota } = state.usage;
  const ratio = quota ? Math.min(1, used / quota) : 0;
  const C = 163.36;
  const ring = $("#ringFg");
  ring.style.strokeDashoffset = String(C * (1 - ratio));
  ring.style.stroke = ratio > 0.9 ? "#ff7a9c" : ratio > 0.7 ? "#ffc46b" : "#8bd4ff";
  $("#ringPct").textContent = Math.round(ratio * 100) + "%";
  $("#quotaUsed").textContent = fmtSize(used);
  $("#quotaTotal").textContent = fmtSize(quota);
}

/* ------------------------------------------------------------ 文件操作 */

function enterFolder(item) {
  state.parentId = item.id;
  state.q = "";
  $("#searchInput").value = "";
  refresh();
}

function downloadItem(item) {
  const a = document.createElement("a");
  a.href = `/api/files/${item.id}/download`;
  a.download = item.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function renameItem(item) {
  const name = await dialog({
    title: "重命名",
    desc: "给这个" + (item.is_dir ? "文件夹" : "文件") + "换个名字",
    value: item.name,
    okText: "保存",
  });
  if (!name || name === item.name) return;
  try {
    await postJSON(`/api/files/${item.id}`, { name }, "PATCH");
    toast("已重命名", "ok");
    refresh();
  } catch (e) { toast(errText(e), "err"); }
}

async function trashItem(item) {
  try {
    await api(`/api/files/${item.id}`, { method: "DELETE" });
    toast(`「${item.name}」已移入回收站`);
    refresh();
  } catch (e) { toast(errText(e), "err"); }
}

async function restoreItem(item) {
  try {
    await api(`/api/files/${item.id}/restore`, { method: "POST" });
    toast("已还原", "ok");
    refresh();
  } catch (e) { toast(errText(e), "err"); }
}

async function purgeItem(item) {
  const ok = await dialog({
    title: "彻底删除？",
    desc: `「${item.name}」将被永久删除，无法恢复。`,
    okText: "永久删除",
    danger: true,
    input: false,
  });
  if (!ok) return;
  try {
    await api(`/api/trash/${item.id}`, { method: "DELETE" });
    toast("已永久删除");
    refresh();
  } catch (e) { toast(errText(e), "err"); }
}

async function newFolder() {
  const name = await dialog({ title: "新建文件夹", placeholder: "文件夹名称", okText: "创建" });
  if (!name) return;
  try {
    await postJSON("/api/folders", { name, parent_id: state.parentId });
    toast("文件夹已创建", "ok");
    refresh();
  } catch (e) { toast(errText(e), "err"); }
}

/* ------------------------------------------------------------ 弹窗 */

let dialogResolve = null;

function dialog({ title, desc = "", value = "", placeholder = "", okText = "确定", danger = false, input = true }) {
  return new Promise((resolve) => {
    const modal = $("#modal");
    $("#modalTitle").textContent = title;
    $("#modalDesc").textContent = desc;
    $("#modalDesc").classList.toggle("hidden", !desc);
    const inp = $("#modalInput");
    inp.classList.toggle("hidden", !input);
    inp.value = value;
    inp.placeholder = placeholder;
    const ok = $("#modalOk");
    ok.textContent = okText;
    ok.className = "btn " + (danger ? "danger" : "primary");
    modal.classList.remove("hidden");
    dialogResolve = resolve;
    if (input) setTimeout(() => { inp.focus(); inp.select(); }, 60);
  });
}

function closeDialog(result) {
  $("#modal").classList.add("hidden");
  const r = dialogResolve;
  dialogResolve = null;
  if (r) r(result);
}

$("#modalCancel").addEventListener("click", () => closeDialog(null));
$("#modalOk").addEventListener("click", () => {
  const inp = $("#modalInput");
  const hasInput = !inp.classList.contains("hidden");
  closeDialog(hasInput ? inp.value.trim() : true);
});
$("#modalInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); $("#modalOk").click(); }
});
$$("[data-close]").forEach((n) => n.addEventListener("click", () => {
  if ($("#preview").contains(n)) closePreview();
  else closeDialog(null);
}));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!$("#preview").classList.contains("hidden")) closePreview();
    else if (!$("#modal").classList.contains("hidden")) closeDialog(null);
  }
});

/* ------------------------------------------------------------ 预览 */

let previewUrl = null;

async function previewItem(item, kind) {
  const url = `/api/files/${item.id}/download?inline=1`;
  $("#previewName").textContent = item.name;
  const stage = $("#previewStage");
  stage.innerHTML = "";
  if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }

  if (kind === "image") {
    const img = document.createElement("img");
    img.src = url;
    stage.appendChild(img);
  } else if (kind === "video") {
    const v = document.createElement("video");
    v.src = url; v.controls = true; v.style.maxWidth = "100%"; v.style.maxHeight = "100%";
    stage.appendChild(v);
  } else if (kind === "audio") {
    const a = document.createElement("audio");
    a.src = url; a.controls = true;
    stage.appendChild(a);
  } else if (kind === "pdf") {
    const f = document.createElement("iframe");
    f.src = url;
    stage.appendChild(f);
  } else {
    const pre = document.createElement("pre");
    pre.textContent = "载入中…";
    stage.appendChild(pre);
    try {
      const res = await fetch(url, { credentials: "include" });
      const text = await res.text();
      pre.textContent = text.length > 200000 ? text.slice(0, 200000) + "\n\n…（文件较大，已截断）" : text;
    } catch (e) {
      pre.textContent = "无法预览该文件，请直接下载。";
    }
  }
  $("#previewDownload").onclick = () => downloadItem(item);
  $("#preview").classList.remove("hidden");
}

function closePreview() {
  $("#preview").classList.add("hidden");
  $("#previewStage").innerHTML = "";
}

/* ------------------------------------------------------------ 上传 */

const uploadQueue = [];
let uploading = false;

function addFiles(files) {
  const valid = [...files].filter((f) => f.size <= state.cfg.max_file_bytes);
  if (valid.length < files.length) toast("部分文件超过单文件大小上限，已跳过", "err");
  if (!valid.length) return;
  for (const f of valid) {
    uploadQueue.push({ file: f, parentId: state.view === "files" ? state.parentId : null });
  }
  $("#uploadDock").classList.remove("hidden");
  pumpQueue();
}

async function pumpQueue() {
  if (uploading) return;
  uploading = true;
  while (uploadQueue.length) {
    const job = uploadQueue.shift();
    try {
      await runUpload(job.file, job.parentId);
    } catch (e) {
      console.error(e);
    }
  }
  uploading = false;
  $("#dockTitle").textContent = "上传完成";
  refresh();
  setTimeout(() => {
    if (!uploading && !uploadQueue.length) {
      $("#uploadDock").classList.add("hidden");
      $("#dockList").innerHTML = "";
    }
  }, 6000);
}

function dockItem(name) {
  const node = document.createElement("div");
  node.className = "up-item";
  node.innerHTML = `
    <div class="up-top">
      <span class="up-name" title="${escapeHTML(name)}">${escapeHTML(name)}</span>
      <span class="up-status">准备中</span>
    </div>
    <div class="up-bar"><div class="up-fill"></div></div>`;
  $("#dockList").appendChild(node);
  $("#uploadDock").classList.remove("hidden");
  $("#dockTitle").textContent = "正在上传";
  return {
    node,
    set(pct, text, cls = "") {
      $(".up-fill", node).style.width = Math.min(100, pct).toFixed(1) + "%";
      $(".up-status", node).textContent = text;
      node.className = "up-item " + cls;
    },
  };
}

async function runUpload(file, parentId) {
  const ui = dockItem(file.name);
  try {
    if (file.size > state.cfg.chunk_size) {
      await uploadChunked(file, parentId, ui);
    } else {
      await uploadSimple(file, parentId, ui);
    }
    ui.set(100, "完成", "done");
    setTimeout(() => node_fade(ui.node), 4000);
  } catch (e) {
    ui.set(100, errText(e), "error");
    toast(`${file.name}：${errText(e)}`, "err");
  }
}

function node_fade(node) {
  node.style.transition = "opacity .5s, transform .5s";
  node.style.opacity = "0";
  node.style.transform = "translateX(12px)";
  setTimeout(() => node.remove(), 520);
}

function simpleUploadXHR(file, parentId, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file, file.name);
    if (parentId !== null && parentId !== undefined) fd.append("parent_id", String(parentId));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/files/upload");
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(data || { message: `HTTP ${xhr.status}` });
    };
    xhr.onerror = () => reject({ message: "网络中断" });
    xhr.send(fd);
  });
}

async function uploadSimple(file, parentId, ui) {
  ui.set(0, "上传中");
  await simpleUploadXHR(file, parentId, (p) => ui.set(p * 100, `${Math.round(p * 100)}%`));
}

async function sha256Of(file) {
  if (file.size > 64 * 1024 * 1024) return null; // 大文件跳过校验，避免卡住
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function uploadChunked(file, parentId, ui) {
  ui.set(0, "计算校验…");
  const checksum = await sha256Of(file);
  const init = await postJSON("/api/uploads/init", {
    name: file.name,
    size: file.size,
    parent_id: parentId,
    checksum,
  });
  const { upload_id, chunk_size, total_chunks: total } = init;

  // 断点续传：先问服务端已经收到哪些分片
  let received = new Set();
  try {
    const st = await api(`/api/uploads/${upload_id}`);
    received = new Set(st.received || []);
  } catch (e) {}

  const chunkBytes = (i) => Math.min(chunk_size, file.size - i * chunk_size);
  let sentBytes = 0;
  for (const i of received) sentBytes += chunkBytes(i);
  const resumeNote = received.size ? `续传（已有 ${received.size}/${total} 片）` : "";
  ui.set((sentBytes / Math.max(1, file.size)) * 100, resumeNote || "上传中");

  for (let i = 0; i < total; i++) {
    if (received.has(i)) continue;
    const start = i * chunk_size;
    const end = Math.min(start + chunk_size, file.size);
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", `/api/uploads/${upload_id}/chunks/${i}`);
      xhr.withCredentials = true;
      xhr.upload.onprogress = (e) => {
        const overall = (sentBytes + e.loaded) / Math.max(1, file.size);
        ui.set(overall * 100, `${Math.round(overall * 100)}% · 分片 ${i + 1}/${total}`);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else {
          let d = null;
          try { d = JSON.parse(xhr.responseText); } catch (e) {}
          reject(d || { message: `分片 ${i} 上传失败` });
        }
      };
      xhr.onerror = () => reject({ message: "网络中断，重新上传可续传" });
      xhr.send(file.slice(start, end));
    });
    sentBytes += end - start;
    ui.set((sentBytes / Math.max(1, file.size)) * 100, `${Math.round((sentBytes / Math.max(1, file.size)) * 100)}% · 分片 ${i + 1}/${total}`);
  }

  ui.set(100, "校验合并…");
  await postJSON(`/api/uploads/${upload_id}/complete`, {});
}

/* ------------------------------------------------------------ 事件绑定 */

$("#uploadBtn").addEventListener("click", () => $("#fileInput").click());
$("#fileInput").addEventListener("change", (e) => {
  if (e.target.files?.length) addFiles(e.target.files);
  e.target.value = "";
});
$("#newFolderBtn").addEventListener("click", newFolder);

let searchTimer = null;
$("#searchInput").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  const v = e.target.value.trim();
  searchTimer = setTimeout(() => {
    state.q = v;
    state.view = "files";
    if (v) state.parentId = null;
    $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view && !v));
    loadFiles();
  }, 280);
});

$("#sortSel").addEventListener("change", (e) => {
  state.sort = e.target.value;
  refresh();
});

// 拖拽上传
const dropZone = $("#dropZone");
let dragDepth = 0;
["dragenter", "dragover"].forEach((ev) =>
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    if (e.dataTransfer?.types?.includes("Files")) {
      if (ev === "dragenter") dragDepth++;
      dropZone.classList.add("dragging");
    }
  })
);
dropZone.addEventListener("dragleave", (e) => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) dropZone.classList.remove("dragging");
});
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropZone.classList.remove("dragging");
  const files = e.dataTransfer?.files;
  if (files?.length) addFiles(files);
});
// 阻止浏览器在页面其他位置打开文件
["dragover", "drop"].forEach((ev) =>
  window.addEventListener(ev, (e) => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); })
);

// 鼠标跟随高光
document.addEventListener(
  "pointermove",
  (e) => {
    const el = e.target.closest?.(".glass[data-spec]");
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  },
  { passive: true }
);

$("#dockClose").addEventListener("click", () => {
  $("#uploadDock").classList.add("hidden");
  $("#dockList").innerHTML = "";
});

/* ------------------------------------------------------------ 启动 */

async function boot() {
  try {
    const cfg = await api("/api/auth/config");
    state.cfg = cfg;
    if (!cfg.allow_signup) {
      $("#authTabs").classList.add("hidden");
      setAuthTab("login");
    }
  } catch (e) {}
  try {
    const me = await api("/api/auth/me");
    state.user = me.user;
    showApp();
  } catch (e) {
    showAuth();
  }
}

boot();
