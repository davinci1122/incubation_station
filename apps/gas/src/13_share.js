/**
 * 共有リンク。リンクを知っている人は、ログインなしで見られる（閲覧のみ）。
 * 範囲は「すべて」か「1つのコレクション」。リンクはいつでも無効にできる。
 * リンクの一覧は Script Properties の "shares" に JSON で置く（シートや同期の対象にはしない）。
 */
var SHARE_KEY = "shares";
var SHARE_MAX_ITEMS = 2000;

function sharesAll_() {
  try {
    var list = JSON.parse(props_().getProperty(SHARE_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function sharesSave_(list) {
  props_().setProperty(SHARE_KEY, JSON.stringify(list));
}

function sharePublic_(s) {
  return { token: s.token, scope: s.scope, collection_id: s.collection_id || "", created_at: s.created_at };
}

/** share.list: 自分の共有リンク。 */
function shareList_(user) {
  return sharesAll_().filter(function (s) { return s.user_id === user.id; }).map(sharePublic_);
}

/** share.create: 同じ範囲のリンクがあればそれを返し、なければ作る。 */
function shareCreate_(db, user, p) {
  var scope = p.scope === "collection" ? "collection" : p.scope === "all" ? "all" : "";
  if (scope === "") throw err_("INVALID", "共有の範囲が正しくありません。");
  var collectionId = scope === "collection" ? String(p.collection_id || "") : "";
  if (scope === "collection") ownLive_(db, user, "collections", collectionId);
  var list = sharesAll_();
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (s.user_id === user.id && s.scope === scope && (s.collection_id || "") === collectionId) return sharePublic_(s);
  }
  var rec = {
    token: "sh_" + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "").slice(0, 8),
    user_id: user.id, email: user.email, scope: scope, collection_id: collectionId, created_at: now_()
  };
  list.push(rec);
  sharesSave_(list);
  return sharePublic_(rec);
}

/** share.revoke: リンクを無効にする。 */
function shareRevoke_(user, p) {
  var token = String(p.token || "");
  var list = sharesAll_();
  var rest = list.filter(function (s) { return !(s.user_id === user.id && s.token === token); });
  if (rest.length === list.length) throw err_("NOT_FOUND", "共有リンクが見つかりません。");
  sharesSave_(rest);
  return { ok: true };
}

/** share.view: ログインなしの閲覧。共有した範囲のアイテムだけを、表示に要る列だけ返す。 */
function shareView_(token) {
  var t = String(token || "");
  var rec = null;
  if (/^sh_[0-9a-f]{40}$/.test(t)) {
    var list = sharesAll_();
    for (var i = 0; i < list.length; i++) if (list[i].token === t) rec = list[i];
  }
  if (!rec) throw err_("NOT_FOUND", "この共有リンクは無効です。");
  var user;
  try {
    user = userFromEmail_(rec.email); // 外された利用者のリンクは無効
  } catch (e) {
    throw err_("NOT_FOUND", "この共有リンクは無効です。");
  }
  if (user.id !== rec.user_id) throw err_("NOT_FOUND", "この共有リンクは無効です。");
  var db = database_();
  var live = function (r) { return r.user_id === user.id && r.deleted_at === ""; };

  var items = {};
  db.table("items").rows.forEach(function (r) { if (live(r)) items[r.id] = r; });
  var tagNames = {};
  db.table("tags").rows.forEach(function (r) { if (live(r)) tagNames[r.id] = r.name; });
  var tagsOf = {};
  db.table("item_tags").rows.forEach(function (r) {
    if (live(r) && tagNames[r.tag_id] !== undefined) (tagsOf[r.item_id] = tagsOf[r.item_id] || []).push(tagNames[r.tag_id]);
  });

  var ids;
  var collection = null;
  if (rec.scope === "collection") {
    db.table("collections").rows.forEach(function (r) { if (live(r) && r.id === rec.collection_id) collection = r; });
    if (!collection) throw err_("NOT_FOUND", "この共有リンクは無効です。");
    ids = db.table("collection_items").rows
      .filter(function (r) { return live(r) && r.collection_id === collection.id && items[r.item_id]; })
      .sort(function (a, b) { return Number(a.sort_order || 0) - Number(b.sort_order || 0); })
      .map(function (r) { return r.item_id; });
  } else {
    ids = Object.keys(items).sort(function (a, b) {
      return items[a].created_at < items[b].created_at ? 1 : items[a].created_at > items[b].created_at ? -1 : 0;
    });
  }

  return {
    scope: rec.scope,
    title: collection ? collection.name : "",
    description: collection ? collection.description : "",
    items: ids.slice(0, SHARE_MAX_ITEMS).map(function (id) {
      var r = items[id];
      return {
        id: r.id, title: r.title, original_url: r.original_url, domain: r.domain, image_url: r.image_url,
        content_type: r.content_type, description: r.description, user_note: r.user_note,
        is_favorite: r.is_favorite, created_at: r.created_at, tags: tagsOf[r.id] || []
      };
    })
  };
}
