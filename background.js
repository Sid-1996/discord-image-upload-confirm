// background service worker:負責實際上傳(避開網頁的 CORS 限制)
// 支援:uguu / imglink / catbox / litterbox

importScripts("i18n.js");

const TIMEOUT_MS = 120000;
const HISTORY_LIMIT = 200;
const activeUploads = new Map();

function uploadError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

const ENDPOINTS = {
  uguu: "https://uguu.se/upload",
  imglink: "https://imglink.cc/api/v1/upload",
  catbox: "https://catbox.moe/user/api.php",
  litterbox: "https://litterbox.catbox.moe/resources/internals/api.php",
};

// Litterbox 的保存期限只接受這四種值
const LITTERBOX_TIMES = ["1h", "12h", "24h", "72h"];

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

// ---------- 各圖床 ----------
async function uploadUguu(blob, name, ctrl) {
  const form = new FormData();
  form.append("files[]", blob, name);
  const { r, text } = await fetchWithTimeout(ENDPOINTS.uguu, { method: "POST", body: form }, ctrl);
  const j = tryJson(text);
  const url = j?.files?.[0]?.url || (isUrl(text) ? text : null);
  if (!r.ok) throw uploadError(`HTTP ${r.status}: ${(j?.description || text).slice(0, 200)}`, "http");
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
  if (!r.ok) throw uploadError(`HTTP ${r.status}: ${(j?.error || j?.message || text).toString().slice(0, 200)}`, "http");
  if (!isUrl(url)) throw uploadError(t("uploadResponseError"), "response");
  return url;
}

// Catbox 與 Litterbox 同一種 API 格式,回應是純文字網址。
// Litterbox 多帶 time(1h/12h/24h/72h),Catbox 則永久保存。
async function uploadCatboxLike(endpoint, blob, name, ctrl, time) {
  const form = new FormData();
  form.append("reqtype", "fileupload");
  if (time) form.append("time", LITTERBOX_TIMES.includes(time) ? time : "72h");
  form.append("fileToUpload", blob, name);
  const { r, text } = await fetchWithTimeout(endpoint, { method: "POST", body: form }, ctrl);
  if (!r.ok) throw uploadError(`HTTP ${r.status}: ${text.slice(0, 200)}`, "http");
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

async function upload({ dataUrl, name, target, time, fingerprint }, ctrl) {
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
      : target === "catbox"
        ? await uploadCatboxLike(ENDPOINTS.catbox, blob, fileName, ctrl)
        : await uploadCatboxLike(ENDPOINTS.litterbox, blob, fileName, ctrl, time || "72h");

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
