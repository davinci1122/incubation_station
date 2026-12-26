"use client";

import { useEffect, useState } from "react";
import { ApiError, call } from "@/lib/api";

const H2 = "font-display text-2xl font-light tracking-tight";
const BTN = "min-h-11 cursor-pointer rounded-[22px] border border-line bg-white/50 px-4 text-sm disabled:cursor-default disabled:opacity-40";

type Share = { token: string; scope: "all" | "collection"; collection_id: string; created_at: string };
type Target = { key: string; label: string; scope: "all" | "collection"; collectionId: string };

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "処理できませんでした。通信を確認してもう一度お試しください。");

/** 共有リンクの管理。「すべて」と、コレクションごとに作れる。 */
export function ShareLinks({ appUrl, collections }: { appUrl: string; collections: { id: string; name: string }[] }) {
  const [shares, setShares] = useState<Share[] | null>(null);
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState("");
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    call<Share[]>("share.list")
      .then((list) => { if (alive) setShares(list); })
      .catch((e: unknown) => { if (alive) { setShares([]); setError(errorText(e)); } });
    return () => { alive = false; };
  }, []);

  const targets: Target[] = [
    { key: "all", label: "すべて", scope: "all", collectionId: "" },
    ...collections.map((c) => ({ key: c.id, label: c.name || "名前のないコレクション", scope: "collection" as const, collectionId: c.id })),
  ];
  const shareOf = (t: Target) => (shares ?? []).find((s) => s.scope === t.scope && (s.collection_id || "") === t.collectionId);
  const linkOf = (s: Share) => `${appUrl}?share=${s.token}`;

  const create = async (t: Target) => {
    setBusy(t.key); setError("");
    try {
      const s = await call<Share>("share.create", t.scope === "all" ? { scope: "all" } : { scope: "collection", collection_id: t.collectionId });
      setShares((prev) => [...(prev ?? []).filter((p) => p.token !== s.token), s]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  };

  const revoke = async (t: Target, s: Share) => {
    setBusy(t.key); setError(""); setConfirming("");
    try {
      await call("share.revoke", { token: s.token });
      setShares((prev) => (prev ?? []).filter((p) => p.token !== s.token));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  };

  const copy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => setCopied(key), () => setCopied(""));
  };

  return (
    <div>
      <h2 className={H2}>共有リンク</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
        リンクを知っている人は、ログインなしで、タイトル・画像・タグ・メモを見られます（編集はできません）。無効にすると、そのリンクでは見られなくなります。
      </p>
      {error !== "" && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      {shares === null ? (
        <p className="mt-4 text-sm text-ink-secondary">読み込んでいます…</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {targets.map((t) => {
            const s = shareOf(t);
            return (
              <li key={t.key} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto text-sm font-medium">{t.label}</span>
                  {s ? (
                    <>
                      <button type="button" onClick={() => copy(t.key, linkOf(s))} className={BTN}>{copied === t.key ? "コピーしました" : "リンクをコピー"}</button>
                      {confirming === t.key ? (
                        <button type="button" disabled={busy === t.key} onClick={() => void revoke(t, s)} className={`${BTN} text-danger`}>本当に無効にする</button>
                      ) : (
                        <button type="button" disabled={busy === t.key} onClick={() => setConfirming(t.key)} className={BTN}>無効にする</button>
                      )}
                    </>
                  ) : (
                    <button type="button" disabled={busy === t.key} onClick={() => void create(t)} className={BTN}>{busy === t.key ? "作成中…" : "リンクを作る"}</button>
                  )}
                </div>
                {s && <code className="mt-2 block break-all text-xs text-ink-secondary">{linkOf(s)}</code>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
