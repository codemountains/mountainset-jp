# Updating the data

English | [日本語](updating-data.ja.md)

This guide is for maintainers who update the source data or publish a release. To add one alias or reading, follow [CONTRIBUTING.md](../CONTRIBUTING.md) instead.

A normal build reads only the files in `data/`. Run the commands below from the repository root after `npm ci --ignore-scripts`. Each update command writes a candidate file to `.cache/preview/`. If a command fails, the candidate from an earlier run stays there, so compare the output of successful runs only. Review the differences, and then copy the file to `data/`.

## Update the GSI geographic names

[data/natural-tiles.txt](../data/natural-tiles.txt) lists the surveyed tiles at zoom level 15. Each line has one X value and then the Y values in that column. The first list came from Hinatopo, a related project that surveyed existing place names, Wikidata candidates, and the areas around major mountains. The list has only the tiles where a mountain was found. To extend the coverage, survey the new tiles and add them to the list.

```sh
npm run survey -- --cache .cache/natural-new
diff -u data/natural.csv .cache/preview/natural.csv
```

The first list has 16,599 tiles, and the command downloads them one at a time. To resume after an interruption, use the same cache directory. For a new survey, use a new directory. To rebuild from downloaded `X-Y.geojson` files only, add `--offline`. The command stops at a missing tile, a tile with no mountains, or a coordinate outside its tile. If you remove tiles from the list, check which names disappear.

When you accept the result, update `natural.csv`. Then update its survey date and SHA-256 in [data/source-versions.json](../data/source-versions.json), and rebuild the point registry as described in the next section. The [spelling corrections](../src/place.ts) apply only to a specific pair of tile and original name. Check the source before you change one.

## Extract the major mountains and prefectures

The [extraction code](../src/major.ts) pairs the rows of the GSI major mountain CSV file and the GSI mountain list page in order, and stops if their coordinates disagree. Representative points get their prefectures from the administrative area polygons of the National Land Numerical Information. The nationwide ZIP file is large, so a normal build does not download it.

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

The command checks the SHA-256 of the three source files. If a file changed, check the source edition, the number of rows, the corrections for lost characters, the HTML table structure, and the boundary data format. Then update the source versions and the extraction code. To repeat an earlier extraction, keep the source files from that time.

- The [matching rules](../src/place.ts) compare normalized names and short distances. They keep the name of a massif separate from its peaks. Review nearby mountains with the same name, points on prefecture borders, and points that matched by reading only. The prefecture of a representative point does not show the full extent of the mountain.
- A candidate row in `locations.csv` has an existing ID only when both the name and the coordinates match. Compare the rows with a blank ID against the rows that disappeared. Keep the original ID for a point that was renamed or moved. Give a new point an unused six-digit number, and never reuse a retired ID. Do not renumber points when the serial numbers in a source change.
- `major.csv` has the summits before matching. `locations.csv` has all points after matching. Review the differences in both files, and then update both.

## Update Wikidata and elevations

Run [data/mountains.rq](../data/mountains.rq) in the [Wikidata Query Service](https://query.wikidata.org/) and save the result as SPARQL Results JSON. The [matching code](../src/enrich.ts) adds areas and aliases only when the name matches and exactly one point is within 500 m of every registered coordinate. Review the changes. Then update `data/wikidata.json`, and its survey date and SHA-256 in the source versions.

```sh
npm run sample -- --cache .cache/dem-new
diff -u data/dem.csv .cache/preview/dem.csv
```

The [elevation code](../src/dem.ts) reuses the elevation of a representative point when its coordinates and ID are unchanged. To sample every point again, use `--all` and a new cache directory. To rebuild from the cache only, use `--offline`. An HTTP 404 response or a pixel with no data gives a blank elevation. Check for new blanks and for changed elevations. Then update `data/dem.csv` and the download dates.

## Publish a release

1. Set [data/version.txt](../data/version.txt) to `vYYYY.MM.N`, where `YYYY.MM` is the month of the release and `N` counts the releases in that month, such as `v2026.12.1`. If the columns or their meaning change incompatibly, also raise `schema_version` in [src/pipeline.ts](../src/pipeline.ts).
2. Run `npm run check`. Compare the points, IDs, elevations, and sources with the previous release, and confirm that every change is intended. If the number of points changed, record the reason, and update the expected values in [tests/release.test.ts](../tests/release.test.ts) and the counts in both READMEs.
3. Tag the release commit with the version and push the tag. [GitHub Actions](../.github/workflows/check.yml) verifies the build and creates a draft release. Check the five files, the sources, the terms of use, and the release notes. Then publish the draft on GitHub Releases.
