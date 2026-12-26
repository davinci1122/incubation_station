/**
 * 認証。入口は2つ。
 * - doPost: ブラウザが Google ログインで得た ID トークンを本文に入れて送る。
 * - api:    Apps Script API 経由。Google が呼び出し元を認証済み。
 * どちらも、Script Properties の ALLOWED_EMAIL（カンマ区切りで複数可）に載っている利用者だけを通す。
 * 先頭のメールが管理者で、利用者の追加・削除ができる。データは利用者ごとに分かれる（各行の user_id）。
 */
function props_() {
  return PropertiesService.getScriptProperties();
}

function allowedEmails_() {
  return String(props_().getProperty("ALLOWED_EMAIL") || "")
    .split(/[\s,]+/)
    .map(function (e) { return e.trim().toLowerCase(); })
    .filter(function (e, i, all) { return e !== "" && all.indexOf(e) === i; });
}

function userFromEmail_(email) {
  var allowed = allowedEmails_();
  var actual = String(email || "").trim().toLowerCase();
  if (actual === "" || allowed.indexOf(actual) < 0) throw err_("FORBIDDEN", "許可されていないアカウントです。");
  return { id: "u_" + sha256Hex_(actual).slice(0, 16), email: actual, isOwner: allowed[0] === actual };
}

function ownerOnly_(user) {
  if (!user.isOwner) throw err_("FORBIDDEN", "この操作は管理者だけができます。");
}

/** users.list: 利用者の一覧（管理者だけ）。 */
function usersList_(user) {
  ownerOnly_(user);
  return allowedEmails_().map(function (e, i) { return { email: e, owner: i === 0 }; });
}

/** users.add: 利用者を追加する（管理者だけ）。 */
function usersAdd_(user, p) {
  ownerOnly_(user);
  var email = String(p.email || "").trim().toLowerCase();
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) throw err_("INVALID", "メールアドレスの形が正しくありません。");
  var list = allowedEmails_();
  if (list.indexOf(email) < 0) list.push(email);
  props_().setProperty("ALLOWED_EMAIL", list.join(","));
  return usersList_(user);
}

/** users.remove: 利用者を外す（管理者だけ）。その人のデータはシートに残るが、ログインも共有リンクも使えなくなる。 */
function usersRemove_(user, p) {
  ownerOnly_(user);
  var email = String(p.email || "").trim().toLowerCase();
  if (email === user.email) throw err_("INVALID", "管理者自身は外せません。");
  var list = allowedEmails_();
  if (list.indexOf(email) < 0) throw err_("NOT_FOUND", "その利用者はいません。");
  props_().setProperty("ALLOWED_EMAIL", list.filter(function (e) { return e !== email; }).join(","));
  return usersList_(user);
}

var SESSION_PREFIX = "s1.";
var SESSION_DAYS = 60; // 最後に使ってから60日間はログインを求めない
var SESSION_REFRESH_SEC = 86400; // 期限の延長は1日に1回まで（書き込みを減らす）

function sessionKey_(token) {
  return "sess:" + sha256Hex_(token);
}

function createSession_(user) {
  var token = SESSION_PREFIX + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  var now = Math.floor(Date.now() / 1000);
  var rec = { email: user.email, exp: now + SESSION_DAYS * 86400, last: now };
  props_().setProperty(sessionKey_(token), JSON.stringify(rec));
  return { session_token: token, expires_at: rec.exp };
}

function sessionUser_(token) {
  var raw = props_().getProperty(sessionKey_(token));
  if (!raw) throw err_("UNAUTHENTICATED", "ログインの有効期限が切れています。");
  var rec = JSON.parse(raw);
  var now = Math.floor(Date.now() / 1000);
  if (Number(rec.exp) <= now) throw err_("UNAUTHENTICATED", "ログインの有効期限が切れています。");
  if (now - Number(rec.last) >= SESSION_REFRESH_SEC) {
    rec.last = now;
    rec.exp = now + SESSION_DAYS * 86400;
    props_().setProperty(sessionKey_(token), JSON.stringify(rec));
  }
  return userFromEmail_(rec.email);
}

function verifyIdToken_(idToken) {
  var token = String(idToken || "");
  if (token === "" || token.length > 4096) throw err_("UNAUTHENTICATED", "ログインが必要です。");
  if (token.indexOf(SESSION_PREFIX) === 0) return sessionUser_(token);
  var clientId = String(props_().getProperty("OAUTH_CLIENT_ID") || "");
  if (clientId === "") throw err_("NOT_SETUP", "OAUTH_CLIENT_ID が未設定です。");

  var cache = CacheService.getScriptCache();
  var cacheKey = "idt:" + sha256Hex_(token);
  var cached = cache.get(cacheKey);
  if (cached) return userFromEmail_(cached);

  var res = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw err_("UNAUTHENTICATED", "ログインの有効期限が切れています。");
  var info = JSON.parse(res.getContentText());
  var nowSec = Math.floor(Date.now() / 1000);
  var issOk = info.iss === "https://accounts.google.com" || info.iss === "accounts.google.com";
  if (!issOk || info.aud !== clientId || String(info.email_verified) !== "true" || Number(info.exp) <= nowSec) {
    throw err_("UNAUTHENTICATED", "ログイン情報を確認できませんでした。");
  }
  var user = userFromEmail_(info.email);
  var ttl = Math.max(1, Math.min(300, Number(info.exp) - nowSec));
  cache.put(cacheKey, user.email, ttl);
  return user;
}
