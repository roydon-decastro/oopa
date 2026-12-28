// End-to-end check of utility bills: the owner's bill settings, what the renter sees, the PDF, previous balances,
// marking as paid and confirming, and who can see which bill.
// BASE=http://localhost:3000 node tests/bills-flow.e2e.cjs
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
  const title = `Sampaguita Residences ${stamp}`;
  const b = await chromium.launch();
  const log = (...a) => console.log(...a);
  const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png`, fullPage: true });
  const text = (p) => p.innerText('main');
  const person = async (name, email, role) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => log('PAGEERROR', e.message));
    await p.goto(`${base}/signup${role ? `?role=${role}` : ''}`);
    await p.fill('#name', name); await p.fill('#email', `${email}${stamp}@example.com`); await p.fill('#password', 'password123');
    await p.check('input[name=consent]'); await p.click('button:has-text("Create account")');
    await p.waitForURL(role ? '**/dashboard' : '**/listings');
    return p;
  };
  const o = await person('Mila Cruz', 'bowner', 'owner');
  await o.goto(base + '/dashboard/properties/new');
  await o.fill('input[name=title]', title); await o.fill('input[name=city]', 'Manila'); await o.fill('input[name=province]', 'Metro Manila');
  await o.fill('input[name=monthlyRentPhp]', '15000');
  await o.selectOption('select[name=electricityBilling]', 'submeter'); await o.fill('input[name=electricityRatePhp]', '12');
  await o.selectOption('select[name=waterBilling]', 'submeter'); await o.fill('input[name=waterRatePhp]', '53.4931');
  await o.click('button:has-text("Publish listing")'); await o.waitForURL('**/dashboard?saved=published');
  const id = (await o.locator(`a:has-text("${title}")`).getAttribute('href')).split('/').pop();
  const utilities = `${base}/dashboard/properties/${id}/utilities`;
  const read = async (utility, date, value) => {
    await o.goto(`${utilities}?date=${date}`);
    const form = o.locator('form', { has: o.locator(`input[name=utility][value=${utility}]`) });
    await form.locator(`input[name=reading_${id}]`).fill(String(value)); await form.locator('button:has-text("Save readings")').click();
    return form;
  };
  const saved = async (...a) => (await read(...a)).locator('text=Saved 1 reading').waitFor();
  const billLink = async (month, n = 0) => { await o.goto(utilities); return base + await o.locator('a[href^="/bills/"]').nth(n).getAttribute('href'); };

  // Settings: an error keeps what was typed
  await o.goto(base + '/dashboard/bills'); await o.click('text=Add your GCash or bank accounts'); await o.waitForURL('**/settings');
  await o.fill('[name=bank0]', 'GCash'); await o.fill('[name=number0]', '0900 000 0000'); await o.fill('[name=water_maintenancePct]', '5');
  await o.fill('[name=warning]', 'Please pay on or before the due date to avoid a penalty.'); await o.fill('[name=notes]', 'Water tank cleaning: every 1st Saturday.\nReconnection fee: ₱250 for Señor Niño St.');
  await o.click('button:has-text("Save settings")'); await o.locator('text=Enter the account name').waitFor();
  assert(await o.inputValue('[name=number0]') === '0900 000 0000', 'answers kept after an error');
  await o.fill('[name=name0]', 'Mila Cruz'); await o.click('button:has-text("Save settings")'); await o.locator('text=Saved.').waitFor();
  await o.reload(); assert(await o.inputValue('[name=water_maintenancePct]') === '5', 'settings saved');
  await shot(o, 'bill-settings');
  log('settings saved');

  // Readings from before the renter moved in
  await saved('water', day(-90), 360); await saved('water', day(-61), 365);
  const before = await billLink();

  const r = await person('Jason Reyes', 'brenter');
  await r.goto(base + '/bills'); assert((await text(r)).includes('No bills yet'), 'empty');
  await r.goto(await getApplyLink(o, base, id)); await fillLease(r, { name: 'Jason Reyes' }); await r.waitForURL(/\/lease\?sent=1/);
  const app = r.url().match(/applications\/([0-9a-f-]+)/)[1];
  await r.goto(base + '/bills'); assert((await text(r)).includes('No bills yet'), 'nothing before approval');
  await o.goto(base + '/dashboard/applications'); await o.click('button:has-text("Approve")'); await o.locator('a:has-text("Move-in checklist")').waitFor();
  // Moved in 60 days ago, says the move-in checklist
  await o.goto(`${base}/applications/${app}/checklist/move-in/edit`); await o.fill('input[type=date]', day(-60));
  await o.click('button:has-text("Mark the rest as good")'); await o.getByLabel(/Electricity reading/).fill('1000'); await o.getByLabel(/Water reading/).fill('371.54');
  await o.click('button:has-text("Send to Jason Reyes")'); await o.waitForURL('**/checklist/move-in?saved=sent**');

  await saved('water', day(-30), 379.51); // 7.97 m³ × 53.4931 = 426.34, + 5% = 447.66
  const first = await billLink();
  await r.goto(base + '/bills'); let t = await text(r);
  assert(t.includes('₱447.66') && t.includes('379.51') && t.includes('371.54'), 'renter sees the bill and readings: ' + t);
  assert(!t.includes('365') && !t.includes('360'), 'not the readings from before');
  assert((await r.goto(before)).status() === 404 && (await r.request.get(before + '/pdf')).status() === 404, "an earlier renter's bill stays private");
  await r.goto(first); t = await text(r);
  assert(['Water Bill', 'Jason Reyes', '7.97', '426.34', '21.32', 'PHP 447.66', '0900 000 0000', 'to avoid a penalty', 'Overdue'].every((x) => t.includes(x)), 'bill contents: ' + t);
  const pdf = await r.request.get(first + '/pdf'); const body = await pdf.body();
  assert(pdf.status() === 200 && pdf.headers()['content-type'] === 'application/pdf' && body.subarray(0, 5).toString() === '%PDF-', 'pdf');
  if (process.env.PDF) require('fs').writeFileSync(process.env.PDF, body);
  const [dl] = await Promise.all([r.waitForEvent('download'), r.click('text=Download PDF')]); assert(/^water-bill-.*\.pdf$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  log('renter sees and downloads their own bill only');

  // The next bill carries the unpaid one; a page opened before the total changed can't be used to pay
  await saved('water', day(-1), 385); // 5.49 × 53.4931 = 293.68, + 5% 14.68 = 308.36; with 447.66 = 756.02
  const second = await billLink();
  await r.goto(base + '/bills'); t = await text(r); assert(t.includes('₱756.02') && t.includes('Added to your newest bill'), 'balance carried: ' + t);
  await shot(r, 'bills-renter');
  await r.goto(second); assert((await text(r)).includes('Includes ₱447.66 from 1 earlier unpaid bill'), 'explained');
  await shot(r, 'bill-page');
  await saved('water', day(-1), 386);
  await r.click('button:has-text("I\'ve paid")'); await r.locator('text=This bill just changed').waitFor();
  await saved('water', day(-1), 385); await r.reload();
  await r.fill('input[placeholder^="e.g. GCash"]', 'GCash ref 123'); await r.click('button:has-text("I\'ve paid ₱756.02")'); await r.locator('text=You marked this as paid').waitFor();
  assert(await r.locator('button:has-text("Confirm")').count() === 0, "the renter can't confirm");
  await r.goto(first); assert((await text(r)).includes('Paid together with'), 'both marked');

  // Paid readings are locked; saving the same one again is fine
  await (await read('water', day(-1), 390)).locator('text=already marked as paid').waitFor(); await saved('water', day(-1), 385);

  // Not received, marked again, undone, marked again, confirmed
  await o.goto(base + '/dashboard'); assert((await text(o)).includes('1 utility bill payment to confirm'), 'dashboard notice');
  await o.click('text=Review it'); await o.waitForURL('**/dashboard/bills'); assert((await text(o)).includes('GCash ref 123'), 'how they paid');
  await shot(o, 'bills-owner');
  await o.click('button:has-text("Not received")'); await o.locator('section[aria-label="Unpaid"] button').waitFor();
  await r.goto(second); assert((await text(r)).includes("The owner said the payment hadn't arrived"), 'renter is told');
  await r.click('button:has-text("I\'ve paid")'); await r.click('button:has-text("Undo")'); await r.locator('button:has-text("I\'ve paid")').click(); await r.locator('text=You marked this as paid').waitFor();
  await o.reload(); await o.click('button:has-text("Confirm payment received")'); await o.locator('section[aria-label="Paid"]').waitFor();
  await r.reload(); t = await text(r); assert(t.includes('The owner confirmed the payment') && t.includes('PAID') && t.includes('PHP 756.02'), 'paid bill keeps its total');
  assert(await r.locator('button:has-text("Undo")').count() === 0, 'locked for the renter');
  await r.goto(base + '/bills'); assert((await text(r)).includes('Nothing to pay right now'), 'all paid');
  log('marked, rejected, marked again and confirmed');

  // The owner records cash
  await saved('electricity', day(-1), 1100); await o.goto(base + '/dashboard/bills'); await o.click('button:has-text("Record as paid")'); await o.locator('section[aria-label="Paid"] li:has-text("Electricity")').waitFor();

  // Nobody else can see them, and the next renter doesn't get this one's bills
  const x = await person('Rosa Mabini', 'bother', 'owner'); assert((await x.goto(second)).status() === 404 && (await x.request.get(second + '/pdf')).status() === 404, 'another owner');
  const anon = await b.newContext(); assert((await anon.request.get(second + '/pdf')).status() === 404, 'logged out');
  await o.goto(`${base}/dashboard`); if (await o.locator('button:has-text("Relist")').count()) await o.click('button:has-text("Relist")');
  await new Promise((s) => setTimeout(s, 10500));
  const n = await person('Paolo Garcia', 'bnext'); await n.goto(await getApplyLink(o, base, id)); await fillLease(n, { name: 'Paolo Garcia', leaseStart: day(0) }); await n.waitForURL(/\/lease\?sent=1/);
  await o.goto(base + '/dashboard/applications'); await o.click('button:has-text("Approve")'); await o.locator('button:has-text("Approve")').waitFor({ state: 'detached' });
  assert((await n.goto(second)).status() === 404, 'next renter cannot open it');
  await n.goto(base + '/bills'); assert(!(await text(n)).includes('385'), 'nor its reading');
  await r.goto(second); assert((await text(r)).includes('PHP 756.02'), 'the first renter keeps their history');
  log('ALL BILL CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
