# Athom

Called Oopa until December 2026. The repository, the npm package, the web address and older SQL files keep that name.

Rental marketplace for the Philippines: owners list properties, renters browse and apply.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS · Neon Postgres · Drizzle ORM · Better Auth · Vercel

## Setup

1. Create a free project at https://neon.tech (region: AWS Asia Pacific (Singapore) is closest to PH).
2. Copy `.env.example` to `.env.local` and fill in `DATABASE_URL` (Neon > Connect, pooled string)
   and `BETTER_AUTH_SECRET` (`openssl rand -base64 32`).
3. `npm install`, then `npm run db:migrate` to create the tables.
4. `npm run dev` and open http://localhost:3000.

Local Postgres also works: any `DATABASE_URL` that isn't a neon.tech host uses the regular `pg` driver.

Updating the live Neon database by hand: run the SQL files in `drizzle/` in the Neon SQL editor.
`drizzle/neon-manual-update-0001-0002.sql` applies buildings + utilities and is safe to re-run.

Changing the schema: edit `src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate`.

## Data model

- `user`, `session`, `account`, `verification`: Better Auth tables. `user.role` is `owner` or `renter`.
- `property`: listings with rent in PHP, deposit/advance months, PH address (barangay, city, province).
- `building`, `building_photo`: multi-unit buildings. Each unit is a `property` row with `building_id`, `unit_label` and `floor`; units inherit the building's address, photos and amenities.
  Units of type `commercial` (shops, offices) can sit in any building. Status `archived` on a unit means "not for rent": hidden and left out of unit counts, records kept. Units with applications, meter readings or tenants can't be deleted.
- `meter_reading`: electricity/water sub-meter readings per unit, with usage, rate and charge saved at entry time. Utility terms (sub-metered, included, own meter, fixed fee) live on buildings (defaults) and units (overrides).
  A reading with an amount is also the renter's bill (`src/lib/bill.ts`): `/bills/<id>` for the page, `/bills/<id>/pdf` for the PDF (`@react-pdf/renderer`, plain Node). The renter marks it paid (`paid_at`), the owner confirms (`confirmed_at`).
  Who a bill belongs to isn't stored: it follows the approved application whose move-in and move-out dates cover the reading. Earlier unpaid bills are added as the previous balance and settled by the same payment, which gives them the same `paid_at`.
  `user.bill_settings` holds the owner's payment accounts, days to pay, extra charges and notes. Extra charges and the due date are saved on each reading, so later changes don't touch old bills.
- Bed and breakfast units: a `property` of type `bnb` has `nightly_rate_php` and `stay` settings (`src/lib/stay.ts`) instead of lease terms; its `monthly_rent_php` is kept for when it goes back to leasing.
  `booking` holds stays and dates the host blocked. The guest signs the filled-in short-stay agreement when they ask, the host signs by confirming, and the text and price are frozen on the booking.
  The `booking_no_overlap` constraint makes Postgres itself refuse double bookings. It needs the `btree_gist` extension (on Neon by default; on a VPS it's part of the standard `postgresql-contrib` files).
- `issue`, `issue_message`: what a renter or guest raises with the owner (repairs, complaints, requests), with replies and status changes.
  Only someone with an approved application or a confirmed booking for the unit can raise one (`src/lib/issue-access.ts`). Their photos are URLs in the `photos` columns.
- `inspection`, `inspection_photo`: the move-in and move-out checklists an owner fills in for an approved application (`src/lib/inspection.ts`). The renter sees one once it's sent, then confirms it or comments; editing a sent one asks them again.
  For sub-metered units, sending also saves the readings in `meter_reading`: the move-in reading as a starting point with no charge, the move-out reading with its charge.
  A move-out checklist also holds the deposit: repair costs on its items, other deductions in `settlement`. The amount to return is worked out by `settle()`, not stored. Athom doesn't move any money.
- `move_out`: a renter's notice that they're leaving, with an inspection time that either side can propose and the other agrees to. The move-out is finished once the move-out checklist is sent.
- `property_manager`: people who manage a standalone property, or a building with all its units, together with its owner. The owner invites them by email, which gives a secret link (`/manage/<token>`, 14 days) that only an account with that address can accept.
  Every owner-side check goes through `src/lib/manage.ts` (`manages`, `managesBuilding`, `canManage`, `onOwnersSide`): use those, not `owner_id`, for new owner features, and `teamEmails` for news about a property.
  Only the owner can delete the place or change its managers. The contract template, lessor details and bill settings always come from the owner's account. A manager who rents a unit there is only the renter on their own records.
- `property_photo`: photo URLs. Uploads go to Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise to `./.uploads` for local development.
- `application`: a renter's application to a property; owners approve or reject.

Access rules (owners edit only the listings they own or manage, renters see only their own applications) are enforced
in server code, since Neon has no built-in row level security tied to logins.

## Saved places

The heart on a property is kept in a cookie (`src/lib/saved.ts`), so it works without an account and needs no table. Each browser and the Android app has its own list of up to 100 places.

## Design

Follows two reference pictures from the owner: soft grey-green page (`#EEF1EE`), white rounded panels, black pill buttons, sage bands and Syne lettering.

- Colours, type and shared classes (`display-title`, `page-title`, `section-title`, `card`, `pill`, `btn`, `input`) live in `src/app/globals.css`. Tailwind's colour names are re-tuned there (`emerald` is sage and black), so change a colour there and not on a page. Emails and the bill PDF can't use the CSS and repeat the hex values.
- Fonts are bundled from npm. Syne has no peso sign, so ₱ falls back to Albert Sans.
- The pictures in `public/images` are original 3D renders made for Athom, not photos of real places. `house.webp` has a see-through sky so the home page headline can sit behind the roof.
- Places without photos get a drawing by property type (`src/components/SceneArt.tsx`), with a "No photo yet" label on public pages. Don't use the renders there: they could pass for the real place.

## Android app

`android/` is a small app that shows the live site full screen. It adds what a page can't do inside an app: choosing or taking photos, phone and email links, downloading bill PDFs, printing, copying links, and a "Can't reach Athom" screen. Site changes appear in it straight away, so a new version is only needed when something in `android/` changes.

- Build it with `android/build.sh`. The top of that file lists what it needs, including the signing key, which is not in this public repository. No Android Studio or Gradle.
- The site's address is `site_url` in `android/app/src/main/res/values/strings.xml`. Change it when Athom gets its own address, and build a new version.
- The app id is `ph.athom.app`. It can't change once the app is on Google Play.

## Roadmap

1. ✅ Project setup
2. ✅ Owner side: sign up, list and manage properties
3. ✅ Renter side: browse, search, apply; owners approve or reject
4. ✅ Launch prep: owner landing page, SEO, terms and privacy (Data Privacy Act of 2012), email alerts
