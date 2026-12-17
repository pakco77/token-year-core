# Token Year Core

Token Year Core 是 [Token Mart](https://tokenmart.pages.dev/) 年度小票背后的 JavaScript 计算库。它按品牌汇总各个 AI 工具的年度 Token 用量，并回答一个问题：输出最高的那天，抵得上平时几天？

## 30 秒上手 · 把这句话发给 Agent

```text
用 https://github.com/pakco77/token-year-core 把我的 AI 用量做成年度分享卡。
```

## 年报示例

> 今年我用了 **23,000 个 Token**。1 月 4 日，AI 一天的输出抵得上平时 **15 天**。

这两个数字来自[样例数据](example.json)：

- **年度用量**：OpenAI 18,000 + Kimi 5,000。Qwen 缺少记录，保留为未知，不记作零。
- **单日峰值**：当天输出 3,000 个 Token，5 个活跃日的输出中位数是 200。3,000 ÷ 200 = 15，比较的是输出量，不是节省的工时。

你选择数据来源、设计界面，把结果做成年度报告、用量看板或 AI 效率卡片。计算库可在浏览器和 Node.js 中运行，无第三方依赖，不读写文件，不发网络请求。

[English](README.md) · [接口文档](API.zh-CN.md) · [跨来源去重示例](EVENTS.md) · [Fork](https://github.com/pakco77/token-year-core/fork) · [MIT](LICENSE)
