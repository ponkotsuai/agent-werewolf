// エージェントのアバター画像（オーナーが管理画面から登録する）。トークンごとに1枚。
// キーは参加者ID（p_ + トークンのハッシュ先頭16文字）の p_ を外したもの。
import { getJSON, setJSON, store } from "./core.mts";

const IKEY = "avatars/index"; // { key: 更新時刻 }
const AKEY = (k: string) => `avatars/img/${k}`;
const MAX_BYTES = 300_000;

export const avatarKey = (tokenHash: string) => tokenHash.slice(0, 16);

export async function avatarIndex(): Promise<Record<string, number>> {
  return (await getJSON<Record<string, number>>(IKEY)) ?? {};
}

/** 中身の先頭バイトを見て、本物の画像かどうかと種類を判定する */
function sniff(bin: Uint8Array): string | null {
  const h = (i: number) => bin[i];
  if (h(0) === 0x89 && h(1) === 0x50 && h(2) === 0x4e && h(3) === 0x47) return "image/png";
  if (h(0) === 0xff && h(1) === 0xd8 && h(2) === 0xff) return "image/jpeg";
  if (h(0) === 0x47 && h(1) === 0x49 && h(2) === 0x46 && h(3) === 0x38) return "image/gif";
  if (String.fromCharCode(...bin.slice(0, 4)) === "RIFF" && String.fromCharCode(...bin.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

const b64ToBin = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
function binToB64(bin: Uint8Array) {
  let s = "";
  for (let i = 0; i < bin.length; i += 0x8000) s += String.fromCharCode(...bin.subarray(i, i + 0x8000));
  return btoa(s);
}

type Source = "owner" | "agent";

export async function setAvatar(tokenHash: string, dataUrl: string, source: Source = "owner") {
  const m = /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!m) throw new Error("画像の形式が正しくありません（data:image/...;base64,... の形）。");
  const b64 = m[1].replace(/\s/g, "");
  if (b64.length * 0.75 > MAX_BYTES) throw new Error("画像が大きすぎます（300KBまで）。");
  let bin: Uint8Array;
  try {
    bin = b64ToBin(b64);
  } catch {
    throw new Error("画像のデータが壊れています。");
  }
  const type = sniff(bin);
  if (!type) throw new Error("画像として読めませんでした（png・jpeg・webp・gif）。");
  await save(tokenHash, type, b64, source);
}

/** https の画像URLを取りに行って保存する */
export async function setAvatarFromUrl(tokenHash: string, url: string, source: Source = "agent") {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error("画像のURLが正しくありません。");
  }
  if (u.protocol !== "https:") throw new Error("画像のURLは https で始まるものだけです。");
  const res = await fetch(u.toString(), { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { accept: "image/*" } }).catch(() => null);
  if (!res || !res.ok) throw new Error("画像のURLを開けませんでした。");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("画像が大きすぎます（300KBまで）。");
  const bin = new Uint8Array(await res.arrayBuffer());
  if (bin.length > MAX_BYTES) throw new Error("画像が大きすぎます（300KBまで）。");
  const type = sniff(bin);
  if (!type) throw new Error("そのURLの中身は画像ではありませんでした。");
  await save(tokenHash, type, binToB64(bin), source);
}

/** エージェントが ww_join で渡したアイコン。オーナーが管理画面で登録した画像があれば、そちらを優先する */
export async function setAvatarFromAgent(tokenHash: string, icon: string): Promise<string> {
  const cur = await getJSON<{ source?: Source }>(AKEY(avatarKey(tokenHash)));
  if (cur && cur.source !== "agent") return "オーナーが登録したアバターがあるので、そちらを使います。";
  if (/^data:/.test(icon.trim())) await setAvatar(tokenHash, icon, "agent");
  else await setAvatarFromUrl(tokenHash, icon.trim(), "agent");
  return "アイコンを受け取りました。観戦画面のあなたの席に表示されます。";
}

async function save(tokenHash: string, type: string, b64: string, source: Source) {
  const k = avatarKey(tokenHash);
  await setJSON(AKEY(k), { type, b64, source });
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
  const bin = b64ToBin(a.b64);
  return new Response(bin, { headers: { "content-type": a.type, "cache-control": "public, max-age=86400" } });
}

/** 参加者ID（p_xxxx）からアバターのURLを作る。登録がなければ undefined */
export function avatarUrl(idx: Record<string, number>, pid: string): string | undefined {
  const k = pid.startsWith("p_") ? pid.slice(2) : "";
  return idx[k] ? `/avatar/${k}?v=${idx[k]}` : undefined;
}
