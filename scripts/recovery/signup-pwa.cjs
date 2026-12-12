// Run in the existing opening-day build, preserving the previous hashed asset.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const sha = s => createHash('sha1').update(s).digest('hex');
const hash = '0e6efe1381e33d6f1f147ba74f7bb9a158c0ae2f';
const name = digest => '__common-' + digest.slice(0,32) + '.js';
const dir = 'public/_expo/static/js/web/';
const original = fs.readFileSync(dir + name(hash),'utf8');
if (sha(original) !== hash) throw Error('Unexpected live Northside bundle');
const replace = (s,from,to) => {
  if (s.split(from).length !== 2) throw Error('Unexpected signup anchor');
  return s.replace(from,()=>to);
};
const signup = '(0,m.jsx)("a",{href:"https://northsidecollectibles.com/account/login",target:"_blank",rel:"noopener noreferrer",style:{color:"#0667D8",fontSize:16,fontWeight:700,paddingBlock:12},children:"Create a Northside account with Shopify"})';
let output = replace(original,'e.sent?"Check your email":"Sign in to Northside"', 'e.sent?"Check your email":"Sign in or join Northside"');
output = replace(output,'Use the email linked to your Northside customer account.', 'Continue with Google. We’ll use your verified email to find your Northside profile or create one when eligible.');
output = replace(output,'!e.sent&&(0,m.jsx)(NorthsideGoogleSignIn,{account:e}),e.sent?',
  '!e.sent&&(0,m.jsx)(NorthsideGoogleSignIn,{account:e}),!e.sent&&(0,m.jsxs)(i.default,{children:[(0,m.jsx)(r.default,{style:f.storefrontUi.copy,children:"New here? If Google can’t find your account, register with Shopify using the same email. Then return here and try Google again."}),'+signup+']}),e.sent?');
output = replace(output,String.raw`account_unavailable:"We couldn\u2019t verify your account automatically. Contact Northside for help with staff review."`, 'account_unavailable:"We couldn’t confirm your account. New customers can register with Shopify below. If you already have an account, ask Northside staff for help."');
const next = name(sha(output));
fs.writeFileSync(dir + next,output);
require('node:child_process').execFileSync(process.execPath,['--check',dir + next]);
const html='public/index.html';
fs.writeFileSync(html,replace(fs.readFileSync(html,'utf8'),name(hash),next));
console.log('Verified Northside signup bundle',next);
