import { relations, sql } from "drizzle-orm";
import {
  pgTable, pgEnum, text, timestamp, boolean, index, uuid, numeric, smallint, date,
  doublePrecision, unique, jsonb, check,
} from "drizzle-orm/pg-core";
// Database schema (Neon Postgres via Drizzle).
// Auth tables (user, session, account, verification) follow Better Auth's schema.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  role: text("role").default("renter"),
  phone: text("phone"),
  // Set by a site admin. A suspended user can't log in and their listings are taken down.
  suspendedAt: timestamp("suspended_at"),
  // An owner's own Contract of Lease template (plain text). Null means Athom's default template.
  contractTemplate: text("contract_template"),
  // The same for their short-stay (bed and breakfast) agreement.
  bnbTemplate: text("bnb_template"),
  // The owner's civil status, citizenship and address, remembered to fill in their next contract.
  lessorProfile: jsonb("lessor_profile"),
  // What goes on the owner's utility bills: due date, extra charges, payment accounts and notes (BillSettings in src/lib/bill.ts).
  billSettings: jsonb("bill_settings"),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ---------- Rentals ----------

export const propertyType = pgEnum("property_type", [
  "condo", "apartment", "house", "townhouse", "room", "bedspace", "commercial", "bnb",
]);
export const listingStatus = pgEnum("listing_status", ["draft", "active", "rented", "archived"]);
export const furnishing = pgEnum("furnishing", ["unfurnished", "semi", "fully"]);
export const applicationStatus = pgEnum("application_status", [
  "submitted", "reviewing", "approved", "rejected", "withdrawn",
]);

// A short stay in a bed and breakfast unit. Only "confirmed" and "blocked" hold the dates.
//  requested: the guest asked and signed the agreement; the host hasn't answered
//  blocked:   dates the host closed themselves (booked elsewhere, repairs); no guest
export const bookingStatus = pgEnum("booking_status", ["requested", "confirmed", "declined", "cancelled", "blocked"]);

// A renter's issue or request about the place they rent.
export const issueStatus = pgEnum("issue_status", ["open", "in_progress", "resolved"]);

// A check of the unit's condition with the renter, when they move in and when they move out.
export const inspectionKind = pgEnum("inspection_kind", ["move_in", "move_out"]);

// How a utility is charged to the tenant.
//  submeter: owner reads the unit's sub-meter monthly and bills usage × rate
//  included: part of the rent
//  direct:   unit has its own account with the utility (e.g. Meralco, water district); tenant pays them directly
//  fixed:    flat monthly fee
export const utilityBilling = pgEnum("utility_billing", ["submeter", "included", "direct", "fixed"]);
export const utilityKind = pgEnum("utility_kind", ["electricity", "water"]);
// Who a dorm or bedspace accepts.
export const genderPolicy = pgEnum("gender_policy", ["any", "male", "female"]);

// Dorm / boarding house rules. On a building they apply to every room; on a room they override the building.
// Terms shown on the lease application form. On a building they apply to every unit; a unit can override them.
const leaseColumns = () => ({
  reservationFeePhp: numeric("reservation_fee_php", { precision: 12, scale: 2, mode: "number" }),
  maxOccupants: smallint("max_occupants"),
  leaseTerms: text("lease_terms"),
});

const dormColumns = () => ({
  genderPolicy: genderPolicy("gender_policy"),
  curfew: text("curfew"),
  houseRules: text("house_rules"),
});

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });
const rate = (name: string) => numeric(name, { precision: 10, scale: 4, mode: "number" });

// Utility settings shared by buildings (defaults for every unit) and units (overrides; null = same as building).
const utilityColumns = () => ({
  electricityBilling: utilityBilling("electricity_billing"),
  electricityRatePhp: rate("electricity_rate_php"),
  electricityFixedPhp: money("electricity_fixed_php"),
  waterBilling: utilityBilling("water_billing"),
  waterRatePhp: rate("water_rate_php"),
  waterFixedPhp: money("water_fixed_php"),
  waterMinimumPhp: money("water_minimum_php"),
});

// A multi-unit building (apartment building, dormitory, etc). Each unit is a `property` row with buildingId set.
export const building = pgTable(
  "building",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    floors: smallint("floors").notNull().default(1),
    street: text("street"),
    barangay: text("barangay"),
    city: text("city").notNull(),
    province: text("province").notNull(),
    region: text("region"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    amenities: text("amenities").array().notNull().default([]),
    ...utilityColumns(),
    // A dormitory / boarding house: its rooms are rented per bed.
    isDormitory: boolean("is_dormitory").notNull().default(false),
    ...dormColumns(),
    ...leaseColumns(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [index("building_owner_idx").on(t.ownerId)],
);

export const buildingPhoto = pgTable(
  "building_photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    buildingId: uuid("building_id").notNull().references(() => building.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    position: smallint("position").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("building_photo_building_idx").on(t.buildingId, t.position)],
);

// A rentable unit: either a standalone property (house, condo) or a unit inside a building.
export const property = pgTable(
  "property",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    buildingId: uuid("building_id").references(() => building.id, { onDelete: "cascade" }),
    unitLabel: text("unit_label"),
    floor: smallint("floor"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    type: propertyType("type").notNull(),
    status: listingStatus("status").notNull().default("draft"),
    monthlyRentPhp: numeric("monthly_rent_php", { precision: 12, scale: 2, mode: "number" }).notNull(),
    depositMonths: smallint("deposit_months").notNull().default(1),
    advanceMonths: smallint("advance_months").notNull().default(1),
    bedrooms: smallint("bedrooms").notNull().default(0),
    bathrooms: smallint("bathrooms").notNull().default(1),
    floorAreaSqm: numeric("floor_area_sqm", { precision: 8, scale: 2, mode: "number" }),
    furnishing: furnishing("furnishing"),
    petsAllowed: boolean("pets_allowed").notNull().default(false),
    minLeaseMonths: smallint("min_lease_months").notNull().default(12),
    availableFrom: date("available_from"),
    // Only for a "rented" unit: the day it becomes free. Set = renters can already see it, with this date; null = hidden.
    vacantFrom: date("vacant_from"),
    // Philippine address
    street: text("street"),
    barangay: text("barangay"),
    city: text("city").notNull(),
    province: text("province").notNull(),
    region: text("region"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    amenities: text("amenities").array().notNull().default([]),
    ...utilityColumns(),
    electricMeterNo: text("electric_meter_no"),
    waterMeterNo: text("water_meter_no"),
    // Bedspace / dorm room rented per bed: monthlyRentPhp is the price per bed.
    bedsTotal: smallint("beds_total"),
    bedsTaken: smallint("beds_taken").notNull().default(0),
    ...dormColumns(),
    ...leaseColumns(),
    // Bed and breakfast units (type "bnb"): price per night, and the stay settings (see StayTerms in src/lib/stay.ts).
    // monthlyRentPhp keeps the last monthly rent (0 if there never was one) for when the unit goes back to leasing.
    nightlyRatePhp: money("nightly_rate_php"),
    stay: jsonb("stay"),
    // Secret for the private application link the owner sends to a renter they've agreed with (/apply/<token>).
    applyToken: text("apply_token").unique(),
    // Set when a site admin takes the listing down. The owner can't republish it until an admin restores it.
    removedAt: timestamp("removed_at"),
    removedReason: text("removed_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [
    index("property_search_idx").on(t.status, t.city, t.type, t.monthlyRentPhp),
    index("property_owner_idx").on(t.ownerId),
    index("property_building_idx").on(t.buildingId, t.floor),
    unique("property_building_unit_uq").on(t.buildingId, t.unitLabel),
  ],
);

// Someone who manages a standalone property, or a whole building with all its units, together with the owner.
// A row starts as an invitation: `token` is the secret in its link (/manage/<token>). Accepting it sets user_id and clears the
// token, and only rows with a user_id give access (src/lib/manage.ts).
export const propertyManager = pgTable(
  "property_manager",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Exactly one of these is set.
    propertyId: uuid("property_id").references(() => property.id, { onDelete: "cascade" }),
    buildingId: uuid("building_id").references(() => building.id, { onDelete: "cascade" }),
    // The invited address, in lower case. Only the account with this address can accept.
    email: text("email").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    token: text("token").unique(),
    invitedAt: timestamp("invited_at").defaultNow().notNull(),
    acceptedAt: timestamp("accepted_at"),
  },
  (t) => [
    unique("property_manager_property_email_uq").on(t.propertyId, t.email),
    unique("property_manager_building_email_uq").on(t.buildingId, t.email),
    index("property_manager_user_idx").on(t.userId),
    check("property_manager_one_place", sql`num_nonnulls(${t.propertyId}, ${t.buildingId}) = 1`),
  ],
);

export const propertyPhoto = pgTable(
  "property_photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id").notNull().references(() => property.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    position: smallint("position").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("property_photo_property_idx").on(t.propertyId, t.position)],
);

export const application = pgTable(
  "application",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id").notNull().references(() => property.id, { onDelete: "cascade" }),
    renterId: text("renter_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    status: applicationStatus("status").notNull().default("submitted"),
    moveInDate: date("move_in_date"),
    leaseMonths: smallint("lease_months"),
    occupants: smallint("occupants").notNull().default(1),
    monthlyIncomePhp: numeric("monthly_income_php", { precision: 12, scale: 2, mode: "number" }),
    employment: text("employment"),
    message: text("message"),
    ownerNotes: text("owner_notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [
    unique("application_property_renter_uq").on(t.propertyId, t.renterId),
    index("application_renter_idx").on(t.renterId),
    index("application_property_idx").on(t.propertyId, t.status),
  ],
);

// The lease application form a renter fills in through the owner's private link, after agreeing terms. One per application.
// `form` holds the answers (see LeaseForm in src/lib/lease.ts); `terms` is a snapshot of the rent and covenants they agreed to.
export const leaseApplication = pgTable("lease_application", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id").notNull().unique().references(() => application.id, { onDelete: "cascade" }),
  form: jsonb("form").notNull(),
  terms: jsonb("terms").notNull(),
  signedName: text("signed_name").notNull(),
  submittedAt: timestamp("submitted_at").defaultNow().notNull(),
});

// The Contract of Lease the owner prepares after approving a lease application. One per application.
// `body` is the contract text: the owner's template with the blanks filled in, then edited. The renter can read it once sent.
export const leaseContract = pgTable("lease_contract", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id").notNull().unique().references(() => application.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  // The contract details form (see ContractFields in src/lib/contract.ts). Its values fill the [BLANKS] in `body`.
  // Null for contracts whose body was saved already filled in.
  fields: jsonb("fields"),
  sentAt: timestamp("sent_at"),
  // The renter clicked "I've reviewed it, ready to sign". Cleared when the owner changes a sent contract.
  reviewedAt: timestamp("reviewed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// A short stay, or dates the host blocked. check_out is the day the guest leaves, so that night is free for the next guest.
// The database also refuses overlapping confirmed/blocked stays for a unit: the "booking_no_overlap" exclusion
// constraint in drizzle/0010, which Drizzle can't describe here.
export const booking = pgTable(
  "booking",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id").notNull().references(() => property.id, { onDelete: "cascade" }),
    guestId: text("guest_id").references(() => user.id, { onDelete: "cascade" }),
    status: bookingStatus("status").notNull().default("requested"),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    guests: smallint("guests").notNull().default(1),
    // Frozen when the guest books: the price (StayQuote), their details (GuestForm) and the agreement text they signed.
    quote: jsonb("quote"),
    form: jsonb("form"),
    agreement: text("agreement"),
    signedName: text("signed_name"),
    // The host signs by confirming.
    hostSignedName: text("host_signed_name"),
    confirmedAt: timestamp("confirmed_at"),
    // The host's reason for blocking the dates. Never shown to guests.
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [
    index("booking_property_idx").on(t.propertyId, t.checkIn),
    index("booking_guest_idx").on(t.guestId),
  ],
);

// Something a renter or guest raised with the owner: a repair, a complaint, a request.
export const issue = pgTable(
  "issue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id").notNull().references(() => property.id, { onDelete: "cascade" }),
    renterId: text("renter_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    status: issueStatus("status").notNull().default("open"),
    // A key of ISSUE_CATEGORIES in src/lib/issue.ts.
    category: text("category").notNull(),
    urgent: boolean("urgent").notNull().default(false),
    title: text("title").notNull(),
    description: text("description").notNull(),
    photos: text("photos").array().notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [
    index("issue_property_idx").on(t.propertyId, t.status),
    index("issue_renter_idx").on(t.renterId),
  ],
);

// The conversation on an issue. A row is a reply (body and photos) or a status change (status), never both.
export const issueMessage = pgTable(
  "issue_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    issueId: uuid("issue_id").notNull().references(() => issue.id, { onDelete: "cascade" }),
    authorId: text("author_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull().default(""),
    photos: text("photos").array().notNull().default([]),
    status: issueStatus("status"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("issue_message_issue_idx").on(t.issueId, t.createdAt)],
);

// A sub-meter reading. Usage and charge are computed when saved, using the rate in effect then.
// A reading with an amount is also the renter's bill for that period. Its total is the amount plus the extra charges.
// Unpaid earlier bills are added when a bill is shown (src/lib/bill.ts), and bills paid together share the same paid_at.
export const meterReading = pgTable(
  "meter_reading",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id").notNull().references(() => property.id, { onDelete: "cascade" }),
    utility: utilityKind("utility").notNull(),
    readingDate: date("reading_date").notNull(),
    reading: numeric("reading", { precision: 12, scale: 2, mode: "number" }).notNull(),
    previousReading: numeric("previous_reading", { precision: 12, scale: 2, mode: "number" }),
    previousDate: date("previous_date"),
    consumption: numeric("consumption", { precision: 12, scale: 2, mode: "number" }),
    ratePhp: rate("rate_php"),
    amountPhp: money("amount_php"),
    // Extra charges and due date from the owner's bill settings when the reading was saved.
    maintenancePhp: money("maintenance_php").notNull().default(0),
    environmentalPhp: money("environmental_php").notNull().default(0),
    vatPhp: money("vat_php").notNull().default(0),
    dueDate: date("due_date"),
    // The renter marks the bill paid, then the owner confirms. paid_by is null when the owner recorded the payment.
    paidAt: timestamp("paid_at"),
    paidById: text("paid_by_id").references(() => user.id, { onDelete: "set null" }),
    paidNote: text("paid_note"),
    confirmedAt: timestamp("confirmed_at"),
    // The owner said a payment marked by the renter didn't arrive. Cleared when it's marked paid again.
    notReceivedAt: timestamp("not_received_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    unique("meter_reading_unique").on(t.propertyId, t.utility, t.readingDate),
    index("meter_reading_property_idx").on(t.propertyId, t.utility, t.readingDate),
  ],
);

// The move-in and move-out checklists the owner fills in for an approved application. At most one of each.
// The renter can read it once sent, then confirms it or says what's different.
export const inspection = pgTable(
  "inspection",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id").notNull().references(() => application.id, { onDelete: "cascade" }),
    kind: inspectionKind("kind").notNull(),
    inspectedOn: date("inspected_on"),
    // InspectionItem[] in src/lib/inspection.ts. Empty until the owner first saves.
    items: jsonb("items").notNull().default([]),
    notes: text("notes").notNull().default(""),
    // Move-out only: the deposit and what is taken from it (Settlement in src/lib/inspection.ts). Repair costs are on the items.
    settlement: jsonb("settlement"),
    electricityReading: numeric("electricity_reading", { precision: 12, scale: 2, mode: "number" }),
    waterReading: numeric("water_reading", { precision: 12, scale: 2, mode: "number" }),
    // The rows these readings made in Utility bills, for sub-metered units.
    electricityMeterReadingId: uuid("electricity_meter_reading_id").references(() => meterReading.id, { onDelete: "set null" }),
    waterMeterReadingId: uuid("water_meter_reading_id").references(() => meterReading.id, { onDelete: "set null" }),
    // Set again on every change to a sent checklist, which also clears the renter's answer.
    sentAt: timestamp("sent_at"),
    confirmedAt: timestamp("confirmed_at"),
    renterNote: text("renter_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [unique("inspection_application_kind_uq").on(t.applicationId, t.kind)],
);

// Uploaded one at a time while the owner fills in the checklist. item_key is an item's key, or a METER_KEY.
export const inspectionPhoto = pgTable(
  "inspection_photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inspectionId: uuid("inspection_id").notNull().references(() => inspection.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    url: text("url").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("inspection_photo_inspection_idx").on(t.inspectionId, t.createdAt)],
);

// A renter's notice that they're ending their rent, and the time for the move-out inspection. One per application.
// Whoever didn't propose the time agrees to it; proposing another time clears agreed_at.
export const moveOut = pgTable("move_out", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id").notNull().unique().references(() => application.id, { onDelete: "cascade" }),
  moveOutDate: date("move_out_date").notNull(),
  reason: text("reason").notNull().default(""),
  inspectionDate: date("inspection_date").notNull(),
  inspectionTime: text("inspection_time").notNull(), // "14:00", Philippine time
  proposedByOwner: boolean("proposed_by_owner").notNull().default(false),
  // The owner's message with the time they proposed.
  ownerNote: text("owner_note").notNull().default(""),
  agreedAt: timestamp("agreed_at"),
  cancelledAt: timestamp("cancelled_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// ---------- Relations ----------

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  properties: many(property),
  buildings: many(building),
  applications: many(application),
}));
export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));
export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));
export const buildingRelations = relations(building, ({ one, many }) => ({
  owner: one(user, { fields: [building.ownerId], references: [user.id] }),
  photos: many(buildingPhoto),
  units: many(property),
}));
export const propertyManagerRelations = relations(propertyManager, ({ one }) => ({
  property: one(property, { fields: [propertyManager.propertyId], references: [property.id] }),
  building: one(building, { fields: [propertyManager.buildingId], references: [building.id] }),
  user: one(user, { fields: [propertyManager.userId], references: [user.id] }),
}));
export const buildingPhotoRelations = relations(buildingPhoto, ({ one }) => ({
  building: one(building, { fields: [buildingPhoto.buildingId], references: [building.id] }),
}));
export const propertyRelations = relations(property, ({ one, many }) => ({
  owner: one(user, { fields: [property.ownerId], references: [user.id] }),
  building: one(building, { fields: [property.buildingId], references: [building.id] }),
  photos: many(propertyPhoto),
  applications: many(application),
  readings: many(meterReading),
  bookings: many(booking),
  issues: many(issue),
}));
export const issueRelations = relations(issue, ({ one, many }) => ({
  property: one(property, { fields: [issue.propertyId], references: [property.id] }),
  renter: one(user, { fields: [issue.renterId], references: [user.id] }),
  messages: many(issueMessage),
}));
export const issueMessageRelations = relations(issueMessage, ({ one }) => ({
  issue: one(issue, { fields: [issueMessage.issueId], references: [issue.id] }),
  author: one(user, { fields: [issueMessage.authorId], references: [user.id] }),
}));
export const bookingRelations = relations(booking, ({ one }) => ({
  property: one(property, { fields: [booking.propertyId], references: [property.id] }),
  guest: one(user, { fields: [booking.guestId], references: [user.id] }),
}));
export const meterReadingRelations = relations(meterReading, ({ one }) => ({
  property: one(property, { fields: [meterReading.propertyId], references: [property.id] }),
}));
export const propertyPhotoRelations = relations(propertyPhoto, ({ one }) => ({
  property: one(property, { fields: [propertyPhoto.propertyId], references: [property.id] }),
}));
export const applicationRelations = relations(application, ({ one, many }) => ({
  property: one(property, { fields: [application.propertyId], references: [property.id] }),
  renter: one(user, { fields: [application.renterId], references: [user.id] }),
  lease: one(leaseApplication, { fields: [application.id], references: [leaseApplication.applicationId] }),
  contract: one(leaseContract, { fields: [application.id], references: [leaseContract.applicationId] }),
  inspections: many(inspection),
  moveOut: one(moveOut, { fields: [application.id], references: [moveOut.applicationId] }),
}));
export const inspectionRelations = relations(inspection, ({ one, many }) => ({
  application: one(application, { fields: [inspection.applicationId], references: [application.id] }),
  photos: many(inspectionPhoto),
}));
export const inspectionPhotoRelations = relations(inspectionPhoto, ({ one }) => ({
  inspection: one(inspection, { fields: [inspectionPhoto.inspectionId], references: [inspection.id] }),
}));
export const moveOutRelations = relations(moveOut, ({ one }) => ({
  application: one(application, { fields: [moveOut.applicationId], references: [application.id] }),
}));

export const leaseContractRelations = relations(leaseContract, ({ one }) => ({
  application: one(application, { fields: [leaseContract.applicationId], references: [application.id] }),
}));

export const leaseApplicationRelations = relations(leaseApplication, ({ one }) => ({
  application: one(application, { fields: [leaseApplication.applicationId], references: [application.id] }),
}));

export type Property = typeof property.$inferSelect;
export type Building = typeof building.$inferSelect;
export type MeterReading = typeof meterReading.$inferSelect;
export type Application = typeof application.$inferSelect;
export type Booking = typeof booking.$inferSelect;
export type User = typeof user.$inferSelect;
