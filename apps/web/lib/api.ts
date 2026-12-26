import { GAS_URL } from "./config";
import { getToken, renewToken, setToken } from "./google";

export class ApiError extends Error {
  code: string;
  extra: unknown;
  constructor(code: string, message: string, extra?: unknown) {
    super(message);
    this.code = code;
    this.extra = extra;
  }
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string; extra?: unknown } };

/**
 * Google のIDトークン（1時間で切れる）を、端末用のログイン情報（サーバーが発行し、使うたびに期限が延びる）に替える。
 * 替えられなくても、そのまま Google のトークンで続ける。
 */
async function ensureSession(): Promise<void> {
  const current = getToken();
  if (!current || current.startsWith("s1.")) return;
  try {
    const data = await send<{ session_token: string }>("session.create", {});
    setToken(data.session_token);
  } catch {
    // 次の呼び出しで取り直す
  }
}

/** GAS のデータAPIを呼ぶ。トークンが切れていたら、取り直して1回だけ再送する。 */
export async function call<T = unknown>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  await ensureSession();
  try {
    return await send<T>(action, params);
  } catch (e) {
    if (e instanceof ApiError && e.code === "UNAUTHENTICATED") {
      if (await renewToken()) {
        await ensureSession();
        return send<T>(action, params);
      }
      // 取り直せなければ、ログイン画面に戻す（送信待ちの列は端末に残る）。
      setToken(null);
    }
    throw e;
  }
}

/** プリフライトを避けるため text/plain で送る。 */
async function send<T>(action: string, params: Record<string, unknown>): Promise<T> {
  const idToken = getToken();
  if (!idToken) throw new ApiError("UNAUTHENTICATED", "ログインが必要です。");
  let response: Response;
  try {
    response = await fetch(GAS_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ id_token: idToken, action, params }),
      redirect: "follow",
    });
  } catch {
    throw new ApiError("NETWORK", "通信できませんでした。接続を確認してください。");
  }
  let body: Envelope<T>;
  try {
    body = (await response.json()) as Envelope<T>;
  } catch {
    throw new ApiError("NETWORK", "サーバーから正しい応答がありませんでした。");
  }
  if (!body.ok) {
    throw new ApiError(body.error.code, body.error.message, body.error.extra);
  }
  return body.data;
}

/** ログインなしで呼べる操作（共有リンクの閲覧）。 */
export async function publicCall<T = unknown>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(GAS_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, params }),
      redirect: "follow",
    });
  } catch {
    throw new ApiError("NETWORK", "通信できませんでした。接続を確認してください。");
  }
  let body: Envelope<T>;
  try {
    body = (await response.json()) as Envelope<T>;
  } catch {
    throw new ApiError("NETWORK", "サーバーから正しい応答がありませんでした。");
  }
  if (!body.ok) throw new ApiError(body.error.code, body.error.message, body.error.extra);
  return body.data;
}
