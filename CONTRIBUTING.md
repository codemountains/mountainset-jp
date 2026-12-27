# Contributing

English | [日本語](CONTRIBUTING.ja.md)

Data reports, new aliases, and code changes are welcome. Write in English or Japanese.

## Report a problem in the data

Open a [data report](https://github.com/codemountains/mountainset-jp/issues/new?template=data-report.yml) for a wrong value or a missing mountain. Include an evidence URL that anyone can open.

Names, positions, prefectures, and elevations are generated from the sources. Report a problem with them instead of editing the generated values. Maintainers correct them with the [data update guide](docs/updating-data.md).

## Add an alias or a reading

1. Find the point in [data/locations.csv](data/locations.csv). Check its name, position, and prefectures, because many mountains share a name.
2. Add a row to [data/aliases.csv](data/aliases.csv) with the point ID, the alias, and an HTTPS evidence URL. Use `|` to separate a name and its reading when both come from the same page.

   ```csv
   mountain-000166,秋田焼山|あきたやけやま,https://www.data.jma.go.jp/vois/data/filing/souran_eng/appendices/volcano_list.pdf
   ```

3. If [data/version.txt](data/version.txt) names a published release, change it to the next version, such as `v2026.12.2` after `v2026.12.1`. The version has the form `vYYYY.MM.N`, where `YYYY.MM` is the month of the release and `N` counts the releases in that month.
4. Run the checks below. Then confirm in `dist/mountains.csv` that only the intended points have the new alias.

The build rejects an alias that repeats a name, reading, or alias of the same point. Full-width and half-width forms count as the same, and so do hiragana and katakana.

## Change the code

You need Node.js 24 or later.

```sh
npm ci --ignore-scripts
npm run check
```

`data/` has the reviewed inputs, and [src/cli.ts](src/cli.ts) lists the commands that process them. Git ignores `dist/`, so do not commit the generated files.

Propose a large change or a new column in an [issue](https://github.com/codemountains/mountainset-jp/issues) first.

Each document has an English version and a Japanese version. Update both in the same pull request. The tests compare their sections, commands, and links.

## Open a pull request

- Keep each pull request to one change.
- For a data change, list the point IDs, the old and new values, and the evidence URLs.
- Do not copy text or tables from a source that does not allow reuse.

## License of your contributions

By contributing, you agree to license your contributions to the data under [CC BY 4.0](data/LICENSE). All other contributions follow section 5 of the [Apache License 2.0](LICENSE).
