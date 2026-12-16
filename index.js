// Token Year Core v1 — JSON in, plain objects out. No I/O or global app state.
(() => {
  'use strict';

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  function fields(obj, allowed, label) {
    check(obj && typeof obj === 'object' && !Array.isArray(obj) &&
      [Object.prototype, null].includes(Object.getPrototypeOf(obj)) &&
      Object.keys(obj).every(k => allowed.includes(k)), label + '格式不符或包含额外字段');
  }

  function text(value, limit, label) {
    check(typeof value === 'string' && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value),
      label + '须为单行文本');
    const clean = value.normalize('NFKC').trim();
    check(clean && [...clean].length <= limit && !/[<>/\\]/u.test(clean) &&
      !['__proto__', 'prototype', 'constructor'].includes(clean.toLowerCase()),
      label + '须为 1–' + limit + ' 字的名称');
    return clean;
  }

  function count(value, label = 'Token 数量') {
    check(Number.isSafeInteger(value) && value >= 0, label + '须为非负安全整数');
    return value;
  }

  function dateKey(value) {
    const ok = typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value);
    const time = ok ? Date.parse(value) : NaN;
    check(Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value,
      '日期须为有效的 YYYY-MM-DD');
    return value;
  }

  // Each row represents one active date, including days with zero output.
  function dayStats(rows) {
    check(Array.isArray(rows) && rows.length <= 366, '请提供单年活跃日数组');
    const seen = new Set(), counts = [];
    let date, output = -1;
    for (const row of rows) {
      check(Array.isArray(row) && row.length === 2, '每日数据须为 [日期, 输出量]');
      const day = dateKey(row[0]);
      const tokens = count(row[1], '输出量');
      check(!date || day.slice(0, 4) === date.slice(0, 4), '每日数据不能跨年');
      check(!seen.has(day), '同一天的记录须先合并');
      seen.add(day);
      counts.push(tokens);
      if (tokens > output || (tokens === output && day < date)) {
        date = day;
        output = tokens;
      }
    }
    const days = counts.length;
    if (days < 2) return null;
    counts.sort((a, b) => a - b);
    const mid = Math.floor(days / 2);
    const median = days % 2 ? counts[mid] : (counts[mid - 1] + counts[mid]) / 2;
    return median > 0 ? { date, output, median, days } : null;
  }

  function readStats(stats, year, asOf) {
    if (stats == null) return null;
    fields(stats, ['date', 'output', 'median', 'days'], '单日统计');
    const { date, output, median, days } = stats;
    check(dateKey(date) <= asOf && date.startsWith(year + '-'), '峰值日须在统计期内');
    count(output, '单日峰值');
    count(days, '活跃天数');
    const availableDays = 1 + (Date.parse(asOf) - Date.parse(year + '-01-01')) / 86400000;
    check(days <= availableDays, '活跃天数超过统计期');
    check(Number.isFinite(median) && median >= 0 && median <= output &&
      Number.isInteger(median * (days % 2 ? 1 : 2)), '输出中位数不符合活跃日数据');
    return days >= 2 && median > 0 ? { date, output, median, days } : null;
  }

  function compute(report) {
    fields(report, ['version', 'year', 'asOf', 'sources', 'outputDay'], '报告');
    check(report.version === 1, '报告版本须为 1');
    const { year, asOf, sources } = report;
    check(Number.isInteger(year) && year >= 1000 && year <= 9999, '年份须为四位整数');
    check(dateKey(asOf).startsWith(year + '-'), '截止日须在报告年份内');
    check(Array.isArray(sources) && sources.length >= 1 && sources.length <= 64,
      '报告须包含 1–64 个来源');

    const ids = new Set(), brands = new Map();
    let total = null; // null = no known counts. A measured zero is distinct.
    for (const source of sources) {
      fields(source, ['id', 'brand', 'total'], '来源');
      const id = text(source.id, 48, '来源 ID');
      check(/^[\p{L}\p{N}][\p{L}\p{N} ._+·-]*$/u.test(id), '来源 ID 格式不符');
      check(!ids.has(id.toLowerCase()), '来源 ID 重复，请核对去重口径');
      ids.add(id.toLowerCase());
      const brand = text(source.brand, 24, '品牌');
      const key = brand.toLowerCase();
      if (!brands.has(key)) brands.set(key, { brand, total: null, missing: [] });
      const line = brands.get(key);
      if (source.total === null) {
        line.missing.push(id);
      } else {
        const n = count(source.total, '来源用量');
        total = count((total ?? 0) + n, '总用量');
        line.total = (line.total ?? 0) + n;
      }
    }
    const lines = [...brands.values()].sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
    const outputDay = readStats(report.outputDay, year, asOf);
    const multiplier = outputDay ? outputDay.output / outputDay.median : null;
    return { year, asOf, total, lines, outputDay, multiplier };
  }

  const components = ['cacheRead', 'cacheWrite', 'reasoning'];

  // By default input already contains cache usage, output already contains reasoning.
  // Only the components in extra are billed outside of those two counters.
  function normalize(record, extra = []) {
    check(Array.isArray(extra) && extra.every(k => components.includes(k)) &&
      new Set(extra).size === extra.length, 'extra 包含未知或重复的计数项');
    check(record && typeof record === 'object', '用量记录格式错误');
    const { input, output, cacheRead = 0, cacheWrite = 0, reasoning = 0 } = record;
    const read = count(cacheRead), write = count(cacheWrite), think = count(reasoning);
    const i = count(count(input) + (extra.includes('cacheRead') ? read : 0)
      + (extra.includes('cacheWrite') ? write : 0));
    const o = count(count(output) + (extra.includes('reasoning') ? think : 0));
    check(read + write <= i, '缓存量超过含缓存的输入量，请检查 extra');
    check(think <= o, '推理量超过含推理的输出量，请检查 extra');
    return { input: i, output: o, total: count(i + o) };
  }

  function aggregate(options, events) {
    const { year, asOf, sources } = options || {};
    check(Array.isArray(sources) && sources.length >= 1 && sources.length <= 64, '请提供 1–64 个数据来源');
    const report = {
      version: 1, year, asOf,
      sources: sources.map(s => {
        fields(s, ['id', 'brand', 'extra'], '来源');
        return { id: text(s.id, 48, '来源 ID'), brand: text(s.brand, 24, '品牌'), total: null };
      })
    };
    compute(report); // Same date, id, brand and duplicate-source checks as summary input.
    const buckets = new Map();
    sources.forEach(({ extra = [] }, i) => {
      normalize({ input: 0, output: 0 }, extra);
      buckets.set(report.sources[i].id.toLowerCase(), { extra, source: report.sources[i], seen: new Map() });
    });
    check(events && typeof events[Symbol.iterator] === 'function', '请提供可迭代的用量记录');
    const start = year + '-01-01', calendar = new Map();
    let input = 0, output = 0, duplicates = 0;
    for (const row of events) {
      const { day, source, id } = row || {};
      dateKey(day);
      if (day < start || day > asOf) continue;
      const b = buckets.get(text(source, 48, '来源 ID').toLowerCase());
      check(b, '存在未声明的来源');
      check(typeof id === 'string' && id.length <= 256 && id.trim().length, '事件缺少有效 ID');
      const n = normalize(row, b.extra);
      const old = b.seen.get(id);
      if (old) {
        check(old.day === day && old.input === n.input && old.output === n.output,
          '同一来源的事件 ID 冲突：日期或用量不同');
        duplicates++;
        continue;
      }
      b.seen.set(id, { day, input: n.input, output: n.output });
      b.source.total = count((b.source.total ?? 0) + n.total);
      if (n.total === 0) continue;
      const d = calendar.get(day) || { day, input: 0, output: 0, total: 0 };
      input = count(input + n.input);
      output = count(output + n.output);
      d.input += n.input;
      d.output += n.output;
      d.total = count(d.total + n.total);
      calendar.set(day, d);
    }
    const days = [...calendar.values()].sort((a, b) => a.day < b.day ? -1 : 1);
    report.outputDay = dayStats(days.map(d => [d.day, d.output]));
    const result = compute(report);
    return {
      ...result,
      input: result.total === null ? null : input,
      output: result.total === null ? null : output,
      sources: report.sources, days, activeDays: days.length, duplicates
    };
  }

  const api = Object.freeze({ compute, dayStats, aggregate, normalize });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.TokenYear = api;
})();
