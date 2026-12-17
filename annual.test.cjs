const test = require('node:test');
const assert = require('node:assert/strict');
const { aggregate, compute, normalize } = require('./index.js');
const options = {
  year: 2026, asOf: '2026-02-28',
  sources: [
    { id: 'primary', brand: 'A' },
    { id: 'other', brand: 'A', extra: ['cacheRead', 'cacheWrite','reasoning'] },
    { id: 'missing', brand: 'B' }
  ]
};
const r = {day:'2026-01-01',source:'primary',id:'p1',input:80,output:20,cacheRead:30,reasoning:5};

test('同一品牌内按来源去重；缓存与推理依来源口径计入',()=>{
  const x = aggregate(options, [
    r,r,{ ...r,source:'other',day:'2026-02-28',cacheWrite:5 },
    { ...r,day:'2025-12-31' }, { ...r,day:'2026-03-01' }
  ]);
  assert.equal(x.input,195);assert.equal(x.output,45);assert.equal(x.total,240);
  assert.deepEqual(x.lines,[{brand:'A',total:240,missing:[]},{brand:'B',total:null,missing:['missing']}]);
  assert.equal(x.duplicates,1);
  assert.equal(x.activeDays,2);
  assert.equal(x.outputDay.median,22.5);
  assert.equal(x.multiplier,25/22.5);
  assert.deepEqual(x.days.map(d=>d.total),[100,140]);
  const summary = compute({version:1,year:x.year,asOf:x.asOf,sources:x.sources,outputDay:x.outputDay});
  assert.deepEqual(x.lines,summary.lines);
});
test('跨年、缺失、零用量不伪造活跃日',()=>{
  const absent = aggregate(options,[{...r,day:'2025-12-31'}]);
  assert.deepEqual([absent.input,absent.total,absent.activeDays,absent.multiplier],[null,null,0,null]);
  const seen = aggregate(options,[{day:r.day,id:r.id,source:r.source,input:0,output:0}]);
  assert.equal(seen.total,0);assert.equal(seen.activeDays,0);
  assert.deepEqual(seen.lines[0].missing,['other']);
});
test('单日峰值对比全年活跃日中位数，不绑定展示档位',()=>{
  function *records(){
    for(const [i,output] of [7,93,4,11,3].entries())
      yield {day:'2026-01-0'+(i+1),id:String(i),source:r.source,input:1,output};
  }
  const result=aggregate(options,records());
  assert.equal(result.multiplier,93/7);
  assert.equal(result.outputDay.date,'2026-01-02');
});
test('不静默吞掉冲突、无效口径、越界日期或整数溢出',()=>{
  assert.throws(()=>aggregate(options,[r,{...r,output:40}]),/冲突/);
  assert.throws(()=>aggregate(options,[{...r,source:'other2'}]),/未声明/);
  assert.throws(()=>aggregate(options,[{...r,day:'2026-02-29'}]),/日期/);
  assert.throws(()=>normalize({...r,cacheRead:81}),/缓存量/);
  assert.throws(()=>normalize({...r,reasoning:21}),/推理量/);
  assert.throws(()=>normalize(r,['invalid']),/extra/);
  assert.throws(()=>normalize({...r,input:Number.MAX_SAFE_INTEGER}),/整数/);
});

test('同一请求经两种缓存口径归一后只计一次，副本和本地重放各有归属', () => {
  const opts = { ...options, sources: [
    {id:'primary',brand:'A'}, {id:'mirror',brand:'B',extra:['cacheRead','reasoning']},
    {id:'empty',brand:'C'}
  ]};
  const primary = {...r, total:100, dedupeKey:'provider:request-7'};
  const mirror = {...primary, source:'mirror', id:'remote-1', input:50, output:15};
  const later = {...r, id:'p2', day:'2026-01-02', output:40};
  const records = [primary, mirror, mirror, primary, later];
  const before = JSON.stringify(records);
  const x = aggregate(opts, records);
  assert.deepEqual([x.input,x.output,x.total,x.duplicates,x.crossSourceDuplicates],[160,60,220,3,1]);
  assert.deepEqual(x.duplicateOnly,['mirror']);
  assert.deepEqual(x.sources.map(s=>s.total),[220,null,null]);
  assert.deepEqual(x.days.map(d=>d.output),[20,40]);
  assert.equal(x.multiplier,40/30);
  assert.ok(!JSON.stringify(x).includes(primary.dedupeKey));
  assert.equal(JSON.stringify(records),before);
  const reversed = aggregate(opts,[mirror,primary,later]);
  assert.deepEqual(reversed.sources.map(s=>s.total),[120,100,null]);
  assert.deepEqual(reversed.days,x.days);
  assert.deepEqual(reversed.duplicateOnly,[]);
});

test('无共享标识时不同来源的同 ID、同日、同用量是两笔，键保留大小写和作用域', () => {
  const opts = {...options,sources:[{id:'primary',brand:'A'},{id:'other',brand:'A'}]};
  const other = {...r,source:'other'};
  assert.equal(aggregate(opts,[r,other]).total,200);
  const rows = ['provider:7','Provider:7','provider:8','__proto__','constructor']
    .map((dedupeKey,i)=>({...r,id:String(i),dedupeKey}));
  const x = aggregate(opts,[...rows,{...rows[0],id:'copy'},{...other,id:'other',dedupeKey:'provider:7'}]);
  assert.deepEqual([x.total,x.duplicates,x.crossSourceDuplicates],[500,2,1]);
  assert.deepEqual(x.lines,[{brand:'A',total:500,missing:['other']}]);
  const zero = {...r,input:0,output:0,reasoning:0,cacheRead:0,dedupeKey:'provider:0'};
  const z = aggregate(opts,[zero,{...zero,source:'other'}]);
  assert.deepEqual([z.total,z.activeDays,z.duplicateOnly],[0,0,['other']]);
});

test('跨来源冲突和副本本地 ID 冲突被拒绝，窗口外的副本不占键',()=>{
  const primary = {...r,dedupeKey:'sample:1'};
  const alias = {...primary,source:'other',input:50,output:15};
  assert.equal(aggregate(options,[{...primary,day:'2025-12-31'},alias]).total,100);
  for (const change of [{day:'2026-02-01'},{input:49,output:16},{output:22}])
    assert.throws(()=>aggregate(options,[primary,{...alias,...change}]),/冲突/);
  for (const change of [{dedupeKey:'sample:2'},{dedupeKey:undefined},{input:49}])
    assert.throws(()=>aggregate(options,[primary,alias,{...alias,...change}]),/冲突/);
  for (const dedupeKey of ['',null,1,'  ',' abc','a\nb','a'.repeat(257)])
    assert.throws(()=>aggregate(options,[{...r,dedupeKey}]),/dedupeKey/);
});

test('声明总量须等于包含各分项一次的输入输出之和',()=>{
  assert.equal(normalize({...r,total:135},['cacheRead','reasoning']).total,135);
  for(const total of [null,'100',99,-1,Infinity])
    assert.throws(()=>normalize({...r,total}));
  assert.throws(()=>aggregate(options,[r,{...r,total:99}]),/总量/);
});
