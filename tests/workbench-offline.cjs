'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  const base = 'https://example.test/Kapsule/';
  const handlers = {}, network = [], navigator = {onLine:true};
  let available = false;
  const cached = req => 'cached:' + (req.url || req);
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../sw.js'),'utf8'),{
    URL, self: {
      location: new URL(base), navigator,
      addEventListener(type,fn) { handlers[type] = fn; }
    },
    fetch: async req => {
      network.push(req.url);
      if (!available) throw new Error('connection refused');
      return 'live:' + req.url;
    },
    caches: {match:async req => cached(req)}
  });
  const send = (mode,client,file) => {
    const request = {mode,url:base + file,method:'GET',destination:mode === 'navigate'?'document':'script'};
    let output;
    handlers.fetch({
      request,clientId:mode === 'navigate'?'':client,resultingClientId:mode === 'navigate'?client:'',
      respondWith(promise) { output = promise; }
    });
    return output;
  };
  assert.equal(await send('navigate','old',''),'cached:'+base);
  for (const file of ['app.js','styles.css','assets/workbench-images.js'])
    assert.equal(await send('same-origin','old',file),'cached:'+base+file);
  assert.deepEqual(network,[base]);
  available = true;
  assert.equal(await send('navigate','new',''),'live:'+base);
  assert.equal(await send('same-origin','new','app.js'),'live:'+base+'app.js');
  assert.equal(await send('same-origin','old','app.js'),'cached:'+base+'app.js');
  navigator.onLine = false;
  assert.equal(await send('same-origin','new','app.js'),'cached:'+base+'app.js');
  assert.deepEqual(network,[base,base,base+'app.js']);
  console.log('PASS 缓存页面启动不逐个重试联网，新导航仍获取更新，两个窗口独立');
}
main().catch(error => { console.error(error); process.exitCode=1; });
