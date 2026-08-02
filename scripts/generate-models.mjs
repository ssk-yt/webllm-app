/**
 * `prebuiltAppConfig` から一覧を抜き出して src/lib/prebuilt.generated.ts を書く。
 *
 * なぜビルド時に落とすのか:
 * `@mlc-ai/web-llm` はサブパスの export を持たず TVM のランタイムを同梱しているので、
 * `prebuiltAppConfig` を実行時に import するだけでメインスレッドのチャンクに約 6MB が
 * 入る。#8 で動的 import に逃がした分が台無しになるため、必要な値だけ先に取り出す。
 *
 * 副次的に、生成物が web-llm のバージョンに紐付くので、依存を上げたときに差分として
 * 現れる。model lib の URL が変わってキャッシュが失効する事故に気づきやすくなる。
 *
 *   npm run gen:models
 */
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { prebuiltAppConfig } = require('@mlc-ai/web-llm')
const { version } = require('@mlc-ai/web-llm/package.json')

const OUT = fileURLToPath(new URL('../src/lib/prebuilt.generated.ts', import.meta.url))

// ModelType: 0=LLM, 1=embedding, 2=VLM。undefined は LLM
const EMBEDDING = 1
const VLM = 2

const entries = prebuiltAppConfig.model_list
  // 埋め込みモデルはチャットができない。選ばせても観測にならないので外す。
  // VLM は残す。画像入力は作らないが（docs/concept.md）、テキストのやり取りはできるし
  // サイズの観測対象にはなる
  .filter((m) => typeof m.vram_required_MB === 'number' && m.model_type !== EMBEDDING)
  .map((m) => ({
    id: m.model_id,
    vramMB: Math.round(m.vram_required_MB),
    // 無いエントリは 0 とせず、不明として区別できるように null にする
    ctx: m.overrides?.context_window_size ?? null,
    vlm: m.model_type === VLM,
  }))
  .sort((a, b) => a.vramMB - b.vramMB || a.id.localeCompare(b.id))

const body = entries
  .map(
    (e) =>
      `  { id: '${e.id}', vramMB: ${e.vramMB}, ctx: ${e.ctx === null ? 'null' : e.ctx}${e.vlm ? ', vlm: true' : ''} },`,
  )
  .join('\n')

writeFileSync(
  OUT,
  `// scripts/generate-models.mjs が生成する。手で編集しない。
// 更新するには npm run gen:models

/** 生成に使った @mlc-ai/web-llm のバージョン */
export const WEB_LLM_VERSION = '${version}'

export interface PrebuiltEntry {
  id: string
  vramMB: number
  /** prebuilt の overrides に無ければ null */
  ctx: number | null
  /** 画像も扱えるモデル。このアプリは画像入力を作らないのでテキストのみで使う */
  vlm?: boolean
}

/** 必要 VRAM の小さい順 */
export const PREBUILT: PrebuiltEntry[] = [
${body}
]
`,
)

console.log(`${entries.length} entries -> ${OUT} (web-llm ${version})`)
