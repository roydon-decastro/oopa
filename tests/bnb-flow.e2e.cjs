// End-to-end check of bed and breakfast units: nightly price, booking, agreement, confirming, overlaps, blocking, cancelling.
// BASE=http://localhost:3000 node tests/bnb-flow.e2e.cjs
// Note: Better Auth rate-limits sign-ups (3 per 10s per IP), so leave ~10s between test runs.
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };
const day = (n) => new Date(Date.now() + 8 * 36e5 + n * 864e5).toISOString().slice(0, 10);
(async () => {
  const base = process.env.BASE || 'http://localhost:3000';
  const shots = process.env.SHOTS;
  const stamp = Date.now();
  const title = `Casa Almusal ${stamp}`;
  const b = await chromium.launch();
  const opts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 };
  const log = (...a) => console.log(...a);
  const shot = (p, n) => (shots ? p.screenshot({ path: `${shots}/${n}.png`, fullPage: true }) : null);
  const person = async (name, email, role) => {
    const p = await (await b.newContext(opts)).newPage();
    p.on('pageerror', (e) => log('PAGEERROR', e.message));
    await p.goto(`${base}/signup${role ? `?role=${role}` : ''}`);
    await p.fill('#name', name); await p.fill('#email', `${email}${stamp}@example.com`); await p.fill('#password', 'password123');
    await p.check('input[name=consent]'); await p.click('button:has-text("Create account")');
    await p.waitForURL(role ? '**/dashboard' : '**/listings');
    return p;
  };
  const book = async (p, id, from, to, guests, name, others = []) => {
    await p.goto(`${base}/listings/${id}`);
    await p.fill('input[aria-label="Check-in"]', day(from)); await p.fill('input[aria-label="Check-out"]', day(to));
    await p.selectOption('select[aria-label="Guests"]', String(guests));
    await p.getByRole('link', { name: /^Book \d+ night/ }).click(); await p.waitForURL('**/book?**');
    await p.fill('input[name=fullName]', name); await p.fill('input[name=contactNumber]', '0917 222 3333');
    await p.fill('input[name=address]', '8 Session Road, Baguio City'); await p.fill('input[name=idType]', 'Passport'); await p.fill('input[name=idNumber]', 'P1234567A');
    if (others.length) await p.fill('textarea[name=otherGuests]', others.join('\n'));
    await p.check('input[name=agree]'); await p.fill('input[name=signedName]', name);
  };
  const send = (p) => p.click('button:has-text("Sign and send booking request")');

  // Host adds a B&B: ₱2,500 a night, ₱500 cleaning, ₱1,000 down, ₱2,000 deposit, 2 to 7 nights, 3 guests
  const h = await person('Rosa Mabini', 'bhost', 'owner');
  await h.goto(base + '/dashboard/properties/new?type=bnb');
  assert(await h.locator('input[name=monthlyRentPhp]').count() === 0, 'no monthly rent on a B&B form');
  await h.fill('input[name=title]', title); await h.fill('input[name=city]', 'Baguio'); await h.fill('input[name=province]', 'Benguet');
  await h.fill('input[name=nightlyRatePhp]', '2500'); await h.fill('input[name=cleaningFeePhp]', '500');
  await h.fill('input[name=downPaymentPhp]', '1000'); await h.fill('input[name=depositPhp]', '2000');
  await h.fill('input[name=minNights]', '2'); await h.fill('input[name=maxNights]', '7'); await h.fill('input[name=maxGuests]', '3');
  await h.fill('textarea[name=stayHouseRules]', 'Quiet hours from 10 PM.\nNo shoes inside.');
  await shot(h, 'bnb-form');
  await h.click('button:has-text("Publish listing")'); await h.waitForURL('**/dashboard?saved=published');
  const row = h.locator('li', { hasText: title });
  assert((await row.innerText()).includes('₱2,500/night') && await row.locator('button:has-text("Mark occupied"), button:has-text("Application link")').count() === 0, 'dashboard row');
  const id = (await row.locator(`a:has-text("${title}")`).getAttribute('href')).split('/').pop();
  log('B&B listed');

  // Two guests want overlapping dates; both may ask, only one can be confirmed
  const g1 = await person('Ana Reyes', 'bguest1');
  const g2 = await person('Ben Lim', 'bguest2');
  await g1.goto(`${base}/listings/${id}`);
  await g1.fill('input[aria-label="Check-in"]', day(10)); await g1.fill('input[aria-label="Check-out"]', day(11));
  await g1.locator('text=The minimum stay is 2 nights.').waitFor();
  await book(g1, id, 10, 13, 2, 'Ana Reyes', ['Carlo Reyes']);
  const text = await g1.locator('[aria-label="Short-stay agreement"]').innerText();
  for (const s of ['ANA REYES', 'ROSA MABINI', 'THREE (3) NIGHTS', '(₱2,500.00)', 'EIGHT THOUSAND PESOS ONLY (₱8,000.00)', 'SEVEN THOUSAND PESOS ONLY (₱7,000.00)', 'Carlo Reyes', 'a. Quiet hours from 10 PM.', 'two (2) guests', 'three (3) days before', 'keep, the down payment', 'Passport P1234567A', '2:00 PM', 'not a contract of lease'])
    assert(text.includes(s), 'agreement has: ' + s);
  assert(!/\[[A-Z ]+\]/.test(text) && !text.includes('____'), 'every blank filled');
  await shot(g1, 'bnb-book');
  await g1.fill('input[name=signedName]', 'Someone Else'); await send(g1);
  await g1.locator('text=type your full name exactly').waitFor();
  assert(await g1.inputValue('input[name=idNumber]') === 'P1234567A', 'answers kept after an error');
  await g1.fill('input[name=signedName]', 'Ana Reyes'); await send(g1); await g1.waitForURL(/\/bookings\/.*sent=1/);
  const b1 = new URL(g1.url()).pathname;
  assert((await g1.innerText('main')).includes('not in effect'), 'agreement not in effect yet');
  await book(g2, id, 12, 15, 1, 'Ben Lim'); await send(g2); await g2.waitForURL(/\/bookings\/.*sent=1/);
  const b2 = new URL(g2.url()).pathname;
  assert((await g2.goto(base + b1)).status() === 404, "a guest can't open someone else's booking");
  log('requests sent');

  await h.goto(base + '/dashboard');
  await h.click('text=2 booking requests need your answer >> a');
  await h.waitForURL('**/dashboard/bookings');
  // Have the second request open before the first is confirmed, so the confirm button is stale
  const h2 = await h.context().newPage(); await h2.goto(base + b2);
  await h.goto(base + b1); assert((await h.innerText('main')).includes('P1234567A'), 'host sees the guest ID');
  await h.click('button:has-text("Confirm booking")'); await h.locator('text=HOST · signed').waitFor();
  await h2.click('button:has-text("Confirm booking")'); await h2.locator('text=already booked or blocked').waitFor();
  await h2.reload(); assert(await h2.locator('button:has-text("Confirm booking")').count() === 0, 'no confirm for a clashing request');
  await h2.click('button:has-text("Decline")'); await h2.locator('text=Declined').first().waitFor();
  await shot(h, 'bnb-booking');
  log('double booking refused');

  // Booked nights are closed; the check-out day is free for the next arrival
  await g2.goto(`${base}/listings/${id}`);
  await g2.fill('input[aria-label="Check-in"]', day(11)); await g2.fill('input[aria-label="Check-out"]', day(14));
  await g2.locator('text=Some of those nights are already booked').waitFor();
  await shot(g2, 'bnb-listing');
  assert(!(await g2.content()).includes('Ana Reyes'), "other guests' names stay private");
  await g2.goto(`${base}/listings/${id}/book?in=${day(11)}&out=${day(14)}&guests=1`);
  await g2.locator("text=Those dates don't work").waitFor();
  await book(g2, id, 13, 15, 1, 'Ben Lim');
  // The host raises the price while the guest is reading
  await h.goto(`${base}/dashboard/properties/${id}/edit`); await h.fill('input[name=nightlyRatePhp]', '2600');
  await h.click('button:has-text("Save changes")'); await h.waitForURL('**/dashboard?saved=updated');
  await send(g2); await g2.locator('text=just changed the price or terms').waitFor();
  await book(g2, id, 13, 15, 1, 'Ben Lim'); await send(g2); await g2.waitForURL(/\/bookings\/.*sent=1/);
  assert((await g2.innerText('main')).includes('₱5,700'), 'new price used');
  await g1.goto(base + b1); assert((await g1.innerText('main')).includes('₱8,000'), 'signed price unchanged');
  log('calendar and price changes checked');

  // The type can't change while a stay is confirmed; blocking closes dates; cancelling frees them
  await h.goto(`${base}/dashboard/properties/${id}/edit`); await h.selectOption('select[name=type]', 'condo'); await h.fill('input[name=monthlyRentPhp]', '20000');
  await h.click('button:has-text("Save changes")'); await h.locator('text=still has confirmed bed and breakfast bookings').waitFor();
  await h.goto(base + '/dashboard'); await row.locator('button:has-text("Delete")').click(); await row.locator('button:has-text("Confirm delete")').click();
  await row.locator('text=Cancel those bookings first').waitFor();
  await h.goto(base + '/dashboard/bookings');
  const block = async (from, to) => { await h.fill('input[name=from]', day(from)); await h.fill('input[name=to]', day(to)); await h.click('button:has-text("Block dates")'); };
  await block(12, 12); await h.locator('text=Some of those nights are already booked or blocked').waitFor();
  await block(20, 21); await h.locator('text=Dates blocked.').waitFor(); await h.locator('button:has-text("Unblock")').waitFor();
  await shot(h, 'bnb-bookings');
  await g2.goto(`${base}/listings/${id}/book?in=${day(21)}&out=${day(23)}&guests=1`); await g2.locator("text=Those dates don't work").waitFor();
  await h.click('button:has-text("Unblock")'); await h.locator('button:has-text("Unblock")').waitFor({ state: 'detached' });
  await g1.click('button:has-text("Cancel booking")'); await g1.click('button:has-text("Yes, cancel it")'); await g1.locator('text=This booking was cancelled.').waitFor();
  await g2.goto(`${base}/listings/${id}/book?in=${day(10)}&out=${day(13)}&guests=1`); await g2.locator('text=Short-stay agreement').first().waitFor();
  log('blocking and cancelling checked');

  // The host's own agreement wording is used for the next booking, and the lease template is untouched
  await h.goto(base + '/dashboard/contract-template?type=bnb');
  const area = h.locator('textarea[aria-label="Contract template"]');
  await area.fill((await area.inputValue()).replace('1. **NATURE OF THE STAY.**', '1. **ROSA HOUSE CLAUSE.**'));
  await shot(h, 'bnb-template');
  await h.click('button:has-text("Save my template")'); await h.locator('text=Your next bookings will use this agreement.').waitFor();
  await g2.reload(); assert((await g2.innerText('main')).includes('ROSA HOUSE CLAUSE'), 'own agreement used');
  await h.goto(base + '/dashboard/contract-template'); assert((await area.inputValue()).includes('CONTRACT OF LEASE'), 'lease template untouched');

  // Search: nightly prices are never mixed with monthly ones
  const found = async (qs) => (await (g2.goto(`${base}/listings?city=${encodeURIComponent(title)}&${qs}`)), (await g2.innerText('main')).includes('1 place found'));
  assert(await found('type=bnb&max=3000') && !(await found('type=bnb&max=2000')) && !(await found('max=3000')) && await found('sort=price_asc'), 'search by nightly price');
  log('agreement template and search checked');

  // A unit in a building becomes a B&B, and back again with its lease settings intact
  await h.goto(base + '/dashboard/buildings/new');
  await h.fill('input[name=name]', `Pension ${stamp}`); await h.fill('input[name=city]', 'Baguio'); await h.fill('input[name=province]', 'Benguet');
  await h.fill('input[name=floors]', '1'); await h.fill('input[name=unitsPerFloor]', '3'); await h.fill('input[name=monthlyRentPhp]', '9000');
  await h.click('button:has-text("Create building and units")'); await h.waitForURL(/created=3/);
  const url = h.url().split('?')[0];
  await h.check('input[aria-label="Select unit 103"]'); await h.click('button:has-text("Mark occupied")');
  await h.waitForFunction(() => /Occupied\s*1/.test(document.body.innerText));
  await h.check('input[aria-label="Select unit 102"]'); await h.check('input[aria-label="Select unit 103"]');
  await h.fill('input[aria-label="Price per night"]', '1800'); await h.click('button:has-text("Use as B&B")');
  await h.locator('text=1 unit is now bed and breakfast').waitFor(); assert((await h.innerText('main')).includes('Skipped 103'), 'occupied unit skipped');
  const card = h.locator('a:has(p:text-is("102"))');
  assert((await card.innerText()).includes('₱1,800/night') && /Occupancy\s*50%/.test(await h.innerText('main')), 'grid shows the B&B and leaves it out of occupancy');
  await h.check('input[aria-label="Select unit 102"]'); await h.click('button:has-text("List as vacant")');
  await h.locator('text=Open for bookings').waitFor();
  await shot(h, 'bnb-grid');
  await g2.goto(url.replace('/dashboard', '')); assert((await g2.innerText('main')).includes('₱1,800/night'), 'public building page');
  await card.click(); await h.waitForURL('**/edit');
  await h.selectOption('select[name=type]', 'apartment');
  assert(await h.inputValue('input[name=monthlyRentPhp]') === '9000', 'monthly rent kept');
  await h.click('button:has-text("Save changes")'); await h.waitForURL(/saved=1/);
  assert((await card.innerText()).includes('₱9,000'), 'back to monthly');
  log('ALL BED AND BREAKFAST CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
