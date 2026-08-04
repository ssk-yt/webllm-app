# デザイン調査（Phase 1）

`docs/DESIGN.md` を書くための下調べ。**出典と、そこから引いた判断を分けて書く。**

## 1. 公式 frontend-design skill の規律

出典: <https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md>

抽出した規律:

- トークン計画は **色 4〜6 の命名 hex / 書体 2 役以上（display・body・データ用の utility）/ レイアウト概念 / signature（記憶に残る 1 要素）**
- **大胆さは 1 箇所に集中させる。** 周りは静かにし、ブリーフに寄与しない装飾は切る
- 品質床（レスポンシブ・キーボードフォーカスの可視・reduced-motion 尊重）は**宣言せず黙って満たす**
- 構造の装置（番号・見出し前のラベル・区切り線）は**内容について真であることを符号化する**。順序が情報でないなら 01 / 02 と振らない
- コピーはデザイン材料。**エラーは謝らず、何が起きたかを曖昧にしない**

### この案件で効く警告

AI が生成しがちな 3 パターンが名指しされている。

1. クリーム地（≒ `#F4F1EA`）＋ハイコントラストのセリフ＋テラコッタ
2. **ほぼ黒の地＋アシッドグリーンか朱色 1 色**
3. ヘアラインの罫と角丸ゼロの新聞レイアウト

**2 は「計測器っぽくする」と素直に着地する場所である。** この案件は重心が計測器なので、意識して外さないと既定値になる。

## 2. DESIGN.md の形式先例

出典: <https://github.com/voltagent/awesome-design-md>（74+ ブランド）

近い性格のものが 4 つある。**sentry**（失敗が製品）、**clickhouse**（数値の密度）、**ollama**（ローカル LLM）、**warp**（端末）。sentry の DESIGN.md を読んで構造を取った。

```
YAML frontmatter
  version / name / description   ← 世界観を 1 段落で物語る
  colors                          ← 役割名つき（accent-lime, hairline-violet, ring-focus …）
  typography                      ← 役割別に family / size / weight / lineHeight / letterSpacing
散文
  Overview → Colors(Brand&Accent / Surface / Text / Semantic)
  → Typography(Family / Hierarchy / Principles / Note on Font Substitutes)
  → Layout(Spacing / Grid / Whitespace Philosophy) → Elevation → Shapes
  → Components(… / Signature Components) → Do's and Don'ts → Responsive
```

学ぶべき書き方:

- **色に役割の物語を与える。** 単なる hex の羅列にせず「なぜこの色がこの役をやるか」を書く
- **Signature Components** は名前つきの具体物として書き、**その部品の仕事を明記する**（sentry の例:「マスコットはグリッドを壊すのが仕事なので、カードの中に入れない」）
- **Don't は理由つきで具体的に書く。**「アクセント色を増やすな」ではなく「teal や orange を足すと violet と lime の署名が薄まる」

## 3. 体験の理論（Juice）

出典: <https://garden.bradwoods.io/notes/design/juice>

- 「最小の入力に対して最大の出力」。**頻度の高い操作から磨く**（稀なイベントではなく、常時起きる操作）
- **機能要件だけでなく感情要件に応える**
- 冗長なフィードバック（視覚・音・触覚を重ねる）
- toy-first: 部品を単体で触れる状態にしてから組む

### この案件への翻訳

このアプリで**いちばん長く体験される画面は待ち時間**である。628MB〜31GB のダウンロードが数分から数十分続き、その間ユーザーは進捗しか見ていない。しかも iPhone ではその最中にタブが落ちる（#19）。

つまり juice を効かせるべき場所は装飾ではなく**「生きていることと、どこまで進んだかが分かること」**である。現状はこれが素の `<progress>` 要素ひとつになっている。

## 4. 題材そのものの語彙

frontend-design skill の「題材の世界（materials, instruments, artifacts, vernacular）から固有の選択が生まれる」に従って、この製品の語彙を洗い出す。

| 種別 | 具体 |
|---|---|
| 単位 | MB / tok/s / ms / ctx / % |
| 識別子 | `Llama-3.2-1B-Instruct-q4f16_1-MLC`、`q4f16_1`、`v0_2_84/base` |
| 計器の値 | `maxBufferSize` / `maxStorageBufferBindingSize` / `shader-f16` / `adapter.info` |
| 失敗の名前 | device lost / out-of-memory / jetsam / `WindowSizeConfigurationError` |
| 成果物 | JSONL の 1 行 |

**この製品の中心にあるのは「測れないこと」である。**

- `navigator.deviceMemory` は iOS で読めない
- タブのメモリ上限はどの API からも読めない
- 落ちた瞬間の記録は残らない（Phase 2 が入るまで）
- prebuilt の `vram_required_MB` と、prebuilt 外モデルの重み合計は**出所が違う数字**

いまの実装はこれを言葉で正直に出している（「判定できない」「概算」「確認中…」）。**この誠実さを視覚言語に翻訳できれば、それがこの製品固有の signature になる。** ダッシュボード風に全部を既知として並べるのは、この製品にとって嘘になる。

## この案件の DESIGN.md 戦略

1. **重心は計測器。ただしクリシェ 2（黒地＋アシッド 1 色）には着地させない**
2. **signature は「確度の視覚化」**。実測値 / 概算 / 未取得 / 測定不能 の 4 つを、色ではなく**型と質感**で区別する。色覚に依存しない二重符号化にもなる
3. **待ち時間を一級の画面として設計する。** 最も長く見られ、最も落ちる場所
4. 失敗表示は謝らず、`WindowSizeConfigurationError` のような生の文字列を**読める形で**出す。隠さない
5. トークンは素の CSS のカスタムプロパティに 1:1 で落とし、`docs/DESIGN.md` の YAML と対応させる
