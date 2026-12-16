# Token Year Core API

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

Each of the 1–64 entries in `sources` has three fields:

| Field | Meaning |
| --- | --- |
| `id` | Unique source ID, 1–48 characters. Start with a letter or number. Spaces and `._+·-` are allowed after it. |
| `brand` | Brand name, 1–24 characters. Give sources the same brand to group them. |
| `total` | Input + output after removing duplicates. Use `null` for unknown and `0` for measured zero. |

IDs and brands use Unicode NFKC normalization, trimming and case-insensitive comparison. Remove overlapping records across sources before calling the core. Use nonnegative safe integers for counts. Invalid dates, duplicate IDs, unexpected report fields or integer overflow throw an error.

Returns `{ year, asOf, total, lines, outputDay, multiplier }`. The total sums known counts and is `null` if all are unknown. Each line is `{ brand, total, missing }`, where `missing` lists source IDs with unknown counts. Lines use the first brand spelling and sort by descending total, with unknown totals last.

## Requests · `aggregate(options, events)`

Pass `{ year, asOf, sources }` with sources shaped as `{ id, brand, extra? }`. Supply an array or synchronous iterable of per-request increments. [Request example and deduplication rules](EVENTS.md)

The result includes the annual report plus `input`, `output`, per-source totals in `sources`, `activeDays`, `duplicates` and chronological `days` rows of `{ day, input, output, total }`.

## One request · `normalize(record, extra)`

Returns `{ input, output, total }`. Input includes cache reads and writes; output includes reasoning. List components excluded from those counters in the source's `extra` array: `cacheRead`, `cacheWrite`, `reasoning`. These optional counts default to zero.

## Peak output · `dayStats(rows)`

Pass one `[date, output]` per active date in a single year. Include days with input but zero output. Omit dates without records. Pass the result, `{ date, output, median, days }`, as `outputDay` to `compute`. The earliest date wins a tie.

`multiplier` = peak daily output ÷ median output across active days, using the same sources. This measures output volume, not hours saved. Fewer than two active days or a zero median yield `null` for both `outputDay` and `multiplier`.
