# Token Year Core v1.1 接口

[English](API.md) · [首页](README.zh-CN.md) · [源码](index.js)

应用负责提供用量和展示结果。输入中请排除对话原文、密钥和个人信息。计算内核无第三方依赖、文件读写或网络请求。

## 运行样例

在仓库根目录用 Node.js 运行：

```js
const { compute } = require('./index.js');
const report = require('./example.json');
const { total, lines, multiplier } = compute(report);
console.log(total, multiplier); // 23000 15
```

浏览器加载 `<script src="./index.js"></script>`，把相同的对象传给 `TokenYear.compute(report)`。

[合成样例](example.json)中，OpenAI 为 18,000，Kimi 为 5,000，Qwen 未知。测试命令：`node --test *.test.cjs`。

## 年度汇总 · `compute(report)`

传入 `{ version: 1, year, asOf, sources, outputDay? }`。统计期从四位年份 `year` 的元旦到当年 `asOf`，含首尾两日。日期使用同一时区和 `YYYY-MM-DD` 格式。

`sources` 包含 1–64 个来源：

| 字段 | 含义 |
| --- | --- |
| `id` | 唯一来源 ID，1–48 字。以文字或数字开头，后续字符支持空格和 `._+·-`。 |
| `brand` | 品牌名，1–24 字。同品牌的来源合并为一行。 |
| `total` | 去重后的输入量与输出量之和。未知填 `null`，实测为零填 `0`。 |
| `unsplit`（可选） | `total` 中缺少每日输出拆分的 Token 数，默认 0，不得超过 `total`。`total` 为 `null` 时，填 0 或省略。 |

计数须为非负安全整数。ID 与品牌按 Unicode NFKC 规范化、去首尾空格、忽略大小写后比较。日期无效、来源 ID 重复、报告字段多余或整数溢出时抛出错误。

两个来源的合计相同，不能据此判断重复。请在汇总前剔除副本，或把逐笔记录交给 [`aggregate`](EVENTS.md)。

`unsplit` 计入年度总量，不参与单日统计。例如年度总量 100，缺少拆分的用量 40，单日输出上限为 60。传入峰值 61 会触发错误。内核拒绝总量未知却提供有效峰值的报告，以及峰值、中位数和活跃天数互相矛盾的报告。

返回 `{ year, asOf, total, lines, outputDay, multiplier }`。`total` 是已知值之和，全部未知时为 `null`。`lines` 每项为 `{ brand, total, missing }`，其中 `missing` 列出缺失计数的来源 ID。品牌保留首次出现的拼写，按用量降序排列，未知项排在末尾。

## 逐笔汇总 · `aggregate(options, events)`

传入 `{ year, asOf, sources }`，每个来源格式为 `{ id, brand, extra? }`。以数组或同步可迭代对象提供每次调用的增量。每笔记录包含 `source`、`id`、`day`、`input` 和 `output`，可附带下节的可选计数与 `dedupeKey`。

默认按 `source` + `id` 去重。为同一请求的各份副本填写相同的 `dedupeKey`，用量归入首条记录所属的来源。日期、换算后的输入量或输出量冲突，或同一来源的同一 ID 使用不同的键，都会触发错误。[逐笔示例与键规则](EVENTS.md)

结果包含年度汇总、输入量 `input`、输出量 `output`、来源总量 `sources`、活跃天数 `activeDays`、按日期升序的 `days`（每天一条 `{ day, input, output, total }`），以及以下字段：

| 字段 | 含义 |
| --- | --- |
| `duplicates` | 统计期内剔除的副本总数。 |
| `crossSourceDuplicates` | `duplicates` 的子集：本来源首次出现的 `source` + `id` 中，请求归入其他来源的记录数。 |
| `duplicateOnly` | 有副本但无独立事件的来源 ID 数组。这些来源的总量为 `null`，ID 列在 `missing` 中。 |

## 单次调用 · `normalize(record, extra)`

返回 `{ input, output, total }`。输入包含缓存读写，输出包含推理。将计数器以外的分项填入该来源的 `extra` 数组：`cacheRead`、`cacheWrite`、`reasoning`。三个可选计数字段缺省值为零。

按 `extra` 换算后，缓存读写之和不得超过输入量，推理量不得超过输出量。传给 `normalize` 的记录或 `aggregate` 的事件若含 `total`，数值须等于换算后的输入量与输出量之和。数值不符会触发错误。

## 输出峰值 · `dayStats(rows)`

同一年度的每个活跃日传一条 `[日期, 输出量]`。有输入无输出的活跃日记为零，缺记录的日期跳过。返回 `{ date, output, median, days }`，对应峰值日期、单日峰值、中位数、活跃天数，供 `compute` 的 `outputDay` 字段使用。并列峰值按日期升序取第一天。

`multiplier` = 单日输出峰值 ÷ 活跃日输出中位数。两者采用相同来源，衡量输出量而非节约工时。活跃日少于两天或中位数为零，`outputDay` 和 `multiplier` 为 `null`。
