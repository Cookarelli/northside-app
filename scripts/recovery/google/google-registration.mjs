// Only called after Google signature, nonce, issuer, email authority and rate checks.
export const lookup = `query NorthsideRegistration($email:String!, $search:String!) {
  shop { myshopifyDomain }
  currentAppInstallation { app { id } accessScopes { handle } }
  customerByIdentifier(identifier:{emailAddress:$email}) { id }
  customers(first:2,query:$search) { nodes { id } pageInfo { hasNextPage } }
}`;
const create = `mutation NorthsideCreateCustomer($input:CustomerInput!) {
  customerCreate(input:$input) {
    customer { id verifiedEmail defaultEmailAddress { emailAddress } }
    userErrors { field message }
  }
}`;
const gid = /^gid:\/\/shopify\/Customer\/[1-9]\d*$/;
export async function registerOrMatch(db, identity, deps) {
  const { AccessError, SHOP, TENANT, adminQuery, uniqueShopifyMatch, digest } = deps;
  const review = () => { throw new AccessError(403, 'staff_review_required'); };
  const { email } = identity;
  if (!identity.emailAuthoritative || !email || SHOP !== '9i3hnb-jw.myshopify.com') review();
  await db.query('select pg_advisory_xact_lock(hashtext($1))', [TENANT + '/google-registration/' + digest(email)]);
  const run = await adminQuery('2026-10');
  const result = await run(lookup, { email, search: 'email:' + JSON.stringify(email) });
  const app = result?.currentAppInstallation;
  const hits = result?.customers;
  if (result?.shop?.myshopifyDomain !== SHOP || app?.app?.id !== 'gid://shopify/App/436021788673' ||
      !Array.isArray(hits?.nodes) || hits.pageInfo?.hasNextPage !== false || hits.nodes.length > 1) review();
  if (result.customerByIdentifier !== null || hits.nodes.length) {
    // Never attach an existing customer on the basis of the new lookup alone.
    const id = result.customerByIdentifier?.id;
    if (!gid.test(id) || hits.nodes[0]?.id !== id || await uniqueShopifyMatch(email) !== id) review();
    return id;
  }
  // Only an explicit empty exact lookup AND empty search allow a single create.
  if (!app.accessScopes?.some(scope => scope.handle === 'write_customers')) review();
  const created = (await run(create, { input: { email } }))?.customerCreate;
  const customer = created?.customer;
  if (!Array.isArray(created?.userErrors) || created.userErrors.length ||
      !gid.test(customer?.id) || customer.verifiedEmail !== true ||
      customer.defaultEmailAddress?.emailAddress?.toLowerCase() !== email) review();
  return customer.id;
}
