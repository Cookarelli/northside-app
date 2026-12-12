'use strict';

// Read-only deployment preparation. This diagnostic always fails its build,
// creates no HTTP handler/output, and cannot replace the live deployment.
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const schemaOnly = process.argv[2] === 'schema';
const productionCommerce = process.argv[2] === 'commerce-production';
const mode = schemaOnly ? 'loyalty' : (productionCommerce ? 'commerce' : (process.argv[2] || 'loyalty'));
if (!['loyalty','commerce'].includes(mode)) process.exit(1);
process.exitCode = 1;
const emit = (event, value) => process.stdout.write('NS_RETAIL_INSPECT ' + JSON.stringify({ event, ...value }) + '\n');
const fail = code => { const e = new Error('Inspection stopped'); e.safeCode = code; throw e; };
const watchdog = setTimeout(() => process.exit(1), 45000);
watchdog.unref();
process.on('uncaughtException', () => { emit('failed', {code:'uncaught_exception'}); process.exit(1); });
process.on('unhandledRejection', () => { emit('failed', {code:'unhandled_rejection'}); process.exit(1); });

function guarded(value) {
  if (/postgres(?:ql)?:\/\/|-----BEGIN(?: [A-Z]+)* PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{16,}|shpat_[a-z0-9]{20,}|\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|\b(?:sk_live_|sk_test_|ghp_|github_pat_)[A-Za-z0-9_-]{16,}/i.test(value)) fail('output_requires_private_review');
  for (const [key, secret] of Object.entries(process.env)) {
    if (/(?:SECRET|TOKEN|PASSWORD|DATABASE_URL|KEY|CREDENTIAL)/.test(key) && secret && secret.length >= 12 && value.includes(secret)) fail('output_requires_private_review');
  }
  return value;
}

function chunks(event, text) {
  guarded(text);
  const compressed = zlib.gzipSync(Buffer.from(text)).toString('base64');
  const total = Math.ceil(compressed.length / 1000);
  emit(event + '_start', {total, sha256:crypto.createHash('sha256').update(text).digest('hex'), bytes:Buffer.byteLength(text)});
  for (let index=0; index<total; index++) emit(event + '_chunk', {index,total,data:compressed.slice(index*1000,(index+1)*1000)});
}

async function inspectDatabase() {
  const raw = process.env[mode==='commerce'?'COMMERCE_DATABASE_URL':'LOYALTY_DATABASE_URL'];
  if (!raw) return emit('database_unavailable', {code:'database_not_configured',mode});
  let u;
  try { u = new URL(raw); } catch { fail('invalid_database_configuration'); }
  const project = 'nrsuosydvjqovrevmych';
  const role = 'northside_'+mode;
  const user = decodeURIComponent(u.username);
  const direct = u.hostname === `db.${project}.supabase.co` && user === role;
  const pooled = u.hostname.endsWith('.pooler.supabase.com') && user === `${role}.${project}`;
  if (!['postgres:','postgresql:'].includes(u.protocol) || (!direct && !pooled) || u.hash) fail('database_project_or_role_mismatch');
  if ([...u.searchParams.keys()].some(k=>k!=='sslmode') || ![null,'require','verify-full'].includes(u.searchParams.get('sslmode'))) fail('unsafe_database_transport');
  const {Client}=require('pg');
  const c = new Client({host:u.hostname,port:Number(u.port||5432),user,password:decodeURIComponent(u.password)||(()=>''),database:decodeURIComponent(u.pathname.slice(1)),ssl:{rejectUnauthorized:true,...(process.env.NORTHSIDE_DATABASE_CA_CERT?{ca:process.env.NORTHSIDE_DATABASE_CA_CERT}:{})},connectionTimeoutMillis:5000,query_timeout:10000,application_name:'northside-retail-schema-read-only'});
  try {
    await c.connect();
    await c.query('BEGIN READ ONLY');
    await c.query("SET LOCAL statement_timeout='8s'");
    await c.query("SET LOCAL lock_timeout='3s'");
    await c.query("SET LOCAL search_path=pg_catalog");
    const actual = (await c.query("select current_user as name,rolsuper,rolbypassrls,current_setting('transaction_read_only') as read_only from pg_catalog.pg_roles where rolname=current_user")).rows[0];
    if (actual?.name!==role || actual.rolsuper || actual.rolbypassrls || actual.read_only!=='on') fail('unsafe_runtime_role');
    const tables = await c.query(`select n.nspname as schema,c.relname as table_name,c.relrowsecurity as rls,a.attname as column_name,pg_catalog.format_type(a.atttypid,a.atttypmod) as data_type,a.attnotnull as not_null,pg_catalog.pg_get_expr(d.adbin,d.adrelid) as column_default from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace join pg_catalog.pg_attribute a on a.attrelid=c.oid left join pg_catalog.pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum where n.nspname='ns' and c.relname in ('pwa_spend','pwa_members','shopify_orders','shopify_customers','order_lines','shopify_order_lines','loyalty_ledger','loyalty_accounts') and a.attnum>0 and not a.attisdropped order by c.relname,a.attnum`);
    const constraints = await c.query(`select c.relname as table_name,con.conname,pg_catalog.pg_get_constraintdef(con.oid) as definition from pg_catalog.pg_constraint con join pg_catalog.pg_class c on c.oid=con.conrelid join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='ns' and c.relname in ('pwa_spend','pwa_members','shopify_orders','shopify_customers') order by c.relname,con.conname`);
    const functions = await c.query(`select p.proname,pg_catalog.pg_get_functiondef(p.oid) as definition from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='ns' and (p.proname like '%pwa%spend%' or p.proname like '%loyalty%' or p.proname like '%paid%order%') and p.prokind='f' order by p.proname limit 30`);
    const grants = await c.query(`select r.rolname as role,c.relname as table_name,has_table_privilege(r.rolname,c.oid,'SELECT') as can_select,has_table_privilege(r.rolname,c.oid,'INSERT') as can_insert,has_table_privilege(r.rolname,c.oid,'UPDATE') as can_update,has_table_privilege(r.rolname,c.oid,'DELETE') as can_delete from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace cross join pg_catalog.pg_roles r where n.nspname='ns' and c.relname in ('pwa_spend','pwa_members','shopify_orders','shopify_customers') and r.rolname in ('northside_loyalty','northside_commerce','northside_runtime','northside_auth') order by r.rolname,c.relname`);
    const policies = await c.query(`select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_catalog.pg_policies where schemaname='ns' and tablename in ('pwa_spend','pwa_members','shopify_orders','shopify_customers') order by tablename,policyname`);
    await c.query('ROLLBACK');
    chunks('schema', JSON.stringify({role,readOnly:true,tables:tables.rows,constraints:constraints.rows,functions:functions.rows,grants:grants.rows,policies:policies.rows}));
  } finally { try { await c.query('ROLLBACK'); } catch {} try { await c.end(); } catch {} }
}

(async()=>{
  try {
    if(process.env.VERCEL_PROJECT_ID!=='prj_ew70zOV4frVoFmU5nfljsNDoxHbZ'||process.env.VERCEL_ENV!==(mode==='commerce'&&!productionCommerce?'preview':'production')) fail('incorrect_deployment_scope');
    const source=fs.readFileSync('api/handler.mjs','utf8');
    if(crypto.createHash('sha1').update(source).digest('hex')!=='1e5cc8536b70c161f9b75cd670e9c90371a7182c') fail('source_integrity_mismatch');
    if(mode==='loyalty' && !schemaOnly) chunks('source',source);
    await inspectDatabase();
  } catch(e) {emit('failed',{code:e.safeCode || (/^[0-9A-Z]{5}$/.test(e.code||'')?e.code:'unavailable')});}
  finally {clearTimeout(watchdog);emit('forced_build_failure',{publishable:false});process.exit(1);}
})();
