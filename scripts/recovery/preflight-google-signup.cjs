'use strict';
// Build gate for the exact patched runtime. Queries no real customer records.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const emit=process.stdout.write.bind(process.stdout);
process.stdout.write=()=>true;process.stderr.write=()=>true;
for(const m of ['log','warn','error','info','debug','trace','dir'])console[m]=()=>{};
let temp;
const finish=(passed,code)=>{if(temp)try{fs.unlinkSync(temp);}catch{}emit(JSON.stringify({retailRuntimePreflight:passed?'passed':'failed',code})+'\n');process.exit(passed?0:1);};
process.on('uncaughtException',()=>finish(false,'uncaught_exception'));
process.on('unhandledRejection',()=>finish(false,'unhandled_rejection'));
setTimeout(()=>finish(false,'timeout'),30000);
(async()=>{
  try{
    if(process.env.VERCEL_ENV!=='production'||process.env.VERCEL_PROJECT_ID!=='prj_ew70zOV4frVoFmU5nfljsNDoxHbZ')return finish(false,'scope_mismatch');
    const source=fs.readFileSync('api/handler.mjs');
    if(!/^[a-f0-9]{40}$/.test(process.argv[2]||'')||crypto.createHash('sha1').update(source).digest('hex')!==process.argv[2])return finish(false,'source_mismatch');
    temp=path.resolve('api/.retail-preflight-'+crypto.randomBytes(8).toString('hex')+'.mjs');
    fs.writeFileSync(temp,Buffer.concat([source,Buffer.from('\nexport { transaction, adminQuery, SHOP };\n')]),{flag:'wx',mode:0o600});
    const {transaction,adminQuery,SHOP}=await import(pathToFileURL(temp));
    const params=['11111111-1111-4111-8111-111111111111','9i3hnb-jw.myshopify.com','gid://shopify/Customer/0','2026-12-12T08:00:00Z'];
    await transaction('commerce',async db=>{await db.query('select order_id,shopify_customer_id,provider_updated_at from ns.shopify_orders where tenant_id=$1 and shop=$2 and shopify_customer_id=$3 and provider_updated_at >= $4 limit 1',params);});
    await transaction('loyalty',async db=>{await db.query('select order_id,shopify_customer_id,provider_updated_at,paid_at,cents from ns.pwa_spend where tenant_id=$1 and shop=$2 and shopify_customer_id=$3 and provider_updated_at >= $4 limit 1',params);});
    const {lookup}=await import('../lib/google-registration.mjs');
    const run=await adminQuery('2026-10');
    const email='northside-schema-check@example.invalid';
    const result=await run(lookup,{email,search:'email:'+JSON.stringify(email)});
    const app=result?.currentAppInstallation;
    if (SHOP!==params[1] || result?.shop?.myshopifyDomain!==SHOP || app?.app?.id!=='gid://shopify/App/436021788673' ||
        result.customerByIdentifier!==null || result.customers?.nodes?.length!==0 || result.customers.pageInfo?.hasNextPage!==false)
      return finish(false,'shopify_registration_lookup_failed');
    finish(true,app.accessScopes.some(x=>x.handle==='write_customers')?'signup_enabled':'signup_awaiting_permission');
  }catch(error){finish(false,['database_not_configured','unsafe_database_transport','unsafe_database_role'].includes(error?.code)||/^[0-9A-Z]{5}$/.test(error?.code||'')?error.code:'unavailable');}
})();
