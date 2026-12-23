# MountainSet JP

日本の山名、読み、位置、標高を収録したオープンデータセットです。アプリの地点検索や GIS で使える CSV と GeoJSON を、同じ入力から生成します。

**初版は47都道府県の17,055地点**を収録しています。うち1,059地点は国土地理院の主要山岳一覧に掲載された山頂、15,996地点は自然地名の代表点です。山塊と個々の峰、同名の別の山を含むため、地点数は山の数とは異なります。調査対象のタイル外や資料に未掲載の山は漏れることがあります。

| 例 | 種別 | 位置と標高の意味 |
| --- | --- | --- |
| 富士山 | `summit` | 主要山岳一覧に掲載された山頂の位置と公表標高 |
| 八甲田山 | `representative` | 山塊を示す地名の位置と、その地点の地表の推定標高 |
| 八甲田山（大岳） | `summit` | 山塊に属する個別の山頂の位置と公表標高 |

**代表点が最高地点や登山道上にあるとは限りません。** 名前だけで山を特定せず、都道府県、山域、座標も確認してください。

## データを使う

[GitHub Releases](https://github.com/codemountains/mountainset-jp/releases) から利用する版のファイルを取得します。未公開の版は下記の手順でローカル生成できます。

| ファイル | 内容 |
| --- | --- |
| `mountains.csv` | 1行1地点。UTF-8、ヘッダーあり、複数値は `|` 区切り、欠損は空欄 |
| `mountains.geojson` | Point の FeatureCollection。座標は経度、緯度の順。複数値は配列、標高欠損は `null` |
| `metadata.json` | データ版、スキーマ版、集計、出典、手動で追加した別名の根拠 |
| `LICENSE` | データの利用条件とクレジット |
| `SHA256SUMS` | 上記4ファイルの SHA-256 |

アプリに取り込む場合はリリースタグと期待するチェックサムを固定し、更新時に差分を確認してください。5ファイルを同じディレクトリに保存すると、そこで `shasum -a 256 -c SHA256SUMS` を実行できます。

### スキーマ 1

| フィールド | 内容 |
| --- | --- |
| `mountain_id` | 永続的な地点ID。例は `mountain-000396`。行番号や出典番号とは別に管理 |
| `name_ja` | 代表表記。個々の峰は山名の後ろに括弧で示す場合がある |
| `readings`, `aliases` | ひらがなの読み、別名や異体字、別の読み。別名には総称も含む |
| `romaji` | 読みとひらがなの別名から機械生成した検索用ローマ字。長音などは簡略化 |
| `prefectures`, `prefecture_codes`, `prefecture_ids` | 対応する順に都道府県名、JIS X 0401 の2桁文字列、英字ID。先頭のゼロを保持 |
| `region_ids`, `areas` | 都道府県から引いた地方IDと、資料で確認できた山域名 |
| `point_type` | `summit` または `representative` |
| `longitude`, `latitude` | 十進度。GeoJSON では `geometry.coordinates` に格納 |
| `elevation_m`, `elevation_source` | 標高（整数メートル）と出典。`gsi-major` は公表値、`gsi-dem10b` は代表点での推定値。欠損と 0 m は区別 |
| `source_ref` | `gsi-major/連番` または `gsi-natural/15/X/Y`。版はメタデータを参照 |

GeoJSON の `Feature.id` は `mountain_id` と同じです。座標以外の列は `properties` に入ります。

## ローカルで生成する

Node.js 24 と npm を使用します。npm への公開は行いません。

```sh
npm ci --ignore-scripts
npm run check
```

`check` は型検査、テスト、`npm run build` と `npm run verify` を実行します。依存関係の導入後はオフラインで実行できます。出力は `dist/` に生成され、検証時は再生成した全ファイルとバイト単位で比較します。他のリポジトリや認証情報は不要です。

原資料からの再抽出、地点IDの保守、リリースについては [データ更新手順](CONTRIBUTING.md) を参照してください。修正を提案する際は、対象ID、現在の値、提案する値、根拠のURLを [Issue](https://github.com/codemountains/mountainset-jp/issues) に添えてください。

## 出典とライセンス

国土地理院の[自然地名](https://github.com/gsi-cyberjapan/experimental_pni)、[主要山岳一覧](https://www.gsi.go.jp/kihonjohochousa/kihonjohochousa41139.html)、[標高タイル](https://maps.gsi.go.jp/development/hyokochi.html)、国土交通省の[国土数値情報（行政区域データ）](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html)、Wikidata などを加工・照合しています。地名と境界の照合には誤りや漏れがあり得ます。

- ソフトウェアは [Apache-2.0](LICENSE)。[NOTICE](NOTICE) に由来を記載しています。
- MountainSet JP のデータへの寄与部分は [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。第三者の資料には元の条件が適用されます。再配布の際は [データのライセンスと出典](data/LICENSE) を保持し、加工した場合は変更を明示してください。
