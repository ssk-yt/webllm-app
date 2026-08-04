import type { ButtonHTMLAttributes, ReactNode } from 'react'

/**
 * 共通の部品。見た目の正は docs/DESIGN.md。
 *
 * ボタンは **常に普通の角丸を保つ**。形は崩さない。
 * disabled はアクセントの半透過にしない（濁る）。専用色を使う。
 */

type Variant = 'primary' | 'secondary' | 'quiet'

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-[--radius-part] ' +
  // タッチターゲット 44px は床。iPhone が主対象
  'min-h-11 px-4 text-sm transition-colors duration-[140ms] ' +
  'disabled:bg-disabled disabled:text-ink-3 disabled:cursor-not-allowed'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent font-medium hover:bg-accent-hover active:bg-accent-active',
  secondary: 'bg-raised text-ink border border-line hover:bg-[#2c2c2c] active:bg-[#212121]',
  // 低頻度の操作はここに落とす。主操作と競らせない
  quiet: 'text-ink-2 hover:bg-hover hover:text-ink disabled:bg-transparent',
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`${BASE} ${VARIANT[variant]} ${className}`} {...props} />
}

/** ラベルと値の 1 行 */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <span className="text-ink-2 text-xs">{label}</span>
      <span className="text-right text-xs">{children}</span>
    </div>
  )
}

/**
 * 確度の注記。
 *
 * **色を使わない。** 実測 / 概算 / 未取得 / 測定不能は言葉と薄さで示す。
 * 色覚に依存させないためであり、色数を増やさないためでもある（docs/DESIGN.md）。
 */
export function Qual({ children }: { children: ReactNode }) {
  return <span className="text-ink-3 text-[11px]">{children}</span>
}

export function Num({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`tnum font-mono ${className}`}>{children}</span>
}

export function Bar({ value }: { value: number }) {
  return (
    <div className="h-0.5 overflow-hidden rounded-full bg-[rgb(255_255_255/0.09)]">
      <div
        className="h-full bg-accent transition-[width] duration-[140ms]"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  )
}
