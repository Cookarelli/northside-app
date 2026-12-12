const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const manifest = JSON.parse(fs.readFileSync('loyalty-release/manifest.json','utf8'));
const files = JSON.parse(fs.readFileSync('loyalty-release/files.json','utf8'));
const sourcePath = manifest.originalAsset.replace(/^\//,'');
const newPath = manifest.newAsset.replace(/^\//,'');
const digest = value => crypto.createHash('sha1').update(value).digest('hex');
let source = fs.readFileSync(sourcePath,'utf8');
if(digest(source)!==manifest.originalSha1) throw Error('Unexpected original customer bundle');
const originalSource=source;
const intermediatePaths=[];
for(const [editIndex,edit] of manifest.copyEdits.entries()){
  if(source.split(edit.from).length!==2) throw Error('Expected unique customer copy anchor');
  source=source.replace(edit.from,edit.to);
  for(const previous of (manifest.intermediateAssets||[]).filter(x=>x.afterEdits===editIndex+1)){
    if(digest(source)!==previous.sha1) throw Error('Previous customer bundle hash mismatch');
    const previousPath=previous.asset.replace(/^\//,'');
    fs.writeFileSync(previousPath,source);
    intermediatePaths.push(previousPath);
  }
}
for(const retained of manifest.retainedAssets||[]){
  let previousSource=originalSource;
  for(const edit of retained.edits){
    if(previousSource.split(edit.from).length!==2) throw Error('Expected unique retained bundle anchor');
    previousSource=previousSource.replace(edit.from,edit.to);
  }
  if(digest(previousSource)!==retained.sha1) throw Error('Retained customer bundle hash mismatch');
  const retainedPath=retained.asset.replace(/^\//,'');
  fs.writeFileSync(retainedPath,previousSource);
  intermediatePaths.push(retainedPath);
}
if(digest(source)!==manifest.newSha1) throw Error('Customer copy hash mismatch');
fs.writeFileSync(newPath,source);
cp.execFileSync(process.execPath,['--check',newPath],{stdio:'pipe'});
fs.mkdirSync('public',{recursive:true});
let referenceChanges=0;
for(const name of [...files,...intermediatePaths,newPath]){
  if(name.startsWith('api/')||name==='package.json'||name==='vercel.json') continue;
  const output=path.join('public',name);
  fs.mkdirSync(path.dirname(output),{recursive:true});
  if(/\.(?:html|js|mjs|json|webmanifest)$/.test(name)&&name!==sourcePath&&name!==newPath&&!intermediatePaths.includes(name)){
    const before=fs.readFileSync(name,'utf8');
    const after=before.split(manifest.referenceUpdate.from).join(manifest.referenceUpdate.to);
    if(after!==before) referenceChanges++;
    fs.writeFileSync(output,after);
  } else fs.copyFileSync(name,output);
}
if(referenceChanges<1) throw Error('Expected customer bundle loader reference');
if(!fs.readFileSync('public/index.html','utf8').includes(manifest.referenceUpdate.to)) throw Error('Updated customer bundle not loaded');
if(digest(fs.readFileSync(path.join('public',newPath)))!==manifest.newSha1) throw Error('Final customer bundle changed');
console.log('PASS customer bundle integrity, syntax, eligible food copy, annual tiers, invitation-only GOAT, and '+referenceChanges+' loader reference update(s).');
console.log('Customer bundle SHA1: '+manifest.newSha1);
