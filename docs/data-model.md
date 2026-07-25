# データモデル

ブラウザ側は IndexedDB に3つのストアを持つ。データベース名は `webllm-app`。

| ストア | keyPath | 用途 |
|---|---|---|
| `conversations` | `id` | 会話のメタデータ |
| `messages` | `id` | 発言。会話ごとに引く |
| `measurements` | `id` | 測定レコード。未同期分をサーバーへ送る |

id は全て `crypto.randomUUID()`。

## conversations

```ts
interface Conversation {
  id: string
  title: string          // 最初のユーザー発言から生成（先頭 40 文字程度）
  createdAt: string      // ISO 8601
  updatedAt: string
  modelId: string | null // その会話で最後に使ったモデル
}
```

index: `updatedAt`（一覧を新しい順に出す）

## messages

```ts
interface Message {
  id: string
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  seq: number            // 会話内の順序。表示順はこれで決める
  modelId?: string       // assistant の発言を生成したモデル
  measurementId?: string // 対応する測定レコード
}
```

index: `conversationId`、複合 `[conversationId+seq]`

システムメッセージは保存しない（固定値を送信時に組み立てる）。

## measurements

**このストアの設計が観測の成否を決める。** 記録すべきものの中心は成功ではなく失敗であり、失敗時は書き込む前にタブが死ぬ可能性がある。

```ts
type MeasurementKind = 'load' | 'generate'
type MeasurementStatus = 'started' | 'ok' | 'error'

interface MeasurementRecord {
  id: string
  kind: MeasurementKind
  status: MeasurementStatus
  startedAt: string
  finishedAt: string | null

  // 対象
  modelId: string
  quantization: string        // 'q4f16_1' など model_id から切り出す
  vramRequiredMB: number      // 一覧に持っている宣言値
  contextWindow: number

  // 環境（load 時に確定し、generate にもコピーする）
  env: Environment

  // kind === 'load'
  load?: {
    fromCache: boolean        // hasModelInCache の結果
    durationMs: number
  }

  // kind === 'generate'
  generate?: {
    mode: 'chat' | 'benchmark'  // benchmark は temperature 0 の定型プロンプト
    promptTokens: number
    completionTokens: number
    ttftMs: number              // usage.extra.time_to_first_token_s から
    prefillTps: number          // usage.extra.prefill_tokens_per_s
    decodeTps: number           // usage.extra.decode_tokens_per_s
    e2eMs: number               // usage.extra.e2e_latency_s
    temperature: number
  }

  // status === 'error'
  error?: {
    name: string     // 'DeviceLost' | 'OutOfMemory' | 'Unknown' など正規化した名前
    message: string
    raw?: string     // 元のエラー文字列
  }

  // 同期
  synced: boolean
  appVersion: string      // package.json の version
  webllmVersion: string   // '0.2.84'
}

interface Environment {
  ua: string
  browser: { name: string; version: string }   // UA から推定
  os: string
  hardwareConcurrency: number
  deviceMemoryGB?: number   // Chrome 系のみ。取れなければ undefined
  gpu: {
    vendor: string
    architecture: string
    hasF16: boolean
    maxBufferMB: number
    maxStorageBindingMB: number
  } | null                  // requestAdapter が null の場合
  screen: { width: number; height: number; dpr: number }
}
```

index: `synced`（未同期分の取り出し）、`startedAt`、`modelId`

## 書き込みの順序（必須）

失敗を残すために、この順序を守る。

1. ロードまたは生成を**開始する直前**に `status: 'started'`、`synced: false` で行を作る
2. 完了したら同じ id の行を `status: 'ok'`、`finishedAt`、計測値つきで更新する
3. 捕捉できたエラーは `status: 'error'` で更新する
4. `device.lost` のハンドラでも 3 を行う

完了時に初めて書く設計にすると、タブごとクラッシュしたケースが一切残らない。それがいちばん見たいデータである。

### 未完了レコードの回収

アプリ起動時に `status === 'started'` の行を探す。見つかったものは、前回の実行がクラッシュで終わったことを意味する。

```
起動時:
  started の行を全部取得
  → status を 'error'、error.name を 'Crashed'、finishedAt を「発見時刻」として更新
  → ただし「発見時刻」は実際の終了時刻ではないので、
     error.raw に "recovered at startup" と入れて区別できるようにする
```

同一タブで複数の実行が並行することはない（エンジンは1つ）ので、`started` が複数見つかったら異常として扱う。

## サーバーへの同期

ローカル優先で、POST は best-effort。詳細な API は [api.md](./api.md)。

1. レコードを更新した直後に、未同期分の POST を試す
2. 成功したら該当行の `synced` を `true` にする
3. 失敗したらローカルに残す。次の機会（起動時、次の POST 成功時）にまとめて送る
4. サーバーは同じ id を上書きとして扱う（冪等）

**iOS Safari では 7 日間操作がないとオリジンのデータが丸ごと消える。** iPhone の測定はサーバー側が正、ローカルは消えうる前提で扱う。

## サーバー側の保存形式

`data/measurements.jsonl` に1行1レコードで追記する。

- 追記のみ。同じ id の行が複数現れうる
- 読む側は「同じ id なら後の行を採用」する（last-write-wins）
- リポジトリには含めない（`.gitignore`）

追記のみにする理由は、書き込みが常に O(1) で、並行 POST でも壊れず、途中で落ちても既存の行が失われないことである。集計はファイル全体を読む側の仕事にする。
