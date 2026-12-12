import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Exercise the generated release, including its actual minified guest request hook.
const bundle = process.env.NORTHSIDE_SIGNUP_BUNDLE;
test('guest recovery in the generated Northside bundle', { skip: !bundle }, async () => {
  const source = readFileSync(bundle, 'utf8');
  new vm.Script(source);
  const anchor = 'b=(0,t.useCallback)(';
  const start = source.indexOf(anchor) + anchor.length;
  const end = source.indexOf(',[]);accountDataRef.current=e;', start);
  assert(start >= anchor.length && end > start);
  for (const [action,initial] of [['request','guest'],['verify','guest'],['google','guest'],['read','guest'],['verify','customer']]) {
    let data = {state:initial}, sent = action === 'verify', message = '';
    const accountDataRef = {current:data};
    const run = vm.runInNewContext('('+source.slice(start,end)+')', {
      Error, AbortController, setTimeout, clearTimeout, accountDataRef,
      p:{current:null}, q:()=>false, o(){}, h(){}, l:value=>message=value,
      n:value=>data=value, m:value=>sent=value,
      U:async()=>{throw new Error('account_unavailable')},
      A:{account_unavailable:'retry'}, E:'fallback',
    });
    await run(action);
    assert.equal(data?.state,action==='read'||initial!=='guest'?undefined:'guest',action);
    assert.equal(accountDataRef.current,data);
    if (initial==='guest') assert.equal(sent,false);
    assert.equal(message,'retry');
  }
  assert.match(source,/Return here/);
});

test('Google retry restores the mount point before starting a fresh challenge', { skip: !bundle }, () => {
  const source = readFileSync(bundle, 'utf8');
  const start = source.indexOf('function NorthsideGoogleSignIn(');
  const end = source.indexOf('function B({s:e})',start);
  assert(start>=0 && end>start);
  const state = [{state:'unavailable'},0];
  let index = 0;
  const jsx = (type,props)=>({type,props});
  const render = vm.runInNewContext(source.slice(start,end)+';NorthsideGoogleSignIn',{
    t:{useRef:current=>({current}),useCallback:fn=>fn,useState(){
      const i=index++;
      return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v}];
    }},
    s:{useFocusEffect(){}},m:{jsx,jsxs:jsx},c:{Button:'button'},i:{default:'view'},
    r:{default:'text'},C:{},NorthsideSteps:'step',
  });
  const retry = render({account:{busy:false}});
  assert.equal(retry.type,'button');
  retry.props.onPress();
  assert.equal(state[1],1);
  index=0;
  const next = render({account:{busy:false}});
  assert.match(JSON.stringify(next),/"ref":/);
});

test('email login explains registration, submits the latest code and supports returning to signup', {skip:!bundle},()=>{
  const source=readFileSync(bundle,'utf8');
  const start=source.indexOf('function NorthsideSignup(');
  const end=source.indexOf('function NorthsideGoogleSignIn(',start);
  const form=source.indexOf('function B({s:e})',end);
  assert(start>0 && end>start && form>end);
  const jsx=(type,props)=>typeof type==='function'?type(props):({type,...props});
  const ctx={t:{useState:value=>[value,()=>{}]},m:{jsx,jsxs:jsx,Fragment:'fragment'},
    r:{default:'text'},o:{default:'input'},i:{default:'view'},c:{Card:'card',Button:'button'},
    C:{},f:{storefrontUi:{}},NorthsideGoogleSignIn:'google',S:x=>x,
    l:{z:{email:()=>({safeParse:()=>({success:true})})}}};
  const render=vm.runInNewContext(source.slice(start,end)+source.slice(form,source.indexOf('function T(',form))+';B',ctx);
  const calls=[];
  const account={email:' test@example.invalid ',sent:false,code:'',run:(action,payload)=>calls.push({action,...payload}),
    setSent:v=>account.sent=v,setCode:v=>account.code=v};
  const controls=()=>{
    const items=[];
    function walk(node){
      if(Array.isArray(node)) return node.forEach(walk);
      if(!node || typeof node!=='object') return;
      items.push(node); walk(node.children);
    }
    walk(render({s:account}));
    return items;
  };
  const login=controls();
  assert(login.some(x=>String(x.children).includes('create one if you’re new')));
  login.find(x=>x.label==='Email me a code').onPress();
  account.sent=true;
  const code=controls();
  assert(code.some(x=>String(x.children).includes('newest email')));
  assert(code.find(x=>x.label==='Verify code').disabled);
  code.find(x=>x.type==='input').onChangeText('0123 4567');
  controls().find(x=>x.label==='Verify code').onPress();
  assert.deepEqual(calls,[{action:'request',email:'test@example.invalid'},{action:'verify',email:'test@example.invalid',code:'01234567'}]);
  code.find(x=>x.label==='Change email or sign-in method').onPress();
  assert.equal(account.sent,false);
  assert.equal(account.code,'');
  assert(controls().some(x=>x.type==='google'));
});
