# 从逐笔用量生成年度数据

有每次调用的用量记录时，用 `aggregate`。如果已有各来源的年度总数，请用 [compute](README.md)。

Node.js 在解压目录运行以下代码。浏览器加载 `index.js`，将第一行换成 `const { aggregate } = TokenYear;`。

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
console.log(result.lines); // A: 320，B: null
```

## 接入自己的数据

- 输入是**每次调用的增量**，用数组或同步迭代器传入。数据提供方负责从各自的数据格式取值。遇到累积计数，须先按会话计算差值并处理重置和分叉，不能把累积快照当增量相加。
- 日期由调用方按同一统计时区转成 YYYY-MM-DD。范围包含当年 1 月 1 日与截止日。来源 ID 需匹配声明，brand 相同的来源合并展示。事件 ID 为 1–256 字符的非空字符串，区分大小写。
- `input` 和 `output` 是非负整数。默认输入包含缓存读写，输出包含推理；额外计费且未包含在输入或输出中的部分，按来源在 `extra` 列出：`cacheRead`、`cacheWrite`、`reasoning`。这三个可选字段缺省值为 0。可用 `normalize(record, extra)` 换算单笔。
- `source + id` 是请求的去重键。同键同日、归一后输入输出相等则去重，不同则报错。多个代理转发同一次请求时，需在输入前确定唯一计量来源；品牌相同不代表请求相同。
- 仅声明而无有效期内事件的来源记为 null。显式零保留为 0。年度汇总只纳入已知值。全部未知时总量为 null。
- `days` 按日期升序，含 day、input、output、total。每日输入加输出为正算活跃日，输出为零的活跃日仍参与中位数。倍率表示输出量对比，不代表人效或节约工时。
- 只传计数，避免在事件中携带原文、身份、密钥、路径。计算期间保留去重键，内存需求随当年唯一请求数增长。计算函数没有文件、网络或 UI 依赖。
