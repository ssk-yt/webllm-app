# モデル

## 量子化サフィックスの読み方

WebLLM の model_id は `<モデル名>-<量子化>-MLC` の形をとる。

| サフィックス | 意味 |
|---|---|
| `q4f16_1` | 重み 4bit、計算 fp16。**`shader-f16` 機能が必要** |
| `q4f32_1` | 重み 4bit、計算 fp32。f16 非対応環境向け。容量は 20〜25% 増える |
| `q3f16_1` | 重み 3bit、計算 fp16。70B クラスで使われる |
| `q0f16` / `q0f32` | 量子化なし。135M や 360M のような小型でのみ現実的 |
| `-1k` 付き | コンテキスト長を 1024 に削った版。KV キャッシュが減るぶん必要 VRAM が下がる |

`q4f16_1` と `q4f32_1` の選択は実行時に決める。`adapter.features.has('shader-f16')` で分岐する。

WebLLM の設定に `required_features: ["shader-f16"]` が宣言されているモデルと、宣言されていない `q4f16_1` モデルが混在している。**宣言の有無に依存せず、サフィックスが `f16` なら f16 が必要とみなす**方が安全である。

## 一覧（実装で使う値）

`vram_required_MB` は WebLLM の `prebuiltAppConfig` にある実値（0.2.84 時点）。初回ダウンロード量もほぼこの値になる。

| ラベル | f16 版 model_id | MB | f32 版 model_id | MB |
|---|---|---|---|---|
| SmolLM2 360M | `SmolLM2-360M-Instruct-q4f16_1-MLC` | 376 | `SmolLM2-360M-Instruct-q4f32_1-MLC` | 580 |
| Llama 3.2 1B | `Llama-3.2-1B-Instruct-q4f16_1-MLC` | 879 | `Llama-3.2-1B-Instruct-q4f32_1-MLC` | 1129 |
| gemma-2 2B 日本語 | `gemma-2-2b-jpn-it-q4f16_1-MLC` | 1895 | `gemma-2-2b-jpn-it-q4f32_1-MLC` | 2509 |
| Qwen3.5 2B | `Qwen3.5-2B-q4f16_1-MLC` | 2245 | （f16 のみ採用） | - |
| Llama 3.2 3B | `Llama-3.2-3B-Instruct-q4f16_1-MLC` | 2264 | `Llama-3.2-3B-Instruct-q4f32_1-MLC` | 2952 |
| Qwen3 4B | `Qwen3-4B-q4f16_1-MLC` | 3432 | `Qwen3-4B-q4f32_1-MLC` | 4328 |
| Phi-4 mini | `Phi-4-mini-instruct-q4f16_1-MLC` | 3438 | `Phi-4-mini-instruct-q4f32_1-MLC` | 4221 |
| Llama 3.1 8B | `Llama-3.1-8B-Instruct-q4f16_1-MLC` | 5001 | `Llama-3.1-8B-Instruct-q4f32_1-MLC` | 6101 |
| Qwen3.5 9B | `Qwen3.5-9B-q4f16_1-MLC` | 6433 | `Qwen3.5-9B-q4f32_1-MLC` | 7545 |
| Llama 3.1 70B | `Llama-3.1-70B-Instruct-q3f16_1-MLC` | 31153 | - | - |

Phase 1 で使うのは Llama 3.2 1B（879MB）に固定する。70B は Phase 6 相当（後回し）。

参考値: `Llama-2-13b-chat-hf-q4f16_1-MLC` が 11814MB、`gemma-2-9b-it-q4f32_1-MLC` が 8383MB。

### iPhone クラスの予算で選べるもの

上の表は 2B 未満が薄い。iPhone 15 で 1B のロードが落ちた（#19）ことで、実際に使える帯はここより下だと分かったので、2GB 弱までを別に列挙する。

| ラベル | f16 版 model_id | MB | f32 版 |
|---|---|---|---|
| SmolLM2 360M | `SmolLM2-360M-Instruct-q4f16_1-MLC` | 376 | 580 |
| **Gemma 3 1B** | `gemma3-1b-it-q4f16_1-MLC` | **711** | **無し** |
| Llama 3.2 1B | `Llama-3.2-1B-Instruct-q4f16_1-MLC` | 879 | 1129 |
| Qwen3 0.6B | `Qwen3-0.6B-q4f16_1-MLC` | 1403 | 1687 |
| gemma-2 2B 日本語 | `gemma-2-2b-jpn-it-q4f16_1-MLC` | 1895 | 2509 |

**パラメータ数から必要 VRAM は推定できない。** Qwen3 0.6B（1403MB）は Llama 3.2 1B（879MB）より大きく、Gemma 3 1B（711MB）はさらに小さい。同じ「1B」でも 168MB 違う。語彙サイズと KV キャッシュが効くので、必ず `prebuiltAppConfig` の実値を見る。

**Gemma 3 1B には f32 版が無い。** `shader-f16` の無い環境では落ちる。選択肢からは外さない（落ち方の観測が目的に含まれる）が、その旨は UI に出す。

**Gemma 3 1B は prebuilt の設定のままではロードできない（#23）。** Gemma 3 は sliding window attention を使い、モデル側が `sliding_window_size: 512` を持つ。そこに prebuilt の `overrides` が `context_window_size: 4096` を重ねるので、両方が正の値になり web-llm 自身の検証に弾かれる。端末やブラウザに依存せず必ず失敗する。

sliding window を使うモデルには web-llm 側の検証が 3 つあり、**全部を満たす組で渡さないと通らない。** 1 つ直すと次が出るので、まとめて指定する。

```ts
chatOpts: { context_window_size: -1, sliding_window_size: 512, attention_sink_size: 0 }
```

| 検証 | 条件 | 違反時 |
|---|---|---|
| 1 | `context_window_size` と `sliding_window_size` の両方が `-1` 以外 | `WindowSizeConfigurationError` |
| 2 | sliding window を使うのに `attention_sink_size` が負 | `AttentionSinkSizeError` |
| 3 | どちらも `-1` | `WindowSizeSpecificationError` |

`attention_sink_size: 0` は attention sink 無しの通常の sliding window を意味する。

この結果、**Gemma 3 1B の実効コンテキストは 512 であり、他のモデルの 4096 とは違う。** 測定レコードにはこちらを載せる。並べて tok/s を比較すると意味が壊れる。

**`prebuiltAppConfig` に載っている＝そのまま動く、ではない。** 一覧に足すときは `vram_required_MB` の存在確認だけでなく、実際にロードが通るところまで確認する。

**`gemma-2-2b-jpn-it` には `-1k` 版が無い。** コンテキストを削って必要量を下げる手が使えない唯一の候補である。

### 端末との対応

| 端末 | 実機で確認できたもの | 未確認 |
|---|---|---|
| Mac 64GB | - | 全部 |
| iPhone 15 | Gemma 3 1B (711MB)、**Qwen3 0.6B (1403MB)**。日本語の生成まで | Llama 3.2 1B (879MB) は初回ロードで落ちることがある（#19）。1403MB 超は未測定 |

**単純なサイズの上限ではない。** 879MB の Llama 3.2 1B が落ちる一方で、その 1.6 倍の 1403MB の Qwen3 0.6B は載っている。成功はいずれもキャッシュ済みの状態からで、失敗はいずれも初回ロード時だった。ダウンロードとキャッシュ書き込みが同時に走る瞬間のピークが効いている、というのが現時点で最も整合する説明だが、確定していない（#19）。

## コンテキスト長と VRAM

パラメータ数だけでは決まらない。同じ `Llama-3.1-8B-Instruct-q4f16_1-MLC` でも、コンテキスト 4096 の版が 5001MB、1024 に削った `-1k` 版が 4598MB である。差は KV キャッシュで、コンテキスト長に比例して増える。

測定レコードにはコンテキスト長を必ず含める（[data-model.md](./data-model.md)）。含めないと数字が比較できない。

## データ構造

ハードコードの配列にしない。「prebuilt + ユーザー追加分の合成」にしておく。prebuilt 外のモデル追加を後から数行で足せるようにするためで、ここを配列で固めると UI とキャッシュ管理を作り直すことになる。

### prebuilt の一覧はビルド時に抜き出す

`prebuiltAppConfig` を実行時に import すると、TVM ランタイム込みの約 6MB がメインスレッドのチャンクに入る。`scripts/generate-models.mjs` が `{ id, vramMB, ctx }` だけを `src/lib/prebuilt.generated.ts` に落とし、実行時はそちらを読む（`npm run gen:models`）。

生成物は web-llm のバージョンに紐付く。**依存を上げて再生成し忘れると、実在しない model_id を選ばせることになる。** CI で再生成して差分が出たら落とす。

抜き出す時点で埋め込みモデル（`model_type: 1`）は外す。チャットができないので選ばせても観測にならない。VLM（`model_type: 2`）は残す。画像入力は作らないが、テキストのやり取りはできてサイズの観測対象にはなる。

### 選択肢の組み立て

`buildModelChoices()` が生成物から `ModelChoice[]` を作る。

- `model_id` から量子化サフィックスと `-1k` を切り離してグルーピングする
- 同じモデルの f16 版と f32 版はひとつの選択肢にまとめ、実行時に `shader-f16` の有無で選び分ける
- 同じ精度に複数の量子化があれば必要 VRAM の小さいほうを採る。70B のように `q3f16_1` しか無いモデルもここで拾える
- コンテキスト長を削った `-1k` 版は必要 VRAM が変わるので別の選択肢として残す

注記と `chatOpts`（Gemma 3 の sliding window など）だけを curated な表で上書きする。表に無いモデルも選べる。注記が付かないだけである。

```ts
interface ModelVariant { id: string; vramMB: number }

interface ModelChoice {
  key: string
  label: string
  f16: ModelVariant
  f32?: ModelVariant   // 無い場合は f16 版のみ
  note: string
}
```

`src/lib/models.ts` に実装済みの下書きがある。

## キャッシュの操作

**初回ロードの経路を測り直せることが要る。** 一度キャッシュに入ると、いちばん落ちやすい経路（初回ダウンロード）を二度と踏めなくなる（#19）。削除の手段が無いと、サイズの上限を探る実験そのものが成立しない。

### 何が容量を食っているかは Cache API から直接読む

web-llm は Cache API を 3 つのスコープに分けて使う。

| スコープ | 中身 |
|---|---|
| `webllm/model` | 重み。**容量のほぼ全部がここ** |
| `webllm/config` | 設定（KB） |
| `webllm/wasm` | コンパイル済みカーネル（5MB 前後） |

`caches.open('webllm/model')` の `keys()` を読めば、**キャッシュ済みのものだけを 1 回で列挙できる。** 159 件に `hasModelInCache` を総当たりする必要が無い。URL は `<repo>/resolve/main/params_shard_N.bin` の形なので、`/resolve/` の手前のセグメントが model_id になる。prebuilt 外のモデルも同じ規則で拾える。

容量は各エントリの `content-length` から取る。読めない環境があるので、そのときは `Blob.size` に落とす（**メタデータなので本体は読み込まれない**。`arrayBuffer()` にすると GB 単位の読み出しが走る）。**どちらでも読めなければ合計を名乗らない**（過少な数字を出すほうが害がある）。

### 削除は Cache API から直接行う

**`deleteModelAllInfoInCache` に任せきりにしない。** 内部の `deleteTensorCache` は索引（`tensor-cache.json`）に載っているシャードだけを消し、**索引自体を消さない**。さらに索引がキャッシュに無いとネットワークに取りに行くので、取得に失敗すると例外になる。どちらも「押しても消えない」に化ける（#36 で実際に踏んだ）。

web-llm の API を best effort で呼んだあと、**URL 単位で Cache API から直接消す**。帳簿の状態に依存しないので、索引だけが残った壊れかけの状態も掃除できる。

### 索引だけが残っている状態がある

読み込みを試して途中で終わると、`tensor-cache.json` だけがキャッシュに残る。**これはダウンロード済みではない。** 重みは 1 バイトも入っていないので、一覧では区別して出す。

### API

WebLLM が提供する API を使う。

- `hasModelInCache(modelId, appConfig?)` — 一覧にキャッシュ済みバッジを出すのに使う
- `deleteModelAllInfoInCache(modelId, appConfig?)` — 削除。重みと設定と lib をまとめて消す
- `deleteModelInCache` / `deleteModelWasmInCache` — 部分削除

## prebuilt 外のモデル

`appConfig.model_list` にエントリを足せる。必要なのは2つの URL である。

```ts
const appConfig = {
  model_list: [{
    model: 'https://huggingface.co/.../my-model-MLC',  // 重み
    model_id: 'MyModel-q4f16_1-MLC',
    model_lib: 'https://.../my-model.wasm',            // コンパイル済みカーネル
  }],
}
```

動く可能性があるのは2パターンだけである。

1. **HF の `mlc-ai/*-MLC` にあるが prebuilt 一覧に無いモデル。** 同じアーキテクチャの `model_lib` を流用できることが多い（公式にも NeuralHermes-Mistral が Mistral の lib を使い回す例がある）
2. **自分で MLC LLM でコンパイルしたモデル。** `convert_weight` と `gen_config` とコンパイルを Python 側で回す

### 実際に足したもの

`naklitechie/LFM2.5-1.2B-Instruct-q4f16_1-MLC`（628MB、#28）。重みと wasm の両方が同じリポジトリにあり、config の version も `0.1.0` で mlc-ai のものと揃っている。

選ぶときに確認した点:

- **model_lib が実在するか。** 無い場合は同じアーキテクチャかつ**同じ形状**の lib しか流用できない。`llm-jp-3-3.7b`（2030MB）は prebuilt のどの Llama とも形状が合わず流用できなかった
- **`conv_template` がオブジェクト形式か。** 名前の文字列だけだと web-llm 側で解決できない
- **window 設定が検証を通るか。** `context 4096 / sliding -1 / sink -1` なら素で通る（#23）

必要 VRAM は重みファイルの合計からの概算であり、prebuilt の `vram_required_MB` とは出所が違う。同じ数字として並べない。

**第三者がコンパイルした wasm を実行することになる。** 公開して不特定多数に配る段階になったら `verifyIntegrity`（SRI 検証）を入れる。tailnet 内で自分の端末に対して観測目的で動かす限りは、そのまま読む。

**できないこと**: HF の生の safetensors や GGUF をそのまま読むこと。WebLLM はモデル固有のカーネルを事前にコンパイルする方式なので、対応する lib が存在しない重みは動かない。LM Studio が任意の GGUF を読めるのは llama.cpp が実行時にグラフを解釈するからで、この違いは原理的なものである（[tech-stack.md](./tech-stack.md)）。

## model lib のバージョン紐付け

`@mlc-ai/web-llm` 0.2.84 では `modelVersion = "v0_2_84/base"`、`modelLibURLPrefix = "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/"` である。

**web-llm を上げると model lib の URL が変わり、キャッシュが失効して数 GB の再ダウンロードが走る。** 依存の更新は測定の中断を意味するので、Phase の途中では上げない。上げるときは issue を立てて、更新前後で同じモデルを測り直す。

第三者のリポジトリから実行コードを取得する構造なので、`verifyIntegrity`（SRI 検証）の API が用意されている。自前ホストする場合は重みと lib の URL を両方差し替える。
