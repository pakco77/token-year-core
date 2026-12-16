# Token Year Core

**给自己的 AI 年报写界面，把计数交给一个 JS 文件。**

[Fork 仓库](https://github.com/pakco77/token-year-core/fork) · [查看计算代码](index.js) · [逐笔接入示例](EVENTS.md) · [MIT](LICENSE)

把 `index.js` 放进项目，传入用量，拿到年度总数、品牌明细和高峰日。支持浏览器和 Node.js，无第三方依赖、文件读写或网络请求。

| 你手上的数据 | 调用 | 返回 |
| --- | --- | --- |
| 各来源的年度总数 | `compute(report)` | 年度总量、品牌明细、缺失来源 |
| 每次调用的输入与输出 | [`aggregate(options, events)`](EVENTS.md) | 上述结果、各来源总量、每日输入输出、活跃天数、重复记录数、峰值与倍率 |
| 每个活跃日的输出 | `dayStats(rows)` | 峰值日期、峰值、中位数、活跃天数 |
| 单次调用的缓存、输入、输出和推理计数 | `normalize(record, extra)` | 统一口径的输入、输出和总量 |

来源由调用方定义。接入 WorkBuddy、Antigravity、DeepSeek Harness、Kimi、Qwen、豆包工作等工具时，把各自的用量记录转成下方的统一格式。数据采集、品牌归属和界面设计由你的产品负责。

## 用样例计算

用 Node.js 运行示例和测试：

```sh
git clone https://github.com/pakco77/token-year-core.git
cd token-year-core
node -e "console.log(require('./index.js').compute(require('./example.json')))"
node --test *.test.cjs
```

`example.json` 是合成数据。结果为 23,000 Token：OpenAI 18,000、Kimi 5,000、Qwen 未知。单日输出峰值 3,000 除以中位数 200，得 15。

浏览器使用普通脚本：

```html
<script src="./index.js"></script>
<script>
  const result = TokenYear.compute({
    version: 1, year: 2026, asOf: '2026-01-06',
    sources: [
      { id: 'codex', brand: 'OpenAI', total: 18000 },
      { id: 'chatgpt', brand: 'OpenAI', total: null }
    ]
  });
  console.log(result.total, result.lines[0].missing); // 18000, ['chatgpt']
</script>
```

## 输入与计数规则

`compute({ version, year, asOf, sources, outputDay? })` 接收版本 1 的报告。统计期从 `year` 年元旦到该年 `asOf` 当天，日期格式为 `YYYY-MM-DD`。各来源采用同一时区。

| 字段 | 约定 |
| --- | --- |
| `sources` | 1–64 条 `{ id, brand, total }`。 |
| `id` | 唯一来源 ID，1–48 字。以文字或数字开头，支持空格、点、下划线、加号、中点和连字符。 |
| `brand` | 品牌名，1–24 字。ID 与品牌依照 Unicode NFKC 规范化、去首尾空格、忽略大小写后比较。 |
| `total` | 去重后的输入量 + 输出量，非负安全整数。已包含的缓存命中或推理 Token 不重复相加。缺记录填 `null`，实测零填 `0`。 |
| `outputDay` | 可选，来自 `dayStats(rows)` 的单日统计。 |

**新增来源**：追加一条来源记录。品牌名相同的记录归为一行。调用方负责剔除本地与云端副本、转发副本和重放，累计计数器须换算为增量。核心拒绝重复 ID，无法从不同 ID 的年度合计判断两者是否重叠。

## 计算结果

- `year`、`asOf`：报告年份与截止日。
- `total`：已知用量之和。全部未知时返回 `null`。
- `lines`：按用量降序排列的 `{ brand, total, missing }`。品牌保留首次出现的拼写。`missing` 列出该品牌缺失计数的来源 ID。部分缺失时计入已知值；整行未知时总量为 `null`，排在已知品牌之后。
- `outputDay`、`multiplier`：单日统计与未舍入的倍率。缺少基线时两项为 `null`。

数据不符合约定、包含额外字段、出现无效日期或总量超过 `Number.MAX_SAFE_INTEGER` 时抛出 `Error`。

## 时间倍率

```js
const { dayStats, compute } = require('./index.js');
const outputDay = dayStats([
  ['2026-01-01', 100], ['2026-01-02', 150], ['2026-01-03', 200],
  ['2026-01-04', 3000], ['2026-01-06', 250]
]);
const report = { ...require('./example.json'), outputDay };
console.log(compute(report).multiplier); // 15
```

`dayStats(rows)` 接收同一年度的活跃日数据。调用方按天合并，每个日期传一条记录。有输入但无输出的活跃日记为 0；缺记录的日期不补零。返回 `{ date, output, median, days }`：峰值日期、单日输出峰值、活跃日输出中位数、活跃天数。相同峰值取时间靠前的日期。活跃日少于两天或中位数为零，返回 `null`。

**倍率 = 单日输出峰值 ÷ 活跃日输出中位数**。两者须采用相同来源范围。该倍率衡量输出 Token 规模，不代表人工工时。
