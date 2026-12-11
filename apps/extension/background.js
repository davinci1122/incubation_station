// INTERNET CABINET 保存拡張。
// 保存そのものはアプリ側（?add= を読んで保存する処理）に任せ、ここではアプリのページを開くだけにする。
// そのため認証情報はこの拡張に持たせない。
// 今開いているページを保存するときは、タイトル・画像・説明をブラウザで読んで hint_* として一緒に渡す。
// ボット対策でGASからの取得を拒むサイトでも、ブラウザなら読めるため。

const APP_URL = "https://davinci1122.github.io/incubation_station/";
const MENU_ID = "cabinet-save-link";

function openApp(url, hint) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  const q = new URLSearchParams({ add: url });
  if (hint?.title) q.set("hint_title", hint.title.slice(0, 300));
  if (hint?.image && /^https?:\/\//i.test(hint.image) && hint.image.length <= 2000) q.set("hint_image", hint.image);
  if (hint?.description) q.set("hint_desc", hint.description.slice(0, 300));
  chrome.tabs.create({ url: `${APP_URL}?${q.toString()}` });
}

// ページ内で動く関数。og:title / og:image / description を読む（なければ <title> とページ内の大きな画像）。
function readPageMeta() {
  const meta = (...keys) => {
    for (const k of keys) {
      const el = document.querySelector(`meta[property="${k}"], meta[name="${k}"]`);
      const v = el?.getAttribute("content")?.trim();
      if (v) return v;
    }
    return "";
  };
  const abs = (u) => {
    try { return u ? new URL(u, document.baseURI).href : ""; } catch { return ""; }
  };
  let image = abs(meta("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"));
  if (!image) {
    const big = [...document.images].find((img) => img.naturalWidth >= 300 && img.naturalHeight >= 200 && /^https?:/i.test(img.currentSrc || img.src));
    image = big ? big.currentSrc || big.src : "";
  }
  return {
    title: (meta("og:title", "twitter:title") || document.title || "").replace(/\s+/g, " ").trim(),
    image,
    description: meta("og:description", "description", "twitter:description").replace(/\s+/g, " ").trim(),
  };
}

async function savePage(tab) {
  let hint;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPageMeta });
    hint = res?.result;
  } catch {
    hint = undefined; // chrome:// やストアなど読めないページは、URLだけ渡す
  }
  openApp(tab.url, hint);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "INTERNET CABINET に保存",
    contexts: ["link"],
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_ID) openApp(info.linkUrl);
});

chrome.action.onClicked.addListener((tab) => {
  savePage(tab);
});
