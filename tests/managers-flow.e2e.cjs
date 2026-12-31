// End-to-end check of managers: an owner invites people to manage a property and a building; they do the daily work, but can't
// delete the place, add managers, or act on their own tenancy. Access ends when they're removed.
// BASE=http://localhost:3000 node tests/managers-flow.e2e.cjs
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
  const house = `Mabini House ${stamp}`, tower = `Rizal Tower ${stamp}`, casa = `Casa ${stamp}`;
  const b = await chromium.launch();
  const opts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 };
  const log = (...a) => console.log(...a);
  const shot = async (p, n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png`, fullPage: true }); };
  const mail = (who) => `${who}${stamp}@example.com`;
  const main = (p) => p.innerText('main');
  const status = async (p, path) => (await p.goto(base + path)).status();
  let signups = 0;
  const signUp = async (p, name, who) => {
    if (signups++ === 3) { await new Promise((ok) => setTimeout(ok, 10000)); signups = 1; } // sign-up rate limit
    await p.fill('#name', name); await p.fill('#email', mail(who)); await p.fill('#password', 'password123');
    await p.check('input[name=consent]'); await p.click('button:has-text("Create account")');
  };
  const page = async () => {
    const p = await (await b.newContext(opts)).newPage();
    p.on('pageerror', (e) => log('PAGEERROR', e.message));
    return p;
  };
  const person = async (name, who, role) => {
    const p = await page();
    await p.goto(`${base}/signup${role ? `?role=${role}` : ''}`); await signUp(p, name, who);
    await p.waitForURL(role ? '**/dashboard' : '**/listings');
    return p;
  };
  const list = async (p, title, bnb) => {
    await p.goto(`${base}/dashboard/properties/new${bnb ? '?type=bnb' : ''}`);
    await p.fill('input[name=title]', title); await p.fill('input[name=city]', 'Baguio'); await p.fill('input[name=province]', 'Benguet');
    await p.fill(`input[name=${bnb ? 'nightlyRatePhp' : 'monthlyRentPhp'}]`, bnb ? '2000' : '15000');
    await p.click('button:has-text("Publish listing")'); await p.waitForURL('**/dashboard?saved=published');
    return (await p.locator(`a:has-text("${title}")`).getAttribute('href')).split('/').pop();
  };
  const invite = async (p, path, email) => {
    await p.goto(base + path); await p.fill('#manager-email', email); await p.click('button:has-text("Invite")');
    await p.locator('text=Invitation made for').waitFor();
    const link = p.getByLabel(`Invitation link for ${email.trim().toLowerCase()}`); await link.waitFor();
    return new URL(await link.inputValue()).pathname;
  };

  const o = await person('Liza Reyes', 'owner', 'owner');
  const id = await list(o, house);
  const other = await list(o, `Private ${stamp}`);
  const bnb = await list(o, casa, true);
  await o.goto(`${base}/dashboard/buildings/new`);
  await o.fill('input[name=name]', tower); await o.fill('input[name=city]', 'Cebu City'); await o.fill('input[name=province]', 'Cebu');
  await o.fill('input[name=floors]', '1'); await o.fill('input[name=unitsPerFloor]', '2'); await o.fill('input[name=monthlyRentPhp]', '12000');
  if (!(await o.isChecked('input[name=publish]'))) await o.check('input[name=publish]');
  await o.click('main form button:has-text("Create")'); await o.waitForURL(/buildings\/[0-9a-f-]+\?created/);
  const bid = o.url().match(/buildings\/([0-9a-f-]+)/)[1];
  log('owner has properties and a building');

  // Inviting: not yourself, and a new link replaces the old one
  const mp = `/dashboard/properties/${id}/managers`;
  await o.goto(base + mp); await o.fill('#manager-email', mail('owner')); await o.click('button:has-text("Invite")'); await o.locator('text=your own address').waitFor();
  const old = await invite(o, mp, mail('maria'));
  const link = await invite(o, mp, mail('MARIA').replace('MARIA', 'Maria'));
  assert(old !== link, 'a new invitation has a new link');
  await shot(o, 'managers-invited');

  // The wrong person can't accept; a cancelled or replaced link doesn't work
  const x = await person('Ben Santos', 'ben', 'owner');
  await x.goto(base + old); assert((await main(x)).includes("doesn't work anymore"), 'old link is dead');
  await x.goto(base + link); assert((await main(x)).includes('This invitation is for'), 'wrong account is told');
  assert(await x.locator('button:has-text("Accept")').count() === 0, 'wrong account has no accept button');
  assert(await status(x, `/dashboard/properties/${id}/edit`) === 404, 'an outsider can\'t edit');
  assert(await status(x, mp) === 404, 'an outsider can\'t see the managers');

  // Maria signs up from the link and accepts
  const m = await page();
  await m.goto(base + link); await shot(m, 'managers-invitation');
  await m.click('text=Create an account'); await signUp(m, 'Maria Cruz', 'maria'); await m.waitForURL((u) => u.pathname === link);
  assert(await status(m, `/dashboard/properties/${id}/edit`) === 404, 'no access before accepting');
  await m.goto(base + link); await m.click('button:has-text("Accept")'); await m.waitForURL('**/dashboard?saved=joined');
  let t = await main(m);
  assert(t.includes(house) && t.includes('You manage this for Liza Reyes'), 'managed property is listed');
  assert(!t.includes(`Private ${stamp}`) && !t.includes(tower) && !t.includes(casa), 'nothing else of the owner is');
  assert(await m.locator('button:has-text("Delete")').count() === 0, 'a manager has no delete button');
  await shot(m, 'managers-dashboard');
  assert(await status(m, `/dashboard/properties/${other}/edit`) === 404, 'other properties stay closed');
  await m.goto(base + mp); assert(await m.locator('#manager-email').count() === 0 && await m.locator('button:has-text("Remove")').count() === 0, 'a manager can\'t change managers');
  await o.goto(base + mp); t = await main(o); assert(t.includes('Maria Cruz') && !t.includes('Invited'), 'owner sees Maria');
  await o.fill('#manager-email', mail('maria')); await o.click('button:has-text("Invite")'); await o.locator('text=already manages this').waitFor();
  await shot(o, 'managers-owner');
  log('invited and accepted');

  // Maria edits, approves an application and prepares the contract, with the owner as the lessor
  await m.goto(`${base}/dashboard/properties/${id}/edit`); await m.fill('input[name=monthlyRentPhp]', '16000');
  await m.click('button:has-text("Save changes")'); await m.waitForURL('**/dashboard?saved=updated');
  assert((await main(m)).includes('16,000'), 'manager changed the rent');
  const r = await person('Paolo Garcia', 'renter');
  await r.goto(await getApplyLink(m, base, id)); await fillLease(r, { name: 'Paolo Garcia' }); await r.waitForURL(/\/lease\?sent=1/);
  const app = r.url().match(/applications\/([0-9a-f-]+)/)[1];
  assert(await status(x, `/applications/${app}/lease`) === 404, 'outsider can\'t read the lease application');
  await m.goto(base + '/dashboard/applications'); await m.click('button:has-text("Approve")'); await m.click('text=Prepare contract'); await m.waitForURL('**/contract/edit');
  assert((await main(m)).includes("Liza Reyes's contract template"), "the owner's template is used");
  const values = await m.locator('main input').evaluateAll((els) => els.map((e) => e.value));
  assert(values.includes('Liza Reyes') && !values.includes('Maria Cruz'), 'the owner is the lessor');
  await m.goto(`${base}/applications/${app}/checklist/move-in/edit`); assert((await main(m)).includes('Paolo Garcia'), 'manager can open the checklist');
  await r.goto(`${base}/issues/new?property=${id}`); await r.selectOption('select[name=category]', 'plumbing');
  await r.fill('input[name=title]', 'Leaking sink'); await r.fill('textarea[name=description]', 'It drips.'); await r.click('button:has-text("Send to the owner")'); await r.waitForURL(/issues\/.*sent=1/);
  const issue = new URL(r.url()).pathname;
  await m.goto(base + issue); await m.click('button:has-text("Mark in progress")'); await m.locator('text=You started working on this').waitFor();
  await m.fill('textarea[name=body]', 'On my way.'); await m.click('button:has-text("Send reply")'); await m.locator('li:has-text("On my way.")').waitFor();
  await o.goto(base + '/dashboard/issues'); t = await main(o); assert(t.includes('Leaking sink') && !t.includes('New reply'), "a manager's reply isn't new to the owner");
  await r.goto(base + issue); assert((await main(r)).includes('Maria Cruz'), 'renter sees who replied');
  log('manager did the daily work');

  // A bed and breakfast: the manager confirms for the owner
  const bl = await invite(o, `/dashboard/properties/${bnb}/managers`, mail('maria')); await m.goto(base + bl); await m.click('button:has-text("Accept")'); await m.waitForURL('**saved=joined');
  await r.goto(`${base}/listings/${bnb}/book?in=${day(1)}&out=${day(3)}&guests=1`);
  for (const [k, v] of Object.entries({ fullName: 'Paolo Garcia', contactNumber: '0917 222 3333', address: 'Cebu City', idType: 'Passport', idNumber: 'P1' })) await r.fill(`input[name=${k}]`, v);
  await r.check('input[name=agree]'); await r.fill('input[name=signedName]', 'Paolo Garcia'); await r.click('button:has-text("Sign and send booking request")'); await r.waitForURL(/bookings\/.*sent=1/);
  await m.goto(r.url().split('?')[0]); await m.click('button:has-text("Confirm booking")'); await m.locator('text=Maria Cruz, for Liza Reyes').waitFor();
  log('manager confirmed a booking for the owner');

  // The renter lives in the tower and becomes its caretaker: they manage every unit, but not their own application
  await o.goto(`${base}/dashboard/buildings/${bid}`);
  const unit = async (label) => { await o.goto(`${base}/buildings/${bid}`); return (await o.locator(`tr:has-text("${label}") a[href^="/listings/"]`).first().getAttribute('href')).split('/').pop(); };
  const u1 = await unit('101');
  await r.goto(await getApplyLink(o, base, u1)); await fillLease(r, { name: 'Paolo Garcia' }); await r.waitForURL(/\/lease\?sent=1/);
  const own = r.url().match(/applications\/([0-9a-f-]+)/)[1];
  await o.goto(`${base}/dashboard/properties/${u1}/managers`); assert(o.url().endsWith(`/buildings/${bid}/managers`), 'a unit is managed with its building');
  const tl = await invite(o, `/dashboard/buildings/${bid}/managers`, mail('renter'));
  await r.goto(base + tl); await r.click('button:has-text("Accept")'); await r.waitForURL('**/dashboard?saved=joined');
  t = await main(r); assert(t.includes(tower) && t.includes('The place you rent yourself'), 'caretaker sees the building and their own rental links');
  await r.goto(`${base}/dashboard/properties/${u1}/edit`); assert((await main(r)).includes('Edit unit 101'), 'manages units through the building');
  await r.goto(base + '/dashboard/applications'); assert((await main(r)).includes('No applications yet'), 'own application isn\'t theirs to decide');
  await r.goto(`${base}/applications/${own}/lease`); assert(await r.locator('button:has-text("Approve")').count() === 0, 'no approve button on their own application');
  await r.goto(`${base}/dashboard/buildings/${bid}/edit`); assert(await r.locator('text=Delete building').count() === 0, 'a manager can\'t delete the building');
  assert(await status(m, `/dashboard/buildings/${bid}`) === 404, 'managing one property opens nothing else');
  log('caretaker who also rents');

  // Removing ends access at once, leaving works too, and the owner keeps everything
  await o.goto(base + mp); await o.click('button:has-text("Remove")'); await o.click('button:has-text("Yes, remove Maria Cruz")'); await o.getByText('Maria Cruz', { exact: true }).waitFor({ state: 'detached' });
  for (const p of [`/dashboard/properties/${id}/edit`, `/applications/${app}/lease`, issue, mp]) assert(await status(m, p) === 404, 'removed manager is out of ' + p);
  await m.goto(base + '/dashboard'); assert(!(await main(m)).includes(house) && (await main(m)).includes(casa), 'only the other property is left');
  await m.goto(`${base}/dashboard/properties/${bnb}/managers`); await m.click('button:has-text("Stop managing")'); await m.click('button:has-text("Yes, stop managing")'); await m.waitForURL('**/dashboard?saved=left');
  assert((await main(m)).includes("haven't listed a property yet"), 'nothing left');
  const cancelled = await invite(o, mp, mail('ben')); await o.click('button:has-text("Cancel invitation")'); await o.click('button:has-text("Yes, cancel it")');
  // The button's label changes before the server has answered, so wait for the invitation itself to go.
  await o.locator('li', { hasText: mail('ben') }).waitFor({ state: 'detached' });
  await x.goto(base + cancelled); assert((await main(x)).includes("doesn't work anymore"), 'cancelled invitation is dead');
  assert(await status(o, `/dashboard/properties/${id}/edit`) === 200, 'owner still manages it');
  log('ALL MANAGER CHECKS PASSED');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
