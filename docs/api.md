# 収集サーバー API

## 位置づけ

このアプリにサーバー側の処理は無い。サーバーが存在する唯一の理由は、**iPhone で測った結果をリポジトリのある機械まで運ぶこと**である。SSR はしない。

`server/` に独立した Node プロセスとして置く。静的ファイルの配信と API を**同一プロセス、同一オリジン**で持たせる。

同一オリジンにする理由:

- CORS の設定が不要になる。tailnet 越しのデバッグで詰まる箇所が一つ減る
- iPhone が開く URL と POST 先が同じになるので、`tailscale serve` の設定が1本で済む

Vite の dev server にミドルウェアとして足す方式は採らない。PWA の検証はビルド済み成果物で行う必要があり、dev server が前提だと POST 先が消える。dev server の再起動中に測定を取りこぼす問題もある。

## 起動

```bash
npm run build          # dist/ を作る
npm run server         # dist/ を配信し、API を開く（既定 3000）
```

開発中に UI だけを触るときは `npm run dev` でよい（この場合 POST は失敗し、ローカルに溜まる。設計上それで正しい）。

## エンドポイント

### POST /api/measurements

未同期の測定レコードをまとめて送る。

リクエスト:

```json
{
  "records": [ { "id": "...", "kind": "load", "...": "..." } ]
}
```

レスポンス 200:

```json
{ "accepted": 3, "ids": ["...", "...", "..."] }
```

- **冪等。** 同じ id が再送されても件数は増えない（追記して読み側が後勝ちで解釈する）
- レコードのスキーマは [data-model.md](./data-model.md) の `MeasurementRecord`
- バリデーションは `id` と `kind` と `startedAt` の存在確認まで。未知のフィールドは落とさずそのまま保存する（スキーマを増やしたときに古いサーバーでデータが失われないため）
- 1リクエストの上限は 100 件。超える場合はクライアント側で分割する
- 認証は無い。tailnet 内限定で運用する前提

レスポンス 400: `{ "error": "..." }`（body が JSON でない、`records` が配列でない）

### GET /api/measurements

デバッグと集計のための読み出し。

| クエリ | 意味 |
|---|---|
| `since` | ISO 8601。`startedAt` がこれ以降のものだけ |
| `modelId` | 完全一致 |
| `limit` | 既定 500 |

レスポンス 200: `{ "records": [...] }`（同一 id は後勝ちで解決済み）

### GET /api/health

`{ "ok": true, "records": 123 }`。JSONL の行数を返す。

## 保存

`data/measurements.jsonl`。1行1レコードで追記のみ。詳細は [data-model.md](./data-model.md) の「サーバー側の保存形式」。

リポジトリには含めない。README に載せる表が必要になった時点で、このファイルを読んで生成する。

## 公開範囲

`tailscale serve` を使う。**`tailscale funnel` は使わない。** funnel はインターネットへの公開であり、認証のない書き込み口が外に出る。

### 公開ビルドは測定を送らない

アプリ自体は Vercel で公開している（[deploy.md](./deploy.md)）が、**測定を集めるのは自分の端末からだけ**である。

送信先は環境変数で与え、**公開ビルドでは設定しない。** 設定が無ければ POST せず、レコードは IndexedDB に残るだけになる（[data-model.md](./data-model.md) の設計どおりで、壊れた状態ではない）。

公開版から POST させると認証のない書き込み口がインターネットに出ることになり、funnel を禁止したのと同じ理由に抵触する。

## Service Worker との関係

Phase 5 で PWA 化するとき、**`/api/` を Service Worker のキャッシュ対象から除外する。** 除外しないと POST が SW に拾われ、送信できたのかどうかが読めなくなる。
