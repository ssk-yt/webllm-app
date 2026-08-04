# 技術スタック

## 構成

| 層 | 採用 | バージョン（着手時点） |
|---|---|---|
| 推論エンジン | `@mlc-ai/web-llm` | 0.2.84 |
| ビルドと開発サーバー | Vite | 8.x |
| UI | React | 19.x |
| ルーティング | `@tanstack/react-router` | 1.x |
| CSS | Tailwind v4（`@tailwindcss/vite`） | 4.x |
| lint / format | Biome | 最新 |
| テスト | Vitest（+ `fake-indexeddb`） | 最新 |
| 収集サーバー | Node（`server/`） | Node 25 |
| CI | GitHub Actions | - |

出力は静的ファイルのみ（SPA）。ホスティングは静的配信で足り、収集サーバーは測定を受けるためだけに存在する。

## 推論エンジンに WebLLM を選んだ理由

候補は3つあった。

| | WebLLM | LiteRT-LM.js | transformers.js |
|---|---|---|---|
| 選べるモデル | `mlc-ai` の 167 エントリ、360MB〜31GB | Gemma 4 E2B(2.0GB) と E4B(2.97GB) の2択 | `onnx-community`、290MB〜12GB |
| API | OpenAI 互換 | 独自 `Engine` / `Conversation` | `pipeline('text-generation')` |
| 実行時のモデル切替 | `engine.reload()` | 実質不可 | pipeline 再生成 |
| Web Worker / Service Worker | 両方に公式対応 | preview のため記載なし | 自前 |
| 構造化出力 | `response_format` | なし | なし |
| キャッシュ先の指定 | `cacheBackend`（cache / indexeddb / opfs） | ブラウザ任せ | ブラウザ任せ |
| 成熟度 | 2023 年から、論文あり | early preview（text-in/out のみ） | LLM は主戦場ではない |

決定要因は**端末スペックに応じてモデルを差し替えられること**だった。8GB 級には 1B、64GB Mac には 8B や 70B を同じコードで出す必要がある。LiteRT-LM.js は下限が 2.0GB で、iPhone 15 に出せるモデルがない。

### 原理的な違い（把握しておくべき差）

WebLLM は TVM（MLC）でモデルごとに計算グラフを**事前コンパイル**する。成果物は WGSL カーネルを含む model lib（`.wasm`）と、シャード化された重みの2つ。KV キャッシュの管理もサンプリングもコンパイル済みグラフの中にある。

LiteRT-LM は汎用ランタイムが実行時にグラフを解釈し、op を backend（XNNPACK / ML Drift / WebNN）に振り分ける。

この差が次の帰結を生む。

- WebLLM で任意の HF モデルが使えないのは、model lib を誰かがコンパイルして配布しないと動かないから。GGUF や生の safetensors は読めない
- LiteRT-LM は NPU（WebNN 経由）に届く唯一の経路を持つ。ただし Chromium 系のフラグ付きなので現状の実利は小さい
- WebLLM の model lib はバージョンに紐付く（0.2.84 では `modelVersion = "v0_2_84/base"`）。**web-llm を上げると model lib の URL が変わり、キャッシュが失効して数 GB の再ダウンロードが走る。** 依存の更新は測定の中断を意味するので、Phase の途中で上げない

## SSR を採らない理由

このアプリにサーバー側の処理が無い。WebGPU はクライアント専用なので、SSR フレームワークを使うと全てのコンポーネントをクライアント限定に隔離し続ける作業が発生し、得るものが無い。

SSR の一般的な利点である初期表示の速さも効かない。体感を支配するのは 1GB から 5GB のモデルダウンロードであり、HTML が数十ミリ秒早く出ても差にならない。

**将来 SSR が必要になる唯一の場面**は、会話を共有リンクで他人に見せて OG メタタグに内容を出したい場合である。それ以外（認証、履歴同期、クラウド推論へのフォールバック、集計）は API エンドポイントで足りる。

なお TanStack Start（SSR あり）でスキャフォールドした履歴があるが、Phase 1 の最初の issue で Router 単体に組み替えた。

## Vite を選んだ理由

WebLLM は Web Worker と WASM を含む。`new Worker(new URL('./x.ts', import.meta.url), { type: 'module' })` の解決とチャンク出力を Vite は素で扱える。Next.js（webpack / Turbopack）だと WASM とワーカーのバンドル設定を足すことになりやすい。

TanStack Router は Vite の上に載るルーティング層で、Vite の代替ではない。画面が増える前提（会話ごとのルート `/c/$conversationId`）があるので入れている。

## Tailwind を選んだ理由

デザイントークンを `@theme` に置き、`docs/DESIGN.md` の表と 1:1 で対応させる。画面と部品が増える Phase 4 以降で、クラス名の設計に悩まずに済む。

**Biome は Tailwind v4 の `@theme` を解釈できない**（パースエラーになる）ので、`src/styles.css` は Biome の対象外にしてある。`reduced-motion` の一括停止で `!important` が要る点も、Biome の `noImportantStyles` と衝突する。CSS の量が増えたら stylelint を検討する。

`docs/mocks/`（デザイン検討の HTML）も Biome の対象外である。実装ではなく検討の記録なので、lint の対象にしない。

## Biome を選んだ理由

設定1ファイルで lint と format が済み、この規模では ESLint + Prettier の構成に対して得るものが無い。React 固有の複雑なルールを必要とする状況になったら再検討する。

## テストの範囲

CI で回せるものと回せないものが明確に分かれる。詳細は [workflow.md](./workflow.md)。

回せる（Vitest、優先度順）:

1. 測定レコードの整形 — 壊れると測定データが失われるので最優先
2. 会話の永続化（`fake-indexeddb`）
3. `shader-f16` の有無から量子化の版を選ぶ関数
4. Markdown レンダリング

回せない: モデルのロード、トークン毎秒、device lost の再現、iPhone の挙動。GitHub Actions のランナーに GPU が無いため、これらは常に実機で人が見る。

Playwright は採らない。GPU が無いランナーで到達できるのは「WebGPU 非対応の案内が出る」までで、セットアップと CI 時間のコストに見合わない。

## ライセンス

コードは MIT。依存は web-llm が Apache-2.0、React と Vite と TanStack Router が MIT で、衝突しない。

モデルの重みは Hugging Face から直接ダウンロードされ、このリポジトリでは再配布していない。利用条件は配布元に従う（Llama 系は Meta の Llama ライセンス、Gemma 系は Google の Gemma Terms of Use）。
