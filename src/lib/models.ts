import type { ChatOptions } from '@mlc-ai/web-llm'
import { CUSTOM_CHOICES, type CustomModelRecord } from './custom-models'
import { PREBUILT, type PrebuiltEntry } from './prebuilt.generated'

/**
 * 扱うモデルの定義。
 *
 * ハードコードの配列にしない、というのが docs/models.md の決定である。prebuilt の一覧
 * （ビルド時に `scripts/generate-models.mjs` が抜き出したもの）から組み立て、注記と
 * 個別の設定だけを CURATED で上書きする。Phase 6 でユーザー追加分を足すときも、
 * ここに合流させれば UI とキャッシュ管理はそのまま使える。
 */

export interface ModelVariant {
  /** WebLLM の model_id */
  id: string
  /** prebuiltAppConfig の vram_required_MB */
  vramMB: number
}

export interface ModelChoice {
  key: string
  label: string
  f16: ModelVariant
  /** f16 版しか無いモデルがあるので任意 */
  f32?: ModelVariant
  /**
   * 実際に効くコンテキスト長。測定レコードに載せる値でもある。
   *
   * sliding window を使うモデルでは prebuilt の `context_window_size` ではなく
   * window のサイズがこれになる。両者を取り違えると tok/s の比較が壊れる。
   */
  contextWindow: number
  /**
   * prebuilt の `overrides` に重ねる設定。指定しなければ prebuilt のまま。
   *
   * prebuilt に載っている＝そのまま動く、ではない（#23）。
   */
  chatOpts?: ChatOptions
  /** 画像も扱えるモデル。このアプリはテキストのみで使う */
  vlm?: boolean
  /**
   * prebuilt 外のモデル。`appConfig.model_list` に足して読む。
   *
   * 必要 VRAM は重みファイルの合計からの概算で、prebuilt の `vram_required_MB` とは
   * 出所が違う。同じ数字として扱わない。
   */
  record?: CustomModelRecord
  /** 第三者がコンパイルした wasm を読む。UI で明示する */
  custom?: boolean
  note?: string
}

/**
 * prebuilt から機械的には出てこない情報だけを持つ表。
 *
 * ここに無いモデルも選べる。注記が付かないだけである。
 */
interface Curation {
  chatOpts?: ChatOptions
  contextWindow?: number
  note?: string
}

const CURATED: Record<string, Curation> = {
  'gemma3-1b-it': {
    // Gemma 3 は sliding window attention を使う。prebuilt のままでは端末に関係なく
    // 必ず失敗するので、web-llm の window 検証 3 つを全て満たす組で渡す（#23）。
    //   1. context_window_size と sliding_window_size の両方が正だと弾かれる
    //   2. sliding window を使うなら attention_sink_size が 0 以上でないと弾かれる
    //   3. どちらも -1 だと弾かれる
    chatOpts: { context_window_size: -1, sliding_window_size: 512, attention_sink_size: 0 },
    // 実際に効くのは sliding window の 512。他のモデルの 4096 と並べて比較しない
    contextWindow: 512,
    note: '多言語対応。iPhone 15 でロードと日本語の生成を確認',
  },
  'Qwen3-0.6B': {
    note: '多言語対応。iPhone 15 で 1403MB のロードを確認（#19 の反証）。thinking を出す',
  },
  'Llama-3.2-1B-Instruct': {
    note: 'Phase 1 の基準点。iPhone 15 では初回ロードが落ちることがあり、日本語も弱い（#19）',
  },
  'SmolLM2-360M-Instruct': {
    note: '最小の実用モデル。切り分けの基準点',
  },
  'gemma-2-2b-jpn-it': {
    note: '日本語特化。-1k 版が無いのでコンテキストを削って縮める手が使えない',
  },
  'Llama-3.1-70B-Instruct': {
    note: '最大。Mac 64GB でも要検証',
  },
}

/** 既定。iPhone クラスで日本語が通ることを実機で確認できている */
export const DEFAULT_MODEL_KEY = 'gemma3-1b-it'

/** `Llama-3.2-1B-Instruct-q4f16_1-MLC-1k` を base / 量子化 / 1k に割る */
const MODEL_ID = /^(.*)-(q\d[a-z]\d+(?:_\d+)?)-MLC(-1k)?$/

interface Parsed {
  base: string
  quant: string
  short: boolean
}

export function parseModelId(id: string): Parsed | null {
  const m = id.match(MODEL_ID)
  if (!m) return null
  return { base: m[1], quant: m[2], short: m[3] !== undefined }
}

/**
 * prebuilt の一覧を選択肢に組み直す。
 *
 * 同じモデルの f16 版と f32 版はひとつの選択肢にまとめる。実行時に `shader-f16` の
 * 有無で選び分けるため（`selectVariant`）。コンテキスト長を削った `-1k` 版は必要 VRAM が
 * 変わるので別の選択肢として残す。
 */
export function buildModelChoices(entries: PrebuiltEntry[] = PREBUILT): ModelChoice[] {
  const groups = new Map<string, { parsed: Parsed; entries: PrebuiltEntry[] }>()

  for (const entry of entries) {
    const parsed = parseModelId(entry.id)
    if (!parsed) continue
    const key = parsed.short ? `${parsed.base}-1k` : parsed.base
    const group = groups.get(key)
    if (group) group.entries.push(entry)
    else groups.set(key, { parsed, entries: [entry] })
  }

  const choices: ModelChoice[] = []

  for (const [key, group] of groups) {
    // 同じ精度に複数の量子化がある（q4f16_1 と q0f16 など）。必要 VRAM の小さいほうを採る。
    // 70B のように q3f16 しか無いモデルもここで拾える
    const smallest = (pred: (q: string) => boolean) =>
      group.entries
        .filter((e) => pred(parseModelId(e.id)?.quant ?? ''))
        .sort((a, b) => a.vramMB - b.vramMB)[0]

    const f16 = smallest((q) => q.includes('f16'))
    const f32 = smallest((q) => q.includes('f32'))
    // f16 も f32 も無いことは無いはずだが、あれば選択肢にしようがない
    if (!f16 && !f32) continue

    const primary = f16 ?? (f32 as PrebuiltEntry)
    const curation = CURATED[key] ?? {}

    choices.push({
      key,
      label: group.parsed.base + (group.parsed.short ? ' (1k)' : ''),
      f16: f16 ? { id: f16.id, vramMB: f16.vramMB } : { id: primary.id, vramMB: primary.vramMB },
      f32: f32 ? { id: f32.id, vramMB: f32.vramMB } : undefined,
      contextWindow: curation.contextWindow ?? primary.ctx ?? 0,
      chatOpts: curation.chatOpts,
      vlm: primary.vlm,
      note: curation.note,
    })
  }

  // f16 版しか無いモデルでは f16 を primary にしているので、その場合 f16 が実在しない
  // ことがある。ここまでで作った f16 は必ず実在の model_id を指す
  return choices.sort((a, b) => a.f16.vramMB - b.f16.vramMB || a.key.localeCompare(b.key))
}

export const MODEL_CHOICES: ModelChoice[] = [...buildModelChoices(), ...CUSTOM_CHOICES].sort(
  (a, b) => a.f16.vramMB - b.f16.vramMB || a.key.localeCompare(b.key),
)

export function findModel(key: string): ModelChoice {
  return (
    MODEL_CHOICES.find((m) => m.key === key) ??
    MODEL_CHOICES.find((m) => m.key === DEFAULT_MODEL_KEY) ??
    MODEL_CHOICES[0]
  )
}

/**
 * `shader-f16` の有無から実際にロードする版を選ぶ。
 *
 * WebLLM の設定にある `required_features` は当てにしない。0.2.84 の
 * `Llama-3.2-1B-Instruct-q4f16_1-MLC` は f16 が要るのに宣言が無い。サフィックスが
 * f16 なら f16 が要る、と読むほうが安全である（docs/models.md）。
 *
 * f32 版が無いモデルを f16 非対応の環境で選ぶと落ちるが、落ち方の観測が目的に
 * 含まれるので選ばせないようにはしない。
 */
export function selectVariant(choice: ModelChoice, hasF16: boolean): ModelVariant {
  if (hasF16) return choice.f16
  return choice.f32 ?? choice.f16
}

/** model_id から量子化のサフィックスを切り出す。`q4f16_1` など */
export function quantizationOf(modelId: string): string {
  return parseModelId(modelId)?.quant ?? 'unknown'
}

/**
 * 載らなそうかどうかの目安。
 *
 * **選択を止めるためには使わない。** 落ち方の観測が目的に含まれるので、警告を出した
 * うえで選ばせる（docs/concept.md）。
 *
 * `deviceMemoryGB` は Chrome 系でしか取れない。iOS Safari では常に undefined になり、
 * しかも iOS のタブのメモリ上限は WebGPU の limits からも読めないので、**この関数は
 * iPhone では何も言えない。** 端末の実質上限を推定する手段が無いことを、UI 側でも
 * 隠さずに出す。
 */
export function looksTooLarge(variant: ModelVariant, deviceMemoryGB: number | undefined): boolean {
  if (deviceMemoryGB === undefined) return false
  // 半分を超えたら警告。OS とブラウザ自身の取り分があるので全量は使えない
  return variant.vramMB > deviceMemoryGB * 1024 * 0.5
}
