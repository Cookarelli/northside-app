const fs = require('node:fs');
const path = 'api/handler.mjs';
const original = fs.readFileSync(path,'utf8');
const anchor = 'checkPwaRateLimit, uniqueShopifyMatch, opaqueToken, hashToken, digest, TENANT, SHOP }));';
if (original.split(anchor).length !== 2 || !original.includes('async function adminQuery(')) throw Error('Unexpected account provider');
fs.writeFileSync(path, original.replace(anchor,'adminQuery, ' + anchor));
