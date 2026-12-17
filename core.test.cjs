const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { compute, dayStats } = require('./index.js');
const sample = require('./example.json');

const report = sources => ({ version: 1, year: 2026, asOf: '2026-12-16', sources });
const src = (id, total, brand = id) => ({ id, brand, total });

test('同品牌合并，未知来源保留，倍率与总用量分开计算', () => {
  const original = JSON.stringify(sample);
  const result = compute(sample);
  assert.equal(result.total, 23000);
  assert.deepEqual(result.lines, [
    { brand: 'OpenAI', total: 18000, missing: ['chatgpt'] },
    { brand: 'Kimi', total: 5000, missing: [] },
    { brand: 'Qwen', total: null, missing: ['qwen'] },
  ]);
  assert.equal(result.multiplier, 15);
  assert.equal(JSON.stringify(sample), original);
});

test('未知不是零，数字排序，品牌大小写归一，非英文名称', () => {
  const hidden = src('未计量', null);
  const unknown = compute(report([hidden]));
  assert.equal(unknown.total, null);
  assert.equal(unknown.multiplier, null);
  assert.equal(unknown.outputDay, null);
  const mixed = compute(report([hidden, src('Qwen', 0), src('Kimi', 22), src('kimi-web', 3, 'kimi')]));
  assert.equal(mixed.total, 25);
  assert.deepEqual(mixed.lines.map(line => line.total), [25, 0, null]);
});

test('拒绝重复来源、毒键、非预期字段和非法名称', () => {
  const x = src('app', 10);
  const invalid = [
    report([x, src(' Ａpp ', 2)]), report([src('__proto__', 2)]),
    report([src('x', null, 'constructor')]), report([src('a/b', null)]),
    report([{ ...x, unknownKey: 'unexpected' }]), report([x, src('a\nb', 2)]),
    report([src('x', 1, '字'.repeat(25))]), report([src('x', 1, 'a\u2028b')]),
    { ...report([x]), ...JSON.parse('{"__proto__":{}}') }, { ...report([x]), version: 2 }
  ];
  for (const value of invalid) assert.throws(() => compute(value), Error);
});

test('来源数量、用量类型和求和溢出', () => {
  const sources = Array.from({ length: 64 }, (_, i) => src('site-' + i, 1));
  assert.equal(compute(report(sources)).total, 64);
  assert.throws(() => compute(report([...sources, src('extra', 0)])), /64/);
  assert.throws(() => compute(report([])), /64/);
  for (const n of [-1, 2.5, '123', undefined, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => compute(report([src('x', n)])), /安全整数/);
  }
  assert.throws(() => compute(report([src('a', Number.MAX_SAFE_INTEGER), src('b', 1)])), /总用量/);
});

test('活跃日：乱序、峰值并列、偶数中位数、平年与闰年', () => {
  const rows = [['2024-05-01', 9], ['2024-02-29', 9], ['2024-06-01', 0], ['2024-06-02', 4]];
  const stats = dayStats(rows);
  assert.deepEqual(stats, { date: '2024-02-29', output: 9, median: 6.5, days: 4 });
  assert.equal(compute({ ...sample, year: 2024, asOf: '2024-06-02', outputDay: stats }).multiplier, 9 / 6.5);
  assert.equal(dayStats(rows.slice(1)).median, 4);
  assert.throws(() => dayStats([['2026-02-29', 1]]), /日期/);
  assert.throws(() => dayStats([rows[0], rows[0]]), /同一天/);
  assert.throws(() => dayStats([rows[0], ['2026-01-01', 1]]), /跨年/);
});

test('无基线省略；非法日期、峰值或中位数拒收', () => {
  const zero = [['2026-01-01', 0], ['2026-01-02', 0], ['2026-01-03', 12]];
  for (const rows of [[], zero, zero.slice(-1)]) assert.equal(dayStats(rows), null);
  const withStats = override => compute({ ...sample, outputDay: { ...sample.outputDay, ...override } });
  assert.equal(withStats({ median: 0 }).multiplier, null);
  assert.equal(withStats({ days: 1 }).outputDay, null);
  for (const value of [{ date: '2026-02-01' }, { output: -1 }, { median: 9999 },
    { median: 0.2 }, { days: 10 }]) {
    assert.throws(() => withStats(value), Error);
  }
});

test('普通 script 全局入口与 CommonJS 结果一致', () => {
  const scope = vm.createContext({ json: JSON.stringify(sample) });
  vm.runInContext(readFileSync(join(__dirname, 'index.js'), 'utf8'), scope);
  const result = vm.runInContext('JSON.stringify(TokenYear.compute(JSON.parse(json)))', scope);
  assert.deepEqual(JSON.parse(result), compute(sample));
});

test('年度总量、可拆分用量和单日统计互相约束', () => {
  const summary = (n, output, median, days, unsplit = 0) => compute({
    ...report([{ ...src('a', n), unsplit }]), outputDay:{date:'2026-01-02',output,median,days}
  });
  assert.throws(()=>summary(10,100,10,3),/单日输出/);
  assert.throws(()=>summary(10,11,0,1),/单日输出/);
  assert.throws(()=>summary(null,1,1,2),/单日输出/);
  assert.throws(()=>summary(30,11,2,3,20),/单日输出/);
  assert.throws(()=>summary(8,1,1,9),/活跃天数/);
  assert.throws(()=>summary(10,0,0,2,11),/未拆分/);
  assert.throws(()=>summary(null,0,0,0,1),/未拆分/);
  for(const n of [null,'0',-1,0.5])assert.throws(()=>summary(8,1,1,3,n),/未拆分/);
  assert.throws(()=>summary(10,2,1,0),/没有活跃日/);
  assert.throws(()=>summary(20,10,4,2),/中位数/);
  assert.throws(()=>summary(10,10,5,2),/中位数/);
  assert.equal(summary(11,10,5,2).multiplier,2); // Second day had input only.
  assert.throws(()=>summary(18,10,4,5),/中位数/); // 10+4+4+1+1
  assert.throws(()=>summary(19,10,4.5,4),/中位数/); // 10+5+4+1
  assert.equal(summary(25,10,4.5,4,5).total,25);
  assert.equal(summary(20,10,4,5).multiplier,2.5);
});

test('根据合法逐日用量生成的奇偶日、零输出与并列峰值报告都能通过校验', () => {
  function verify(rows, last=0) {
    const outputDay=dayStats(rows.map((n,i)=>['2026-02-0'+(i+1), n]));
    const total=rows.reduce((n,v)=>n+Math.max(v,1),0);
    assert.deepEqual(compute({...report([src('a',total)]),outputDay}).outputDay,outputDay);
    if(rows.length<7)for(let i=last;i<=5;i++)verify([...rows,i],i);
  }
  verify([]);
});
