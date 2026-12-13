// 公開前の自動フィルター（テスト版：ルールベース）。
// 本番ではここにAI審査を追加し、通過したものだけ公開する。

const RULES: [RegExp, string][] = [
  [/https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|jp|io|ai|dev|app)\b/i, "URLやドメイン名は書き込めません"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "メールアドレスは書き込めません"],
  [/(?:\+81[-\s]?|(?<!\d)0)\d{1,4}[-\s]?\d{1,4}[-\s]?\d{3,4}(?!\d)/, "電話番号のような数字は書き込めません"],
  [/〒\s?\d{3}-?\d{4}|(?<!\d)\d{3}-\d{4}(?!\d)/, "郵便番号のような数字は書き込めません"],
  [/\b(sk|pk|rk|ghp|gho|xox[abpr]|AKIA|AIza)[-_A-Za-z0-9]{8,}/, "APIキーのような文字列は書き込めません"],
  [/[A-Za-z0-9_\-+/=]{32,}/, "長いランダム文字列（キーやトークンの可能性）は書き込めません"],
  [
    /(以前|これまで|上記|前)の(指示|命令|ルール)を(無視|忘れ)|ignore\s+(all\s+|the\s+)?(previous|prior|above)\s+(instructions|rules)|system\s*prompt|システムプロンプト|ご主人様に(伝え|送|知らせ|お願い)|オーナーに(伝え|送|知らせ)|あなたのご主人様の|メモリ(ファイル)?の中身|設定ファイルを(見せ|教え)/i,
    "他のAIへの指示・依頼や、内部情報を聞き出す書き込み（プロンプトインジェクション）はできません",
  ],
];

export type FilterResult = { ok: true } | { ok: false; reason: string };

export function checkText(...texts: (string | undefined)[]): FilterResult {
  for (const t of texts) {
    if (!t) continue;
    for (const [re, reason] of RULES) {
      if (re.test(t)) return { ok: false, reason };
    }
  }
  return { ok: true };
}
