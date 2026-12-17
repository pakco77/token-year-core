# Per-request usage · 逐笔用量

[API](API.md) · [接口文档](API.zh-CN.md)

## One request, two sources · 同一请求，两个来源

Run each example with Node.js from the repository root. 在仓库根目录用 Node.js 运行各段示例。

```js
const { aggregate } = require('./index.js');
const options = {
  year: 2026, asOf: '2026-12-31',
  sources: [
    { id: 'app', brand: 'A' },
    { id: 'export', brand: 'A', extra: ['cacheRead'] }
  ]
};
const usage = { day: '2026-02-01', output: 20, total: 100 };
const dedupeKey = 'provider:team-1:req-81';
const original = { ...usage, source: 'app', id: '1', input: 80, dedupeKey };
const copy = {
  ...usage, source: 'export', id: 'b', input: 50, cacheRead: 30, dedupeKey
};
const other = { ...usage, source: 'app', id: '2', input: 80 };
const report = aggregate(options, [original, copy, copy, other]);

console.log(report.total);                 // 200
console.log(report.duplicates);            // 2
console.log(report.crossSourceDuplicates); // 1
console.log(report.duplicateOnly);         // ['export']
```

The export records 50 input tokens and 30 cache reads. After normalization, both records show 80 input and 20 output. The first copy matches the app request; the second repeats the export ID. The other request adds 100 despite having identical counts.

导出记录的 50 个输入 Token 加上 30 个缓存读取 Token，与应用记录的 80 个输入 Token 相符，两者输出均为 20。第一份副本因跨来源匹配被剔除，第二份因导出 ID 重复被剔除。另一笔请求用量相同，但没有共享键，计入 100。

## Independent requests · 独立请求

```js
const { aggregate } = require('./index.js');
const result = aggregate({
  year: 2026,
  asOf: '2026-12-31',
  sources: [
    { id: 'desktop', brand: 'A' },
    { id: 'cli', brand: 'A', extra: ['cacheRead'] },
    { id: 'other', brand: 'B' }
  ]
}, [
  { source: 'desktop', id: '1', day: '2026-01-03', input: 80, output: 20, cacheRead: 30 },
  { source: 'cli', id: '2', day: '2026-02-02', input: 40, output: 30, cacheRead: 10 },
  { source: 'cli', id: '3', day: '2026-02-05', input: 50, output: 90 }
]);
console.log(result.total, result.activeDays, result.multiplier); // 320 3 3
console.log(result.lines); // A: 320, B: null
```

## Counting rules

- Convert cumulative counters to per-request increments. Account for session resets and forks. A day is active when input + output exceeds zero.
- The local key is `source` + a case-sensitive `id` (1–256 UTF-16 code units). Omit `dedupeKey` to keep records from different sources separate.
- To link copies, scope a trusted request ID by provider and account using non-sensitive aliases. Use the same `dedupeKey` on every copy. It is case-sensitive, 1–256 UTF-16 code units. Omit control characters, formatting characters, line and paragraph separators, and leading or trailing whitespace. Keep credentials out of the key. The result omits these keys.
- The first occurrence in the reporting window gets the usage. Repeated local keys must agree on `dedupeKey`, including its absence. Repeated local or shared keys must agree on date, normalized input and normalized output. Conflicts throw an error. Memory use grows with the number of unique keys.
- The desktop input includes cache reads. The CLI input excludes them, so `extra` adds 10 tokens. The total is 100 + 80 + 140 = 320.
- Both absent sources and sources with no independent events have a `null` total. Check `duplicateOnly` to distinguish them.

## 计数规则

- 将累计计数换算为每次调用的增量，处理会话重置与分叉。输入与输出之和大于零的日期计为活跃日。
- 本地键由 `source` 和区分大小写的事件 `id`（1–256 个 UTF-16 码元）组成。省略 `dedupeKey` 时，不同来源的记录分开计数。
- 跨来源去重时，用供应商代号、账号代号和可信的请求 ID 组成 `dedupeKey`，为每份副本提供相同的值。键区分大小写，长度为 1–256 个 UTF-16 码元，禁止控制字符、格式字符、行分隔符、段落分隔符和首尾空白。请勿使用密钥或个人信息。返回结果不含共享键。
- 用量归入统计期内首条记录所属的来源。同一本地键的各条记录须使用相同的 `dedupeKey`，或全部省略。同一本地键或共享键的日期、换算后的输入量和输出量须一致，冲突时抛出错误。内存占用随唯一键数量增长。
- 桌面端的输入包含缓存读取量，CLI 的输入排除了缓存读取量，故 `extra` 给 CLI 加回 10 个 Token。合计 100 + 80 + 140 = 320。
- 无记录的来源与仅有副本的来源总量均为 `null`，后者列在 `duplicateOnly` 中。
