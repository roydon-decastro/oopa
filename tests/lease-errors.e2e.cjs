// End-to-end check that the lease application form keeps the renter's answers and marks what's wrong.
// Run against a running app: BASE=http://localhost:3000 node tests/lease-errors.e2e.cjs
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
const { getApplyLink } = require('./lib/lease.cjs');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };
(async () => {
  const base = process.env.BASE || 'http://localhost:3000';
  const shots = process.env.SHOTS;
  const stamp = Date.now();
  const log = (...a) => console.log(...a);
  const b = await chromium.launch();
  const ctxOpts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 };
  const signUp = async (name, email, query = '') => {
    const page = await (await b.newContext(ctxOpts)).newPage();
    await page.goto(base + '/signup' + query);
    await page.fill('#name', name); await page.fill('#email', email); await page.fill('#password', 'password123');
    await page.check('input[name=consent]'); await page.click('button:has-text("Create account")');
    await page.waitForURL((u) => u.pathname !== '/signup');
    return page;
  };

  const owner = await signUp('Liza Reyes', `owner${stamp}@example.com`, '?role=owner');
  await owner.goto(base + '/dashboard/properties/new');
  await owner.fill('input[name=title]', `Studio ${stamp}`);
  await owner.selectOption('select[name=type]', 'apartment');
  await owner.fill('textarea[name=description]', 'Quiet street near IT Park.');
  await owner.fill('input[name=monthlyRentPhp]', '18000');
  await owner.fill('input[name=barangay]', 'Lahug'); await owner.fill('input[name=city]', 'Cebu City'); await owner.fill('input[name=province]', 'Cebu');
  await owner.fill('input[name=maxOccupants]', '4');
  await owner.click('button:has-text("Publish listing")'); await owner.waitForURL('**/dashboard?saved=published');
  await owner.locator('li', { hasText: `Studio ${stamp}` }).locator('a[href*="/edit"]').first().click();
  await owner.waitForURL('**/edit');
  const link = await getApplyLink(owner, base, owner.url().split('/').at(-2));

  const r = await signUp('Paolo Garcia', `renter${stamp}@example.com`);
  await r.goto(link);
  const send = () => r.click('button:has-text("Send lease application")');
  const marked = () => r.locator('[aria-invalid=true]').evaluateAll((els) => els.map((e) => e.name));
  const same = (got, want, m) => assert(JSON.stringify(got) === JSON.stringify(want), `${m}: ${JSON.stringify(got)}`);
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

  // Some answers missing, some wrong. ID 1 and tenant 1 are left blank to check that errors land on the right row.
  const typed = {
    fullName: 'Paolo M. Garcia', nickname: 'Pao', contactNumbers: '0918 111 2222', religion: 'Catholic', address: '12 Mango Ave, Cebu City',
    id1_type: 'Passport', spouseName: 'Ana Garcia', employerAddress: 'Fuente Osmeña', emergencyName: 'Maria Garcia', leaseStart: day(-5),
    tenant1_name: 'Ben Garcia', tenant1_age: 'six', tenant1_work: 'Grade 1', signedName: 'Paolo Garcia',
  };
  await r.click('text=+ Add another tenant');
  for (const [k, v] of Object.entries(typed)) await r.fill(`input[name=${k}]`, v);
  await r.check('input[name=agree]');
  await send();
  await r.waitForSelector("text=Your application wasn't sent yet");
  for (const [k, v] of Object.entries(typed)) assert(await r.inputValue(`input[name=${k}]`) === v, `kept ${k}`);
  assert(await r.isChecked('input[name=agree]'), 'kept the tick');
  same(await marked(), ['id1_number', 'employerName', 'emergencyContact', 'leaseStart', 'tenant1_age', 'signedName'], 'marked answers');
  assert(await r.evaluate(() => document.activeElement.name) === 'id1_number', 'first problem is focused');
  for (const text of ['Enter the number of each ID.', "can't be in the past", 'age as a number', 'exactly as you wrote it', 'Fix the 6 answers marked in red']) {
    assert(await r.locator(`form >> text=${text}`).count() === 1, 'shows: ' + text);
  }
  if (shots) await r.screenshot({ path: shots + '/lease-errors.png', fullPage: true });
  log('answers kept and errors marked');

  // Correcting an answer clears its mark, and a second try with one problem left still keeps everything
  await r.fill('input[name=id1_number]', 'P1234567A');
  assert(!(await marked()).includes('id1_number'), 'mark cleared once edited');
  await r.fill('input[name=employerName]', 'Chong Hua Hospital'); await r.fill('input[name=emergencyContact]', '0917 555 0000');
  await r.fill('input[name=leaseStart]', day(14)); await r.fill('input[name=tenant1_age]', '6'); await r.fill('input[name=signedName]', 'Paolo M. Garcia');
  await r.uncheck('input[name=agree]');
  await send();
  await r.waitForSelector('text=Fix the answer marked in red');
  same(await marked(), ['agree'], 'only the tick is left');
  assert(await r.inputValue('input[name=employerName]') === 'Chong Hua Hospital', 'kept after the second try');

  await r.check('input[name=agree]');
  await send();
  await r.waitForURL(/\/applications\/[0-9a-f-]+\/lease\?sent=1/);
  const lease = await r.textContent('main');
  for (const v of ['Paolo M. Garcia', 'P1234567A', 'Ben Garcia', 'Chong Hua Hospital', 'Ana Garcia']) assert(lease.includes(v), 'sent ' + v);
  log('sent after fixing');

  // A completely blank form marks every required answer
  const r2 = await signUp('Nena Cruz', `blank${stamp}@example.com`);
  await r2.goto(link);
  await r2.fill('input[name=fullName]', '');
  await r2.click('button:has-text("Send lease application")');
  await r2.waitForSelector('text=Fix the 11 answers marked in red');
  await b.close();
  log('ALL PASSED');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
