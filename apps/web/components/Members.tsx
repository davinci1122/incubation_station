"use client";

import { useEffect, useState } from "react";
import { ApiError, call } from "@/lib/api";

const H2 = "font-display text-2xl font-light tracking-tight";
const BTN = "min-h-11 cursor-pointer rounded-[22px] border border-line bg-white/50 px-4 text-sm disabled:cursor-default disabled:opacity-40";

type Member = { email: string; owner: boolean };

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "処理できませんでした。通信を確認してもう一度お試しください。");

/** 利用者の管理。管理者（ALLOWED_EMAIL の先頭）にだけ表示する。 */
export function Members() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    call<Member[]>("users.list")
      .then((list) => { if (alive) setMembers(list); })
      .catch(() => { if (alive) setHidden(true); }); // 管理者以外には出さない
    return () => { alive = false; };
  }, []);

  if (hidden || members === null) return null;

  const run = async (action: "users.add" | "users.remove", target: string) => {
    setBusy(true); setError(""); setConfirming("");
    try {
      setMembers(await call<Member[]>(action, { email: target }));
      if (action === "users.add") setEmail("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className={H2}>利用者</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
        追加した人は、自分のGoogleアカウントでログインして、自分専用の保存場所として使えます。他の人の保存内容は見えません。データはこのスプレッドシートに入るので、管理者のあなたはシートから全員の内容を見られます。外した人のデータはシートに残ります。
      </p>
      {error !== "" && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {members.map((m) => (
          <li key={m.email} className="flex flex-wrap items-center gap-2 py-3">
            <span className="mr-auto break-all text-sm">{m.email}{m.owner && <span className="ml-2 text-xs text-ink-secondary">管理者</span>}</span>
            {!m.owner && (confirming === m.email ? (
              <button type="button" disabled={busy} onClick={() => void run("users.remove", m.email)} className={`${BTN} text-danger`}>本当に外す</button>
            ) : (
              <button type="button" disabled={busy} onClick={() => setConfirming(m.email)} className={BTN}>外す</button>
            ))}
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex flex-wrap gap-2"
        onSubmit={(e) => { e.preventDefault(); if (email.trim() !== "") void run("users.add", email.trim()); }}
      >
        <label className="flex min-h-11 flex-1 items-center rounded-[22px] border border-line bg-white/50 px-4">
          <span className="sr-only">追加するGoogleアカウントのメール</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="追加するGoogleアカウントのメール"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <button type="submit" disabled={busy || email.trim() === ""} className={BTN}>追加</button>
      </form>
    </div>
  );
}
