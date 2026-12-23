# 山岳データの更新

通常の生成にはリポジトリの `data/` だけを使います。データ更新時はリポジトリ直下で作業し、`npm ci --ignore-scripts` を実行しておきます。以下の更新コマンドは候補を `.cache/preview/` に出力します。成功したコマンドの出力だけを比較し、レビュー後に該当ファイルを `data/` に反映してください。途中で失敗した場合は以前の候補が残ります。

## 別名と読みを追加する

[地点台帳](data/locations.csv) で山名、位置、都道府県を確認し、[aliases.csv](data/aliases.csv) に地点ID、別名、根拠の HTTPS URL を記入します。同じ出典の読みは `|` で併記できます。名前や読みの全角・半角、仮名の違いだけで重複する値は避けます。別の峰や同名の山に別名が付いていないことを生成後に確認します。

## 国土地理院の自然地名を更新する

[調査範囲](data/natural-tiles.txt) はズーム15の X に続けて同じ列の Y を並べたものです。初回の範囲は Hinatopo で既存の地名、Wikidata の候補、主要山の周辺から調査したうち、山が確認できたタイルに限られます。新しい範囲は対象タイルを調べて一覧に追加します。

```sh
npm run survey -- --cache .cache/natural-new
diff -u data/natural.csv .cache/preview/natural.csv
```

初版の一覧では16,599枚を逐次取得します。中断時は同じキャッシュで再開できます。再調査には新しいディレクトリを使います。取得済みの `X-Y.geojson` だけで再現するときは `--offline` を追加します。欠落、山が0件のタイル、座標の不一致では処理を止めます。調査対象を減らす場合は消える地名を確認してください。

採用する場合は `natural.csv` と [出典の版](data/source-versions.json) の調査日・CSV の SHA-256 を更新し、次の地点台帳の再作成に進みます。[表記補正](src/place.ts) は元の山名とタイルの組に限定しています。補正を変えるときは資料と照合してください。

## 主要山と都道府県を再抽出する

[主要山の CSV と山別一覧](src/major.ts) を座標で照合し、代表点には国土数値情報の行政区域ポリゴンを使います。全国 ZIP は大きいため、通常のビルドでは取得しません。

```sh
mkdir -p .cache
curl -fL https://www.gsi.go.jp/KOKUJYOHO/MOUNTAIN/1003zan20260331.csv -o .cache/1003zan20260331.csv
curl -fL https://maps.gsi.go.jp/3d/mountain/mountain.html -o .cache/mountain.html
curl -fL https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2026/N03-20260101_GML.zip -o .cache/n03.zip
unzip -p .cache/n03.zip N03-20260101.geojson > .cache/N03-20260101.geojson
npm run extract -- --cache .cache
diff -u data/major.csv .cache/preview/major.csv
diff -u data/locations.csv .cache/preview/locations.csv
```

元の3ファイルは SHA-256 を確認します。変更を検出したら、資料の版、件数、文字化け補正、HTML の表構造、境界データの形式を調べてから出典と抽出処理を更新します。以前の版を再調査するには当時のファイルを保管してください。

- [名寄せ](src/place.ts) は表記を揃えた名前と近距離の組み合わせで判定します。山塊の名と個別の峰を区別し、近接した同名の山、県境、読みだけで照合した地点を重点的に確認します。代表点で判定した都道府県は山全体の広がりを示しません。
- 台帳の候補には山名と座標がともに一致する場合だけ既存IDが入ります。空欄と消えた行を突き合わせ、改名・移動は元のIDを保持します。新しい地点は未使用の6桁の番号を割り当て、廃止IDを再利用しません。出典の連番が変わっても地点IDを振り直さないでください。
- `major.csv` は名寄せ前の山頂情報です。`locations.csv` は名寄せ後の全地点を管理します。差分確認後に両方を反映します。

## Wikidata と標高を更新する

[SPARQL](data/mountains.rq) を [Wikidata Query Service](https://query.wikidata.org/) で実行し、SPARQL Results JSON を保存します。[照合処理](src/enrich.ts) は名前が一致し、登録されているすべての座標から500 m未満の候補が一意のときに限り、山域と別名を補います。変更された内容を確認し、`data/wikidata.json` と出典の取得日・SHA-256 を更新します。

```sh
npm run sample -- --cache .cache/dem-new
diff -u data/dem.csv .cache/preview/dem.csv
```

[標高の抽出](src/dem.ts) は既存の座標とIDが一致する代表点の標高を再利用します。全件再調査には `--all` と新しいキャッシュ、キャッシュだけでの再生には `--offline` を使います。HTTP 404 や欠損ピクセルは空欄になります。欠損の増加と標高差を確認し、`data/dem.csv` と取得期間を更新します。

## リリース

1. [データ版](data/version.txt) を `v年.月.月内の連番`（例 `v2026.12.1`）で設定します。列構成や意味を破壊的に変更する場合は [schema_version](src/pipeline.ts) も更新します。
2. `npm run check` を実行し、前版と比べて地点・ID・標高・出典に意図しない変化がないことを確認します。収録数が変わった場合は理由を記録し、[回帰テスト](tests/release.test.ts) の期待値を見直します。初版のみ Powdercrawl との共通列も照合します。
3. 公開対象のコミットにデータ版と同名のタグを付けて push すると、[GitHub Actions](.github/workflows/check.yml) が検証後に下書きを作成します。5ファイル、出典、利用条件、変更内容を確認してから GitHub Releases で公開します。
