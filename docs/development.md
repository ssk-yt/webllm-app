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
npm run dev        # Vite dev server（3000）
npm run build      # dist/ に静的ファイルを出力
npm run preview    # dist/ を配信する（3000）。収集 API は無い
npm run server     # dist/ を配信し、収集 API を開く（Phase 2 で作る）
npm run typecheck  # tsc --noEmit
npm run lint       # biome ci
npm run format     # biome format --write
npm test           # vitest
npm run check:public  # dist に公開してはいけないものが無いか確かめる
```

カスタムモデル（prebuilt 外）は既定でビルドに入らない。手元で試すときだけフラグを立てる（[deploy.md](./deploy.md)）。

```bash
VITE_INCLUDE_CUSTOM_MODELS=1 npm run build
```

## 実機で確認する（重要）

`navigator.gpu` は secure context（HTTPS）限定である。`http://192.168.x.x:3000` は secure context ではないので、LAN の IP で開くと WebGPU が使えない。`http://localhost` だけが例外的に secure context として扱われる。

したがって Mac と iPhone から Linux の dev server を開くには HTTPS が必要になる。Tailscale を使う。

### 手順

1. Linux（開発機）、Mac、iPhone のすべてに Tailscale を入れて同じ tailnet に入れる

2. **tailnet の管理画面で HTTPS 証明書を有効にする**（MagicDNS が前提）。[admin console の DNS 設定](https://login.tailscale.com/admin/dns)で `Enable HTTPS`。有効になっているかは次で分かる。

   ```bash
   tailscale status --json | jq .CertDomains   # null なら未設定
   ```

   ここが未設定だと `tailscale serve` が証明書を取れない。**最初に確認する。**

3. 自分のマシンの DNS 名を控える。

   ```bash
   tailscale status --json | jq -r .Self.DNSName   # 例: asus.tail13d614.ts.net.
   ```

4. Linux 側でアプリを起動する（`npm run dev` か `npm run preview`）。どちらも 3000 番。

5. `tailscale serve` でそのポートを HTTPS に載せる。構文はバージョンで変わるので `tailscale serve --help` を確認する。1.98 では次の形。

   ```bash
   tailscale serve --bg 3000      # 背景で載せる
   tailscale serve status         # 確認
   tailscale serve reset          # 終わったら戻す
   ```

6. 発行された `https://<machine>.<tailnet>.ts.net` を Mac と iPhone で開く

これで証明書のインストールなしに secure context が得られる。

### 注意

- **`tailscale funnel` は使わない。** インターネットへの公開になり、認証のない測定の書き込み口が外に出る
- **Vite は `localhost` 以外の Host を既定で弾く。** DNS リバインディング対策で、素のままだと `Blocked request. This host is not allowed.` が返る。`vite.config.ts` の `server.allowedHosts` / `preview.allowedHosts` に `.ts.net` を入れてあるので tailnet 越しなら通る。それ以外のホスト名で開くときは足す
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
