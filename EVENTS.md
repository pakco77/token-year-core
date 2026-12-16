# Per-request usage · 逐笔用量

[API](API.md) · [接口文档](API.zh-CN.md)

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

- Convert cumulative counters to per-request increments. Account for session resets and forks. Remove copies shared across sources.
- The key is the declared `source` plus a case-sensitive event `id` of 1–256 characters. Within the reporting window, duplicate keys must have matching dates and normalized counts. The core discards duplicates and rejects conflicts. Memory use grows with the number of unique keys.
- The desktop input includes cache reads. The CLI input excludes them, so `extra` adds 10 tokens. The total is 100 + 80 + 140 = 320.
- A source without records in the window has a `null` total. A day is active when input + output exceeds zero.

## 计数规则

- 将累计计数换算为每次调用的增量，处理会话重置与分叉，剔除跨来源副本。
- 用声明的 `source` 和区分大小写的事件 `id`（1–256 字符）去重。统计期内相同键的记录，日期与换算后用量相符时计一次，冲突时抛出错误。内存占用随唯一键数量增长。
- 桌面端的输入包含缓存读取量，CLI 的输入排除了缓存读取量，故 `extra` 给 CLI 加回 10 个 Token。合计 100 + 80 + 140 = 320。
- 统计期内缺记录的来源总量为 `null`。输入与输出之和大于零的日期计为活跃日。
