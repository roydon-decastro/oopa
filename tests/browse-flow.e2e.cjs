// End-to-end check of scrolling through rentals and saving places without an account.
// Run against a running app: BASE=http://localhost:3000 DATABASE_URL=... node tests/browse-flow.e2e.cjs
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require('playwright');
const { Client } = require('pg');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); };
(async () => {
  const base = process.env.BASE || 'http://localhost:3000';
  const shots = process.env.SHOTS;
  const stamp = Date.now();
  const city = `Scroll City ${stamp}`;
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const owner = `browse-${stamp}`;
  await db.query(`insert into "user" (id, name, email, email_verified, role) values ($1, 'Browse Owner', $2, true, 'owner')`, [owner, `${owner}@example.com`]);
  // All posted at the same moment, which is when an unstable order would show a place twice.
  await db.query(`insert into property (owner_id, title, type, description, monthly_rent_php, bedrooms, bathrooms, city, province, status)
    select $1, 'Place ' || n, 'apartment', 'x', 10000 + n, 1, 1, $2, 'Cebu', 'active' from generate_series(1, 30) n`, [owner, city]);
  const b = await chromium.launch();
  try {
    for (const [name, viewport] of [['phone', { width: 360, height: 720 }], ['desktop', { width: 1280, height: 900 }]]) {
      const ctx = await b.newContext({ viewport, deviceScaleFactor: 2 });
      const p = await ctx.newPage();
      const errors = []; p.on('pageerror', (e) => errors.push(e.message));
      const cards = p.locator('h3');
      const heart = (t) => p.getByRole('button', { name: `Save ${t}`, exact: true });
      const until = async (f, m) => { for (let i = 0; i < 50; i++) { if (await f()) return; await p.waitForTimeout(200); } throw new Error('ASSERT: ' + m); };
      const list = `${base}/listings?city=${encodeURIComponent(city)}`;

      const html = await (await ctx.request.get(list)).text();
      assert(html.includes('Show more places') && /href="[^"]*page=2/.test(html), 'no link to page 2 without JavaScript');

      await p.goto(list);
      await p.getByText('30 places found').waitFor();
      await until(async () => { await p.mouse.wheel(0, 3000); return (await cards.count()) === 30; }, 'scrolling did not load all 30');
      const titles = await cards.allTextContents();
      assert(new Set(titles).size === 30, 'a place is shown twice or missing');
      assert(await p.getByText('Show more places').count() === 0, 'still offers more at the end');
      console.log(name, 'scrolling loads all 30 once: OK');

      // Open a place near the end and go back: same list, same spot.
      const deep = titles[25];
      await p.getByRole('link', { name: new RegExp(`${deep}\\b`) }).click();
      await p.waitForURL('**/listings/*');
      await p.goBack();
      await until(async () => (await cards.count()) === 30, 'going back lost the loaded places');
      await until(async () => p.getByText(deep, { exact: true }).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > -400 && r.top < innerHeight + 400; }), 'going back lost the scroll position');
      console.log(name, 'going back keeps the spot: OK');

      // Three quick taps, all kept.
      const [x, y, z] = titles.slice(20, 23);
      for (const t of [x, y, z]) await heart(t).click();
      assert(await heart(x).getAttribute('aria-pressed') === 'true', 'heart not filled');
      assert(p.url() === list, 'tapping the heart opened the place');
      await until(async () => ((await ctx.cookies()).find((c) => c.name === 'saved')?.value.split('.').length) === 3, 'three quick hearts were not all saved');
      await p.reload();
      await p.getByRole('link', { name: 'Saved places' }).click();
      await p.getByText('3 saved places found').waitFor();
      assert((await cards.allTextContents()).sort().join() === [x, y, z].sort().join(), 'wrong places in the saved filter');
      if (shots) await p.screenshot({ path: `${shots}/saved-${name}.png` });

      // Other filters work together with it.
      await p.fill('input[name=max]', String(10000 + Number(x.split(' ')[1]))); await p.click('button:has-text("Search")');
      await p.waitForURL(/max=/); assert(p.url().includes('saved=1'), 'searching dropped the saved filter');
      const cheap = [x, y, z].filter((t) => Number(t.split(' ')[1]) <= Number(x.split(' ')[1]));
      await until(async () => (await cards.count()) === cheap.length, 'saved filter and price do not combine');

      // Take one off on its own page.
      await p.getByRole('link', { name: new RegExp(`${x}\\b`) }).click(); await p.waitForURL('**/listings/*');
      await until(async () => await heart(x).getAttribute('aria-pressed') === 'true', 'heart missing on the listing page');
      await heart(x).click();
      await until(async () => (await ctx.cookies()).find((c) => c.name === 'saved').value.split('.').length === 2, 'heart not removed');
      await p.goto(`${base}/listings?saved=1`); await p.getByText('2 saved places found').waitFor();
      console.log(name, 'hearts and saved filter: OK');

      // Lost connection: says so, and a tap tries again.
      await p.goto(list); await p.waitForLoadState('networkidle');
      await p.route('**/listings*', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
      if (await cards.count() < 30) {
        await until(async () => { await p.mouse.wheel(0, 3000); return p.getByText('Couldn’t load more places').isVisible(); }, 'no message when loading fails');
        await p.unroute('**/listings*'); await p.getByText('Try again').click();
        await until(async () => { await p.mouse.wheel(0, 3000); return (await cards.count()) === 30; }, 'try again did not work');
      }
      const other = await (await b.newContext({ viewport })).newPage();
      await other.goto(`${base}/listings?saved=1`); await other.getByText('You haven’t saved any places yet').waitFor();
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page is wider than the screen');
      assert(!errors.length, 'page errors: ' + errors.join('; '));
      if (shots) { await p.goto(list); await p.waitForTimeout(800); await p.screenshot({ path: `${shots}/list-${name}.png` }); }
      console.log(name, 'lost connection and other visitors: OK');
    }
    console.log('ALL OK');
  } finally {
    await db.query('delete from "user" where id = $1', [owner]);
    await db.end(); await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
