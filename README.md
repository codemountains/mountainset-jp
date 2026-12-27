# MountainSet JP

English | [日本語](README.ja.md)

[![Check](https://github.com/codemountains/mountainset-jp/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/codemountains/mountainset-jp/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/codemountains/mountainset-jp)](https://github.com/codemountains/mountainset-jp/releases)
[![Data license: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-blue.svg)](data/LICENSE)
[![Code license: Apache-2.0](https://img.shields.io/badge/code-Apache--2.0-blue.svg)](LICENSE)

MountainSet JP is an open dataset of mountain names, readings, coordinates, and elevations in Japan. Use it for place search in an app or as a point layer in a GIS. Each release has the same records in CSV and GeoJSON.

The dataset has **17,055 points in all 47 prefectures**. Each point has a permanent ID and a reference to its source. Names are in Japanese, with readings in hiragana and a romaji form for search.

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

## What a point represents

The dataset has 1,059 `summit` points and 15,996 `representative` points. A `summit` is a peak on the major mountain list of the Geospatial Information Authority of Japan (GSI). Every other point is `representative`, and its position is that of the GSI place name for the mountain. Check `point_type` before you use a position or an elevation.

| Example | `point_type` | Position and elevation |
| --- | --- | --- |
| 富士山 (Mount Fuji) | `summit` | The summit position and published elevation from the GSI major mountain list |
| 八甲田山 (the Hakkoda massif) | `representative` | The position of the GSI place name for the massif, and the estimated ground elevation at that position |
| 八甲田山（大岳） (Odake, one peak of Hakkoda) | `summit` | The summit position and published elevation of that peak |

- **A representative point may not be the highest point of the mountain, and may not be on a trail.**
- The number of points is not the number of mountains. A massif and its peaks are separate points.
- A name does not identify one mountain. Many points share a name such as 城山. Compare the prefecture, area, and coordinates too.
- The dataset does not have every mountain. It omits mountains that are outside the surveyed map tiles or absent from the sources.

## Download the data

Download the five files from [GitHub Releases](https://github.com/codemountains/mountainset-jp/releases), or run these commands to get the latest release and verify it.

```sh
base=https://github.com/codemountains/mountainset-jp/releases/latest/download
for file in mountains.csv mountains.geojson metadata.json LICENSE SHA256SUMS; do
	curl -fLO "$base/$file"
done
shasum -a 256 -c SHA256SUMS
```

| File | Contents |
| --- | --- |
| `mountains.csv` | One point per row, in UTF-8 with a header. `\|` separates multiple values. A missing value is blank. |
| `mountains.geojson` | A `FeatureCollection` of `Point` features. Coordinates are in longitude, latitude order. Multiple values are arrays. A missing elevation is `null`. |
| `metadata.json` | The dataset version, schema version, counts, sources, and evidence for aliases that were added by hand |
| `LICENSE` | The terms of use and credits for the data |
| `SHA256SUMS` | SHA-256 checksums of the other four files |

If your app imports the data, pin a release. Replace `latest/download` with `download/` and the release tag, store the expected checksums, and review the differences before you update. A web page cannot fetch the files directly from GitHub Releases, because the responses have no CORS headers. Host a copy instead.

## Read the data

This Python script finds points by reading in the CSV file.

```python
import csv

with open("mountains.csv", encoding="utf-8", newline="") as file:
	for row in csv.DictReader(file):
		if "ふじさん" in row["readings"].split("|"):
			print(row["mountain_id"], row["name_ja"], row["prefectures"], row["elevation_m"])
```

This [jq](https://jqlang.org/) command lists the summits of 3,000 m or higher in the GeoJSON file.

```sh
jq -c '.features[].properties | select(.point_type == "summit" and .elevation_m >= 3000) | [.name_ja, .elevation_m]' mountains.geojson
```

Read `prefecture_codes` as text. A spreadsheet or a data frame may convert `01` to `1`.

## Schema version 1

| Field | Contents |
| --- | --- |
| `mountain_id` | The permanent ID of the point, such as `mountain-000396`. It is independent of the row order and of the number in `source_ref`, even where the two numbers are the same now. |
| `name_ja` | The main name in Japanese. The name of a peak may follow the mountain name in full-width parentheses. |
| `readings` | Readings in hiragana |
| `aliases` | Other names, variant characters, and other readings. An alias may be a collective name for several mountains. |
| `romaji` | A search form that is generated from the readings and the hiragana aliases. It simplifies long vowels, so おおだけ becomes `Odake`. |
| `prefectures`, `prefecture_codes`, `prefecture_ids` | Prefecture names in Japanese, two-digit JIS X 0401 codes, and IDs in English letters. All three are in the same order. |
| `region_ids` | Regions of the prefectures: `hokkaido`, `tohoku`, `kanto`, `chubu`, `kinki`, `chugoku`, `shikoku`, or `kyushu`. Okinawa is in `kyushu`. |
| `areas` | Names of mountain ranges or areas in Japanese, where a source gives one |
| `point_type` | `summit` or `representative` |
| `longitude`, `latitude` | Decimal degrees. In GeoJSON, they are in `geometry.coordinates`. |
| `elevation_m` | The elevation in whole meters. A missing elevation is not the same as 0 m. |
| `elevation_source` | `gsi-major` for a published elevation, or `gsi-dem10b` for an estimate at a representative point. It is missing when the elevation is missing. |
| `source_ref` | `gsi-major/<serial number>`, or `gsi-natural/15/<x>/<y>` for the map tile that has the place name. It is not a unique key, because several points can be in one tile. `metadata.json` records the source editions. |

In GeoJSON, `Feature.id` equals `mountain_id`, and all fields except the coordinates are in `properties`.

Use `mountain_id` to join records between releases. A point keeps its ID when it is renamed or moved, and a retired ID is never used again. `source_ref` can change when a source is updated. An incompatible change to the columns or their meaning raises `schema_version` in `metadata.json`.

## Build from source

You need Node.js 24 or later. The project is not published to npm.

```sh
npm ci --ignore-scripts
npm run check
```

`npm run check` runs the type check and the tests, writes the release files to `dist/`, and compares them byte for byte with a second build. After `npm ci`, it needs no network access and no credentials.

## Contribute

To correct a value or add a mountain, open a [data report](https://github.com/codemountains/mountainset-jp/issues/new?template=data-report.yml) with the point ID, the current value, the proposed value, and an evidence URL. English and Japanese are both welcome.

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to add an alias and how to change the code. [Updating the data](docs/updating-data.md) covers source updates and releases.

## Sources and license

MountainSet JP processes and matches data from these sources. Errors and omissions are possible, especially where names and boundaries were matched.

- GSI [geographic names](https://github.com/gsi-cyberjapan/experimental_pni), [major mountain list](https://www.gsi.go.jp/kihonjohochousa/kihonjohochousa41139.html), and [elevation tiles](https://maps.gsi.go.jp/development/hyokochi.html)
- [Administrative Areas](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html) from the National Land Numerical Information of the Ministry of Land, Infrastructure, Transport and Tourism (MLIT)
- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing), and the other sources listed in the [data license](data/LICENSE)

The data and the software have separate licenses.

- **Data.** The contributions of MountainSet JP are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party material keeps its original terms.
- **Software.** The code is under [Apache-2.0](LICENSE). [NOTICE](NOTICE) records its origin.

When you share the data, credit MountainSet JP and Powdercrawl, keep the notices in the [data license](data/LICENSE), link to CC BY 4.0, and state your changes. For example, an app can show this credit with a link to its copy of the `LICENSE` file:

> Mountain data: [MountainSet JP](https://github.com/codemountains/mountainset-jp) and [Powdercrawl](https://github.com/codemountains/powdercrawl), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Based on data from GSI, MLIT, and Wikidata.
