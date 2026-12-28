// End-to-end check of uneven floors, commercial units, deleting / delisting units and adding floors.
// BASE=http://localhost:3000 node tests/floors-flow.e2e.cjs
// Note: Better Auth rate-limits sign-ups (3 per 10s per IP), so leave ~10s between test runs.
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
const { getApplyLink, fillLease } = require('./lib/lease.cjs');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };
(async () => {
  const base = process.env.BASE || 'http://localhost:3000';
  const shots = process.env.SHOTS;
  const stamp = Date.now();
  const name = `Plaza Mixta ${stamp}`;
  const b = await chromium.launch();
  const opts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 };
  const log = (...a) => console.log(...a);
  const o = await (await b.newContext(opts)).newPage();
  o.on('pageerror', (e) => log('PAGEERROR', e.message));
  const shot = (p, n) => (shots ? p.screenshot({ path: `${shots}/${n}.png`, fullPage: true }) : null);
  const unit = (u) => o.locator(`p:text-is("${u}")`);
  const text = (re) => o.waitForFunction((r) => new RegExp(r).test(document.body.innerText), re);

  await o.goto(base + '/signup?role=owner');
  await o.fill('#name', 'Lito Cruz'); await o.fill('#email', `fowner${stamp}@example.com`); await o.fill('#password', 'password123');
  await o.check('input[name=consent]'); await o.click('button:has-text("Create account")'); await o.waitForURL('**/dashboard');

  // Floor 1: 1 home + 2 shops. Floor 2: 5 homes. Floor 3: 3 homes.
  await o.goto(base + '/dashboard/buildings/new');
  await o.fill('input[name=name]', name);
  await o.fill('input[name=city]', 'Cebu City'); await o.fill('input[name=province]', 'Cebu');
  await o.fill('input[name=floors]', '3');
  await o.check('label:has-text("Some floors are different") input');
  await o.fill('input[aria-label="Residential units on floor 1"]', '1');
  await o.fill('input[aria-label="Commercial units on floor 1"]', '2');
  await o.fill('input[aria-label="Residential units on floor 3"]', '3');
  assert((await o.textContent('form')).includes('9 units and 2 commercial units'), 'preview counts');
  await o.fill('input[name=commercialRentPhp]', '35000');
  await o.fill('input[name=monthlyRentPhp]', '9500');
  await shot(o, 'floors-form');
  await o.click('button:has-text("Create building and units")');
  await o.waitForURL(/created=11/);
  const url = o.url().split('?')[0];
  const id = url.split('/').pop();
  assert(await unit('205').count() === 1 && await unit('303').count() === 1 && await unit('304').count() === 0, 'uneven floors');
  assert(await o.locator('p:text-is("Commercial")').count() >= 2, 'commercial badges');
  log('uneven + commercial building created');

  // Commercial unit 102 gets an application; 205 is occupied; both can't be deleted, 303 can
  await o.check('input[aria-label="Select unit 102"]'); await o.click('button:has-text("List as vacant")');
  await text('Vacant & listed\\s*1');
  const shopId = (await o.locator('a:has(p:text-is("102"))').getAttribute('href')).split('/')[3];
  const link = await getApplyLink(o, base, shopId);
  assert(await o.locator('input[name=bedrooms][type=number]').count() === 0, 'no bedrooms on commercial form');
  const r = await (await b.newContext(opts)).newPage();
  await r.goto(link);
  await r.click('text=Create an account');
  await r.fill('#name', 'Bea Store'); await r.fill('#email', `frenter${stamp}@example.com`); await r.fill('#password', 'password123');
  await r.check('input[name=consent]'); await r.click('button:has-text("Create account")'); await r.waitForURL('**' + new URL(link, base).pathname);
  await fillLease(r, { name: 'Bea Store' });
  await r.waitForURL(/\/lease\?sent=1/);
  await o.goto(url);
  await o.check('input[aria-label="Select unit 205"]'); await o.click('button:has-text("Mark occupied")');
  await text('Occupied\\s*1');
  for (const u of ['102', '205', '303']) await o.check(`input[aria-label="Select unit ${u}"]`);
  await o.click('button:text-is("Delete")'); await o.click('button:has-text("Yes, delete 3")');
  await o.locator('text=Deleted 1 unit. Kept 102, 205').waitFor();
  assert(await unit('303').count() === 0 && await unit('102').count() === 1 && await unit('205').count() === 1, 'only the empty unit deleted');
  log('delete keeps units with records');

  // Meter readings also protect a unit
  const id201 = (await o.locator('a:has(p:text-is("201"))').getAttribute('href')).split('/')[3];
  if (process.env.DATABASE_URL) {
    const { Client } = require('pg');
    const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    await c.query("insert into meter_reading (property_id, utility, reading_date, reading) values ($1, 'water', '2026-01-01', 5)", [id201]);
    await c.end();
    await o.check('input[aria-label="Select unit 201"]');
    await o.click('button:text-is("Delete")'); await o.click('button:has-text("Yes, delete 1")');
    await o.locator('text=Kept 201').waitFor();
    log('meter readings protect a unit');
  }

  // Not for rent: kept on record, out of the count
  await text('Units\\s*10');
  await o.check('input[aria-label="Select unit 301"]'); await o.click('button:has-text("Not for rent")');
  await text('Units\\s*9');
  assert(await unit('301').count() === 1, 'not-for-rent unit still on record');

  // Two floors added on top, each 2 homes + 1 shop; copies rents, starts unlisted
  await o.fill('input[name=count]', '2'); await o.fill('input[name=units]', '2'); await o.fill('input[name=commercial][type=number]', '1');
  await o.click('button:has-text("Add floors")');
  await unit('503').waitFor();
  assert((await o.locator('a:has(p:text-is("503"))').innerText()).includes('35,000'), 'new shop copies commercial rent');
  assert((await o.locator('a:has(p:text-is("401"))').innerText()).includes('9,500'), 'new home copies rent');
  await shot(o, 'floors-grid');
  log('floors added');

  // Emptying the top floor lets the owner remove it
  await o.check('label:has-text("Floor 5") input');
  await o.click('button:text-is("Delete")'); await o.click('button:has-text("Yes, delete 3")');
  await o.click('button:has-text("Remove floor 5")');
  await o.locator('text=next is floor 5').waitFor();
  log('top floor removed');

  // Public pages
  await r.goto(base + '/buildings/' + id);
  let main = await r.textContent('main');
  assert(main.includes('4 floors · 12 units') && main.includes('1 unit available') && main.includes('Commercial · 1 bath'), 'public building page: ' + main.slice(0, 400));
  await r.goto(base + `/listings?type=commercial&city=${encodeURIComponent(name)}`);
  main = await r.textContent('main');
  assert(main.includes('1 place found') && main.includes('Commercial Unit 102') && !main.includes('Studio'), 'commercial search');

  // The contract for a shop doesn't say residential only
  await o.goto(base + '/dashboard/applications');
  await o.locator('li', { hasText: 'Bea Store' }).locator('button:has-text("Approve")').click();
  await o.locator('li', { hasText: 'Bea Store' }).locator('text=Approved').waitFor();
  const appId = r.url() && (await (async () => { await r.goto(base + '/applications'); return r.locator('a[href*="/lease"]').first().getAttribute('href'); })()).split('/')[2];
  await o.goto(base + `/applications/${appId}/contract/edit`);
  const contract = await o.textContent('main');
  assert(contract.includes('lawful business of the LESSEE') && !contract.includes('residential purposes only'), 'commercial purpose clause');
  assert(await o.inputValue('input[aria-label="Unit being leased"]') === `Commercial Unit 102 of ${name}`, 'contract names the commercial unit');
  log('ALL FLOOR CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
