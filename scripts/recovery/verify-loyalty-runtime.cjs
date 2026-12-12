'use strict';
// Exact production connection/read probe. It publishes no output or HTTP code.
const fs = require('node:fs');
const crypto = require('node:crypto');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const output = process.stdout.write.bind(process.stdout);
const emit = (event, value) => output('NS_LOYALTY_RUNTIME ' + JSON.stringify({event,...value}) + '\n');
process.stdout.write = () => true;
process.stderr.write = () => true;
for (const method of ['log','warn','error','info','debug','trace','dir']) console[method] = () => {};
let temp;
const cleanup = () => {if(temp)try{fs.unlinkSync(temp);}catch{}};
const fail = code => {const error=Error();error.code=code;throw error;};
const safe = error => ['database_not_configured','unsafe_database_transport','unsafe_database_role','scope_mismatch','source_mismatch'].includes(error?.code) || /^[0-9A-Z]{5}$/.test(error?.code||'') ? error.code : 'unavailable';
const stop = code => {cleanup();emit('failed',{code});emit('forced_build_failure',{publishable:false});process.exit(1);};
process.on('uncaughtException',()=>stop('uncaught_exception'));
process.on('unhandledRejection',()=>stop('unhandled_rejection'));
const watchdog=setTimeout(()=>stop('timeout'),45000);
(async()=>{
  try {
    if(process.env.VERCEL_ENV!=='production'||process.env.VERCEL_PROJECT_ID!=='prj_ew70zOV4frVoFmU5nfljsNDoxHbZ')fail('scope_mismatch');
    const source=fs.readFileSync('api/handler.mjs');
    if(crypto.createHash('sha1').update(source).digest('hex')!=='1e5cc8536b70c161f9b75cd670e9c90371a7182c')fail('source_mismatch');
    temp=path.resolve('api/.loyalty-runtime-'+crypto.randomBytes(8).toString('hex')+'.mjs');
    fs.writeFileSync(temp,Buffer.concat([source,Buffer.from('\nexport { transaction, databaseConfig };\n')]),{flag:'wx',mode:0o600});
    const runtime=await import(pathToFileURL(temp));
    const value=process.env.LOYALTY_DATABASE_URL;
    let configAccepted=false;
    try {runtime.databaseConfig(value);configAccepted=true;}catch{}
    emit('configuration',{present:Boolean(value),rawIsTrimmed:typeof value==='string'&&value===value.trim(),runtimeConfigAccepted:configAccepted});
    await runtime.transaction('loyalty',async db=>{
      const metadata=(await db.query("select current_user as role,has_schema_privilege(current_user,'ns','USAGE') as schema_usage")).rows[0];
      if(metadata.role!=='northside_loyalty')fail('unsafe_database_role');
      emit('role',{expectedRole:true,schemaUsage:metadata.schema_usage===true});
      await db.query("select order_id,shopify_customer_id,provider_updated_at,paid_at,cents from ns.pwa_spend where tenant_id=$1 and shop=$2 and shopify_customer_id=$3 and provider_updated_at >= $4 order by provider_updated_at,order_id limit 1",['11111111-1111-4111-8111-111111111111','9i3hnb-jw.myshopify.com','gid://shopify/Customer/0','2026-12-12T08:00:00Z']);
      emit('spend_read',{succeeded:true,noDataWrites:true});
    });
  }catch(error){emit('failed',{code:safe(error)});}
  finally{clearTimeout(watchdog);cleanup();emit('forced_build_failure',{publishable:false});process.exit(1);}
})();
