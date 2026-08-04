# webllm-app

ブラウザだけでローカル LLM と会話できるチャットアプリ。**ただし主目的は会話ではなく、どの端末とブラウザでどのサイズのモデルまで動くかを測って記録すること**である。設計判断が分かれたら、観測できるかどうかを優先する。

仕様の正は `docs/`。実装より docs を先に更新する。進捗と TODO は GitHub の issue と milestone が正で、このファイルには書かない。

## docs

| ファイル | 内容 |
|---|---|
| `docs/concept.md` | 何を作るか、作らないか、なぜそう決めたか |
| `docs/tech-stack.md` | 技術選定と却下した選択肢の理由 |
| `docs/webgpu-constraints.md` | WebGPU と実行環境の制約。**実装前に読む** |
| `docs/models.md` | 扱うモデル、必要 VRAM の実値、量子化の読み方 |
| `docs/data-model.md` | IndexedDB のストア設計 |
| `docs/api.md` | 収集サーバーの API と保存形式 |
| `docs/development.md` | 開発環境と実機検証の手順 |
| `docs/deploy.md` | Vercel への公開と、公開ビルドで変わること |
| `docs/DESIGN.md` | デザイントークンと UI 規約。**UI を書く前に読む** |
| `docs/workflow.md` | issue / PR / ラベル / CI の運用 |
| `docs/roadmap.md` | Phase ごとの内容と受け入れ条件 |

## 踏みやすい落とし穴

- **`navigator.gpu` は secure context 限定。** `http://192.168.x.x` では動かない。実機検証は `tailscale serve` の HTTPS 経由（`docs/development.md`）
- **CI で推論を検証できない。** ランナーに GPU が無い。Phase の完了判定には必ず手動確認が入る。実機確認が必要な作業は独立した issue にして `needs-device` を付ける
- **`@mlc-ai/web-llm` を Phase の途中で上げない。** バージョンが上がると model lib の URL が変わり、キャッシュが失効して数 GB の再ダウンロードが走る
- **`tailscale funnel` を使わない。** 認証のない測定の書き込み口がインターネットに出る。`tailscale serve`（tailnet 内）だけを使う
- **Service Worker のキャッシュ対象から `/api/` を除外する。** しないと測定の POST が SW に拾われる
- **測定レコードはロード開始時に書く。** 完了時に書くと、いちばん見たい失敗（タブのクラッシュ）が記録されない（`docs/data-model.md`）
- **端末に載らないモデルも選ばせる。** 落ち方の観測が目的に含まれる。「メモリ不足なので選択不可」にしない

## コマンド

```bash
npm run dev        # Vite dev server（推論は Mac / iPhone から HTTPS 経由で確認）
npm run build      # dist/ に静的ファイル
npm run server     # dist/ を配信し収集 API を開く。PWA の検証はこちらで
npm run typecheck  # tsc --noEmit
npm run lint       # biome ci
npm test           # vitest
```

## 構成

Vite + React + TanStack Router の SPA（**SSR はしない**。サーバー側の処理が無いため）。推論は `@mlc-ai/web-llm` を Web Worker 上で実行。測定値は IndexedDB に保存し、`server/` の収集 API へ POST して JSONL に追記。lint は Biome、テストは Vitest。

## 運用

- Phase = milestone + 親 issue、作業 = 子 issue、**1 issue = 1 PR**
- ブランチは `feat/<issue番号>-<短い説明>`、PR 本文に `Closes #<番号>`
- main への直接コミットはしない
- ラベルは9個。優先度ラベルは持たない（`docs/workflow.md`）
- 観測結果そのものは `finding` ラベルの issue に残す

## コードの書き方

- コメントは日本語、識別子とコミットメッセージは英語
- コメントには「何をしているか」ではなく「なぜそうしたか」を書く。この領域は非自明な制約が多く、理由を残さないと後で戻される
- WebGPU に触るコードはクライアント限定。SSR しないので隔離は不要だが、`navigator` を参照する処理はモジュールのトップレベルに置かない

## 作らないもの

再提案するときは `docs/concept.md` の理由を覆すこと。

システムプロンプトの編集 UI、生成パラメータの UI、ファイル取り込みと RAG、画像入力（VLM）、Chrome 内蔵 Prompt API との比較、WebGPU 非対応時の代替推論経路、SSR。
