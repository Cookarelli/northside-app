const fs=require('node:fs');const cp=require('node:child_process');
cp.execFileSync(process.execPath,['loyalty-release/patch.cjs','api/handler.mjs'],{stdio:'inherit'});
cp.execFileSync(process.execPath,['loyalty-release/test.cjs','api/handler.mjs'],{stdio:'inherit'});
fs.rmSync('loyalty-release',{recursive:true});fs.unlinkSync('loyalty-build.cjs');
fs.mkdirSync('public',{recursive:true});fs.copyFileSync('index.html','public/index.html');
