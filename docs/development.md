# 開発環境

## 構成

開発機は **GPU なしの Linux**、検証は **Mac と iPhone 15**。この分離が前提なので、実装した機能を確認する動線を最初に通しておく。

| 場所 | やること |
|---|---|
| Linux | コードを書く、dev server を動かす、型チェック、lint、ビルド、Vitest |
| Mac | 推論の動作確認、Chrome / Safari / Firefox での挙動比較、測定 |
| iPhone 15 | Safari での動作確認、低スペック側の限界の観測 |

Linux でできないのは推論の実行だけである。`requestAdapter()` が `null` を返す地点までのコードは全部検証できるので、WebGPU 非対応時の表示は Linux で作り込める。

## コマンド

```bash
npm install
npm run dev        # Vite dev server
npm run build      # dist/ に静的ファイルを出力
npm run server     # dist/ を配信し、収集 API を開く
npm run typecheck  # tsc --noEmit
npm run lint       # biome ci
npm run format     # biome format --write
npm test           # vitest
```

## 実機で確認する（重要）

`navigator.gpu` は secure context（HTTPS）限定である。`http://192.168.x.x:3000` は secure context ではないので、LAN の IP で開くと WebGPU が使えない。`http://localhost` だけが例外的に secure context として扱われる。

したがって Mac と iPhone から Linux の dev server を開くには HTTPS が必要になる。Tailscale を使う。

### 手順

1. Linux（開発機）、Mac、iPhone のすべてに Tailscale を入れて同じ tailnet に入れる
2. tailnet の管理画面で HTTPS 証明書を有効にする（MagicDNS が前提）
3. Linux 側でアプリを起動する（`npm run dev` か `npm run server`）
4. `tailscale serve` でそのポートを HTTPS に載せる。構文はバージョンで変わるので `tailscale serve --help` を確認する
5. 発行された `https://<machine>.<tailnet>.ts.net` を Mac と iPhone で開く

これで証明書のインストールなしに secure context が得られる。

### 注意

- **`tailscale funnel` は使わない。** インターネットへの公開になり、認証のない測定の書き込み口が外に出る
- PWA とオフライン起動の検証（Phase 5）は `npm run dev` ではなく `npm run server`（ビルド済み成果物）で行う。Service Worker の挙動が dev と本番で違う
- iPhone で確認するときは、モデルのダウンロードに時間がかかるので Wi-Fi を確認する。1B でも 879MB ある

## 測定データの流れ

1. ブラウザが IndexedDB にレコードを書く
2. `POST /api/measurements` で Linux 側の `data/measurements.jsonl` に追記される
3. 集計するときはそのファイルを読む

`npm run dev` で開いている間は POST 先が無いので失敗するが、レコードはローカルに残り、次に `npm run server` で開いたときに送られる。これは設計どおりの挙動である（[data-model.md](./data-model.md)）。

## デバッグの勘所

**WebGPU が使えないと言われたとき**、原因は3つに分かれる。表示でこれを区別できるようにしてある（issue #7）。

1. `navigator.gpu` が undefined かつ URL が `http://` — secure context の問題
2. `navigator.gpu` はあるが `requestAdapter()` が null — GPU が露出していない（GPU なし Linux はここ）
3. ブラウザが本当に非対応

**モデルのロードが遅いとき**、`hasModelInCache` でキャッシュ済みか確認する。2回目以降が初回と同じ速度なら、キャッシュが効いていないか、`@mlc-ai/web-llm` のバージョンが上がって model lib の URL が変わった可能性がある（[models.md](./models.md)）。

**iPhone で結果が消えたとき**、iOS Safari は 7 日間操作がないとオリジンのデータを丸ごと evict する。サーバー側の JSONL を見る。
