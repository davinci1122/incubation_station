// INTERNET CABINET 保存拡張。
// 保存そのものはアプリ側（?add= を読んで保存する処理）に任せ、ここではアプリのページを開くだけにする。
// そのため認証情報はこの拡張に持たせない。

const APP_URL = "https://davinci1122.github.io/incubation_station/";
const MENU_ID = "cabinet-save-link";

function saveUrl(url) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  chrome.tabs.create({ url: `${APP_URL}?add=${encodeURIComponent(url)}` });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "INTERNET CABINET に保存",
    contexts: ["link"],
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_ID) saveUrl(info.linkUrl);
});

chrome.action.onClicked.addListener((tab) => {
  saveUrl(tab.url);
});
