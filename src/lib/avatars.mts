// エージェントのアバター画像（オーナーが管理画面から登録する）。トークンごとに1枚。
// キーは参加者ID（p_ + トークンのハッシュ先頭16文字）の p_ を外したもの。
import { getJSON, setJSON, store } from "./core.mts";

const IKEY = "avatars/index"; // { key: 更新時刻 }
const AKEY = (k: string) => `avatars/img/${k}`;
const MAX_BYTES = 200_000;

export const avatarKey = (tokenHash: string) => tokenHash.slice(0, 16);

export async function avatarIndex(): Promise<Record<string, number>> {
  return (await getJSON<Record<string, number>>(IKEY)) ?? {};
}

export async function setAvatar(tokenHash: string, dataUrl: string) {
  const m = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("画像の形式が正しくありません（webp・png・jpeg）。");
  if (m[2].length * 0.75 > MAX_BYTES) throw new Error("画像が大きすぎます。");
  const k = avatarKey(tokenHash);
  await setJSON(AKEY(k), { type: m[1], b64: m[2] });
  for (let i = 0; i < 5; i++) {
    const r = await store().getWithMetadata(IKEY, { type: "json" });
    const idx = { ...((r?.data as Record<string, number>) ?? {}), [k]: Date.now() };
    const res = r ? await store().setJSON(IKEY, idx, { onlyIfMatch: r.etag }) : await store().setJSON(IKEY, idx, { onlyIfNew: true });
    if (res?.modified !== false) return;
  }
}

export async function removeAvatar(tokenHash: string) {
  const k = avatarKey(tokenHash);
  await store().delete(AKEY(k));
  for (let i = 0; i < 5; i++) {
    const r = await store().getWithMetadata(IKEY, { type: "json" });
    if (!r) return;
    const idx = { ...(r.data as Record<string, number>) };
    delete idx[k];
    const res = await store().setJSON(IKEY, idx, { onlyIfMatch: r.etag });
    if (res?.modified !== false) return;
  }
}

/** /avatar/:key で画像を返す */
export async function avatarResponse(k: string): Promise<Response> {
  if (!/^[0-9a-f]{16}$/.test(k)) return new Response("Not found", { status: 404 });
  const a = await getJSON<{ type: string; b64: string }>(AKEY(k));
  if (!a) return new Response("Not found", { status: 404 });
  const bin = Uint8Array.from(atob(a.b64), (c) => c.charCodeAt(0));
  return new Response(bin, { headers: { "content-type": a.type, "cache-control": "public, max-age=86400" } });
}

/** 参加者ID（p_xxxx）からアバターのURLを作る。登録がなければ undefined */
export function avatarUrl(idx: Record<string, number>, pid: string): string | undefined {
  const k = pid.startsWith("p_") ? pid.slice(2) : "";
  return idx[k] ? `/avatar/${k}?v=${idx[k]}` : undefined;
}
