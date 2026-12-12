// Run after the pinned retail build. Keep old assets for already open tabs.
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const sha = data => crypto.createHash('sha1').update(data).digest('hex');
const dir = 'public/_expo/static/js/web/';
const read = (file, hash) => {
  const data = fs.readFileSync(file);
  if (sha(data) !== hash) throw Error('Unexpected retail release: ' + file);
  return data;
};
function replace(text, edits) {
  for (const [from, to] of edits) {
    if (text.split(from).length !== 2) throw Error('Non-unique anchor: ' + from);
    text = text.replace(from, () => to);
  }
  return text;
}
function publish(name, hash, edits) {
  const updated = replace(read(dir + name, hash).toString(), edits);
  const next = name.replace(/-[a-f0-9]+\.js$/, '-' + sha(updated).slice(0,32) + '.js');
  fs.writeFileSync(dir + next, updated);
  execFileSync(process.execPath, ['--check', dir + next]);
  return [name, next];
}
function useOpening(React) {
  const start = Date.parse('2026-12-12T00:00:00-06:00');
  const doors = Date.parse('2026-12-12T14:00:00-06:00');
  const end = Date.parse('2026-12-13T00:00:00-06:00');
  const phase = now => now < start || now >= end ? null : now < doors ? 'Grand Opening' : "We're Open";
  const [title, setTitle] = React.useState(() => phase(Date.now()));
  React.useEffect(() => {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = Date.now();
      setTitle(phase(now));
      const next = [start, doors, end].find(time => time > now);
      if (next) timer = setTimeout(refresh, Math.min(next - now, 86400000));
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  return title;
}
const hook = 'const opening=(' + useOpening.toString() + ')(t);';
fs.writeFileSync('public/northside-opening-535f6613.jpg',read('opening.jpg','535f66131546f5559e97a498ef7d169bd76ff95c'));
const common = publish('__common-c362db5e391979e74085cb3f7c94fb6f.js','a0cd38b507803da4a9142da53540b4a4cca7fff6',[
  ['uri:"/assets/assets/home/northside-led-wall.a239fc8791b22e332b8487ea5f45ffaa.webp",width:1920,height:1440','uri:"/northside-opening-535f6613.jpg",width:1200,height:900'],
  ['CustomerScreen=function(S){return','CustomerScreen=function(S){'+hook+'return'],
  ['...S,appearance:"storefront",introSize:', '...S,eyebrow:opening==="Grand Opening"?"Grand Opening · 2 PM CT":opening||S.eyebrow,appearance:"storefront",introSize:'],
  [',borderBottomWidth:3,borderBottomColor:u.storefront.colors.electricBlue',''],
  ['hero:"#071526",ink:', 'hero:"#0B1722",ink:'],
  ['inverseAccent:"#B2CCED",inverseBody:"#DFEBFA"', 'inverseAccent:"#7CC5F2",inverseBody:"#F6F7F9"'],
  ['search:"#12263D",cyan:"#29B6FF",activeTab:"#80BBFF",inverseDivider:"#29476B"', 'search:"#1C2C42",cyan:"#7CC5F2",activeTab:"#7CC5F2",inverseDivider:"#334353"'],
  ['inverseButton:{borderColor:c.storefront.colors.inverseBorder,borderWidth:1,backgroundColor:"#07152666"', 'inverseButton:{borderColor:"#7CC5F2",borderWidth:1,backgroundColor:"#18375E"'],
  ['storefrontCard:{borderRadius:', 'storefrontCard:{borderTopWidth:3,borderTopColor:"#18375E",borderRadius:'],
  ['selected:{backgroundColor:h.storefront.colors.hero,borderColor:h.storefront.colors.hero}', 'selected:{backgroundColor:"#18375E",borderColor:"#7CC5F2"}'],
  ['storefrontProduct:{borderRadius:h.storefront.radius.card,borderColor:h.storefront.colors.border}', 'storefrontProduct:{backgroundColor:"#1C2C42",borderRadius:h.storefront.radius.card,borderColor:"#334353"}'],
  ['storefrontTag:{color:h.storefront.colors.accent','storefrontTag:{color:"#7CC5F2"'],
  ['storefrontTitle:{color:h.storefront.colors.ink','storefrontTitle:{color:"#FFFFFF"'],
  ['storefrontMuted:{color:h.storefront.colors.body','storefrontMuted:{color:"#F6F7F9"'],
  ['P.price,"storefront"===u&&P.storefrontTitle','P.price,"storefront"===u&&{color:"#7CC5F2",fontVariant:["tabular-nums"],paddingTop:10,borderTopWidth:1,borderTopColor:"#71869E"}'],
  ['hero:{padding:21,backgroundColor:"#071A35",borderRadius:20,gap:10,borderTopWidth:4,borderTopColor:"#29B6FF"}','hero:{padding:20,backgroundColor:"#1C2C42",borderRadius:16,gap:12,borderTopWidth:4,borderTopColor:"#7CC5F2"}'],
  ['style:j.copy,children:e.dateLabel','style:[j.copy,{fontWeight:"700",color:"#0667D8"}],children:e.dateLabel'],
  ['ExternalAction=function({url:e,label:s,appearance:f="default"})','ExternalAction=function({url:e,label:s,appearance:f="default",onDark})'],
  ['style:h,children:"This link could not be opened.', 'style:[h,onDark&&{color:"#F6F7F9"}],children:"This link could not be opened.']
]);
const home = publish('index-c2028c9b38ac9a171c325b89ada469f5.js','a9cb67a991b0414451cb2de76fba4d96167ab293',[
  ['function L(){const e=', 'function L(){'+hook+'const e='],
  ['eyebrow:"CARDS. COMMUNITY. NORTHSIDE.",title:"HOBBY LIVES HERE.",titleContent:', 'eyebrow:opening?"NORTHSIDE COLLECTIBLES  /  DEC 12":"CARDS. COMMUNITY. NORTHSIDE.",title:opening||"HOBBY LIVES HERE.",titleContent:opening?(0,C.jsxs)(C.Fragment,{children:[opening==="Grand Opening"?"Grand":"We\'re","\\n",(0,C.jsx)(s.default,{style:T.cyan,children:opening==="Grand Opening"?"Opening":"Open"})]}):'],
  ['description:"Your next great find.', 'description:opening?(opening==="Grand Opening"?"Doors open at 2 PM CT.":"Welcome to Northside!")+"\\nPick up your free passport at the welcome desk.":"Your next great find.'],
  ['style:T.actions,children:[(0,C.jsx)(y.ActionLink,{','style:T.actions,children:[opening&&(0,C.jsx)(v.ExternalAction,{appearance:"storefront",onDark:true,label:"Explore the six stations",url:"https://northsidecollectibles.com/pages/grand-opening"}),(0,C.jsx)(y.ActionLink,{inverse:!!opening,secondary:!!opening,'],
  ['children:"THE NORTHSIDE SPORTS LOUNGE"','children:"CARDS. COLLECTIBLES. COMMUNITY."'],
  [String.raw`(0,C.jsx)(y.Button,{appearance:"storefront",inverse:!0,label:"See what\u2019s happening"`, '(0,C.jsx)(v.ExternalAction,{appearance:"storefront",onDark:true,label:"View lounge menu",url:"https://northsidecollectibles.com/pages/northside-lounge-menu"}),(0,C.jsx)(y.Button,{appearance:"storefront",inverse:!0,label:"Upcoming events"'],
  ['borderBottomColor:F.storefront.colors.electricBlue','borderBottomColor:F.storefront.colors.cyan']
]);
const tabs = publish('_layout-e32285edda8dbb7410fea1056dd8d93e.js','d4ba1efcc97afe11a637ed23d96d368f79871261',[
  ['tabBarInactiveTintColor:l.storefront.colors.inverseAccent','tabBarInactiveTintColor:"#B6C1CE",tabBarActiveBackgroundColor:"#18375E",tabBarItemStyle:{borderRadius:8}']
]);
const cards = publish('my-cards-85ff8fee37dbd8ca3a7ddfd32e6118c8.js','f29b541dd945c9f19845f2f52e3058f051865f00',
  ['e.status','q.card.status'].map(field => ['style:R.copy,children:'+field,'style:[R.copy,{color:"#7CC5F2",backgroundColor:"#18375E",fontWeight:"700",alignSelf:"flex-start",maxWidth:"100%",paddingHorizontal:12,paddingVertical:6,borderRadius:8}],children:'+field]));
const entry = publish('entry-bc4466113e58471505f7e0cb6c4cbe1d.js','637b8ad23f155eed33cd1c60dec2a9aeae8ad161',[home,tabs,cards]);
const html = 'public/index.html';
fs.writeFileSync(html,replace(fs.readFileSync(html,'utf8'),[entry,common]));
require('./signup-pwa.cjs');
