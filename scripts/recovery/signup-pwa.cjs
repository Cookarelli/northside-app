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
const steps = `
function NorthsideSteps({number,title,note,children}) {
  const h=m.jsx;
  return m.jsxs("div",{style:{position:"relative",borderLeft:number===3?"2px solid transparent":"2px solid #cee5fa",marginLeft:7,paddingLeft:19,paddingBottom:number===3?4:19,fontFamily:"system-ui,sans-serif",color:"#0b2343"},children:[
    h("span",{"aria-hidden":true,style:{position:"absolute",left:-7,top:3,height:12,width:12,borderRadius:12,background:"#0675df",boxShadow:"0 0 0 4px #e6f3ff"}}),
    h("div",{style:{color:"#0667be",fontSize:12,fontWeight:800,letterSpacing:1.2,marginBottom:4},children:"STEP "+number}),
    h("div",{style:{fontWeight:700,fontSize:16,lineHeight:1.35},children:title}),
    note&&h("div",{style:{marginTop:5,fontSize:14,lineHeight:1.45,color:"#405573"},children:note}),children
  ]});
}
function NorthsideSignup({account,emailForm}){
  const [showEmail,toggle]=(0,t.useState)(Boolean(account.email));
  const link={color:"#065fb6",fontWeight:700,textDecoration:"underline",fontSize:14};
  return m.jsxs("div",{style:{fontFamily:"system-ui,sans-serif",color:"#253e5d",fontSize:14,lineHeight:1.5},children:[
    m.jsx(NorthsideGoogleSignIn,{account}),
    m.jsxs("div",{style:{borderTop:"1px solid #dce5f1",paddingTop:13,marginTop:13},children:["No Google account? ",m.jsx("a",{style:link,href:"https://northsidecollectibles.com/account/login",target:"_blank",rel:"noopener noreferrer",children:"Sign up with Shopify"})," in a new tab. Return here and sign in with the same email."]}),
    m.jsxs("div",{style:{marginTop:6},children:["Prefer email? ",m.jsx("button",{type:"button","aria-expanded":showEmail,style:{...link,background:"none",border:0,cursor:"pointer",padding:"8px 0"},onClick:()=>toggle(!showEmail),children:"Sign up or sign in with email"})]}),
    showEmail&&m.jsxs(i.default,{style:{gap:10,paddingTop:10},children:[
      m.jsx(r.default,{style:C.quiet,children:"Enter your email to get a code. Once verified, we’ll open your Northside account or create one if you’re new."}),
      emailForm
    ]})
  ]});
}
`;
let output=replace(original,'function NorthsideGoogleSignIn(',steps+'function NorthsideGoogleSignIn(');
output=replace(output,'shape: "rectangular", width: Math.min(360, Math.max(200, container.clientWidth || 300))','shape: "pill", width: Math.min(360, Math.max(200, container.clientWidth || 300))');
output=replace(output,'return (0,m.jsxs)(i.default, { style: { gap: 10 }, children: [\n    status.state === "loading"',`return m.jsxs("div",{children:[
  m.jsx(NorthsideSteps,{number:1,title:"Sign up or sign in with Google.",children:
    (0,m.jsxs)(i.default, { style: { gap: 10, marginTop:12 }, children: [
    status.state === "loading"`);
output=replace(output,'status.state === "ready" && (0,m.jsx)(r.default, { style: C.quiet, children: "Or continue with an email code." }),',` ]})}),
    m.jsx(NorthsideSteps,{number:2,title:"Choose your Google account.",note:"Already shop with us? Use the same email you use at Northside."}),
    m.jsx(NorthsideSteps,{number:3,title:"Tap Continue if prompted.",note:"Finish any remaining steps here to open your account."}),`);
output=replace(output,'style:f.storefrontUi.heading,children:e.sent?"Check your email":"Sign in to Northside"}),(0,m.jsx)(r.default,{style:f.storefrontUi.copy,children:e.sent?', 'style:{fontSize:25,fontWeight:"800",color:"#0b2343",letterSpacing:-0.7},children:e.sent?"Check your email":"Sign up or sign in"}),e.sent&&(0,m.jsx)(r.default,{style:f.storefrontUi.copy,children:');
output=replace(output,':"Use the email linked to your Northside customer account."}),!e.sent&&(0,m.jsx)(NorthsideGoogleSignIn,{account:e}),e.sent?', '}),e.sent?');
output=replace(output,':(0,m.jsxs)(m.Fragment,{children:[(0,m.jsx)(r.default,{style:C.strong,children:"Email address"})',':m.jsx(NorthsideSignup,{account:e,emailForm:(0,m.jsxs)(m.Fragment,{children:[(0,m.jsx)(r.default,{style:C.strong,children:"Email address"})');
output=replace(output,'!l.z.email().safeParse(t).success,onPress:s})]}),e.message?', '!l.z.email().safeParse(t).success,onPress:s})]})}),e.message?');
output = replace(output,String.raw`account_unavailable:"We couldn\u2019t verify your account automatically. Contact Northside for help with staff review."`, 'account_unavailable:"We couldn’t match your Northside account. New here? Use Google or sign up with Shopify first. Prefer email? Check your email address or ask Northside staff for help."');
// Keep the guest form available after a rejected email lookup. Leave private
// reads on the original fail-closed path and retire any rejected code.
output=replace(output,
  '("google"===e||["request","verify"].includes(e)&&"account_unavailable"!==s)||(accountDataRef.current=void 0,n(void 0))',
  '(["request","verify"].includes(e)&&"account_unavailable"===s&&"guest"===accountDataRef.current?.state?(m(!1),h(""),!0):("google"===e||["request","verify"].includes(e)&&"account_unavailable"!==s))||(accountDataRef.current=void 0,n(void 0))');
// A failed initial Google configuration request otherwise silently removes the button.
output=replace(output,'if (status.state === "unavailable") return null;',
  'if (status.state === "unavailable") return m.jsx(c.Button,{appearance:"storefront",secondary:true,label:"Google unavailable. Try again",disabled:account.busy,onPress:()=>{setStatus({state:"checking",message:""});setAttempt(value=>value+1)}});');
output=replace(output,'Enter the 8-digit code sent to "+t+". It expires in 10 minutes. A new code replaces the previous one.',
  'Open the newest email sent to "+t+" and enter its 8-digit code here. It expires in 10 minutes. A new code replaces the previous one.');
output=replace(output,'label:"Use another email",disabled:e.busy', 'label:"Change email or sign-in method",disabled:e.busy');
const next = name(sha(output));
fs.writeFileSync(dir + next,output);
require('node:child_process').execFileSync(process.execPath,['--check',dir + next]);
const html='public/index.html';
fs.writeFileSync(html,replace(fs.readFileSync(html,'utf8'),name(hash),next));
console.log('Verified Northside signup bundle',next);
