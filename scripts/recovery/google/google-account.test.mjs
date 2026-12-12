import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleGoogleAccount, linkGoogleAlias } from './google-account.mjs';

const TENANT='11111111-1111-4111-8111-111111111111',SHOP='9i3hnb-jw.myshopify.com';
const gid='gid://shopify/Customer/123', customerId='22222222-2222-4222-8222-222222222222';
const aliasId='33333333-3333-4333-8333-333333333333', internalSubject='44444444-4444-4444-8444-444444444444';
const identity={provider:'google',issuer:'https://accounts.google.com',subject:'123456789012345678901',email:'steve@gmail.com',emailAuthoritative:true};
const digest=s=>createHash('sha256').update(s).digest('hex');
class AccessError extends Error {constructor(status,code){super(code);this.status=status;this.code=code;}}

function fixture(options={}) {
  const model={calls:[],aliases:options.aliases??[],canonical:options.canonical??new Map([[gid,customerId]]),createdCustomers:[],sessions:[],matchCalls:[],tx:[],rate:[]};
  let sequence=0;
  const db={async query(sql,p=[]) {
    model.calls.push({sql,p});
    if(sql.startsWith('select pg_advisory_xact_lock'))return{rows:[]};
    if(sql.startsWith('select id,subject,shopify_id,revoked_at from ns.pwa_auth_aliases')){
      assert.deepEqual(p.slice(0,4),[TENANT,SHOP,'google','https://accounts.google.com']);
      return{rows:model.aliases.filter(a=>a.provider_subject===p[4])};
    }
    if(sql.startsWith('select id,provider_subject from ns.pwa_auth_aliases'))return{rows:model.aliases.filter(a=>a.shopify_id===p[4])};
    if(sql.startsWith('select customer_id from ns.shopify_customers'))return{rows:model.canonical.has(p[2])?[{customer_id:model.canonical.get(p[2])}]:[]};
    if(sql.startsWith('insert into ns.customers')){model.createdCustomers.push(p[1]);return{rows:[]};}
    if(sql.startsWith('insert into ns.shopify_customers')){model.canonical.set(p[3],p[1]);return{rows:[]};}
    if(sql.startsWith('insert into ns.pwa_auth_aliases')){
      assert.equal(p[2],'google');assert.equal(p[3],'https://accounts.google.com');assert.equal(p[7],'google_oidc+shopify_verified_email');
      const row={id:aliasId,subject:p[4],shopify_id:p[5],provider_subject:p[8],revoked_at:null};model.aliases.push(row);return{rows:[{id:aliasId}]};
    }
    if(sql.startsWith('insert into ns.pwa_sessions')){
      assert(sql.includes('a.provider_subject=$10 and a.proof_kind=$11'));
      assert(sql.includes('a.revoked_at is null'));assert(sql.includes("least(now()+interval '8 hours',$7::timestamptz)"));
      assert.deepEqual(p.slice(7),['google','https://accounts.google.com',identity.subject,'google_oidc+shopify_verified_email']);
      const row=model.aliases.find(a=>a.id===p[1]&&a.subject===p[4]&&a.shopify_id===p[5]&&a.provider_subject===p[9]&&!a.revoked_at);
      if(!row||options.sessionDenied)return{rows:[]};
      model.sessions.push(p);return{rows:[{customer_id:model.canonical.get(p[5])}]};
    }
    throw Error('Unexpected query: '+sql);
  }};
  const deps={TENANT,SHOP,AccessError,env:{NORTHSIDE_GOOGLE_SIGN_IN:'1',NORTHSIDE_GOOGLE_CLIENT_ID:'123456789-test.apps.googleusercontent.com',NORTHSIDE_PWA_BRIDGE_SECRET:'s'.repeat(43)},
    liveOnly(){},publicReleaseEnabled:()=>true,transaction:async(kind,fn)=>{model.tx.push(kind);return fn(db);},
    checkPwaRateLimit:async(db,key,action)=>{model.rate.push({key,action});},uniqueShopifyMatch:async email=>{model.matchCalls.push(email);return options.matchGid===undefined?gid:options.matchGid;},
    verifyIdentity:async()=>options.identity??identity,opaqueToken:()=> 'T'.repeat(43),hashToken:digest,digest,now:()=>1800000000000,
    makeUuid:()=>`55555555-5555-4555-8555-${String(++sequence).padStart(12,'0')}`};
  return{model,db,deps};
}

test('configuration is read-only and requires explicit Google activation',async()=>{
  const f=fixture();assert.deepEqual(await handleGoogleAccount({action:'google_config'},null,f.deps),{clientId:f.deps.env.NORTHSIDE_GOOGLE_CLIENT_ID});
  assert.equal(f.model.tx.length,0);
  f.deps.env.NORTHSIDE_GOOGLE_SIGN_IN='0';
  await assert.rejects(handleGoogleAccount({action:'google_config'},null,f.deps),e=>e.status===503&&e.code==='google_unavailable');
});

test('an existing session, disabled release, or extra request fields cannot enter Google auth',async()=>{
  const f=fixture();await assert.rejects(handleGoogleAccount({action:'google_config'},'token',f.deps),/sign_out_first/);
  await assert.rejects(handleGoogleAccount({action:'google',credential:'token',nonce:'x',customerId},null,f.deps),/invalid_request/);
  f.deps.publicReleaseEnabled=()=>false;await assert.rejects(handleGoogleAccount({action:'google_config'},null,f.deps),/feature_disabled/);
  assert.equal(f.model.tx.length,0);
});

test('new Google alias preserves canonical customer, records raw Google sub separately, and mints alias-bound session',async()=>{
  const f=fixture();const value=await handleGoogleAccount({action:'google',credential:'token',nonce:'x'},null,f.deps);
  assert.equal(value.session,'T'.repeat(43));assert.deepEqual(f.model.matchCalls,[identity.email]);
  assert.deepEqual(f.model.createdCustomers,[]);assert.equal(f.model.canonical.get(gid),customerId);
  assert.equal(f.model.aliases[0].provider_subject,identity.subject);assert.notEqual(f.model.aliases[0].subject,identity.subject);
  assert.match(f.model.aliases[0].subject,/^[a-f0-9-]{36}$/);assert.equal(f.model.sessions[0][4],f.model.aliases[0].subject);
  assert.equal(f.model.sessions[0][6],new Date(1800000000000+8*3600000).toISOString());
  assert(f.model.tx.every(x=>x==='auth'));assert.equal(f.model.rate[0].action,'verify');assert.match(f.model.rate[0].key,/^[a-f0-9]{64}$/);
  assert(!f.model.calls.some(x=>/insert into ns\.pwa_(?:email|links)/.test(x.sql)));
});

test('returning Google sub uses its existing binding even after Google email changes',async()=>{
  const changed={...identity,email:'new@example.com',emailAuthoritative:false};
  const f=fixture({identity:changed,aliases:[{id:aliasId,subject:internalSubject,shopify_id:gid,provider_subject:identity.subject,revoked_at:null}]});
  await handleGoogleAccount({action:'google',credential:'token',nonce:'x'},null,f.deps);
  assert.equal(f.model.matchCalls.length,0);assert.equal(f.model.createdCustomers.length,0);assert.equal(f.model.aliases.length,1);
  assert.equal(f.model.sessions[0][4],internalSubject);
});

test('non-authoritative first-time Google email requires email verification and cannot create a binding',async()=>{
  const f=fixture({identity:{...identity,email:'steve@example.com',emailAuthoritative:false}});
  await assert.rejects(handleGoogleAccount({action:'google',credential:'token',nonce:'x'},null,f.deps),/google_email_verification_required/);
  assert.equal(f.model.matchCalls.length,0);assert.equal(f.model.aliases.length,0);assert.equal(f.model.sessions.length,0);
});

test('no unique verified Shopify match prevents all alias/session/customer writes',async()=>{
  const f=fixture({matchGid:null});
  await assert.rejects(handleGoogleAccount({action:'google',credential:'token',nonce:'x'},null,f.deps),/staff_review_required/);
  assert.equal(f.model.aliases.length,0);assert.equal(f.model.sessions.length,0);assert.equal(f.model.createdCustomers.length,0);
});

test('revoked alias or a different Google subject already bound to the Shopify customer cannot be reassigned',async()=>{
  for(const aliases of [[{id:aliasId,subject:internalSubject,shopify_id:gid,provider_subject:identity.subject,revoked_at:'2026-12-01'}],
    [{id:aliasId,subject:internalSubject,shopify_id:gid,provider_subject:'another-google-sub',revoked_at:null}]]) {
    const f=fixture({aliases});await assert.rejects(handleGoogleAccount({action:'google',credential:'token',nonce:'x'},null,f.deps),/staff_review_required/);
    assert.equal(f.model.sessions.length,0);assert.equal(f.model.createdCustomers.length,0);assert.equal(f.model.aliases.length,1);
  }
});

test('canonical customer creation is limited to a verified Shopify ID under the shared lock',async()=>{
  const f=fixture({canonical:new Map()});await handleGoogleAccount({action:'google',credential:'token',nonce:'x'},null,f.deps);
  assert.equal(f.model.createdCustomers.length,1);assert(f.model.canonical.has(gid));
  const lock=f.model.calls.findIndex(x=>x.sql.startsWith('select pg_advisory')&&x.p[0]===TENANT+'/pwa/'+gid);
  const create=f.model.calls.findIndex(x=>x.sql.startsWith('insert into ns.customers'));assert(lock>=0&&create>lock);
});

test('session minting fails closed if alias/customer join is unavailable',async()=>{
  const f=fixture({sessionDenied:true});await assert.rejects(linkGoogleAlias(f.db,identity,gid,f.deps),/identity_unverified/);
  assert.equal(f.model.sessions.length,0);
});

const login={action:'google',credential:'token',nonce:'x'};
function registration(options={}) {
  const f=fixture({canonical:new Map(),...options});
  const id=options.existing ? gid : null;
  const creates=[];
  f.deps.adminQuery=async version=>{
    assert.equal(version,'2026-10');
    return async (doc,variables)=>{
      if(doc.startsWith('query ')){
        assert.equal(variables.email,identity.email);
        return {
          shop:{myshopifyDomain:SHOP},
          currentAppInstallation:{app:{id:'gid://shopify/App/436021788673'},accessScopes:options.readOnly?[]:[{handle:'write_customers'}]},
          customerByIdentifier:id?{id}:null,
          customers:{nodes:id?[{id}]:[],pageInfo:{hasNextPage:false}},
          ...options.lookup
        };
      }
      assert.match(doc,/^mutation NorthsideCreateCustomer/);
      creates.push(variables);
      return {customerCreate:options.create??{customer:{id:gid,verifiedEmail:true,defaultEmailAddress:{emailAddress:identity.email}},userErrors:[]}};
    };
  };
  return {...f,creates};
}
test('eligible new Google user creates one email-only profile and reuses it',async()=>{
  const f=registration();
  for(let i=0;i<2;i++)await handleGoogleAccount(login,null,f.deps);
  assert.deepEqual(f.creates,[{input:{email:identity.email}}]);
  assert.equal(f.model.sessions.length,2);
  assert.equal(f.model.aliases.length,1);
  assert.equal(f.model.createdCustomers.length,1);
});
test('existing verified customer links without a Shopify write',async()=>{
  const f=registration({existing:true,readOnly:true});
  await handleGoogleAccount(login,null,f.deps);
  assert.equal(f.creates.length,0);
  assert.equal(f.model.sessions.length,1);
});
test('missing permission, ambiguous match, provider mismatch and unverified email cannot create',async()=>{
  for(const options of [{readOnly:true},{existing:true,matchGid:null},{lookup:{customerByIdentifier:{id:gid}}},
    {lookup:{customers:{nodes:[{id:gid},{id:gid}],pageInfo:{hasNextPage:false}}}},
    {lookup:{shop:null}},{lookup:{customers:null}},{identity:{...identity,emailAuthoritative:false}}]){
    const f=registration(options);
    await assert.rejects(handleGoogleAccount(login,null,f.deps));
    assert.equal(f.creates.length,0);assert.equal(f.model.sessions.length,0);
  }
});
test('Shopify duplicate error or incorrect create response cannot authorize an account',async()=>{
  for(const create of [{userErrors:[{message:'taken'}]}, {userErrors:[],customer:{id:gid,verifiedEmail:false,defaultEmailAddress:{emailAddress:identity.email}}},
    {userErrors:[],customer:{id:gid,verifiedEmail:true,defaultEmailAddress:{emailAddress:'other@example.invalid'}}}]){
    const f=registration({create});
    await assert.rejects(handleGoogleAccount(login,null,f.deps),/staff_review_required/);
    assert.equal(f.creates.length,1);assert.equal(f.model.sessions.length,0);assert.equal(f.model.aliases.length,0);
  }
});
