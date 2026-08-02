import type { ChatOptions } from '@mlc-ai/web-llm'

/**
 * 扱うモデルの定義。
 *
 * ハードコードの配列にしない、というのが docs/models.md の決定である。Phase 3 で
 * prebuilt とユーザー追加分の合成に広げるので、いまは 5 本だけ持つが構造は変えない。
 */

export interface ModelVariant {
  /** WebLLM の model_id */
  id: string
  /** prebuiltAppConfig の vram_required_MB（0.2.84 の実値） */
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
  note: string
}

/**
 * 選べるモデル。値は 0.2.84 の `prebuiltAppConfig` で実在を確認済み。
 *
 * **iPhone クラスの端末に載る予算で選んでいる。** Mac で大きいモデルを回して質を見ても
 * 「電話で使えるか」の答えにならないので、候補の上限を 2GB 弱に置く。
 *
 * 必要 VRAM の小さい順。パラメータ数の順ではないことに注意する。Qwen3 0.6B (1403MB) は
 * Llama 3.2 1B (879MB) より大きく、gemma3 1B (711MB) はさらに小さい。語彙サイズと
 * KV キャッシュが効くので、パラメータ数から必要量は推定できない。
 */
export const MODEL_CHOICES: ModelChoice[] = [
  {
    key: 'smollm2-360m',
    label: 'SmolLM2 360M',
    f16: { id: 'SmolLM2-360M-Instruct-q4f16_1-MLC', vramMB: 376 },
    f32: { id: 'SmolLM2-360M-Instruct-q4f32_1-MLC', vramMB: 580 },
    contextWindow: 4096,
    note: '最小。1B が落ちる端末で、上限を超えているのか実装側の問題かを切り分けるのに使う',
  },
  {
    key: 'gemma3-1b',
    label: 'Gemma 3 1B',
    // f32 版が prebuilt に無い。shader-f16 が無い環境では落ちるが、選ばせないようにはしない
    f16: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    // Gemma 3 は sliding window attention を使う。prebuilt のままでは端末に関係なく
    // 必ず失敗するので、web-llm の window 検証 3 つを全て満たす組で渡す（#23）。
    //   1. context_window_size と sliding_window_size の両方が正だと弾かれる
    //   2. sliding window を使うなら attention_sink_size が 0 以上でないと弾かれる
    //   3. どちらも -1 だと弾かれる
    // attention_sink_size: 0 は attention sink 無しの通常の sliding window を意味する
    chatOpts: { context_window_size: -1, sliding_window_size: 512, attention_sink_size: 0 },
    // 実際に効くのは sliding window の 512。他のモデルの 4096 と並べて比較しない
    contextWindow: 512,
    note: '多言語対応。Llama 3.2 1B より小さいので、iPhone の予算内で日本語を試す本命。コンテキストは 512',
  },
  {
    key: 'llama-3.2-1b',
    label: 'Llama 3.2 1B',
    f16: { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', vramMB: 879 },
    f32: { id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', vramMB: 1129 },
    contextWindow: 4096,
    note: 'Phase 1 の基準点。iPhone 15 ではロードが落ちることがあり、日本語も使い物にならなかった',
  },
  {
    key: 'qwen3-0.6b',
    label: 'Qwen3 0.6B',
    f16: { id: 'Qwen3-0.6B-q4f16_1-MLC', vramMB: 1403 },
    f32: { id: 'Qwen3-0.6B-q4f32_1-MLC', vramMB: 1687 },
    contextWindow: 4096,
    note: '多言語のもう 1 点。0.6B なのに Llama 1B より大きい',
  },
  {
    key: 'gemma-2-2b-jpn',
    label: 'gemma-2 2B 日本語',
    f16: { id: 'gemma-2-2b-jpn-it-q4f16_1-MLC', vramMB: 1895 },
    f32: { id: 'gemma-2-2b-jpn-it-q4f32_1-MLC', vramMB: 2509 },
    contextWindow: 4096,
    note: '日本語特化。iPhone 15 に載るかは怪しい。-1k 版が無いのでコンテキストを削って縮める手も使えない',
  },
]

export const DEFAULT_MODEL_KEY = 'gemma3-1b'

export function findModel(key: string): ModelChoice {
  return MODEL_CHOICES.find((m) => m.key === key) ?? MODEL_CHOICES[0]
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
  return modelId.match(/-(q\d[a-z]\d+(?:_\d+)?)-MLC/)?.[1] ?? 'unknown'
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
