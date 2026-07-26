# Phase 構成

進捗は GitHub の milestone と issue が正。ここには各 Phase の内容と受け入れ条件を置く。

## 順序の方針

**細い経路を先に貫通させる。** UI を層ごとに積み上げるのではなく、Phase 1 で「モデルをロードして応答が出る」までを最短で通す。

理由は、このプロジェクトの未検証の危険が全て統合の側にあることである。Vite の静的ビルドで WebLLM のワーカーと WASM が正しく出るか、Tailscale の HTTPS 越しに iPhone Safari で `navigator.gpu` が取れるか、Safari で `shader-f16` が使えるか、Service Worker とモデルキャッシュが競合しないか、iPhone 15 で 1B がタブのメモリ上限に収まるか。どれも UI を作り込んでも判明しない。

そして iPhone Safari で動かなければ目的の半分が消えるので、最初に確かめる。代償として Phase 1 の成果物は見せられる画面にならない。

## Phase 1: 貫通

1B のモデルで1往復の応答を、Mac と iPhone Safari で出す。

子 issue: #6 Router 単体への組み替えと Biome と CI、#7 WebGPU の能力判定と表示、#8 Web Worker での起動と 1B のロード、#9 ストリーミング応答、#10 4環境での実機確認

受け入れ条件:

- `Llama-3.2-1B-Instruct-q4f16_1-MLC`（879MB）がロードでき、応答がストリーミングで出る
- iPhone 15 / Safari で動く
- Mac の Chrome / Safari / Firefox で動く
- CI が緑
- 4環境の結果が親 issue のコメントに残っている

## Phase 2: 測定

実行のたびに測定値が残り、収集サーバーの JSONL に集まる状態にする。

内容: 測定レコードのスキーマ実装、収集サーバー（`server/`）、環境情報の収集、計測値の取得、失敗と未完了レコードの回収、Vitest。

受け入れ条件:

- Mac と iPhone の測定が同一の JSONL に集まる
- 失敗（device lost / out-of-memory / タブクラッシュ）が記録される
- Tailscale が繋がっていない状態の測定も後から回収される
- レコード整形のテストが通る

設計は [data-model.md](./data-model.md) と [api.md](./api.md)。

## Phase 3: モデル切り替え

実験の本体。376MB から 31GB までを一つの UI で扱う。

内容: モデル一覧 UI（必要 VRAM とキャッシュ状態）、キャッシュの削除、`shader-f16` による版の自動選択、載らないモデルを警告つきで選ばせる、`engine.reload` による切り替え、測定モード（temperature 0 の定型プロンプト）。

受け入れ条件:

- Mac で 8B（5.0GB）が動く
- iPhone 15 で 1B が動く
- 端末に載らないモデルを意図的に選んだときの失敗が記録される
- キャッシュ済みかどうかが一覧で分かり、削除できる

## Phase 4: チャットアプリの体裁

内容: 複数会話と永続化（ルート `/c/$conversationId`）、Markdown レンダリング、生成の停止（`interruptGenerate`）、エラー表示、永続化のテスト。

受け入れ条件:

- リロードしても会話が残る
- 会話を作って切り替えられる
- 応答が Markdown としてレンダリングされる
- 生成を途中で止められる

## Phase 5: PWA

内容: Service Worker と manifest（`/api/` は除外）、`navigator.storage.persist()`、使用量表示（`navigator.storage.estimate`）、オフライン起動の確認。

受け入れ条件:

- 機内モードで起動し、キャッシュ済みモデルで応答が出る（Mac と iPhone）
- ストレージ使用量が画面に出る

## Phase 6（任意）

prebuilt 外のモデル追加、70B q3f16（31.2GB）の実行、測定結果を README の表にまとめる。

## どこまでやれば目的を達するか

**Phase 3 までは必須。** ここまで行かないと観測結果が何も得られない。

Phase 4 と 5 はチャットアプリとしての体裁で、観測という目的から見れば付属である。飽きたらここで止めても目的は達している。
