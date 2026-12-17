# Token Year Core v1.1 API

[中文](API.zh-CN.md) · [README](README.md) · [Source](index.js)

Your app supplies usage counts and displays the result. Keep chat text, credentials and personal details out of the input. The core has no dependencies, file access or network calls.

## Run the sample

In Node.js, from the repository root:

```js
const { compute } = require('./index.js');
const report = require('./example.json');
const { total, lines, multiplier } = compute(report);
console.log(total, multiplier); // 23000 15
```

In a browser, load `<script src="./index.js"></script>` and call `TokenYear.compute(report)` with the same object.

The [sample](example.json) uses synthetic counts: OpenAI 18,000, Kimi 5,000, Qwen unknown. Run the tests with `node --test *.test.cjs`.

## Annual totals · `compute(report)`

Pass `{ version: 1, year, asOf, sources, outputDay? }`. Use one time zone and dates in `YYYY-MM-DD` format. The reporting window runs from January 1 of the four-digit `year` through `asOf` in that year.

Supply 1–64 entries in `sources`:

| Field | Meaning |
| --- | --- |
| `id` | Unique source ID, 1–48 characters. Start with a letter or number. Spaces and `._+·-` are allowed after it. |
| `brand` | Brand name, 1–24 characters. Give sources the same brand to group them. |
| `total` | Input + output after removing duplicates. Use `null` for unknown and `0` for measured zero. |
| `unsplit` (optional) | Tokens in `total` with no daily output breakdown. Defaults to 0. Must not exceed `total`; use 0 or omit it when `total` is `null`. |

Use nonnegative safe integers for counts. IDs and brands use Unicode NFKC normalization, trimming and case-insensitive comparison. Invalid dates, duplicate source IDs, unexpected report fields and integer overflow throw an error.

Equal totals do not prove that two sources overlap. Remove copies before summing or pass individual requests to [`aggregate`](EVENTS.md).

The annual total includes `unsplit` tokens; the daily statistics exclude them. For example, a total of 100 with 40 unsplit leaves at most 60 tokens for daily output. A peak of 61 throws an error. The core rejects a peak with no known total or an impossible combination of peak, median and active days.

Returns `{ year, asOf, total, lines, outputDay, multiplier }`. The total sums known counts and is `null` if all are unknown. Each line is `{ brand, total, missing }`, where `missing` lists source IDs with unknown counts. Lines use the first brand spelling and sort by descending total, with unknown totals last.

## Requests · `aggregate(options, events)`

Pass `{ year, asOf, sources }` with sources shaped as `{ id, brand, extra? }`. Supply an array or synchronous iterable of per-request increments. Each event has `source`, `id`, `day`, `input` and `output`. It can include the optional counts below and a `dedupeKey`.

By default, `source` + `id` identifies a request. Give copies of the same request a shared `dedupeKey` to count it once across sources. The first occurrence gets the usage. Conflicting dates, normalized input or output counts, or keys for the same local ID throw an error. [Examples and key rules](EVENTS.md)

The result includes the annual report, `input`, `output`, per-source totals in `sources`, `activeDays`, chronological `days` rows of `{ day, input, output, total }` and:

| Field | Meaning |
| --- | --- |
| `duplicates` | All skipped copies in the reporting window. |
| `crossSourceDuplicates` | Subset of `duplicates`: the first occurrence of a local `source` + `id` that matches a request counted under another source. |
| `duplicateOnly` | IDs of sources with copies but no independent events. Their totals stay `null`, and their IDs appear in `missing`. |

## One request · `normalize(record, extra)`

Returns `{ input, output, total }`. Input includes cache reads and writes; output includes reasoning. List components excluded from those counters in the source's `extra` array: `cacheRead`, `cacheWrite`, `reasoning`. These optional counts default to zero.

After applying `extra`, cache reads + writes cannot exceed input, and reasoning cannot exceed output. A `total` supplied to `normalize` or on an event in `aggregate` must equal the normalized input + output. A mismatch throws an error.

## Peak output · `dayStats(rows)`

Pass one `[date, output]` per active date in a single year. Include days with input but zero output. Omit dates without records. Pass the result, `{ date, output, median, days }`, as `outputDay` to `compute`. The earliest date wins a tie.

`multiplier` = peak daily output ÷ median output across active days, using the same sources. This measures output volume, not hours saved. Fewer than two active days or a zero median yield `null` for both `outputDay` and `multiplier`.
