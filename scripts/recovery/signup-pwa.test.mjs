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
