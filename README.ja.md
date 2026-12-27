# MountainSet JP

[English](README.md) | 日本語

[![Check](https://github.com/codemountains/mountainset-jp/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/codemountains/mountainset-jp/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/codemountains/mountainset-jp)](https://github.com/codemountains/mountainset-jp/releases)
[![Data license: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-blue.svg)](data/LICENSE)
[![Code license: Apache-2.0](https://img.shields.io/badge/code-Apache--2.0-blue.svg)](LICENSE)

MountainSet JP は、日本の山名、読み、位置、標高を収録したオープンデータセットです。アプリの地点検索や、GIS のポイントレイヤーに使えます。各リリースでは、同じ内容を CSV と GeoJSON で提供します。

**47都道府県の17,055地点**を収録しています。各地点には永続的な ID と出典の参照が付いています。山名は日本語で、ひらがなの読みと検索用のローマ字があります。

```json
{
	"type": "Feature",
	"id": "mountain-000396",
	"geometry": { "type": "Point", "coordinates": [138.727373, 35.360738] },
	"properties": {
		"mountain_id": "mountain-000396",
		"name_ja": "富士山",
		"readings": ["ふじさん", "けんがみね"],
		"aliases": ["剣ヶ峯", "剣ヶ峰", "富岳", "芙蓉峰", "霊峰富士"],
		"romaji": ["Fujisan", "Kengamine"],
		"prefecture_ids": ["yamanashi", "shizuoka"],
		"prefecture_codes": ["19", "22"],
		"region_ids": ["chubu"],
		"areas": ["富士山とその周辺"],
		"point_type": "summit",
		"elevation_m": 3776,
		"elevation_source": "gsi-major",
		"source_ref": "gsi-major/396",
		"prefectures": ["山梨県", "静岡県"]
	}
}
```

## 地点の意味

`summit` は国土地理院の主要山岳一覧に掲載された山頂で、1,059地点あります。それ以外の15,996地点は `representative`（代表点）で、国土地理院の自然地名が示す位置です。位置や標高を使う前に `point_type` を確認してください。

| 例 | `point_type` | 位置と標高 |
| --- | --- | --- |
| 富士山 | `summit` | 国土地理院の主要山岳一覧に掲載された山頂の位置と公表標高 |
| 八甲田山 | `representative` | 山塊を示す国土地理院の地名の位置と、その地点の地表の推定標高 |
| 八甲田山（大岳） | `summit` | 山塊に属する個別の山頂の位置と公表標高 |

- **代表点が最高地点や登山道上にあるとは限りません。**
- 地点数は山の数とは異なります。山塊と個々の峰は別の地点です。
- 山名だけでは山を特定できません。「城山」のように、多くの地点が同じ名前を持つ例があります。都道府県、山域、座標も確認してください。
- すべての山を収録しているわけではありません。調査対象のタイル外にある山や、資料に掲載されていない山は含まれません。

## データをダウンロードする

[GitHub Releases](https://github.com/codemountains/mountainset-jp/releases) から5つのファイルを取得します。次のコマンドでも、最新版の取得と検証ができます。

```sh
base=https://github.com/codemountains/mountainset-jp/releases/latest/download
for file in mountains.csv mountains.geojson metadata.json LICENSE SHA256SUMS; do
	curl -fLO "$base/$file"
done
shasum -a 256 -c SHA256SUMS
```

| ファイル | 内容 |
| --- | --- |
| `mountains.csv` | 1行1地点。UTF-8、ヘッダーあり。複数の値は `\|` で区切り、欠損は空欄 |
| `mountains.geojson` | `Point` の `FeatureCollection`。座標は経度、緯度の順。複数の値は配列、標高の欠損は `null` |
| `metadata.json` | データ版、スキーマ版、集計、出典、手動で追加した別名の根拠 |
| `LICENSE` | データの利用条件とクレジット |
| `SHA256SUMS` | 上記4ファイルの SHA-256 チェックサム |

アプリに取り込む場合は、リリースを固定してください。`latest/download` を `download/` とリリースタグに置き換え、期待するチェックサムを保存し、更新前に差分を確認します。GitHub Releases の応答には CORS ヘッダーがないため、Web ページから直接 fetch することはできません。複製を自分のサーバーに置いて配信してください。

## データを読み込む

次の Python スクリプトは、CSV から読みで地点を探します。

```python
import csv

with open("mountains.csv", encoding="utf-8", newline="") as file:
	for row in csv.DictReader(file):
		if "ふじさん" in row["readings"].split("|"):
			print(row["mountain_id"], row["name_ja"], row["prefectures"], row["elevation_m"])
```

次の [jq](https://jqlang.org/) コマンドは、GeoJSON から標高3,000 m 以上の山頂を一覧にします。

```sh
jq -c '.features[].properties | select(.point_type == "summit" and .elevation_m >= 3000) | [.name_ja, .elevation_m]' mountains.geojson
```

`prefecture_codes` は文字列として読み込んでください。表計算ソフトやデータフレームでは、`01` が `1` に変換されることがあります。

## スキーマ 1

| フィールド | 内容 |
| --- | --- |
| `mountain_id` | 永続的な地点ID。例は `mountain-000396`。行番号や `source_ref` の番号とは別に管理しており、現在は同じ番号でも、今後も一致するとは限らない |
| `name_ja` | 日本語の代表表記。個々の峰は、山名の後ろに全角括弧で示す場合がある |
| `readings` | ひらがなの読み |
| `aliases` | 別名、異体字、別の読み。複数の山の総称も含む |
| `romaji` | 読みとひらがなの別名から機械生成した検索用の表記。長音は簡略化し、「おおだけ」は `Odake` になる |
| `prefectures`, `prefecture_codes`, `prefecture_ids` | 都道府県名、JIS X 0401 の2桁コード、英字ID。3つとも同じ順に並ぶ |
| `region_ids` | 都道府県が属する地方。`hokkaido`、`tohoku`、`kanto`、`chubu`、`kinki`、`chugoku`、`shikoku`、`kyushu` のいずれか。沖縄県は `kyushu` に含む |
| `areas` | 資料で確認できた山域名（日本語） |
| `point_type` | `summit` または `representative` |
| `longitude`, `latitude` | 十進度。GeoJSON では `geometry.coordinates` に格納 |
| `elevation_m` | 標高（整数メートル）。欠損と 0 m は区別する |
| `elevation_source` | `gsi-major` は公表値、`gsi-dem10b` は代表点での推定値。標高が欠損の場合はこの値も欠損 |
| `source_ref` | `gsi-major/<連番>`、または地名を含む地図タイルを示す `gsi-natural/15/<x>/<y>`。1つのタイルに複数の地点があり得るため、一意のキーではない。出典の版は `metadata.json` に記録 |

GeoJSON の `Feature.id` は `mountain_id` と同じです。座標以外のフィールドは `properties` に入ります。

リリース間でデータを対応付けるときは `mountain_id` を使ってください。改名や移動があっても地点の ID は変わらず、廃止した ID は再利用しません。`source_ref` は出典の更新で変わることがあります。列の構成や意味に互換性のない変更を加えた場合は、`metadata.json` の `schema_version` を上げます。

## ソースから生成する

Node.js 24 以降が必要です。npm には公開していません。

```sh
npm ci --ignore-scripts
npm run check
```

`npm run check` は型検査とテストを実行し、リリース用のファイルを `dist/` に生成して、再生成した結果とバイト単位で比較します。`npm ci` の後は、ネットワーク接続も認証情報も不要です。

## 貢献する

値の修正や山の追加を提案するときは、地点ID、現在の値、提案する値、根拠のURLを添えて[データの報告](https://github.com/codemountains/mountainset-jp/issues/new?template=data-report.yml)を作成してください。日本語でも英語でも構いません。

別名の追加とコードの変更については [CONTRIBUTING.ja.md](CONTRIBUTING.ja.md)、出典の更新とリリースについては[データの更新](docs/updating-data.ja.md)を参照してください。

## 出典とライセンス

次の資料を加工、照合しています。特に地名と境界の照合には、誤りや漏れがあり得ます。

- 国土地理院の[自然地名](https://github.com/gsi-cyberjapan/experimental_pni)、[主要山岳一覧](https://www.gsi.go.jp/kihonjohochousa/kihonjohochousa41139.html)、[標高タイル](https://maps.gsi.go.jp/development/hyokochi.html)
- 国土交通省の[国土数値情報（行政区域データ）](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html)
- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) と、[データのライセンス](data/LICENSE)に記載したその他の資料

データとソフトウェアのライセンスは異なります。

- **データ**: MountainSet JP の寄与部分は [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) です。第三者の資料には元の条件が適用されます。
- **ソフトウェア**: コードは [Apache-2.0](LICENSE) です。[NOTICE](NOTICE) に由来を記載しています。

データを再配布するときは、MountainSet JP と Powdercrawl のクレジットを表示し、[データのライセンス](data/LICENSE)にある表記を保持し、CC BY 4.0 へのリンクを付け、加工した場合は変更を明示してください。たとえばアプリでは、次のクレジットに `LICENSE` ファイルの複製へのリンクを添えて表示できます。

> Mountain data: [MountainSet JP](https://github.com/codemountains/mountainset-jp) and [Powdercrawl](https://github.com/codemountains/powdercrawl), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Based on data from GSI, MLIT, and Wikidata.
