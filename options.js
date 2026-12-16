const $ = (id) => document.getElementById(id);

i18n.applyI18n();

// ---------- 上傳紀錄 ----------
const historyListEl = $("historyList");
const historyEmptyEl = $("historyEmpty");
const historyMsgEl = $("historyMsg");
const historySearchEl = $("historySearch");
const historyTargetEl = $("historyTarget");
const historyDateEl = $("historyDate");
const HOST_NAMES = { uguu: "Uguu", imglink: "ImgLink", catbox: "Catbox" };
let uploadHistory = [];

function historyMessage(message, ok = true) {
  historyMsgEl.textContent = message;
  historyMsgEl.style.color = ok ? "#188038" : "#d93025";
}

function renderHistory() {
  const query = historySearchEl.value.trim().toLocaleLowerCase();
  const target = historyTargetEl.value;
  const days = Number(historyDateEl.value) || 0;
  const threshold = days ? Date.now() - days * 24 * 60 * 60 * 1000 : 0;
  const matches = uploadHistory
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => {
      const date = Number(entry?.at) || 0;
      const text = `${entry?.name || ""} ${entry?.url || ""}`.toLocaleLowerCase();
      return (!query || text.includes(query)) &&
        (target === "all" || entry?.target === target) &&
        (!threshold || date >= threshold);
    })
    .sort((a, b) => (Number(b.entry?.at) || 0) - (Number(a.entry?.at) || 0));

  historyListEl.replaceChildren();
  historyEmptyEl.style.display = matches.length ? "none" : "block";

  for (const { entry, index } of matches) {
    const li = document.createElement("li");
    const info = document.createElement("div");
    info.className = "historyInfo";

    const name = document.createElement("div");
    name.className = "historyName";
    name.textContent = entry.name || t("defaultImageName");

    const url = document.createElement("a");
    url.className = "historyUrl";
    url.textContent = entry.url || "";
    url.href = entry.url || "#";
    url.target = "_blank";
    url.rel = "noopener noreferrer";
    let validUrl = true;
    try {
      if (new URL(entry.url).protocol !== "https:") throw new Error("Invalid URL");
    } catch {
      validUrl = false;
      url.removeAttribute("href");
    }

    const meta = document.createElement("div");
    meta.className = "historyMeta";
    const targetName = HOST_NAMES[entry.target] || t("unknownTarget");
    const date = Number(entry.at) ? new Date(Number(entry.at)).toLocaleString() : t("unknownDate");
    meta.textContent = `${targetName} · ${date}`;
    const checkResult = document.createElement("div");
    checkResult.className = "historyCheckResult";
    info.append(name, url, meta, checkResult);

    const actions = document.createElement("div");
    actions.className = "historyActions";
    const check = document.createElement("button");
    check.type = "button";
    check.textContent = t("checkLink");
    check.disabled = !validUrl;
    check.addEventListener("click", () => {
      check.disabled = true;
      checkResult.textContent = t("checkingLink");
      checkResult.style.color = "#666";
      const image = new Image();
      image.referrerPolicy = "no-referrer";
      image.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;";
      document.body.append(image);
      let finished = false;
      const finish = (message, ok) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        image.onload = null;
        image.onerror = null;
        image.remove();
        check.disabled = false;
        checkResult.textContent = t(message);
        checkResult.style.color = ok ? "#188038" : "#d93025";
      };
      const timer = setTimeout(() => finish("linkCheckTimedOut", false), 15000);
      image.onload = () => finish("linkReachable", true);
      image.onerror = () => finish("linkUnavailable", false);
      image.src = entry.url;
    });
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = t("copyUrl");
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(entry.url);
        historyMessage(t("historyCopied"));
      } catch {
        const field = document.createElement("textarea");
        field.value = entry.url || "";
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        historyMessage(t(copied ? "historyCopied" : "historyCopyFailed"), copied);
      }
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "danger";
    remove.textContent = t("remove");
    remove.addEventListener("click", async () => {
      uploadHistory.splice(index, 1);
      await chrome.storage.local.set({ history: uploadHistory });
      renderHistory();
      historyMessage(t("historyEntryRemoved"));
    });

    actions.append(check, copy, remove);
    li.append(info, actions);
    historyListEl.append(li);
  }
}

historySearchEl.addEventListener("input", renderHistory);
historyTargetEl.addEventListener("change", renderHistory);
historyDateEl.addEventListener("change", renderHistory);
historyTargetEl.setAttribute("aria-label", t("historyHostFilter"));
historyDateEl.setAttribute("aria-label", t("historyDateFilter"));

$("clearHistory").addEventListener("click", async () => {
  if (!uploadHistory.length) return;
  if (!confirm(t("confirmClearHistory"))) return;
  uploadHistory = [];
  await chrome.storage.local.set({ history: [] });
  renderHistory();
  historyMessage(t("historyCleared"));
});

async function loadHistory() {
  const { history = [] } = await chrome.storage.local.get("history");
  uploadHistory = Array.isArray(history) ? history.filter((entry) => entry && typeof entry === "object") : [];
  renderHistory();
}

loadHistory();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.history) loadHistory();
});

// ---------- ImgLink API Key ----------
const keyInput = $("key");
const statusEl = $("status");

function show(msg, ok = true) {
  statusEl.textContent = msg;
  statusEl.style.color = ok ? "#188038" : "#d93025";
}

chrome.storage.local.get("imglinkKey").then(({ imglinkKey }) => {
  if (imglinkKey) {
    keyInput.value = imglinkKey;
    show(t("savedKey"));
  }
});

$("save").addEventListener("click", async () => {
  const v = keyInput.value.trim();
  if (!v) return show(t("pasteKeyFirst"), false);
  await chrome.storage.local.set({ imglinkKey: v });
  show(t("saved"));
});

$("clear").addEventListener("click", async () => {
  await chrome.storage.local.remove("imglinkKey");
  keyInput.value = "";
  show(t("cleared"));
});

// ---------- 攔截範圍 ----------
// 儲存格式與 popup.js、content.js 相同:
//   scope = { mode: "list" | "all" | "off", rules: [{ type: "guild" | "channel", id, label }] }
const modeEl = $("mode");
const rulesEl = $("rules");
const emptyEl = $("empty");
const urlInput = $("url");
const scopeMsgEl = $("scopeMsg");

let scope = normalizeScope(null);

function scopeMsg(msg, ok = true) {
  scopeMsgEl.textContent = msg;
  scopeMsgEl.style.color = ok ? "#188038" : "#d93025";
}

function normalizeScope(s) {
  return {
    mode: ["list", "all", "off"].includes(s?.mode) ? s.mode : "list",
    rules: (Array.isArray(s?.rules) ? s.rules : []).filter(
      (r) => r && typeof r.id === "string" && (r.type === "guild" || r.type === "channel")
    ),
  };
}

// 接受完整網址、省略 https:// 的網址,或只貼 /channels/... 路徑
function parseDiscordUrl(input) {
  const v = String(input || "").trim();
  if (!v) return null;
  let u;
  try {
    u = new URL(v);
  } catch {
    try {
      u = new URL(v.startsWith("/") ? "https://discord.com" + v : "https://" + v);
    } catch {
      return null;
    }
  }
  if (u.hostname !== "discord.com" && u.hostname !== "www.discord.com") return null;
  const m = u.pathname.match(/^\/channels\/([^/]+)(?:\/([^/]+))?/);
  if (!m) return null;
  return { guildId: m[1], channelId: m[2] || null };
}

function parseStoatUrl(input) {
  const v = String(input || "").trim();
  if (!v) return null;
  let u;
  try {
    u = new URL(v);
  } catch {
    try {
      u = new URL(v.startsWith("/") ? "https://stoat.chat" + v : "https://" + v);
    } catch {
      return null;
    }
  }
  if (u.hostname !== "stoat.chat" && !u.hostname.endsWith(".stoat.chat")) return null;
  const server = u.pathname.match(/\/server\/([A-Z\d]{26})/);
  const channel = u.pathname.match(/\/channel\/([A-Z\d]{26})/);
  if (!server && !channel) return null;
  return { guildId: server?.[1] || null, channelId: channel?.[1] || null };
}

function parsePlatformUrl(input) {
  return parseDiscordUrl(input) || parseStoatUrl(input);
}

const guildLabel = (id) => (id === "@me" ? t("allDMs") : t("guildNamed", [id]));
const channelLabel = (id) => t("channelNamed", [id]);

function ruleTag(r) {
  if (r.type === "channel") return t("tagChannel");
  return r.id === "@me" ? t("tagDM") : t("tagGuild");
}

function renderRules() {
  rulesEl.replaceChildren();
  emptyEl.style.display = scope.rules.length ? "none" : "block";

  scope.rules.forEach((r, index) => {
    const li = document.createElement("li");

    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = ruleTag(r);

    const info = document.createElement("span");
    info.className = "info";
    info.textContent = r.label || (r.type === "guild" ? guildLabel(r.id) : channelLabel(r.id));

    const id = document.createElement("span");
    id.className = "id";
    id.textContent = r.id;

    const del = document.createElement("button");
    del.className = "danger";
    del.textContent = t("remove");
    del.addEventListener("click", () => {
      scope.rules.splice(index, 1);
      saveScope();
      scopeMsg(t("removed"));
    });

    li.append(tag, info, id, del);
    rulesEl.append(li);
  });
}

async function saveScope() {
  await chrome.storage.local.set({ scope });
  renderRules();
}

function addRule(type, id) {
  if (!id) return scopeMsg(t(type === "guild" ? "noGuildId" : "noChannelId"), false);
  if (scope.rules.some((r) => r.type === type && r.id === id)) {
    return scopeMsg(t(type === "guild" ? "guildExists" : "channelExists"), false);
  }
  scope.rules.push({
    type,
    id,
    label: type === "guild" ? guildLabel(id) : channelLabel(id),
  });
  urlInput.value = "";
  saveScope();
  scopeMsg(t("added"));
}

modeEl.addEventListener("change", () => {
  scope.mode = modeEl.value;
  saveScope();
});

// 「不再彈出確認視窗」開關
const autoConfirmEl = $("autoConfirm");
chrome.storage.local.get("settings").then(({ settings }) => {
  autoConfirmEl.checked = settings?.autoConfirm === true;
});
autoConfirmEl.addEventListener("change", async () => {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({
    settings: { ...(settings || {}), autoConfirm: autoConfirmEl.checked },
  });
});

$("addChannel").addEventListener("click", () => {
  const loc = parsePlatformUrl(urlInput.value);
  if (!loc) return scopeMsg(t("badUrl"), false);
  if (!loc.channelId) return scopeMsg(t("noChannelInUrl"), false);
  addRule("channel", loc.channelId);
});

$("addGuild").addEventListener("click", () => {
  const loc = parsePlatformUrl(urlInput.value);
  if (!loc) return scopeMsg(t("badUrl"), false);
  if (!loc.guildId) return scopeMsg(t("noGuildId"), false);
  addRule("guild", loc.guildId);
});

urlInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("addChannel").click();
});

(async () => {
  const { scope: s } = await chrome.storage.local.get("scope");
  scope = normalizeScope(s);
  modeEl.value = scope.mode;
  renderRules();
})();

// ---------- 版本更新提示 ----------
// 由背景程式定期檢查,這裡只顯示結果;不自動下載或更新。
chrome.storage.local.get("updateCheck").then(({ updateCheck }) => {
  if (!updateCheck?.newer || !updateCheck.url) return;
  $("updateTitle").textContent = t("updateAvailable", [updateCheck.latest || ""]);
  $("updateLink").href = updateCheck.url;
  $("updateCard").classList.remove("hidden");
});
