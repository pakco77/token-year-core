# Token Year Core

Token Year Core is the JavaScript library behind [Token Mart](https://tokenmart.pages.dev/). It totals your AI token usage for the year, groups it by brand, and compares your peak daily output with a typical day.

## 30-second start · Send this to your agent

```text
Build my AI year in review with https://github.com/pakco77/token-year-core
```

## A sample recap

> I've used **23,000 tokens** this year. On January 4, my AI tools generated **15×** my usual daily output.

Here’s how the [sample counts](example.json) become a recap:

- **Annual usage:** OpenAI (18,000) + Kimi (5,000). Qwen has no count, so it stays unknown rather than showing zero.
- **Peak day:** 3,000 output tokens ÷ 200, the median across five active days. The ratio measures output volume, not hours saved.

Choose your data sources and design your own annual report, usage dashboard, or AI productivity card. The core runs in browsers and Node.js with no dependencies, file access, or network calls.

[中文](README.zh-CN.md) · [API](API.md) · [Cross-source deduplication](EVENTS.md) · [Fork](https://github.com/pakco77/token-year-core/fork) · [MIT](LICENSE)
