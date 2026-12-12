// Rebuild from the exact deployed source archive, retaining all routes and gates.
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict');
const sha=path=>require('node:crypto').createHash('sha1').update(fs.readFileSync(path)).digest('hex');
assert.equal(sha('source.tar.gz'),'ae821fb50d563d4abb831c9898c26796d32473d7');
const cfg=JSON.parse(fs.readFileSync('vercel.json'));
cp.execFileSync('tar',['xzf','source.tar.gz','--strip-components=2','apps/customer']);
const original=JSON.parse(fs.readFileSync('vercel.json'));
delete cfg.name;
assert.deepEqual({...cfg,installCommand:original.installCommand},original);
fs.unlinkSync('source.tar.gz');
fs.renameSync('email-signup.cjs','loyalty-release/email-signup.cjs');
const build=fs.readFileSync('loyalty-build.cjs','utf8');
const anchor='const runtimeSha =';
assert.equal(build.split(anchor).length,2);
fs.writeFileSync('loyalty-build.cjs',build.replace(anchor,`run(['loyalty-release/email-signup.cjs']);
run(['--check','api/handler.mjs']);
`+anchor));
fs.unlinkSync('prepare-email.cjs');
