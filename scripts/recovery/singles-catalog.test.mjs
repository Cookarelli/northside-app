import test from "node:test";
import assert from "node:assert/strict";
import { readSingles, singlesFeed, productWithSinglesFallback } from "./singles-catalog.mjs";

const signal = new AbortController().signal;
const item = { id: "gid://shopify/Product/123", publication: "published", handle: "card-1" };
const base = { contractVersion: "northside.mobile.v1", expiresAt: new Date(Date.now()+60000).toISOString() };
const page = { ...base, kind:"catalog", products:[item], pageInfo:{hasNextPage:false} };
const detail = { ...base, kind:"product-detail", product:item };
const miss = new Error("POS unavailable");
const missing = async () => { throw miss; };
function stub(t, ...responses) {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, opt) => {
    assert.equal(url.origin, "https://api.northsidecollectibles.com");
    assert.equal(opt.method, "GET");
    assert.equal(opt.credentials, "omit");
    assert.equal(opt.redirect, "error");
    assert.deepEqual(opt.headers, {accept:"application/json"});
    urls.push(url);
    assert.ok(responses.length, "Unexpected fetch");
    return Response.json(responses.shift());
  });
  return urls;
}

test("only the explicit Singles feed is sent, with permitted filters and cursor", async t => {
  const urls = stub(t, page);
  const data = await readSingles({ feed:singlesFeed, q:"a & b", category:"Singles", after:"cursor+=", extra:"ignore" }, signal);
  assert.deepEqual(data, page);
  assert.deepEqual(Object.fromEntries(urls[0].searchParams), {feed:singlesFeed,q:"a & b",category:"Singles",after:"cursor+="});
  assert.equal(urls[0].pathname, "/api/mobile/v1/catalog");
  await assert.rejects(readSingles({feed:"other"},signal));
  assert.equal(urls.length,1);
});

test("valid empty feeds stay empty and invalid, stale or draft responses fail closed", async t => {
  const empty = {...page,products:[]};
  const invalid = [{...page,expiresAt:"2020-01-01"}, {...page,products:[{...item,publication:"draft"}]},
    {...page,products:[{...item,handle:undefined}]}, {...page,kind:"product-detail"}, {...page,contractVersion:"v0"}];
  stub(t,empty,...invalid);
  assert.deepEqual(await readSingles({feed:singlesFeed},signal),empty);
  for (const _ of invalid) await assert.rejects(readSingles({feed:singlesFeed},signal));
});

test("a successful POS lookup never calls the public service", async t => {
  const urls = stub(t);
  const response = await productWithSinglesFallback({handle:item.handle},signal,async()=>detail);
  assert.equal(response,detail);
  assert.equal(urls.length,0);
});

test("only current feed members get matching product details, with independent cursors", async t => {
  const urls = stub(t,{...page,products:[],pageInfo:{hasNextPage:true,endCursor:"next"}},page,detail);
  assert.deepEqual(await productWithSinglesFallback({handle:item.handle,after:"variant"},signal,missing),detail);
  assert.equal(urls[1].searchParams.get("after"),"next");
  assert.equal(urls[2].pathname,"/api/mobile/v1/catalog/card-1");
  assert.equal(urls[2].search,"?after=variant");
});

test("bad handles, aborted calls, unrelated products, mismatches and repeated cursors fail closed", async t => {
  const loop = {...page,products:[],pageInfo:{hasNextPage:true,endCursor:"again"}};
  const urls=stub(t,page,page,{...detail,product:{...item,id:"gid://shopify/Product/999"}},loop,loop);
  for (const handle of [undefined,"../abc", "a#b"]) {
    await assert.rejects(productWithSinglesFallback({handle},signal,missing),e=>e===miss);
  }
  await assert.rejects(productWithSinglesFallback({handle:item.handle},AbortSignal.abort(),missing), e=>e===miss);
  assert.equal(urls.length,0);
  for (const handle of ["outside-feed",item.handle,item.handle]) {
    await assert.rejects(productWithSinglesFallback({handle},signal,missing),e=>e===miss);
  }
  assert.equal(urls.length,5);
});
