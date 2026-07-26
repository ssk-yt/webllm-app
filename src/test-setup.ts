import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// globals を有効にしていないので Testing Library の自動 cleanup が効かない。
// 入れないと前のテストの DOM が残り、getByRole が別テストの要素を拾う
afterEach(cleanup)
