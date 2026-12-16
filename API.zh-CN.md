# Token Year Core 接口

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

`sources` 包含 1–64 个来源，每项三个字段：

| 字段 | 含义 |
| --- | --- |
| `id` | 唯一来源 ID，1–48 字。以文字或数字开头，后续字符支持空格和 `._+·-`。 |
| `brand` | 品牌名，1–24 字。同品牌的来源合并为一行。 |
| `total` | 去重后的输入量与输出量之和。未知填 `null`，实测为零填 `0`。 |

ID 与品牌按 Unicode NFKC 规范化、去首尾空格、忽略大小写后比较。跨来源重复记录由调用方剔除。计数须为非负安全整数。日期无效、ID 重复、报告字段多余或整数溢出时抛出错误。

返回 `{ year, asOf, total, lines, outputDay, multiplier }`。`total` 是已知值之和，全部未知时为 `null`。`lines` 每项为 `{ brand, total, missing }`，其中 `missing` 列出缺失计数的来源 ID。品牌保留首次出现的拼写，按用量降序排列，未知项排在末尾。

## 逐笔汇总 · `aggregate(options, events)`

传入 `{ year, asOf, sources }`，每个来源格式为 `{ id, brand, extra? }`。以数组或同步迭代器提供每次调用的增量。[逐笔示例与去重规则](EVENTS.md)

结果包含年度汇总、输入量 `input`、输出量 `output`、来源总量 `sources`、活跃天数 `activeDays`、重复记录数 `duplicates` 和按日期升序的 `days`，每天一条 `{ day, input, output, total }`。

## 单次调用 · `normalize(record, extra)`

返回 `{ input, output, total }`。输入包含缓存读写，输出包含推理。将计数器以外的分项填入该来源的 `extra` 数组：`cacheRead`、`cacheWrite`、`reasoning`。三个可选计数字段缺省值为零。

## 输出峰值 · `dayStats(rows)`

同一年度的每个活跃日传一条 `[日期, 输出量]`。有输入无输出的活跃日记为零，缺记录的日期跳过。返回 `{ date, output, median, days }`，对应峰值日期、单日峰值、中位数、活跃天数，供 `compute` 的 `outputDay` 字段使用。并列峰值按日期升序取第一天。

`multiplier` = 单日输出峰值 ÷ 活跃日输出中位数。两者采用相同来源，衡量输出量而非节约工时。活跃日少于两天或中位数为零，`outputDay` 和 `multiplier` 为 `null`。
