import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { CONTACT_EMAIL, LEGAL_UPDATED, SITE_NAME } from "@/lib/site";

export const metadata = { title: `Privacy Policy · ${SITE_NAME}`, description: `How ${SITE_NAME} collects, uses and protects your personal data under the Data Privacy Act of 2012.` };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated={LEGAL_UPDATED}>
      <p>
        {SITE_NAME} (&quot;we&quot;, &quot;us&quot;) runs a website where property owners list rentals and renters search and apply for them.
        We respect your privacy and process personal data in line with the Data Privacy Act of 2012 (Republic Act No. 10173),
        its Implementing Rules and Regulations, and issuances of the National Privacy Commission (NPC).
      </p>

      <h2>1. What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> name, email address, mobile number (optional), password (stored only as a secure hash), and whether you are an owner or a renter.</li>
        <li><strong>Listing details (owners):</strong> property and building information, address, photos, rent and terms, utility rates, and meter readings you record.</li>
        <li><strong>Managers:</strong> the email address an owner invites to manage a property, and when the invitation was accepted.</li>
        <li><strong>Inquiry details (renters):</strong> your message to the owner, preferred move-in date and number of occupants.</li>
        <li><strong>Lease application (renters, only after you and the owner agree):</strong> full name and nickname, contact numbers, address, the type and number of up to two valid IDs, spouse or partner&apos;s name, employer, business or school and its address and contact number, an emergency contact, other tenants&apos; names, ages and work or school, the tentative start of your lease, and your typed signature. Religion is optional; if you give it, you consent to it being shared with that owner.</li>
        <li><strong>Contract of lease (owners and renters, after an application is approved):</strong> the contract text the owner prepares from their template, which includes both parties&apos; names, the renter&apos;s address and ID from their lease application, the lease terms and anything else the owner writes in it. An owner&apos;s own contract template is saved on their account.</li>
        <li><strong>Bed and breakfast bookings (guests):</strong> full name, contact number, home address, the type and number of one valid ID, the other guests&apos; names, your dates, any message to the host, and the short-stay agreement with your typed signature.</li>
        <li><strong>Issues and requests (renters, guests and owners):</strong> what you report about the place you rent, the photos you attach, and the replies between you and the owner.</li>
        <li><strong>Move-in and move-out (owners and renters):</strong> the checklists of the unit&apos;s condition with their photos and meter readings, the deposit and any deductions, the renter&apos;s confirmation or comments, and a renter&apos;s move-out date, message and inspection time.</li>
        <li><strong>Utility bills (owners and renters):</strong> meter readings, charges and amounts owed, when a bill was marked as paid and confirmed, any payment details the renter types in, and the account names and numbers an owner chooses to print on their bills.</li>
        <li><strong>Technical data:</strong> IP address, browser type and log-in session cookies needed to keep you signed in and to protect the site from abuse.</li>
      </ul>
      <p>We do not ask renters for bank details, or anyone for copies of their IDs, through the site. Athom doesn&apos;t handle payments: bills are paid directly to the owner. Bring photocopies of your IDs when you sign the contract with the owner.</p>

      <h2>2. Why we use it (purpose and legal basis)</h2>
      <ul>
        <li>To create and secure your account and provide the service you signed up for (contract).</li>
        <li>To show owners&apos; listings to the public, and to pass a renter&apos;s inquiry and lease application to the owner of that property (contract and consent).</li>
        <li>To send service emails, such as a new inquiry, an owner&apos;s reply, or a lease application (contract and legitimate interest).</li>
        <li>To prevent fraud and misuse and to comply with the law (legal obligation and legitimate interest).</li>
      </ul>
      <p>We do not sell your personal data and we do not use it for third-party advertising.</p>

      <h2>3. Who can see your data</h2>
      <ul>
        <li><strong>The public</strong> sees published listings, including the owner&apos;s display name, but not the owner&apos;s email or phone number.</li>
        <li><strong>An owner</strong> sees the inquiries sent to their own properties. A renter&apos;s email and mobile number are only shown once the owner replies. A lease application is shown only to the owner of that property, who uses it to check the tenant and prepare the lease contract. A contract of lease is shown only to that owner and, once the owner sends it, to that renter. A booking and its agreement are shown only to that host and guest; other visitors only see which nights are taken. An issue and its replies are shown only to the renter or guest who raised it and to that owner. Move-in and move-out checklists and move-out requests are shown only to that renter and that owner. A utility bill, with the owner&apos;s payment accounts, email and phone number, is shown only to that owner and the renter it&apos;s for; in a shared room, to everyone renting there.</li>
        <li><strong>Managers.</strong> An owner can invite other people to manage a property with them. Managers see everything about that property that its owner sees, including renters&apos; and guests&apos; details, until the owner removes them. The owner and the other managers see a manager&apos;s name, email and mobile number.</li>
        <li><strong>Service providers</strong> that host and run the site for us, under data processing terms: Vercel (web hosting and photo storage), Neon (database), Cloudflare (a bot check on the sign-up page, which sees your IP address and browser details) and our email provider. Some of these store data outside the Philippines; we use providers with appropriate safeguards as required by the Data Privacy Act.</li>
        <li><strong>Authorities</strong>, when required by law or a lawful order.</li>
      </ul>

      <h2>4. How long we keep it</h2>
      <p>
        We keep your account data while your account is active. If you delete your account, we delete or anonymise your personal data within
        30 days, except records we must keep longer by law. Owners are responsible for the tenant records (such as meter readings and statements)
        they choose to keep for their own business.
      </p>

      <h2>5. How we protect it</h2>
      <p>
        Data is encrypted in transit (HTTPS), passwords are hashed, and access is limited to what each user is allowed to see. No system is perfectly secure;
        if a personal data breach is likely to put you at risk, we will notify you and the NPC as the law requires.
      </p>

      <h2>6. Your rights</h2>
      <p>Under the Data Privacy Act you have the right to be informed, to access, to object, to erasure or blocking, to rectification, to data portability, to damages, and to file a complaint with the National Privacy Commission.</p>
      <p>To use any of these rights, email us at <strong>{CONTACT_EMAIL}</strong>. We will reply within 15 working days.</p>

      <h2>7. Cookies</h2>
      <p>We use cookies that keep you signed in and secure, and one that remembers the places you save with the heart. That one stays in your browser for up to a year and isn&rsquo;t linked to your account. We do not use advertising or tracking cookies.</p>

      <h2>8. Changes</h2>
      <p>If we change this policy in a meaningful way we will update the date above and, for significant changes, tell you by email.</p>

      <h2>9. Contact</h2>
      <p>
        Data Protection Officer, {SITE_NAME}: <strong>{CONTACT_EMAIL}</strong>. See also our <Link className="text-emerald-700 underline" href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
