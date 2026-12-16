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
