/**
 * 扱うモデルの定義。
 *
 * ハードコードの配列にしない、というのが docs/models.md の決定である。Phase 3 で
 * prebuilt とユーザー追加分の合成に広げるので、今は 1B だけを持つが構造は変えない。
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
  contextWindow: number
  note: string
}

/** Phase 1 はこれ 1 本に固定する（issue #8） */
export const PHASE1_MODEL: ModelChoice = {
  key: 'llama-3.2-1b',
  label: 'Llama 3.2 1B',
  f16: { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', vramMB: 879 },
  f32: { id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', vramMB: 1129 },
  contextWindow: 4096,
  note: 'Phase 1 の貫通用。iPhone 15 でも載る想定',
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
