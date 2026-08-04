import type { ModelChoice } from './models'

/**
 * prebuilt に無いモデル。
 *
 * WebLLM は `appConfig.model_list` にエントリを足せば prebuilt 外のモデルも読める。
 * 必要なのは重みの URL とコンパイル済み `model_lib` の URL の 2 つだけである
 * （docs/models.md）。
 *
 * **ここに並ぶのは第三者がコンパイルした wasm である。** mlc-ai 公式ではない。
 * ブラウザで実行するコードを個人アカウントのリポジトリから取ってくる構造なので、
 * 公開して不特定多数に配る段階になったら `verifyIntegrity`（SRI 検証）を入れる。
 * いまは tailnet 内の自分の端末で観測目的に動かすだけなので、そのまま読む。
 */
export interface CustomModelRecord {
  /** 重みの置き場 */
  model: string
  model_id: string
  /** コンパイル済みの WGSL カーネル */
  model_lib: string
}

const HF = 'https://huggingface.co'

interface CustomModel {
  choice: Omit<ModelChoice, 'record'>
  record: CustomModelRecord
}

const LFM2_5_1B = `${HF}/naklitechie/LFM2.5-1.2B-Instruct-q4f16_1-MLC`

/**
 * 公開ビルドには含めない（docs/deploy.md）。
 *
 * ここに並ぶのは第三者がコンパイルした wasm である。tailnet 内で自分の端末に対して
 * 観測目的で動かすのと、不特定多数のブラウザで実行させるのとでは前提が違う。
 *
 * **既定を「含めない」にしてある。** 逆にすると外し忘れがそのまま公開事故になる。
 * 手元で使うときだけ `VITE_INCLUDE_CUSTOM_MODELS=1` を付ける。
 */
export const INCLUDED = import.meta.env.VITE_INCLUDE_CUSTOM_MODELS === '1'

const ALL: CustomModel[] = [
  {
    choice: {
      key: 'LFM2.5-1.2B-Instruct',
      label: 'LFM2.5 1.2B Instruct',
      // prebuilt の vram_required_MB と違い、これは重みファイルの合計からの概算である。
      // 実行時の所要量はこれより増える
      f16: { id: 'LFM2.5-1.2B-Instruct-q4f16_1-MLC', vramMB: 628 },
      contextWindow: 4096,
      custom: true,
      note: 'Liquid AI の LFM2.5。Gemma 3 1B (711MB) より小さい',
    },
    record: {
      model: LFM2_5_1B,
      model_id: 'LFM2.5-1.2B-Instruct-q4f16_1-MLC',
      model_lib: `${LFM2_5_1B}/resolve/main/LFM2.5-1.2B-Instruct-q4f16_1-webgpu.wasm`,
    },
  },
]

export const CUSTOM_MODELS: CustomModel[] = INCLUDED ? ALL : []

/** `appConfig.model_list` に足すエントリ */
export const CUSTOM_RECORDS: CustomModelRecord[] = CUSTOM_MODELS.map((m) => m.record)

export const CUSTOM_CHOICES: ModelChoice[] = CUSTOM_MODELS.map((m) => ({
  ...m.choice,
  record: m.record,
}))
