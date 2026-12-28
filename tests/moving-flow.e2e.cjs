// End-to-end check of moving in and out: the owner's move-in checklist with meter readings and photos, the renter's
// answer, the move-out request and inspection time, and the move-out checklist with the final readings.
// BASE=http://localhost:3000 node tests/moving-flow.e2e.cjs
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
  const title = `Rizal Apartment ${stamp}`;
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
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => log('PAGEERROR', e.message));
    p.on('dialog', (d) => d.accept());
    await p.goto(`${base}/signup${role ? `?role=${role}` : ''}`);
    await p.fill('#name', name); await p.fill('#email', `${email}${stamp}@example.com`); await p.fill('#password', 'password123');
    await p.check('input[name=consent]'); await p.click('button:has-text("Create account")');
    await p.waitForURL(role ? '**/dashboard' : '**/listings');
    return p;
  };
  const text = (p) => p.innerText('main');
  const pick = (p, item, room, condition) => p.locator('fieldset', { has: p.locator(`legend:text-is("${item}, ${room}")`) }).locator(`label:has-text("${condition}")`).click();

  const o = await person('Liza Reyes', 'mowner', 'owner');
  await o.goto(base + '/dashboard/properties/new');
  await o.fill('input[name=title]', title); await o.fill('input[name=city]', 'Baguio'); await o.fill('input[name=province]', 'Benguet');
  await o.fill('input[name=monthlyRentPhp]', '15000'); await o.fill('input[name=bedrooms]', '2');
  await o.selectOption('select[name=electricityBilling]', 'submeter'); await o.fill('input[name=electricityRatePhp]', '12');
  await o.click('button:has-text("Publish listing")'); await o.waitForURL('**/dashboard?saved=published');
  const id = (await o.locator(`a:has-text("${title}")`).getAttribute('href')).split('/').pop();
  const bills = `${base}/dashboard/properties/${id}/utilities`;
  // A reading from before this renter
  await o.goto(`${bills}?date=${day(-40)}`); await o.fill(`input[name=reading_${id}]`, '1000'); await o.click('button:has-text("Save readings")'); await o.locator('text=Saved 1 reading').waitFor();

  const r = await person('Paolo Garcia', 'mrenter');
  await r.goto(await getApplyLink(o, base, id));
  await fillLease(r, { name: 'Paolo Garcia' }); await r.waitForURL(/\/lease\?sent=1/);
  const app = r.url().match(/applications\/([0-9a-f-]+)/)[1];
  const url = (p) => `${base}/applications/${app}/${p}`;
  assert((await r.goto(url('move-out'))).status() === 404, 'no move-out before approval');
  await o.goto(url('checklist/move-in')); assert(o.url().endsWith('/applications') || (await o.innerText('body')).includes('404'), 'no checklist before approval');
  await o.goto(base + '/dashboard/applications'); await o.click('button:has-text("Approve")');

  // Move-in checklist: draft first, hidden from the renter
  await o.click('a:has-text("Move-in checklist")'); await o.waitForURL('**/checklist/move-in/edit');
  assert(await o.locator('section[aria-label="Bedroom 2"]').count() === 1, 'a section per bedroom');
  await o.fill('input[type=date]', day(-30));
  await pick(o, 'Sink and faucet', 'Kitchen', 'Broken');
  await o.getByLabel('Note on Sink and faucet, Kitchen').fill('Faucet drips');
  const png = Buffer.from(await o.evaluate(async () => {
    const c = new OffscreenCanvas(2400, 1800), x = c.getContext('2d');
    for (let i = 0; i < 1500; i++) { x.fillStyle = `hsl(${i * 7 % 360} 40% ${30 + i % 40}%)`; x.fillRect(i * 131 % 2400, i * 71 % 1800, 300, 200); }
    return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())];
  }));
  const photo = { name: 'p.png', mimeType: 'image/png', buffer: png };
  await o.getByLabel('Add photos of Sink and faucet, Kitchen').setInputFiles([photo, photo]);
  await o.locator('img[alt="Sink and faucet, Kitchen, photo 2"]').waitFor();
  await o.getByLabel('Add photos of the electricity meter').setInputFiles(photo);
  await o.locator('img[alt="the electricity meter, photo 1"]').waitFor();
  await o.getByLabel('Remove photo 2 of Sink and faucet, Kitchen').click();
  await o.getByLabel('Add an item to Kitchen').fill('Curtains'); await o.getByLabel('Add an item to Kitchen').press('Enter');
  await o.getByLabel('Remove Breaker panel from Water and electricity').click();
  await o.fill('input[placeholder="e.g. Balcony"]', 'Balcony'); await o.getByLabel('Add an item to Balcony').fill('Railing'); await o.getByLabel('Add an item to Balcony').press('Enter');
  await o.click('button:has-text("Save draft")'); await o.locator('text=Draft saved.').waitFor();
  assert((await r.goto(url('checklist/move-in'))).status() === 404, 'renter cannot see a draft');
  await o.reload();
  assert(await o.getByLabel('Note on Sink and faucet, Kitchen').inputValue() === 'Faucet drips', 'draft kept');
  assert(await o.locator('section[aria-label="Balcony"]').count() === 1 && await o.locator('text=Breaker panel').count() === 0, 'own items kept');
  assert(await o.locator('img[alt^="Sink and faucet, Kitchen"]').count() === 1, 'removed photo stays removed');
  log('draft saved with photos');

  // Can't send until every item is marked and the sub-meter is read; a reading below the last one is refused
  const send = o.locator('button:has-text("Send to Paolo Garcia")');
  await send.click(); await o.locator("text=items aren't marked yet").waitFor();
  await o.click('button:has-text("Mark the rest as good")');
  assert(await o.locator('section[aria-label="Kitchen"] input:checked').first().isChecked(), 'marked');
  await send.click(); await o.locator('text=Enter the electricity meter reading').waitFor();
  await o.getByLabel(/Electricity reading/).fill('900'); await send.click(); await o.locator('text=900 is lower than the previous reading (1000)').waitFor();
  await o.getByLabel(/Electricity reading/).fill('1050'); await o.getByLabel(/Water reading/).fill('200.5');
  await shot(o, 'move-in-form');
  // A checklist is often sent after the contract took the unit off the site
  const o3 = await o.context().newPage(); const row = o3.locator('li', { has: o3.locator(`a:has-text("${title}")`) });
  await o3.goto(base + '/dashboard'); await row.locator('button:has-text("Unpublish")').click(); await row.locator('span:text-is("Draft")').waitFor();
  // The button works straight from a draft too; undo it
  await row.locator('button:has-text("Mark occupied")').click(); await row.locator('span:text-is("Occupied")').waitFor();
  await row.locator('button:has-text("Relist")').click(); await row.locator('button:has-text("Unpublish")').click(); await row.locator('span:text-is("Draft")').waitFor();
  await send.click(); await o.waitForURL('**/checklist/move-in?saved=sent&unit=occupied');
  assert((await text(o)).includes('The unit is now marked occupied.'), 'says so');
  await o3.goto(base + '/dashboard'); await row.locator('span:text-is("Occupied")').waitFor();
  // Relisted by the owner: later edits to the checklist leave it alone
  await row.locator('button:has-text("Relist")').click(); await row.locator('span:text-is("Published")').waitFor();
  assert((await text(o)).includes('1 of ') && (await text(o)).includes('is broken or missing: Sink and faucet (Kitchen)'), 'summary names what is broken');
  await o.goto(bills); let t = await text(o);
  assert(t.includes('1,050') && !t.includes('₱600.00'), 'starting reading saved without charging earlier usage');
  assert(!t.includes('200.5'), 'water has no sub-meter, so no water reading in the bills');
  log('move-in checklist sent, starting reading saved');

  // The renter disagrees; the owner corrects it; an old tab can't confirm the new version
  await r.goto(base + '/applications'); await r.click('a:has-text("Check the move-in checklist")'); await r.waitForURL('**/checklist/move-in');
  await r.click('button:has-text("Something is different")'); await r.locator("text=Write what's different").waitFor();
  await r.fill('textarea', 'The bathroom door does not lock.'); await r.click('button:has-text("Something is different")'); await r.locator('text=You told Liza Reyes').waitFor();
  await shot(r, 'move-in-renter');
  await o.goto(base + '/dashboard/applications'); assert((await text(o)).includes('Move-in checklist · renter disagrees'), 'owner sees the answer');
  await o.goto(url('checklist/move-in/edit')); assert((await text(o)).includes('The bathroom door does not lock.'), 'comment shown while editing');
  await pick(o, 'Door and lock', 'Bathroom', 'Broken'); await o.click('button:has-text("Save and send changes")'); await o.waitForURL('**/checklist/move-in?saved=updated');
  await o3.goto(base + '/dashboard'); assert(await row.locator('span:text-is("Published")').count() === 1, 'edits do not change the status'); await o3.close();
  await r.click('button:has-text("I confirm this checklist")'); await r.locator('text=just changed this checklist').waitFor();
  await r.reload(); await r.click('button:has-text("I confirm this checklist")'); await r.locator('text=You confirmed this checklist').waitFor();
  log('renter commented, then confirmed the corrected checklist');

  // A monthly bill counts from the move-in reading; after that the move-in reading is locked, other edits aren't
  await o.goto(`${bills}?date=${day(-5)}`); await o.fill(`input[name=reading_${id}]`, '1150'); await o.click('button:has-text("Save readings")'); await o.locator('text=Saved 1 reading').waitFor();
  await o.goto(bills); assert((await text(o)).includes('₱1,200.00'), '100 kWh at ₱12 charged since move-in');
  await o.goto(url('checklist/move-in/edit')); await o.getByLabel(/Electricity reading/).fill('1060');
  await o.click('button:has-text("Save and send changes")'); await o.locator('text=was charged from it').waitFor();

  // Move-out request, with a time that changes hands
  await r.goto(base + '/applications'); await r.click('a:has-text("Move out")'); await r.waitForURL('**/move-out');
  await r.fill('input[name=moveOutDate]', day(10)); await r.locator('text=10 days from now').waitFor();
  await r.fill('input[name=inspectionDate]', day(60)); await r.fill('input[name=inspectionTime]', '14:00'); await r.fill('textarea[name=reason]', 'New job in Cebu.');
  await r.click('button:has-text("Send to the owner")'); await r.locator('text=no later than two weeks after').waitFor();
  await r.fill('input[name=inspectionDate]', day(9)); await shot(r, 'move-out-request'); await r.click('button:has-text("Send to the owner")'); await r.waitForURL('**/move-out?saved=sent');
  assert(await r.locator('button:has-text("Agree to")').count() === 0, "the renter can't agree to their own time");
  await o.goto(base + '/dashboard'); assert((await text(o)).includes(`Paolo Garcia is moving out of ${title}`), 'dashboard says who is leaving');
  await o.click('text=Answer about the inspection'); await o.waitForURL('**/move-out');
  assert((await text(o)).includes('New job in Cebu.') && (await text(o)).includes("They gave 10 days' notice"), 'message and notice');
  const o2 = await o.context().newPage(); await o2.goto(url('move-out'));
  await o.fill('input[name=inspectionTime]', '16:30'); await o.fill('input[name=ownerNote]', 'I have work until 4.'); await shot(o, 'move-out-owner');
  await o.click('button:has-text("Propose this time")'); await o.waitForURL('**/move-out?saved=proposed');
  await o2.click('button:has-text("Agree to")'); await o2.locator('text=The other side just changed this').waitFor();
  await r.goto(url('move-out')); await r.click('button:has-text("Agree to")'); await r.locator('text=Agreed by both').waitFor();
  assert((await text(r)).includes('4:30 PM'), 'agreed on the proposed time');
  // Cancel and ask again
  await r.click("text=I'm not moving out anymore"); await r.click('text=Yes, cancel it'); await r.locator('text=Tell Liza Reyes').waitFor();
  await o.goto(base + '/dashboard'); assert(!(await text(o)).includes('is moving out of'), 'gone from the dashboard');
  await r.fill('input[name=moveOutDate]', day(1)); await r.fill('input[name=inspectionDate]', day(1)); await r.click('button:has-text("Send to the owner")'); await r.waitForURL('**/move-out?saved=sent');
  await o.goto(url('move-out')); await o.click('button:has-text("Agree to")'); await o.locator('text=Agreed by both').waitFor();
  log('move-out requested and inspection scheduled');

  // Nobody else can open any of it
  const x = await person('Rosa Mabini', 'mother', 'owner');
  for (const p of ['move-out', 'checklist/move-in', 'checklist/move-in/edit', 'checklist/move-out/edit']) assert((await x.goto(url(p))).status() === 404, `another owner gets a 404 on ${p}`);
  await r.goto(url('checklist/move-out')).then((res) => assert(res.status() === 404, 'no move-out checklist yet'));

  // Move-out checklist starts from the move-in one and flags what got worse
  await o.click('text=Start the move-out checklist'); await o.waitForURL('**/checklist/move-out/edit');
  t = await text(o); assert(t.includes('At move-in: Broken (Faucet drips)') && t.includes('Railing') && t.includes('Curtains'), 'same items, with their move-in condition');
  await pick(o, 'Walls and ceiling', 'Bedroom 1', 'Broken'); await o.getByLabel('Note on Walls and ceiling, Bedroom 1').fill('Hole near the window');
  await o.locator('text=worse now').waitFor();
  await pick(o, 'Sink and faucet', 'Kitchen', 'Broken'); await o.click('button:has-text("Mark the rest as good")');
  await o.getByLabel(/Electricity reading/).fill('1200'); await o.getByLabel(/Water reading/).fill('230.5');
  // Deposit: filled in from the lease; costs only on what got worse, and a bill worked out from the reading
  const deposit = o.getByLabel(/Deposit you.re holding/); assert(await deposit.inputValue() === '30000', 'deposit from the lease: ' + await deposit.inputValue());
  assert(await o.getByLabel('Repair cost of Sink and faucet, Kitchen').count() === 0, 'no charge for what was broken at move-in');
  await o.getByLabel('Repair cost of Walls and ceiling, Bedroom 1').fill('2500.50');
  await pick(o, 'Floor', 'Bedroom 1', 'Worn'); await o.getByLabel('Repair cost of Floor, Bedroom 1').fill('999'); await pick(o, 'Floor', 'Bedroom 1', 'Good');
  await o.click('button:has-text("+ Electricity bill")'); assert(await o.getByLabel('Amount of deduction 1').inputValue() === '600', '50 kWh at ₱12');
  await o.click('button:has-text("+ Unpaid rent")'); await o.click('button:has-text("Send to Paolo Garcia")'); await o.locator('text=Enter an amount for each deduction').waitFor();
  await o.getByLabel('Amount of deduction 2').fill('30000'); assert((await text(o)).includes('₱3,100.50'), 'owed when the deposit is not enough');
  await o.getByLabel('Remove deduction 2').click(); await o.click('button:has-text("Save draft")'); await o.locator('text=Draft saved.').waitFor(); await o.reload();
  assert((await text(o)).includes('₱26,899.50') && await o.getByLabel('Deduction 1', { exact: true }).inputValue() === 'Final electricity bill', 'draft keeps the deposit');
  await shot(o, 'move-out-form');
  await o.click('button:has-text("Send to Paolo Garcia")'); await o.waitForURL('**/checklist/move-out?saved=sent');
  t = await text(o);
  assert(t.includes('is worse than at move-in: Walls and ceiling (Bedroom 1).'), 'only the new damage is flagged');
  assert(t.includes('used 150 kWh') && t.includes('used 30 m³'), 'usage since move-in');
  await shot(o, 'move-out-checklist');
  await o.goto(bills); assert((await text(o)).includes('₱600.00'), 'final 50 kWh charged');
  await r.goto(url('checklist/move-out')); t = await text(r);
  assert(['₱30,000.00', '−₱2,500.50', '−₱600.00', '₱3,100.50', '₱26,899.50'].every((x) => t.includes(x)) && !t.includes('₱999'), 'renter sees the breakdown');
  await r.click('button:has-text("I confirm this checklist")'); await r.locator('text=You confirmed this checklist').waitFor();
  await r.goto(url('move-out')); assert((await text(r)).includes('The move-out inspection is done.') && await r.locator('form').count() === 0, 'request closed');
  await o.goto(base + '/dashboard'); assert(!(await text(o)).includes('is moving out of'), 'nothing left to answer');
  log('move-out checklist done');

  // Deleting the listing takes the checklists with it
  await o.click('button:has-text("Delete")'); await o.click('button:has-text("Confirm delete")'); await o.locator(`a:has-text("${title}")`).waitFor({ state: 'detached' });
  assert((await r.goto(url('checklist/move-out'))).status() === 404, 'gone with the listing');
  log('ALL MOVING CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
