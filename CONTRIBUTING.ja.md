# 貢献の手引き

[English](CONTRIBUTING.md) | 日本語

データの報告、別名の追加、コードの変更を歓迎します。日本語でも英語でも構いません。

## データの問題を報告する

値の誤りや未収録の山を見つけたら、[データの報告](https://github.com/codemountains/mountainset-jp/issues/new?template=data-report.yml)を作成してください。誰でも開ける根拠のURLを添えてください。

山名、位置、都道府県、標高は出典から生成しています。これらの誤りは、生成された値を編集せずに報告してください。メンテナーが[データの更新手順](docs/updating-data.ja.md)に沿って修正します。

## 別名や読みを追加する

1. [data/locations.csv](data/locations.csv) で地点を探します。同名の山が多いため、山名、位置、都道府県を確認してください。
2. [data/aliases.csv](data/aliases.csv) に、地点ID、別名、根拠の HTTPS URL の行を追加します。同じページに名前と読みの両方がある場合は、`|` で区切って併記します。

   ```csv
   mountain-000166,秋田焼山|あきたやけやま,https://www.data.jma.go.jp/vois/data/filing/souran_eng/appendices/volcano_list.pdf
   ```

3. [data/version.txt](data/version.txt) が公開済みのリリースと同じ場合は、次の版に変更します。たとえば `v2026.12.1` の次は `v2026.12.2` です。版番号の形式は `vYYYY.MM.N` で、`YYYY.MM` はリリースする年月、`N` はその月の連番です。
4. 下記の検査を実行します。その後、`dist/mountains.csv` で、意図した地点だけに別名が付いていることを確認します。

同じ地点の山名、読み、別名と重複する別名は、ビルド時にエラーになります。全角と半角の違いや、ひらがなとカタカナの違いだけの値も重複とみなします。

## コードを変更する

Node.js 24 以降が必要です。

```sh
npm ci --ignore-scripts
npm run check
```

`data/` にはレビュー済みの入力があり、それを処理するコマンドは [src/cli.ts](src/cli.ts) にあります。`dist/` は Git の管理対象外です。生成したファイルはコミットしないでください。

大きな変更や列の追加は、先に [Issue](https://github.com/codemountains/mountainset-jp/issues) で提案してください。

各文書には英語版と日本語版があります。同じプルリクエストで両方を更新してください。テストで両版の章立て、コマンド、リンクを比較しています。

## プルリクエストを作成する

- 1つのプルリクエストでは、1つの変更だけを扱ってください。
- データの変更では、地点ID、変更前後の値、根拠のURLを記載してください。
- 再利用が認められていない資料から、文章や表を転載しないでください。

## 貢献のライセンス

貢献した時点で、データへの貢献を [CC BY 4.0](data/LICENSE) で提供することに同意したものとみなします。その他の貢献には [Apache License 2.0](LICENSE) の第5条が適用されます。
