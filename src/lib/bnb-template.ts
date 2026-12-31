// Athom's default Short-Stay (Bed and Breakfast) Agreement. Each host can edit and save their own copy (user.bnb_template).
// Same format as the Contract of Lease template (see contract-template.ts). The [BLANKS] are listed in BNB_BLANKS in stay.ts.
//
// Notes for whoever edits this:
// - The guest gets a temporary permission to stay, not a lease, so a guest who overstays has no tenant's rights to rely on.
// - Civil Code Arts. 1998 to 2003 make hotel and inn keepers answerable for guests' belongings, and Art. 2003 voids any
//   agreement that reduces this. Clause 13 therefore repeats the law's own limits instead of disclaiming everything.

export const DEFAULT_BNB_TEMPLATE = `# **SHORT-STAY AGREEMENT**
# **(BED AND BREAKFAST)**

This Agreement is made between:

**[HOST NAME]**, of legal age, with address at [HOST ADDRESS] and contact details [HOST CONTACT], hereinafter referred to as the "HOST";

# and

**[GUEST NAME]**, of legal age, with address at [GUEST ADDRESS], contact number [GUEST CONTACT], and valid ID [GUEST ID], hereinafter referred to as the "GUEST".

The HOST is the owner, or the duly authorized representative of the owner, of **[PROPERTY]**, situated at [PROPERTY ADDRESS], hereinafter referred to as the "UNIT". The parties agree as follows:

1. **NATURE OF THE STAY.** The HOST gives the GUEST a temporary and personal permission to stay in the UNIT as a transient guest, for the dates below only. This is a short-stay accommodation and not a contract of lease. It does not create a landlord and tenant relationship, does not give the GUEST any right to renew or extend the stay, and does not make the UNIT the residence of the GUEST. The GUEST shall not transfer this booking, or let anyone else use the UNIT, without the written consent of the HOST.

2. **PERIOD OF STAY.** The stay is for **[NIGHTS]**. Check-in is on **[CHECK IN DATE]** from **[CHECK IN TIME]**. Check-out is on **[CHECK OUT DATE]** not later than **[CHECK OUT TIME]**. Early check-in, late check-out and additional nights are allowed only if the HOST agrees in writing or by message beforehand, and may be charged.

3. **PRICE.** The GUEST shall pay the following:

a. Price per night: **[NIGHTLY RATE]**

b. Cleaning fee, charged once: **[CLEANING FEE]**

c. **Total for the stay: [TOTAL]**

[BREAKFAST] Water and electricity for ordinary use are included.

4. **MANNER OF PAYMENT.** The down payment to hold the dates is **[DOWN PAYMENT]**, payable once the HOST confirms the booking, and forms part of the total. The balance of **[BALANCE]** and the security deposit shall be paid on or before check-in. Payment shall be made only through traceable means, such as bank transfer, GCash or other e-wallet, or cash against a signed receipt. The HOST may refuse check-in until all amounts due are paid.

5. **SECURITY DEPOSIT.** The refundable security deposit is **[SECURITY DEPOSIT]**. It answers for damage, missing items, extra cleaning, lost keys or cards, extra nights and other amounts the GUEST owes under this Agreement. The HOST shall return it within **three (3) days** after check-out, less any deductions, with a list and photos of what was deducted. If the amount owed is more than the deposit, the GUEST shall pay the difference.

6. **CANCELLATION, NO-SHOW AND EARLY DEPARTURE.** [CANCELLATION TERMS]

If the GUEST does not arrive within **twenty-four (24) hours** after the check-in time and does not inform the HOST, the booking is treated as a late cancellation and the HOST may offer the UNIT to others. If the GUEST leaves early for reasons not caused by the HOST, the unused nights are not refundable.

If the HOST cancels, or cannot provide the UNIT, the HOST shall promptly refund everything the GUEST has paid for the nights not provided, including the security deposit.

7. **REGISTRATION OF GUESTS.** The stay is for **[NUMBER OF GUESTS]**, including children. The other guests are: [OTHER GUESTS]. The GUEST and all adult companions shall show a valid government-issued ID upon check-in. The GUEST must be at least eighteen (18) years old. Any minor must be accompanied by a parent or legal guardian, or by an adult who can show the written consent of the parent or guardian. The HOST may refuse check-in to anyone who cannot meet these requirements.

8. **OCCUPANCY AND VISITORS.** Not more than **[MAX GUESTS]** may stay in the UNIT. Only registered guests may stay overnight. Visitors need the prior consent of the HOST and are the responsibility of the GUEST. The HOST may charge for, or refuse, any person who is not registered.

9. **HOUSE RULES.** The GUEST and companions shall follow the rules of the building, condominium corporation or homeowners' association, and these house rules:
[HOUSE RULES]

10. **PROHIBITED ACTS.** The following are strictly prohibited in the UNIT and its premises: smoking and vaping, except in a designated area; illegal drugs; gambling; prostitution, human trafficking, and any form of exploitation or abuse of children; firearms, explosives and flammable materials; parties and events without the written consent of the HOST; noise that disturbs the neighbors; pets without the consent of the HOST; and any commercial photo or video shoot or other business use without the consent of the HOST. The HOST will report unlawful acts to the authorities.

11. **CARE OF THE UNIT.** The GUEST shall keep the UNIT clean and in good order, use its appliances and fixtures properly, and tell the HOST at once about any damage or defect. Any damage or missing item that the GUEST finds upon arrival should be reported within **twelve (12) hours** after check-in. The GUEST shall pay the reasonable cost of repairing or replacing anything that the GUEST, companions or visitors damage or lose, ordinary wear and tear excepted.

12. **KEYS AND ACCESS.** Keys, access cards, remote controls and door codes are for the registered guests only and shall be returned at check-out. The GUEST shall pay the cost of replacing any that are lost, including the lockset when necessary for security.

13. **BELONGINGS OF THE GUEST.** The GUEST shall inform the HOST of any valuables brought into the UNIT, keep doors and windows locked, and follow the HOST's reasonable instructions on their safekeeping. The HOST is not liable for loss or damage caused by the acts of the GUEST, companions or visitors, by the nature of the items themselves, or by force majeure. Nothing in this Agreement reduces the responsibility for guests' belongings that the Civil Code places on keepers of hotels and inns, where it applies.

14. **SAFETY.** The GUEST shall follow the safety instructions of the HOST and the building, including those on fire exits, cooking, and the use of pools, stairs and balconies, and shall supervise children at all times. The HOST is not liable for injury caused by the GUEST's or companions' own negligence or disregard of these instructions.

15. **ENTRY BY THE HOST AND PRIVACY.** The HOST may enter the UNIT to serve breakfast, clean, or make repairs at a reasonable time after informing the GUEST, and at any time in an emergency or when there is good reason to believe that an unlawful act is taking place. The HOST shall not place any camera or recording device inside the UNIT. Any camera in the outside or common areas shall be disclosed to the GUEST.

16. **VIOLATIONS.** If the GUEST or any companion commits a serious or repeated violation of this Agreement, or any unlawful act, the HOST may end the stay immediately upon notice. The GUEST and companions shall then leave the UNIT peacefully with their belongings. The nights not used are not refundable, and the HOST may recover the cost of any damage. The HOST may ask for the help of building security, the barangay or the police.

17. **OVERSTAYING.** The permission to stay ends automatically at the check-out time without need of demand. If the GUEST stays beyond it without the consent of the HOST, the GUEST shall pay **one and a half (1.5) times** the price per night for each night or part of a night of delay, plus the cost of any booking the HOST has to cancel or move because of it. Accepting this payment does not extend the stay or create a lease.

18. **ITEMS LEFT BEHIND.** The HOST shall inform the GUEST of any belongings left in the UNIT and keep them for **thirty (30) days**. The GUEST shall pay for their delivery. After that period, the HOST may dispose of unclaimed items. Perishable items may be thrown away at once.

19. **EVENTS BEYOND CONTROL.** If a typhoon, earthquake, flood, fire, government order or similar event makes the UNIT unsafe or impossible to reach or use, either party may cancel the affected nights without penalty, and the HOST shall refund the payments for those nights.

20. **DISCOUNTS, TAXES AND PERMITS.** Any discount that the law grants to senior citizens and persons with disability for this kind of accommodation shall be applied upon showing a valid ID. The HOST is responsible for the permits, registration and taxes that apply to operating the UNIT.

21. **PERSONAL DATA.** The HOST shall use the personal information of the GUEST and companions only for this booking, for security, and to comply with the law, and shall protect it in accordance with the Data Privacy Act of 2012.

22. **NOTICES AND CHANGES.** Notices may be given through Athom, text message, email or Messenger, to the contact details stated above. Any change to this Agreement is valid only if both parties agree to it in writing, including by message or email.

23. **DISPUTES.** The parties shall first try to settle any dispute between themselves, and through barangay conciliation when the law requires it. Any court action shall be filed in the proper court of the city or municipality where the UNIT is located. The losing party shall pay the reasonable attorney's fees and costs that the court may award.

24. **ENTIRE AGREEMENT.** This Agreement is the entire agreement of the parties on the stay. If any provision is declared invalid, the others remain in effect.

25. **ELECTRONIC SIGNATURES.** The parties agree to sign this Agreement electronically under the Electronic Commerce Act of 2000 (Republic Act No. 8792). The GUEST signs by typing his or her full name when requesting the booking. The HOST signs by confirming the booking. This Agreement takes effect only when the HOST confirms, and the names, dates and times recorded by Athom form part of it.
`;
