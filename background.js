// background service worker:負責實際上傳(避開網頁的 CORS 限制)
// 支援:uguu / imglink / catbox

importScripts("i18n.js");

const TIMEOUT_MS = 120000;
const HISTORY_LIMIT = 200;
const activeUploads = new Map();

// 只查詢 GitHub Releases 是否有新版本,不自動下載或更新
const UPDATE_API_URL = "https://api.github.com/repos/Sid-1996/discord-image-upload-confirm/releases/latest";
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

function uploadError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

const ENDPOINTS = {
  uguu: "https://uguu.se/upload",
  imglink: "https://imglink.cc/api/v1/upload",
  catbox: "https://catbox.moe/user/api.php",
};

async function fetchWithTimeout(url, options, ctrl) {
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { ...options, signal: ctrl.signal });
    const text = (await r.text()).trim();
    return { r, text };
  } catch (e) {
    if (e.name === "AbortError") {
      if (ctrl.signal.reason === "cancelled") throw uploadError(t("uploadCancelled"), "cancelled");
      if (ctrl.signal.reason === "skip") throw uploadError(t("uploadSkipped"), "skip");
      throw uploadError(t("uploadTimeout"), "timeout");
    }
    throw uploadError(e?.message || t("uploadNetworkError"), "network");
  } finally {
    clearTimeout(timer);
  }
}

const tryJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const isUrl = (s) => typeof s === "string" && s.startsWith("https://");

// 圖床的錯誤回應可能是整頁 HTML(例如 500 錯誤頁),只取 <title> 或去掉標籤的文字,
// 避免把整頁 HTML 塞進使用者的錯誤訊息。
function briefError(text) {
  const raw = String(text || "");
  const title = raw.match(/<title[^>]*>([^<]*)<\/title>/i);
  if (title) return title[1].trim().slice(0, 120);
  return raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

// ---------- 各圖床 ----------
async function uploadUguu(blob, name, ctrl) {
  const form = new FormData();
  form.append("files[]", blob, name);
  const { r, text } = await fetchWithTimeout(ENDPOINTS.uguu, { method: "POST", body: form }, ctrl);
  const j = tryJson(text);
  const url = j?.files?.[0]?.url || (isUrl(text) ? text : null);
  if (!r.ok) throw uploadError(`HTTP ${r.status}: ${(j?.description || briefError(text))}`, "http");
  if (!isUrl(url)) throw uploadError(t("uploadResponseError"), "response");
  return url;
}

async function uploadImglink(blob, name, ctrl) {
  const { imglinkKey: rawKey } = await chrome.storage.local.get("imglinkKey");
  const imglinkKey = typeof rawKey === "string" ? rawKey.trim() : "";
  if (!imglinkKey) throw uploadError(t("needImglinkKey"), "config");

  const form = new FormData();
  form.append("file", blob, name);
  const { r, text } = await fetchWithTimeout(ENDPOINTS.imglink, {
    method: "POST",
    headers: { "X-API-Key": imglinkKey },
    body: form,
  }, ctrl);
  const j = tryJson(text);
  // 文件的回應格式不只一種,全部都容錯處理
  const url =
    j?.url ||
    j?.directUrl ||
    j?.data?.url ||
    j?.images?.[0]?.url ||
    j?.data?.images?.[0]?.url ||
    null;
  if (!r.ok) throw uploadError(`HTTP ${r.status}: ${(j?.error || j?.message || briefError(text)).toString()}`, "http");
  if (!isUrl(url)) throw uploadError(t("uploadResponseError"), "response");
  return url;
}

// Catbox 的 API 回應是純文字網址。
async function uploadCatbox(blob, name, ctrl) {
  const form = new FormData();
  form.append("reqtype", "fileupload");
  form.append("fileToUpload", blob, name);
  const { r, text } = await fetchWithTimeout(ENDPOINTS.catbox, { method: "POST", body: form }, ctrl);
  if (!r.ok) throw uploadError(`HTTP ${r.status}: ${briefError(text)}`, "http");
  if (!isUrl(text)) throw uploadError(t("uploadResponseError"), "response");
  return text;
}

// ---------- 主流程 ----------
async function saveHistory(entry) {
  try {
    const { history = [] } = await chrome.storage.local.get("history");
    history.unshift(entry);
    await chrome.storage.local.set({ history: history.slice(0, HISTORY_LIMIT) });
  } catch (e) {
    console.warn("[upload] 寫入歷史失敗", e);
  }
}

async function upload({ dataUrl, name, target, fingerprint }, ctrl) {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
    throw new Error(t("imageOnly"));
  }
  if (!ENDPOINTS[target]) throw new Error(t("unknownTarget"));

  const blob = await (await fetch(dataUrl)).blob();
  const fileName = name || "image.png";

  const url = target === "uguu"
    ? await uploadUguu(blob, fileName, ctrl)
    : target === "imglink"
      ? await uploadImglink(blob, fileName, ctrl)
      : await uploadCatbox(blob, fileName, ctrl);

  await saveHistory({
    url,
    name: fileName,
    target,
    at: Date.now(),
    ...(typeof fingerprint === "string" && /^sha256-chunks-v1:[a-f0-9]{64}$/.test(fingerprint) ? { fingerprint } : {}),
  });
  return url;
}

// 接受請求的來源：Discord 網頁版、Stoat 網頁版(stoat.chat 及其子網域)
function isAllowedSenderUrl(url) {
  if (typeof url !== "string") return false;
  if (url.startsWith("https://discord.com/")) return true;
  try {
    const host = new URL(url).hostname;
    return host === "stoat.chat" || host.endsWith(".stoat.chat");
  } catch {
    return false;
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "cancelUpload") {
    if (sender.id === chrome.runtime.id && typeof msg.requestId === "string") {
      activeUploads.get(msg.requestId)?.abort(msg.reason === "skip" ? "skip" : "cancelled");
    }
    sendResponse({ ok: true });
    return;
  }
  if (msg?.type !== "upload") return;
  if (sender.id !== chrome.runtime.id) return;
  if (!isAllowedSenderUrl(sender.url)) return;

  const requestId = msg.requestId;
  const ctrl = new AbortController();
  if (typeof requestId === "string") activeUploads.set(requestId, ctrl);
  upload(msg, ctrl)
    .then((url) => sendResponse({ ok: true, url }))
    .catch((e) => sendResponse({
      ok: false,
      cancelled: ctrl.signal.reason === "cancelled",
      errorCode: e?.code || "unknown",
      error: e?.message || String(e),
    }))
    .finally(() => {
      if (typeof requestId === "string" && activeUploads.get(requestId) === ctrl) {
        activeUploads.delete(requestId);
      }
    });
  return true; // 非同步回應
});

// ---------- 版本更新提示 ----------
// 定期查 GitHub Releases,有新版本時在工具列圖示顯示紅點並在選單提示。
// 不自動下載、不自動更新:由使用者自行下載新版 ZIP 重新載入。
function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff > 0 ? 1 : -1;
  }
  return 0;
}

async function setUpdateBadge(hasUpdate) {
  try {
    if (hasUpdate) await chrome.action.setBadgeBackgroundColor({ color: "#d93025" });
    await chrome.action.setBadgeText({ text: hasUpdate ? "!" : "" });
  } catch (_) {}
}

async function checkForUpdate(force = false) {
  try {
    const { updateCheck = {} } = await chrome.storage.local.get("updateCheck");
    if (!force && Date.now() - (Number(updateCheck.at) || 0) < UPDATE_CHECK_INTERVAL_MS) return;
    const r = await fetch(UPDATE_API_URL, { headers: { Accept: "application/vnd.github+json" } });
    const j = r.ok ? await r.json() : null;
    const latest = typeof j?.tag_name === "string" ? j.tag_name : null;
    const info = {
      at: Date.now(),
      latest,
      url: typeof j?.html_url === "string" ? j.html_url : null,
      newer: !!latest && compareVersions(latest, chrome.runtime.getManifest().version) > 0,
    };
    await chrome.storage.local.set({ updateCheck: info });
    await setUpdateBadge(info.newer);
  } catch (_) {
    // 離線、速率限制或 API 變動時靜默失敗,不影響上傳功能
  }
}

chrome.runtime.onInstalled.addListener(() => checkForUpdate(true));
chrome.runtime.onStartup.addListener(() => checkForUpdate());
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name === "updateCheck") checkForUpdate();
});
try {
  chrome.alarms.create("updateCheck", { periodInMinutes: UPDATE_CHECK_INTERVAL_MS / 60000 });
} catch (_) {}
checkForUpdate();
