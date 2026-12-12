// Patch the verified email path in the pinned Northside release, then exercise
// the actual handler with synthetic dependencies before the live preflight.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const sha=s=>require('node:crypto').createHash('sha1').update(s).digest('hex');
const path=process.argv[2]||'api/handler.mjs';
const source=fs.readFileSync(path,'utf8');
const start=source.indexOf('async function verifyPreviewAuthAlias(');
const end=source.indexOf('\n}',start)+2;
const original=source.slice(start,end);
assert.equal(sha(original+'\n'),'35cb8455fc61138aa84a900d289d74fd5283e192');
assert.equal(sha(fs.readFileSync('lib/google-registration.mjs')),'89de60aedb7d392c55eadb6207515d96515b43a5');
const anchor='  if (!gid2 ||';
assert.equal(original.split(anchor).length,2);
const patched=original.replace(anchor,`  // The email-bound, one-time code was consumed above under this transaction.
  if (!gid2 && publicReleaseEnabled() && !process.env.NORTHSIDE_PWA_QA_EMAIL_HASH) {
    const prior = await db.query(
      "select id from ns.pwa_auth_aliases where tenant_id=$1 and shop=$2 and provider=$3 and issuer=$4 and subject=$5",
      [TENANT, SHOP, provider, issuer2, subject]
    );
    if (prior.rows.length) return review();
    const email = body.email.trim().toLowerCase();
    try {
      gid2 = await registerVerifiedEmail(db, {email, emailAuthoritative:true},
        {AccessError, SHOP, TENANT, adminQuery, uniqueShopifyMatch, digest});
    } catch (error) {
      if (error instanceof AccessError && error.code === "staff_review_required") return review();
      throw error;
    }
  }
`+anchor);
const output='import { registerOrMatch as registerVerifiedEmail } from "../lib/google-registration.mjs";\n'+source.slice(0,start)+patched+source.slice(end);
async function test(){
  const {registerOrMatch}=await import(require('node:url').pathToFileURL(require('node:path').resolve('lib/google-registration.mjs')));
  const SHOP='9i3hnb-jw.myshopify.com', gid='gid://shopify/Customer/123',email='new@example.invalid';
  class AccessError extends Error {constructor(status,code){super(code);this.code=code}}
  for(const mode of ['new','existing','invalid','missing','ambiguous','revoked','qa','unverified','repeat','missingScope']){
    let verified=false, creates=0,sessions=0,aliases=0;
    const db={async query(sql){
      if(sql.startsWith('select id from ns.pwa_auth_aliases'))return {rows:mode==='revoked'?[{id:1}]:[]};
      if(sql.startsWith('select id,shopify_id'))return {rows:mode==='repeat'?[{id:1,shopify_id:gid}]:[]};
      if(sql.startsWith('insert into ns.pwa_auth_aliases')){aliases++;return {rows:[{id:1}]}}
      if(sql.startsWith('insert into ns.pwa_sessions')){sessions++;return {rows:[{}]}}
      if(sql.startsWith('select customer_id'))return {rows:mode==='new'?[]:[{}]};
      return {rows:[]};
    }};
    const verify=vm.runInNewContext('('+patched+')',{
      SHOP,TENANT:'tenant',provider:'northside_email_otp',identityIssuer:()=>'urn:northside:email:v1',
      requirePreviewAuthAliases(){},publicReleaseEnabled:()=>mode!=='qa',process:{env:{}},
      previewEmail:async()=>{if(mode==='missing')return null;if(mode==='invalid')throw new AccessError(401,'invalid_code');verified=true;return 'subject'},
      AccessError,registerVerifiedEmail:registerOrMatch,digest:()=> 'digest',uniqueShopifyMatch:async()=>gid,
      randomUUID2:()=> 'uuid',opaqueToken:()=> 'test-session',hashToken:()=> 'hash',
      adminQuery:async()=>async(doc,vars)=>{
        assert(verified);
        if(doc.startsWith('query'))return {shop:{myshopifyDomain:SHOP},currentAppInstallation:{
          app:{id:'gid://shopify/App/436021788673'},accessScopes:mode==='missingScope'?[]:[{handle:'write_customers'}]},
          customers:{nodes:mode==='ambiguous'?[{},{}]:[],pageInfo:{hasNextPage:false}},customerByIdentifier:null};
        assert.equal(vars.input.email,email);creates++;
        return {customerCreate:{userErrors:[],customer:{id:gid,verifiedEmail:mode!=='unverified',defaultEmailAddress:{emailAddress:email}}}};
      }
    });
    const result=verify(db,{email},['existing','repeat'].includes(mode)?gid:null);
    const ok=['new','existing','repeat'].includes(mode);
    if(mode==='invalid'||mode==='missing')await assert.rejects(result,/invalid_code/);
    else assert.equal((await result)?.session,ok?'test-session':undefined,mode);
    assert.equal(creates,Number(['new','unverified'].includes(mode)),mode);
    assert.equal(sessions,Number(ok),mode);
    assert.equal(aliases,Number(ok&&mode!=='repeat'),mode);
  }
  fs.writeFileSync(path,output);
  console.log('PASS ten email registration and login cases');
}
test().catch(error=>{console.error(error);process.exitCode=1});
