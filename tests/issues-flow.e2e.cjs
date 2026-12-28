// End-to-end check of issues: a renter with an approved lease or a confirmed stay raises one, the owner answers and resolves it.
// BASE=http://localhost:3000 node tests/issues-flow.e2e.cjs
// Note: Better Auth rate-limits sign-ups (3 per 10s per IP), so leave ~10s between test runs.
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
const { getApplyLink, fillLease } = require('./lib/lease.cjs');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };
const day = (n) => new Date(Date.now() + 8 * 36e5 + n * 864e5).toISOString().slice(0, 10);
(async () => {
  const base = process.env.BASE || 'http://localhost:3000';
  const shots = process.env.SHOTS;
  const stamp = Date.now();
  const title = `Mabini Apartment ${stamp}`;
  const b = await chromium.launch();
  const opts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 };
  const log = (...a) => console.log(...a);
  const shot = async (p, n) => {
    if (!shots) return;
    await p.waitForFunction(() => [...document.images].every((i) => i.complete));
    await p.screenshot({ path: `${shots}/${n}.png`, fullPage: true });
  };
  const person = async (name, email, role) => {
    const p = await (await b.newContext(opts)).newPage();
    p.on('pageerror', (e) => log('PAGEERROR', e.message));
    await p.goto(`${base}/signup${role ? `?role=${role}` : ''}`);
    await p.fill('#name', name); await p.fill('#email', `${email}${stamp}@example.com`); await p.fill('#password', 'password123');
    await p.check('input[name=consent]'); await p.click('button:has-text("Create account")');
    await p.waitForURL(role ? '**/dashboard' : '**/listings');
    return p;
  };
  const list = async (p, name, bnb) => {
    await p.goto(`${base}/dashboard/properties/new${bnb ? '?type=bnb' : ''}`);
    await p.fill('input[name=title]', name); await p.fill('input[name=city]', 'Baguio'); await p.fill('input[name=province]', 'Benguet');
    await p.fill(`input[name=${bnb ? 'nightlyRatePhp' : 'monthlyRentPhp'}]`, bnb ? '2000' : '15000');
    await p.click('button:has-text("Publish listing")'); await p.waitForURL('**/dashboard?saved=published');
    return (await p.locator(`a:has-text("${name}")`).getAttribute('href')).split('/').pop();
  };

  // Before approval, a renter can't raise anything
  const o = await person('Liza Reyes', 'iowner', 'owner');
  const id = await list(o, title);
  const r = await person('Paolo Garcia', 'irenter');
  await r.goto(await getApplyLink(o, base, id));
  await fillLease(r, { name: 'Paolo Garcia' }); await r.waitForURL(/\/lease\?sent=1/);
  await r.goto(`${base}/issues/new?property=${id}`);
  assert(await r.locator('form textarea').count() === 0, 'no issue form before approval');
  await o.goto(base + '/dashboard/applications'); await o.click('button:has-text("Approve")'); await o.locator('text=Prepare contract').waitFor();
  log('approval needed first');

  // The renter reports an urgent leak with a phone-sized photo, which is scaled down before upload
  await r.goto(base + '/applications'); await r.click('text=Report an issue'); await r.waitForURL('**/issues/new?**');
  const png = Buffer.from(await r.evaluate(async () => {
    const c = new OffscreenCanvas(4000, 3000), x = c.getContext('2d');
    for (let i = 0; i < 3000; i++) { x.fillStyle = `hsl(${i * 7 % 360} 40% ${30 + i % 40}%)`; x.fillRect(i * 131 % 4000, i * 71 % 3000, 300, 200); }
    return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())];
  }));
  const photo = { name: 'sink.png', mimeType: 'image/png', buffer: png };
  await r.selectOption('select[name=category]', 'plumbing');
  await r.fill('input[name=title]', 'Kitchen sink is leaking'); await r.fill('textarea[name=description]', '   ');
  await r.setInputFiles('input[name=photos]', Array(6).fill(photo)); await r.locator('text=Choose up to 5 photos.').waitFor();
  await r.setInputFiles('input[name=photos]', photo);
  await r.locator('form img').waitFor(); await r.check('input[name=urgent]');
  const send = r.locator('button:has-text("Send to the owner")');
  await send.click(); await r.locator('text=Describe the issue or request.').waitFor();
  assert(await r.inputValue('input[name=title]') === 'Kitchen sink is leaking', 'answers kept after an error');
  await r.fill('textarea[name=description]', 'Water drips under the sink since last night.\nI am home after 5 PM.');
  await shot(r, 'issue-form');
  await send.click(); await r.waitForURL(/\/issues\/[0-9a-f-]+\?sent=1/);
  const url = r.url().split('?')[0];
  const width = await r.locator('ul img').evaluate(async (i) => { await i.decode(); return i.naturalWidth; });
  assert(width === 1600, 'photo scaled down, got ' + width);
  assert(await r.locator('button:has-text("Mark in progress")').count() === 0, 'only the owner can start work');
  log('issue raised with a photo');

  // The owner is told, replies, and starts work
  await o.goto(base + '/dashboard'); assert((await o.innerText('main')).includes('1 new issue from your renters · 1 urgent'), 'dashboard banner');
  await o.click('text=See issues'); await o.waitForURL('**/dashboard/issues');
  assert((await o.innerText('main')).includes('Paolo Garcia'), 'owner list shows who raised it');
  await o.click('text=Kitchen sink is leaking'); await o.waitForURL(url);
  // A second owner tab goes stale when the first one starts work
  const o2 = await o.context().newPage(); await o2.goto(url);
  await o.click('button:has-text("Mark in progress")'); await o.locator('text=You started working on this').waitFor();
  await o2.click('button:has-text("Mark in progress")'); await o2.locator('text=just changed this issue').waitFor();
  await o.click('button:has-text("Send reply")'); await o.locator('text=Write a reply or attach a photo.').waitFor();
  await o.fill('textarea[name=body]', 'A plumber will come tomorrow at 6 PM.'); await o.click('button:has-text("Send reply")');
  await o.locator('li:has-text("A plumber will come tomorrow")').waitFor();
  assert(await o.inputValue('textarea[name=body]') === '', 'reply box cleared');
  log('owner replied');

  // The renter sees it and answers; the owner resolves; the renter reopens, then resolves
  await r.goto(base + '/issues'); assert((await r.innerText('main')).includes('The owner replied'), 'renter list shows the reply');
  await shot(r, 'issues-renter');
  await r.goto(url); assert((await r.innerText('main')).includes('Liza Reyes started working on this'), 'renter sees progress');
  await r.fill('textarea[name=body]', 'Thank you, I will be home.'); await r.click('button:has-text("Send reply")'); await r.locator('li:has-text("I will be home")').waitFor();
  await o.goto(base + '/dashboard/issues'); assert((await o.innerText('main')).includes('New reply'), 'owner list shows the reply');
  await o.goto(url); await shot(o, 'issue-owner');
  await o.click('button:has-text("Mark as resolved")'); await o.locator('button:has-text("Reopen")').waitFor();
  await r.reload(); await r.click('button:has-text("Reopen")'); await r.click('button:has-text("Mark as resolved")'); await r.locator('button:has-text("Reopen")').waitFor();
  await o.goto(base + '/dashboard'); assert(await o.locator('text=See issues').count() === 0, 'no banner once resolved');
  log('resolved and reopened');

  // A confirmed guest can raise an issue about the stay only; nobody else can open either issue
  const o3 = await person('Rosa Mabini', 'ihost', 'owner');
  const stay = await list(o3, `Casa ${stamp}`, true);
  assert((await o3.goto(url)).status() === 404, 'another owner gets a 404');
  await o3.goto(base + '/dashboard/issues'); assert((await o3.innerText('main')).includes('No issues'), "another owner's list is empty");
  await b.newContext(opts).then(async (c) => { const p = await c.newPage(); await p.goto(url); assert(p.url().includes('/login'), 'login needed'); });
  await new Promise((ok) => setTimeout(ok, 10000)); // sign-up rate limit
  const g = await person('Ana Cruz', 'iguest');
  await g.goto(`${base}/listings/${stay}/book?in=${day(0)}&out=${day(2)}&guests=1`);
  for (const [k, v] of Object.entries({ fullName: 'Ana Cruz', contactNumber: '0917 222 3333', address: 'Cebu City', idType: 'Passport', idNumber: 'P1' })) await g.fill(`input[name=${k}]`, v);
  await g.check('input[name=agree]'); await g.fill('input[name=signedName]', 'Ana Cruz');
  await g.click('button:has-text("Sign and send booking request")'); await g.waitForURL(/\/bookings\/.*sent=1/);
  assert(await g.locator('text=Report an issue').count() === 0, 'no issue link before the booking is confirmed');
  await o3.goto(g.url().split('?')[0]); await o3.click('button:has-text("Confirm booking")'); await o3.locator('text=HOST · signed').waitFor();
  await g.reload(); await g.click('text=Report an issue'); await g.waitForURL('**/issues/new?**');
  assert(await g.locator('select[name=propertyId] option').count() === 1, 'only their own stay is offered');
  // Posting another unit's id is refused
  await g.locator('select[name=propertyId] option').evaluate((el, v) => { el.value = v; }, id);
  await g.selectOption('select[name=category]', 'request'); await g.fill('input[name=title]', 'Extra towels'); await g.fill('textarea[name=description]', 'Two more, please.');
  await g.click('button:has-text("Send to the owner")'); await g.locator("text=Choose a place you're renting.").waitFor();
  await g.locator('select[name=propertyId] option').evaluate((el, v) => { el.value = v; }, stay);
  await g.click('button:has-text("Send to the owner")'); await g.waitForURL(/\/issues\/.*sent=1/);
  await o3.goto(base + '/dashboard/issues'); assert((await o3.innerText('main')).includes('Extra towels'), 'host sees the request');
  log('guest request and privacy checked');

  // Deleting the listing removes its issues
  await o.goto(base + '/dashboard'); await o.click('button:has-text("Delete")'); await o.click('button:has-text("Confirm delete")');
  await o.locator(`a:has-text("${title}")`).waitFor({ state: 'detached' });
  assert((await r.goto(url)).status() === 404, 'issue gone with the listing');
  log('ALL ISSUE CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
