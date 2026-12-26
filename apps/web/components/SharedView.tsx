"use client";

import { useEffect, useState } from "react";
import { ApiError, publicCall } from "@/lib/api";
import type { Row } from "@/lib/store";
import { Card } from "./Card";
import { Orbs } from "./Orbs";

type RawItem = Record<string, unknown> & { tags?: unknown };
type Raw = { scope: "all" | "collection"; title: string; description: string; items: RawItem[] };
type SharedItem = { row: Row; tags: string[] };
type Shared = { title: string; description: string; items: SharedItem[] };

function toShared(raw: Raw): Shared {
  return {
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    items: (raw.items ?? []).map(({ tags, ...rest }) => ({
      row: Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v == null ? "" : String(v)])),
      tags: Array.isArray(tags) ? tags.map(String) : [],
    })),
  };
}

/** 共有リンク（?share=）の閲覧画面。ログインなしで見られる。編集はできない。 */
export function SharedView({ token }: { token: string }) {
  const [data, setData] = useState<Shared | null>(null);
  const [error, setError] = useState("");

  // 共有ページは検索エンジンに載せない。
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let alive = true;
    publicCall<Raw>("share.view", { token })
      .then((d) => { if (alive) setData(toShared(d)); })
      .catch((e: unknown) => { if (alive) setError(e instanceof ApiError ? e.message : "読み込めませんでした。"); });
    return () => { alive = false; };
  }, [token]);

  useEffect(() => {
    if (data) document.title = data.title ? `${data.title} — Internet Cabinet` : "Internet Cabinet";
  }, [data]);

  return (
    <div className="relative mx-auto min-h-dvh max-w-[1680px] overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-50">
        <Orbs seed={`internet-cabinet-share-${token}`} count={5} scale={2.6} />
      </div>
      <main className="relative px-5 pb-24 pt-6 sm:px-10">
        <p className="font-display text-2xl font-light leading-none tracking-tight">Internet Cabinet</p>
        {error !== "" ? (
          <p role="alert" className="mt-24 text-center font-display text-3xl font-light tracking-tight">{error}</p>
        ) : !data ? (
          <p className="mt-24 text-center font-display text-3xl font-light tracking-tight">読み込んでいます…</p>
        ) : (
          <>
            <h1 className="mt-12 font-display text-5xl font-light leading-none tracking-tight sm:text-7xl">{data.title || "Archive"}</h1>
            {data.description && <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-relaxed text-ink-secondary">{data.description}</p>}
            <p className="mt-4 text-xs text-ink-secondary">{data.items.length} items · 閲覧のみ</p>
            {data.items.length === 0 ? (
              <p className="mt-24 text-center font-display text-3xl font-light tracking-tight">まだ何もありません</p>
            ) : (
              <div className="mt-9 columns-2 gap-4 sm:gap-6 md:columns-3 xl:columns-4 2xl:columns-5">
                {data.items.map(({ row, tags }, i) => (
                  <Card
                    key={row.id}
                    index={i}
                    item={row}
                    tags={tags}
                    note={row.user_note ?? ""}
                    onOpen={() => {
                      if (/^https?:\/\//i.test(row.original_url ?? "")) window.open(row.original_url, "_blank", "noopener,noreferrer");
                    }}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
