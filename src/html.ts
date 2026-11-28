/**
 * 生成された HTML を読む。
 *
 * **設定ではなく出力を見る**のが要点。設定を入れたつもりでも、MPA では
 * テーマのクライアント側の実装が動かず出ていないことがある。
 * パーサは使わず正規表現で足りる範囲だけを見る。
 */
export interface ParsedPage {
  title?: string
  description?: string
  canonical?: string
  lang?: string
  og: Record<string, string>
  h1Count: number
  headingLevels: number[]
  images: number
  imagesWithoutAlt: number
  hasDate: boolean
  textLength: number
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

function decode(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

export function parsePage(html: string): ParsedPage {
  // 属性は「開いた引用符と同じ文字」で閉じる。`[^"']*` にすると
  // 「ideaman's Today」のようなアポストロフィで値が切れ、長さを誤る
  const one = (re: RegExp): string | undefined => {
    const m = html.match(re)
    const v = m?.[2] ?? m?.[1]
    return v ? decode(clean(v)) : undefined
  }

  const og: Record<string, string> = {}
  for (const m of html.matchAll(/<meta[^>]+property=["']og:([a-z:_]+)["'][^>]+content=(["'])((?:(?!\2).)*)\2/gi)) {
    if (m[1] && m[3]) og[m[1]] = clean(m[3])
  }

  const headings = [...html.matchAll(/<h([1-6])[\s>]/gi)].map((m) => Number(m[1]))
  // **`alt=""` は「装飾画像なので読み飛ばして」という正しい指定。**
  // 未設定と同じに数えると、テーマが出すロゴやアイコンで永久に警告が出続ける。
  // 問題なのは alt が **無い** 画像だけ。
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0])

  const text = clean(
    html
      .replace(/<head[\s\S]*?<\/head>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  )

  return {
    title: one(/<title[^>]*>([\s\S]*?)<\/title>/i),
    description: one(/<meta[^>]+name=["']description["'][^>]+content=(["'])((?:(?!\1).)*)\1/i),
    canonical: one(/<link[^>]+rel=["']canonical["'][^>]+href=(["'])((?:(?!\1).)*)\1/i),
    lang: one(/<html[^>]+lang=(["'])((?:(?!\1).)*)\1/i),
    og,
    h1Count: headings.filter((l) => l === 1).length,
    headingLevels: headings,
    images: imgs.length,
    // 値の無い `alt`（Vue のビルドが alt="" をこう書き出す）も alt="" と同じ装飾画像の指定
    imagesWithoutAlt: imgs.filter((t) => !/\salt(\s*=|[\s/>]|$)/i.test(t)).length,
    hasDate:
      /<time[^>]+datetime=["'][^"']+["']/i.test(html) ||
      /property=["']article:(published|modified)_time["']/i.test(html) ||
      /"date(Published|Modified)"\s*:/.test(html),
    textLength: text.length,
  }
}

export function skipsHeadingLevel(levels: number[]): boolean {
  let prev = 0
  for (const l of levels) {
    if (prev && l > prev + 1) return true
    prev = l
  }
  return false
}
