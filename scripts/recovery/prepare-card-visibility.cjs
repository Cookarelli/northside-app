'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const release = require('../../docs/launch/retail-only-live-backend-request.json');
const files = release.requestBody.files;
if (process.argv[2]) {
  const deployed = JSON.parse(fs.readFileSync(process.argv[2])).files.filter(x=>x.path.startsWith('src/'));
  assert.equal(files.length,deployed.length);
  for (const f of files) assert.equal(deployed.find(x=>x.path==='src/'+f.file)?.uid,
    f.sha || crypto.createHash('sha1').update(f.data).digest('hex'), f.file);
}
for (const f of files) {
  if (f.file.endsWith('/loyalty-build.cjs')) {
    const start=f.data.indexOf("run(['loyalty-release/preflight-runtime.cjs'");
    assert(start>0);
    f.data=f.data.slice(0,start)+`run(['loyalty-release/filter-account-cards.cjs','api/handler.mjs']);
run(['--check','api/handler.mjs']);
run(['loyalty-release/test-retail.cjs','api/handler.mjs']);
const runtimeSha = crypto.createHash('sha1').update(fs.readFileSync('api/handler.mjs')).digest('hex');
run(['loyalty-release/preflight-runtime.cjs', runtimeSha]);
`+f.data.slice(f.data.indexOf('for (const name',start));
  } else if (f.file.endsWith('/test-retail.cjs')) {
    f.data=f.data.replace('async trackingList() { return { cards: [] }; }',
    "async trackingList() { return { cards: options.cards || [] }; }").replace('  let h = harness(), result = await h.run();',`  let h = harness(), result = await h.run();
  if (source.includes('async function readUnfilteredAccount(')) {
    const member=await harness({cards:[{title:'SAMPLE QA ONLY — Prompt2 privacy/photo test',status:'received'},{title:'Cooper Flagg rookie',status:'received'}]}).run();
    check(member.cards.length>0 && member.cards.every(c=>c.title==='Cooper Flagg rookie'), 'Only real cards reach My Cards');
    console.log('Verified mixed card list in account response');
  }`);
    assert(f.data.includes('Verified mixed card list'));
  } else if (f.data) {
    f.sha=crypto.createHash('sha1').update(f.data).digest('hex');
    delete f.data;
  }
}
files.push({file:'apps/customer/loyalty-release/filter-account-cards.cjs',data:fs.readFileSync(__dirname+'/filter-account-cards.cjs','utf8')});
process.stdout.write(JSON.stringify(release));
