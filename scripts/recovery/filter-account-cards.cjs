'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');

// Keep the original ownership checks and transactions. Only project customer-visible cards.
async function accountCommand(value, token2) {
  const result = await readUnfilteredAccount(value, token2);
  if (!Array.isArray(result?.cards)) return result;
  const fixture = /^\s*(?:(?:sample|internal|test)\s+)?QA(?:\s+(?:only|sample|test|fixture|card|record|demo)\b|\s*[-–—:|]|\s*$)|\b(?:sample QA only|QA only|QA test record)\b/i;
  return { ...result, cards: result.cards.filter(card => !fixture.test(card.title)) };
}

async function verify() {
  const real = {title: 'Cooper Flagg rookie — 2025 Topps Chrome #251'};
  const numbered = {title: 'Baseball autograph #QA-34'};
  const sample = {title:'SAMPLE QA ONLY — Prompt2 privacy/photo test — NO PHYSICAL CARD / NO CUSTOMER CHARGE'};
  const payload = {cards:[sample,real,{title:'qa test — grading'},numbered],cash:{balanceCents:73}};
  const context = {readUnfilteredAccount: async () => payload};
  const read = vm.runInNewContext('(' + accountCommand.toString() + ')',context);
  const out = await read();
  assert.deepEqual(out.cards,[real,numbered]);
  assert.equal(out.cash,payload.cash);
  assert.equal(payload.cards.length,4);
  payload.cards=[sample];
  assert.equal((await read()).cards.length,0);
  delete payload.cards;
  assert.equal(await read(),payload);
  context.readUnfilteredAccount=async()=>{throw Error('unauthorized')};
  await assert.rejects(read(),/unauthorized/);
}
async function main() {
  await verify();
  if (!process.argv[2]) return;
  const file=process.argv[2];
  const source=fs.readFileSync(file,'utf8');
  const sha=s=>crypto.createHash('sha1').update(s).digest('hex');
  assert.equal(sha(source),'b4b4d5c573a4030f2d83ea4728cae97d4ab8107c');
  const anchor='async function accountCommand(value, token2) {';
  assert.equal(source.split(anchor).length,2);
  assert(!source.includes('readUnfilteredAccount'));
  const patched=source.replace(anchor,()=>accountCommand.toString()+'\nasync function readUnfilteredAccount(value, token2) {');
  fs.writeFileSync(file,patched);
  console.log('Account card visibility tests passed. Runtime SHA1 '+sha(patched));
}
main().catch(err=>{console.error(err);process.exitCode=1});
