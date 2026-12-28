// End-to-end check of posting an occupied unit with the date it becomes free.
// BASE=http://localhost:3000 node tests/occupied-flow.e2e.cjs
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
const { getApplyLink, fillLease } = require('./lib/lease.cjs');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };
const day = (n) => new Date(Date.now() + 8 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const nice = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });
(async () => {
  const base = process.env.BASE || 'http://localhost:3000';
  const shots = process.env.SHOTS;
  const stamp = Date.now();
  const free = day(7);
  const b = await chromium.launch();
  const opts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 };
  const shot = (p, n) => (shots ? p.screenshot({ path: `${shots}/${n}.png`, fullPage: true }) : null);
  const log = (...a) => console.log(...a);
  const person = async (name, email, role) => {
    const p = await (await b.newContext(opts)).newPage();
    p.on('pageerror', (e) => log('PAGEERROR', e.message));
    await p.goto(`${base}/signup${role ? `?role=${role}` : ''}`);
    await p.fill('#name', name); await p.fill('#email', `${email}${stamp}@example.com`); await p.fill('#password', 'password123');
    await p.check('input[name=consent]'); await p.click('button:has-text("Create account")'); await p.waitForURL(role ? '**/dashboard' : '**/listings');
    return p;
  };
  const o = await person('Tess Owner', 'oowner', 'owner');
  const r = await person('Rico Renter', 'orenter');
  const main = (p) => p.innerText('main');
  const search = async (q) => { await r.goto(`${base}/listings?city=${encodeURIComponent(q)}`); return main(r); };

  // Building: 101 occupied and hidden, then posted; 102 stays listed as vacant
  const name = `Torre ${stamp}`;
  await o.goto(base + '/dashboard/buildings/new');
  await o.fill('input[name=name]', name); await o.fill('input[name=city]', 'Pasig'); await o.fill('input[name=province]', 'Metro Manila');
  await o.fill('input[name=floors]', '1'); await o.fill('input[name=unitsPerFloor]', '3'); await o.fill('input[name=monthlyRentPhp]', '15000');
  await o.click('button:has-text("Create building and units")'); await o.waitForURL(/created=3/);
  const url = o.url().split('?')[0];
  const sel = (u) => o.check(`input[aria-label="Select unit ${u}"]`);
  const id101 = (await o.locator('a:has(p:text-is("101"))').getAttribute('href')).split('/')[3];
  await sel(102); await o.click('button:has-text("List as vacant")'); await o.locator('text=Vacant · listed').waitFor();
  await sel(101); await o.click('button:has-text("Mark occupied")'); await o.waitForFunction(() => /Occupied\s*1/.test(document.body.innerText));
  assert((await search(name)).includes('1 place found'), 'occupied unit hidden by default');
  await sel(101); await o.fill('label:has-text("Occupied, available from") input', free); await o.click('button:text-is("Post")');
  await o.locator('text=marked occupied and shown to renters').waitFor();
  const grid = await main(o);
  assert(/Occupied\s*1/.test(grid) && /Occupancy\s*33%/.test(grid) && grid.includes(`Listed · free ${nice(free)}`), 'still counted as occupied');
  await shot(o, 'occupied-grid');
  let t = await search(name);
  assert(t.includes('2 places found') && t.includes(`Available ${nice(free)}`), 'search shows the date'); await shot(r, 'occupied-search');
  await r.goto(url.replace('/dashboard', '')); t = await main(r);
  assert(t.includes('1 unit available, 1 available soon') && t.includes(nice(free)), 'building page shows the date'); await shot(r, 'occupied-building');
  await r.goto(`${base}/listings/${id101}`); t = await main(r);
  assert(t.includes(`Available from ${nice(free)}`) && t.includes('Contact the owner') && !t.includes("isn't published"), 'listing shows the date'); await shot(r, 'occupied-listing');
  log('occupied unit posted');

  // An application can't start before the unit is free
  const link = await getApplyLink(o, base, id101);
  await r.goto(link);
  assert(await r.getAttribute('input[name=leaseStart]', 'min') === free, 'date picker starts at the free date');
  await r.evaluate(() => { document.querySelector('input[name=leaseStart]').removeAttribute('min'); });
  await fillLease(r, { name: 'Rico Renter', leaseStart: day(3) });
  await r.locator(`text=This place is available from ${nice(free)}`).waitFor();
  await r.goto(link); await fillLease(r, { name: 'Rico Renter', leaseStart: free }); await r.waitForURL(/\/lease\?sent=1/);
  const appId = r.url().split('/')[4];
  log('early start refused');

  // Sending the contract hides it again, and the current tenant's unit stays occupied
  await o.goto(base + '/dashboard/applications'); await o.click('button:has-text("Approve")'); await o.locator('text=Approved').first().waitFor();
  await o.goto(`${base}/applications/${appId}/contract/edit`); await o.click('button:has-text("Save and send to renter")'); await o.waitForURL(/saved=sent-unpublished/);
  assert((await search(name)).includes('1 place found'), 'hidden after the contract');
  await o.goto(url); t = await main(o);
  assert(/Occupied\s*1/.test(t) && !t.includes('Listed · '), 'still occupied');
  log('contract hides it');

  // Standalone listing: post, change through the edit form, hide, relist
  const title = `Bahay ${stamp}`;
  await o.goto(base + '/dashboard/properties/new'); await o.fill('input[name=title]', title); await o.fill('input[name=monthlyRentPhp]', '20000');
  await o.fill('input[name=city]', 'Pasig'); await o.fill('input[name=province]', 'Metro Manila'); await o.fill('input[name=availableFrom]', day(2));
  await o.click('button:has-text("Publish listing")'); await o.waitForURL('**/dashboard?saved=published');
  assert((await search(title)).includes(`Available ${nice(day(2))}`), 'vacant listing with a later date shows it too');
  const row = o.locator('li', { hasText: title });
  await row.locator('button:has-text("Occupied, available from")').click(); await row.locator('input[type=date]').fill(day(-1)); await row.locator('button:text-is("Post")').click();
  await row.locator("text=can't be in the past").waitFor();
  await row.locator('input[type=date]').fill(free); await row.locator('button:text-is("Post")').click(); await row.locator(`text=Listed, free from ${nice(free)}`).waitFor();
  await shot(o, 'occupied-dashboard');
  await row.locator('a:text-is("Edit")').click(); await o.waitForURL('**/edit'); assert(await o.inputValue('input[name=vacantFrom]') === free, 'edit form has the date');
  await o.fill('input[name=vacantFrom]', day(9)); await o.click('button:has-text("Save changes")'); await o.waitForURL('**/dashboard?saved=updated');
  assert((await search(title)).includes(`Available ${nice(day(9))}`), 'date changed');
  await row.locator('button:has-text("Hide from renters")').click(); await row.locator('button:has-text("Hide from renters")').waitFor({ state: 'detached' });
  assert((await search(title)).includes('0 places found'), 'hidden');
  await row.locator('button:has-text("Relist")').click(); await row.locator('text=Published').waitFor();
  assert((await search(title)).includes('1 place found'), 'relisted');
  await row.locator('a:text-is("Edit")').click(); await o.waitForURL('**/edit'); await o.fill('input[name=availableFrom]', ''); await o.click('button:has-text("Save changes")'); await o.waitForURL('**/dashboard?saved=updated');
  assert(!(await search(title)).includes('Available '), 'availability date can be cleared');
  log('standalone listing checked');

  // Dorm: only a full room can be posted, approving someone doesn't change the bed count
  const dorm = `Dormi ${stamp}`;
  await o.goto(base + '/dashboard/buildings/new'); await o.click('text=Dormitory / boarding house');
  await o.fill('input[name=name]', dorm); await o.fill('input[name=city]', 'Pasig'); await o.fill('input[name=province]', 'Metro Manila');
  await o.fill('input[name=floors]', '1'); await o.fill('input[name=unitsPerFloor]', '2'); await o.fill('input[name=bedsPerRoom]', '2'); await o.fill('input[name=monthlyRentPhp]', '3000');
  await o.click('button:has-text("Create building and rooms")'); await o.waitForURL(/created=2/);
  const room = (await o.locator('a:has(p:text-is("101"))').getAttribute('href')).split('/')[3];
  const pick = (u) => o.check(`input[aria-label="Select room ${u}"]`);
  await pick(101); await o.click('button:has-text("Mark full")'); await o.locator('text=2/2 beds').waitFor();
  await pick(101); await pick(102); await o.fill('label:has-text("Occupied, available from") input', free); await o.click('button:text-is("Post")');
  await o.locator('text=Skipped 102').waitFor();
  t = await search(dorm); assert(t.includes('1 place found') && t.includes('1 bed opening up'), 'full room posted');
  const url2 = o.url().split('?')[0];
  await r.goto(await getApplyLink(o, base, room)); await fillLease(r, { name: 'Rico Renter', leaseStart: free }); await r.waitForURL(/\/lease\?sent=1/);
  await o.goto(base + '/dashboard/applications?property=' + room); await o.click('button:has-text("Approve")'); await o.locator('text=Approved').first().waitFor();
  await o.click('button:has-text("Reject")'); await o.locator('text=Not accepted').first().waitFor();
  await o.goto(url2); assert((await main(o)).includes('2/2 beds'), 'bed count unchanged');
  log('ALL OCCUPIED LISTING CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
