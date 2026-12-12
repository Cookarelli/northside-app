const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(process.argv[2] || 'api/handler.mjs', 'utf8');
function moduleSource(name) {
  const start = source.indexOf('// ' + name + '\n');
  assert.ok(start >= 0, 'Expected recovered module');
  const end = source.indexOf('\n// ', start + name.length + 4);
  return source.slice(start, end < 0 ? source.length : end);
}
const warningCodes = [];
const context = {URL,process:{env:{NORTHSIDE_PWA_LEVELS:'1'}},SHOP:'9i3hnb-jw.myshopify.com',console:{warn:(message,code)=>warningCodes.push([message,code])}};
vm.createContext(context);
vm.runInContext(moduleSource('apps/customer/lib/public-release.ts'), context);
vm.runInContext(moduleSource('apps/customer/lib/server/pwa-levels.ts').replace('init_providers();',''), context);
let checks = 0;
function check(value, message) { assert.ok(value, message); checks++; }
const env = {
  VERCEL_ENV:'production',VERCEL_PROJECT_ID:'prj_ew70zOV4frVoFmU5nfljsNDoxHbZ',
  NORTHSIDE_PUBLIC_RELEASE:'2026-12-11-v1',NORTHSIDE_PWA_GENERAL_VERSION:'2026-12-11-v1',
  NORTHSIDE_PWA_AUTH_ALIASES_VERSION:'20261211',APP_ORIGIN:'https://northside-customer-pilot.vercel.app',
  SHOPIFY_SHOP:'9i3hnb-jw.myshopify.com',NORTHSIDE_FIXTURES:'0',NORTHSIDE_CASH_READ:'1',
  NORTHSIDE_CASH_ISSUE:'0',NORTHSIDE_CASH_EMAIL:'0',NORTHSIDE_PWA_LEVELS:'1',NORTHSIDE_PWA_ADVANCES:'0',
  NOTIFICATION_DELIVERY_ENABLED:'false',HOBBY_KEY_INTEREST_ENABLED:'false',NORTHSIDE_MOBILE_SHOP_CHECKOUT_MODE:'disabled',
  VERCEL_URL:'northside-customer-pilot-test-northside-collectibles.vercel.app',
  VERCEL_BRANCH_URL:'northside-customer-pilot-branch-northside-collectibles.vercel.app'
};
for (const flag of ['0','1']) check(context.publicReleaseEnabled({...env,NORTHSIDE_PWA_LEVELS:flag}), 'Levels state allowed');
for (const flag of [undefined,'true','2','']) check(!context.publicReleaseEnabled({...env,NORTHSIDE_PWA_LEVELS:flag}), 'Invalid levels state denied');
for (const key of Object.keys(env).filter(k=>!['NORTHSIDE_PWA_LEVELS','VERCEL_URL','VERCEL_BRANCH_URL'].includes(k))) {
  check(!context.publicReleaseEnabled({...env,[key]:'unexpected'}), key + ' guard preserved');
}
for (const key of ['NORTHSIDE_PWA_QA_EMAIL_HASH','NORTHSIDE_PWA_QA_CUSTOMER_HASH','NORTHSIDE_PWA_QA_UNTIL']) check(!context.publicReleaseEnabled({...env,[key]:'present'}), 'QA state denied in public release');
check(context.publicBackendHostAllowed('northside-customer-pilot.vercel.app',env),'Known backend host');
check(context.publicBackendHostAllowed(env.VERCEL_URL,env),'Current unique backend host');
check(!context.publicBackendHostAllowed('untrusted.example',env),'Unknown host denied');
const boundaryCases = [[0,'Rookie'],[99999,'Rookie'],[100000,'Vet'],[100001,'Vet'],[499999,'Vet'],[500000,'All-Pro'],[500001,'All-Pro'],[999999,'All-Pro'],[1000000,'HOF'],[1000001,'HOF'],[2500000,'HOF'],[Number.MAX_SAFE_INTEGER,'HOF']];
for (const [cents,tier] of boundaryCases) check(context.rewardLevel(cents).level===tier,'Exact spend boundary');
for(const bad of [-1,NaN,Infinity,1.5,Number.MAX_SAFE_INTEGER+1,'100000']) { assert.throws(()=>context.rewardLevel(bad)); checks++; }
check(context.rewardLevel(99999).next.name==='Vet','Rookie next tier');
check(context.rewardLevel(100000).next.name==='All-Pro','Vet next tier');
check(context.rewardLevel(500000).next.name==='HOF','All-Pro next tier');
check(context.rewardLevel(1000000).next===null,'HOF has no automatic GOAT threshold');
check(context.rewardLevel(100099).remainderCents===99,'Fractional dollar preserved');
check(context.windowSQL.includes("interval '1 year'") && context.windowSQL.includes('greatest(a.enrolled_at') && context.windowSQL.includes('America/Chicago'),'Annual window preserves enrollment and timezone');
check(source.includes('loyaltyEarning: false')&&source.includes('loyaltyRedemption: false'),'No implicit issuance or redemption change');
check(source.includes('req.headers.origin || !bridgeAuthorized(req.headers["x-northside-bridge"])'),'Bridge authorization preserved');
const actor={tenant_id:'test-tenant',customer_id:'test-customer'};
function database(rows, failCode) {
  let aborted=false;
  const queries=[];
  return {queries,get aborted(){return aborted;},async query(sql,params){
    queries.push({sql,params});
    if(sql==='ROLLBACK TO SAVEPOINT northside_optional_level'){aborted=false;return {rows:[]};}
    if(aborted){const e=Error('transaction aborted');e.code='25P02';throw e;}
    if(sql===context.earnedSQL){
      assert.deepEqual(Array.from(params),[actor.tenant_id,actor.customer_id,context.SHOP]);
      if(failCode){aborted=true;const e=Error('private database details must not be logged');e.code=failCode;throw e;}
      return {rows};
    }
    return {rows:[]};
  }};
}
(async()=>{
  let db=database([{cents:'100000',pending:0,start_at:'2026-01-01T00:00:00Z'}]);
  check((await context.readLevel(db,actor)).level==='Vet','Valid live-shaped result');
  check(db.queries.at(-1).sql==='RELEASE SAVEPOINT northside_optional_level','Successful read releases savepoint');
  for(const rows of [[],[{cents:'0',pending:1,start_at:'2026-01-01'}]]) {
    db=database(rows);check(await context.readLevel(db,actor)===null,'Missing or pending level stays unavailable');
  }
  for(const code of ['42P01','42501','private-error-message']) {
    db=database([],code);check(await context.readLevel(db,actor)===null,'Read failure isolated');
    await db.query('SELECT 1');check(!db.aborted,'Account transaction recovered');
    check(db.queries.some(x=>x.sql==='ROLLBACK TO SAVEPOINT northside_optional_level'),'Rollback executed');
  }
  db=database([{cents:'-1',pending:0,start_at:'2026-01-01'}]);
  check(await context.readLevel(db,actor)===null,'Invalid spend does not fabricate tier');
  context.process.env.NORTHSIDE_PWA_LEVELS='0';db=database([]);
  check(await context.readLevel(db,actor)===null&&db.queries.length===0,'Disabled levels perform no SQL');
  check(warningCodes.every(([message,code])=>message==='northside_loyalty_level_unavailable'&&(/^[0-9A-Z]{5}$/.test(code)||code==='unavailable')),'Diagnostics omit private details');
  console.log('PASS '+checks+' loyalty activation, tier, authorization, annual-window and SQL recovery checks.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
