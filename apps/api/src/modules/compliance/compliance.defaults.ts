import type { LegalPageSlug } from '@gso/validations';

export interface ComplianceFieldMeta {
  key: keyof typeof DEFAULT_BUSINESS_CONFIG;
  label: string;
  mandatory: boolean;
}

export const DEFAULT_BUSINESS_CONFIG = {
  legalBusinessName: '[PENDING VERIFICATION — Enter Partnership Firm Legal Name]',
  brandName: 'GiftSolutionsOnline',
  entityType: 'Indian Partnership Firm (Registration Status: Pending Verification)',
  partnershipFirmAddress:
    '[PENDING VERIFICATION — Enter Registered Partnership Firm Address in India]',
  shopAddress:
    '[PENDING VERIFICATION — Enter Physical Gift Shop Address in Nanded, Maharashtra]',
  businessEmail: '[PENDING VERIFICATION — Official Email]',
  supportPhone: '[PENDING VERIFICATION — Support Ph]',
  grievanceOfficerName: '[PENDING VERIFICATION — Grievance Officer Name]',
  grievanceOfficerEmail: '[PENDING VERIFICATION — Officer Email]',
  grievanceOfficerPhone: '[PENDING VERIFICATION — Officer Ph]',
  workingHours: '[PENDING VERIFICATION — e.g. Monday to Saturday, 10:00 AM to 8:00 PM IST]',
  deliveryServiceAreas:
    'Nanded Municipal Corporation Limits & Selected Surrounding Areas, Maharashtra, India [Confirm serviceable PIN codes before launch]',
  returnAddress:
    '[PENDING VERIFICATION — Enter Physical Return & Inspection Desk Address in Nanded, Maharashtra]',
  fssaiNumber: null as string | null,
  gstin: null as string | null,
};

export const COMPLIANCE_FIELDS_META: ComplianceFieldMeta[] = [
  { key: 'legalBusinessName', label: 'Legal Business Name (Partnership Firm)', mandatory: true },
  { key: 'brandName', label: 'Brand Name', mandatory: true },
  { key: 'entityType', label: 'Legal Entity Type', mandatory: true },
  { key: 'partnershipFirmAddress', label: 'Partnership Firm Principal Address', mandatory: true },
  { key: 'shopAddress', label: 'Physical Shop Address (Nanded)', mandatory: true },
  { key: 'businessEmail', label: 'Official Business Email', mandatory: true },
  { key: 'supportPhone', label: 'Customer Support Phone', mandatory: true },
  { key: 'grievanceOfficerName', label: 'Grievance Officer Name', mandatory: true },
  { key: 'grievanceOfficerEmail', label: 'Grievance Officer Email', mandatory: true },
  { key: 'grievanceOfficerPhone', label: 'Grievance Officer Phone', mandatory: true },
  { key: 'workingHours', label: 'Working Hours', mandatory: true },
  { key: 'deliveryServiceAreas', label: 'Delivery Service Areas', mandatory: true },
  { key: 'returnAddress', label: 'Return & Inspection Address', mandatory: true },
  { key: 'gstin', label: 'GSTIN (If Applicable / Registered)', mandatory: false },
  { key: 'fssaiNumber', label: 'FSSAI Licence / Registration (If Applicable)', mandatory: false },
];

export interface LegalPageSeed {
  slug: LegalPageSlug;
  title: string;
  summary: string;
  requiresReview: boolean;
  contentMarkdown: string;
}

export const DEFAULT_LEGAL_PAGES: LegalPageSeed[] = [
  {
    slug: 'terms-and-conditions',
    title: 'Terms and Conditions',
    summary:
      'Rules governing use of GiftSolutionsOnline, inventory-direct purchases, pricing, party setup services, and governing law in India.',
    requiresReview: true,
    contentMarkdown: `# Terms and Conditions

> **[Legal Review Recommended]** Draft legal text prepared for Indian partnership retail and direct-inventory e-commerce operations. Have a qualified advocate review prior to live commercial launch.

## 1. Introduction & Business Model
Welcome to **{{brandName}}** (*{{legalBusinessName}}*), structured as an **{{entityType}}** operating an inventory-direct gift retail store in Nanded, Maharashtra, India. All products offered on this platform are sold directly by {{legalBusinessName}} from its owned stock — we do not operate a third-party multi-seller marketplace.

## 2. Eligibility & Account Registration
In accordance with the Indian Contract Act, 1872, users must be at least 18 years of age and legally competent to enter into a binding contract. Customers must register and verify accurate contact details (name, Indian mobile number, and delivery address) prior to placing an order so order confirmations, WhatsApp/SMS tracking, and statutory invoices can be delivered reliably.

## 3. Product Accuracy, Pricing & Statutory Disclosures
- **Maximum Retail Price (MRP) & Taxes**: All prices are quoted in Indian Rupees (INR). Where applicable under Central/State GST laws, tax invoices carry relevant HSN codes and tax breakdowns. GSTIN disclosure: **{{gstinDisplay}}**.
- **Packaged Commodities & Chocolates**: For pre-packaged gifts, packaged foods, and chocolates, statutory declarations under the *Legal Metrology (Packaged Commodities) Rules, 2011* (MRP, net quantity, manufacturer/packer/importer details, country of origin, and expiry/best-before dates) appear on physical product labels. **Food Safety Disclosure**: {{fssaiDisplay}}.
- **Stock Availability & Errors**: Orders are fulfilled against real-time ledger inventory. If an item becomes damaged or unavailable during final quality check, {{brandName}} will notify you promptly and refund any pre-paid amount in full.

## 4. Custom Hampers, Personalised Gifts & Event Decoration Setup
- **Personalised Printing & Handmade/Resin Items**: Items printed with custom photos, names, messages, or handmade resin items require customer confirmation before fabrication and cannot be cancelled once production starts.
- **Party & Event Decoration Setup**: Event decoration bookings require confirmed date, time slot (3–4 hours prior to event), venue access in {{deliveryServiceAreas}}, and advance confirmation of installation charges.

## 5. Limitation of Liability & Statutory Consumer Rights
Nothing in these Terms limits or waives your non-waivable statutory rights under the **Consumer Protection Act, 2019** and the **Consumer Protection (E-Commerce) Rules, 2020** (as amended).

## 6. Governing Law & Jurisdiction
These Terms are governed by the laws of India. Subject to consumer forum rights under the Consumer Protection Act, 2019, civil disputes are subject to the courts having territorial jurisdiction at Nanded, Maharashtra.

## 7. Contact & Grievance Officer
- **Business Email**: {{businessEmail}}
- **Customer Support**: {{supportPhone}} ({{workingHours}})
- **Grievance Officer**: {{grievanceOfficerName}} | {{grievanceOfficerEmail}} | {{grievanceOfficerPhone}}`,
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    summary:
      'How GiftSolutionsOnline collects, processes, protects, and deletes personal data in alignment with the Digital Personal Data Protection Act, 2023 and IT Act, 2000.',
    requiresReview: true,
    contentMarkdown: `# Privacy Policy

> **[Legal Review Recommended]** This Privacy Policy aligns with the **Digital Personal Data Protection Act, 2023 (DPDP Act)** — subject to applicable notified rules and commencement schedules — and the **Information Technology Act, 2000** with **IT (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011** where applicable.

## 1. Data Fiduciary Information
Personal data collected via **{{brandName}}** is processed by **{{legalBusinessName}}** (**{{entityType}}**), located at:
- **Principal Address**: {{partnershipFirmAddress}}
- **Physical Shop**: {{shopAddress}}

## 2. Personal Data We Collect
We collect only data strictly necessary to process gift orders, personalisation requests, home deliveries, and customer support:
- **Identity & Contact Data**: Name, email address, Indian mobile number, and delivery/billing addresses.
- **Order & Personalisation Inputs**: Greeting card text, photo uploads for custom printing, delivery instructions, and birthday/anniversary reminder dates voluntarily saved by you.
- **Transaction Metadata**: Payment gateway reference IDs, payment method (UPI/Card/COD), and statutory invoices. We **never** store raw credit/debit card numbers, CVVs, or UPI PINs on our servers.
- **Technical & Security Logs**: Session identifiers, audit timestamps, and grievance attachment files.

## 3. Purpose & Lawful Basis of Processing
We process your data based on your explicit consent at account registration/checkout and for legitimate performance of your purchase contract, order tracking notifications (WhatsApp/SMS/Email), fraud prevention, GST/accounting record retention under Indian tax law, and statutory grievance redressal.

## 4. Data Sharing & Sub-Processors
We **do not sell or rent** customer personal data. Data is shared strictly on a need-to-know basis with:
- Authorised payment gateways (e.g., Razorpay / Cashfree) for payment settlement.
- Logistics/courier partners (e.g., Shiprocket) and local Nanded delivery staff strictly to complete delivery or party setup.
- Government or law enforcement authorities only when mandated by applicable Indian law.

## 5. Data Retention & Security Safeguards
Passwords are encrypted using strong hashing (Argon2), API communications enforce authenticated session validation and RBAC isolation, and order/invoice records are retained only for statutory tax/accounting periods under Indian law. Uploaded custom photos and grievance files are stored securely with strict size and MIME type validation.

## 6. Your Rights as a Data Principal
Under the **Digital Personal Data Protection Act, 2023** (as commenced/notified), you have the right to:
1. Obtain a summary of your personal data processed by us.
2. Request correction, completion, or updating of inaccurate personal data.
3. Withdraw consent for optional reminders or marketing communications.
4. Request erasure of personal data where no legal retention obligation applies.
5. Register a grievance regarding privacy or data protection.

## 7. Contact for Privacy Concerns
To exercise your data rights or report a privacy grievance, contact our Grievance Officer:
- **Name**: {{grievanceOfficerName}}
- **Email**: {{grievanceOfficerEmail}}
- **Phone**: {{grievanceOfficerPhone}}
- Or submit a formal privacy ticket under **Privacy Concern** at our [Grievance Redressal Portal](/grievance-redressal).`,
  },
  {
    slug: 'shipping-and-delivery',
    title: 'Shipping and Delivery Policy',
    summary:
      'Delivery zones, same-day/1-day local dispatch in Nanded, scheduled party setups, courier deliveries, and inspection upon arrival.',
    requiresReview: true,
    contentMarkdown: `# Shipping and Delivery Policy

## 1. Serviceable Delivery Areas
**{{brandName}}** operates out of our physical gift shop at **{{shopAddress}}**.
- **Primary Local Delivery Area**: {{deliveryServiceAreas}}
- **Outstation Courier Shipping**: Available on eligible non-fragile, non-perishable gifts via authorised courier partners where serviceable PIN codes are confirmed at checkout.

## 2. Standard Gift Orders & 1-Day Local Dispatch
- **Ready Stocked Gifts**: Local Nanded orders confirmed before cut-off hours are generally dispatched within **1 business day** (or on your chosen scheduled surprise delivery date).
- **Custom Gift Hampers, Gift Cards & Resin Art**: Require production/assembly time. Standard handmade/custom orders are prepared and scheduled for **1-day express local delivery** where feasible, or as confirmed after estimate approval.

## 3. Birthday Party & Event Decoration Setup
- When you book our **Party & Small Event Decoration Setup**, our local team arrives at your venue **3 to 4 hours before the event time**.
- Decoration setup charges vary by venue distance, theme complexity, and add-ons, and are clearly communicated before confirmation.

## 4. Shipping Charges & Free Delivery Threshold
Applicable delivery fees (and any promotional free-delivery threshold displayed at checkout) are calculated transparently before payment confirmation in compliance with the Consumer Protection (E-Commerce) Rules, 2020.

## 5. Failed Delivery & Re-Attempt Policy
For surprise deliveries, please ensure an accurate recipient phone number and landmark are provided. If the recipient is unavailable after telephonic contact attempts, our team will coordinate a single re-delivery slot or shop pickup from **{{shopAddress}}**.

## 6. Damaged Parcels on Arrival
Please inspect fragile items, glassware, and hampers upon delivery. If external transit damage is visible, document a photo immediately and report it within **24 hours** via [Grievance Redressal](/grievance-redressal) or call **{{supportPhone}}**.`,
  },
  {
    slug: 'cancellation-policy',
    title: 'Cancellation Policy',
    summary:
      'Transparent cancellation rules for standard orders, customised/personalised gifts, chocolates/perishables, and booked event setups.',
    requiresReview: true,
    contentMarkdown: `# Cancellation Policy

> **[Legal Review Recommended]** Cancellation windows follow Consumer Protection (E-Commerce) Rules, 2020 fairness principles while protecting hygiene and made-to-order manufacturing realities.

## 1. Standard Ready-to-Ship Gifts
- **Before Packing / Dispatch**: You may cancel any standard stocked item without cancellation fee prior to order status moving to **Packing** or **Dispatched**.
- **After Dispatch / Out for Delivery**: Once handed over to our Nanded delivery staff or courier partner, cancellation cannot be guaranteed; eligible returns will be handled under our [Return and Refund Policy](/return-policy).

## 2. Customised, Printed & Handmade Products
- Personalised T-shirts, mugs, photo frames, photo lamps, engraved keepsakes, custom resin art, and bespoke hampers involve custom fabrication.
- **Cancellation is permitted only until artwork/production is confirmed and initiated**. Once production begins, orders cannot be cancelled unless defective or materially different from approved specifications.

## 3. Event & Birthday Decoration Bookings
- Event decoration bookings can be cancelled up to **24 hours prior** to the scheduled setup slot (subject to deduction of any custom non-reusable balloon/name-board procurement already completed).
- Cancellations requested within 24 hours of setup may incur a nominal visit/material allocation fee, disclosed upfront prior to booking.

## 4. Seller-Initiated Cancellations
In rare cases where an item fails final pre-dispatch quality inspection or force majeure prevents delivery, {{brandName}} will cancel the order immediately, inform you via WhatsApp/SMS/Email, and initiate a **100% refund** without deduction.

## 5. How to Request Cancellation
Request cancellation from your [Account Order History](/account), by contacting **{{supportPhone}}** / **{{businessEmail}}**, or via [Grievance Redressal](/grievance-redressal) selecting **Cancellation Request**.`,
  },
  {
    slug: 'return-and-refund',
    title: 'Return and Refund Policy',
    summary:
      'Eligibility, 48-hour damaged/wrong item reporting, non-returnable gift categories, inspection, and refund timelines.',
    requiresReview: true,
    contentMarkdown: `# Return and Refund Policy

## 1. Statutory Return Right on Defective, Damaged, or Wrong Items
In strict compliance with the **Consumer Protection (E-Commerce) Rules, 2020**, if you receive a **damaged, defective, expired, counterfeit, or wrong product**, or an item not matching its description, {{brandName}} will provide a full refund or replacement at **no extra cost to you**.
- Report transit damage, breakage (crockery, glass decor, photo frames), or missing items within **48 hours of delivery** with clear unboxing photos or short video.

## 2. Standard Return Eligibility (Unopened & Unused)
Eligible non-personalised stocked products may be returned within **7 days of delivery** provided they remain unused, unwashed, with original tags, manufacturer seal intact, and undamaged retail packaging.

## 3. Non-Returnable Categories (Unless Defective or Wrongly Delivered)
To maintain hygiene, safety, and custom-craft integrity, the following items are not eligible for change-of-mind returns:
- **Chocolates, confectionery, and packaged food products** (eligible only if tampered, spoilt, past expiry date, or wrong item delivered).
- **Personalised & Made-to-Order Gifts** (custom photo mugs, T-shirts, mobile covers, engraved items, custom name prints, handmade resin keepsakes).
- **Used or opened perfumes, cosmetics, and grooming kits**.
- **Party balloons, poppers, and event decoration services once installed**.

## 4. Return Address & Pickup Verification
Eligible returns are picked up by our local Nanded delivery team or courier partner, or may be handed over directly at:
- **Return Address**: {{returnAddress}}

## 5. Refund Timelines & Modes
- **Prepaid Orders (UPI / Card / NetBanking)**: Refunds are processed back to the **original payment source within 5 to 7 business days** after return pickup/inspection approval.
- **Cash on Delivery (COD) Orders**: Refunded via NEFT/IMPS bank transfer or verified UPI ID provided by the customer within **5 to 7 business days** of verification.
- Store credit is offered only if explicitly requested by the customer — never forced as a substitute for a valid cash/source refund.`,
  },
  {
    slug: 'exchange-policy',
    title: 'Exchange Policy',
    summary:
      'Same-value / variant exchange rules for watches, apparel gifts, crockery sets, and damaged-in-transit items.',
    requiresReview: true,
    contentMarkdown: `# Exchange Policy

## 1. When Exchanges Are Available
{{brandName}} supports hassle-free product exchanges within **7 days of delivery** for:
- **Damaged or Broken Items** (e.g., fragile crockery sets, ceramic planters, glass decor, photo frames damaged prior to handover).
- **Wrong Variant / Size / Colour Delivered** compared to your confirmed order.
- **Eligible Size / Variant Swaps** (subject to active inventory availability at our Nanded store).

## 2. Condition of Exchanged Items
Items submitted for exchange must be unused, unwashed, un-tampered, and returned in original retail boxes with all inserts, batteries, watch tags, and accessories intact.

## 3. Price Difference Handling
- **Even Exchange**: Same SKU/variant replacement at Rs. 0 additional cost.
- **Higher-Value Swap**: Customer pays only the difference at confirmation.
- **Lower-Value Swap**: Price difference is refunded to your original payment method / UPI within 5–7 business days.

## 4. Non-Exchangeable Items
Personalised printed goods (unless printing error/damage occurred on our part), opened perfumes/deos, chocolates/food packs (unless expired/damaged on receipt), and inflated party balloons are excluded from discretionary exchanges.

## 5. Return & Exchange Counter
Exchanges may be arranged via local pickup or in person at **{{shopAddress}}** / **{{returnAddress}}** during working hours (**{{workingHours}}**).`,
  },
  {
    slug: 'contact-us',
    title: 'Contact Us',
    summary:
      'Verified physical shop location, customer care phone/email, working hours, and local delivery coverage in Nanded.',
    requiresReview: false,
    contentMarkdown: `# Contact Us

We value every celebration you entrust to **{{brandName}}**. Reach our Nanded store team or customer support desk through the official channels below.

## 1. Physical Gift Store & Return Counter
- **Brand Name**: {{brandName}}
- **Legal Entity**: {{legalBusinessName}} ({{entityType}})
- **Shop Address**: {{shopAddress}}
- **Return Address**: {{returnAddress}}

## 2. Customer Care Channels
- **Customer Support Phone**: {{supportPhone}}
- **Official Business Email**: {{businessEmail}}
- **Working Hours**: {{workingHours}}

## 3. Serviceable Delivery & Party Setup Zones
- **Coverage**: {{deliveryServiceAreas}}

## 4. Formal Complaints & Statutory Redressal
If your order issue, refund, or quality concern has not been resolved through standard support, please submit a tracked complaint through our [Grievance Redressal System](/grievance-redressal) or view our [Customer Support & Grievance Officer Details](/grievance-officer).`,
  },
  {
    slug: 'grievance-redressal',
    title: 'Grievance Redressal Policy',
    summary:
      'Statutory complaint handling mechanism with unique ticket IDs, 48-hour acknowledgement SLA, and 1-month resolution commitment.',
    requiresReview: true,
    contentMarkdown: `# Grievance Redressal Policy

> **[Compliance Mandate]** Prepared in accordance with **Rule 4(4) and Rule 5(9)** of the **Consumer Protection (E-Commerce) Rules, 2020** read with the **Consumer Protection Act, 2019**.

## 1. Commitment to Fair & Timely Resolution
**{{brandName}}** (*{{legalBusinessName}}*) provides a structured, database-tracked **Grievance Redressal Mechanism** for all customers, order recipients, and data principals.

## 2. Statutory Timelines (SLA)
Every complaint filed via our [Grievance Redressal Portal](/grievance-redressal) or directed to our Grievance Officer is governed by strict statutory deadlines:
1. **Unique Ticket Generation**: Upon submission, the system assigns an immutable ticket number (e.g., \`GSO-GRV-...\`), records the exact timestamp, and dispatches an automated email receipt.
2. **48-Hour Acknowledgement**: Our designated Grievance Officer or authorised administrator must formally review and **acknowledge** your complaint within **48 hours** of receipt.
3. **1-Month Redressal**: Every complaint must be thoroughly investigated and **redressed/resolved within one (1) month** from the date of receipt.

*Note on Integrity*: A complaint is never marked as acknowledged or resolved automatically by software alone — status changes occur strictly upon documented human action by our Grievance team, recorded in a tamper-evident audit trail.

## 3. Escalation & Tracking
- Track live progress of any grievance anytime using your **Ticket Number** and registered email or phone number on the [Grievance Redressal Portal](/grievance-redressal).
- **Designated Grievance Officer**: {{grievanceOfficerName}}
- **Grievance Email**: {{grievanceOfficerEmail}}
- **Grievance Phone**: {{grievanceOfficerPhone}}

## 4. National Consumer Helpline & Statutory Rights
If a grievance remains unresolved beyond the statutory 1-month period, consumers remain fully entitled to seek remedies before the **National Consumer Helpline (1915 / consumerhelpline.gov.in)** or appropriate District/State Consumer Disputes Redressal Commissions under the **Consumer Protection Act, 2019**.`,
  },
  {
    slug: 'business-information',
    title: 'Business Information / Legal Entity Disclosure',
    summary:
      'Mandatory e-commerce entity disclosures under Rule 4 and Rule 5 of the Consumer Protection (E-Commerce) Rules, 2020, GST, Legal Metrology, and FSSAI.',
    requiresReview: true,
    contentMarkdown: `# Business Information & Legal Entity Disclosure

> **[Legal Review & Registration Check Required]** Statutory disclosure table mandated by the **Consumer Protection (E-Commerce) Rules, 2020**. No registration number is claimed unless verified and entered below.

## 1. Entity & Ownership Particulars
- **Legal Business Name**: {{legalBusinessName}}
- **Trade / Brand Name**: {{brandName}}
- **Entity Structure**: {{entityType}}
- **Principal / Partnership Firm Address**: {{partnershipFirmAddress}}
- **Physical Retail Gift Shop Address**: {{shopAddress}}
- **Return & Inspection Address**: {{returnAddress}}

## 2. Inventory-Direct E-Commerce Model
**{{brandName}}** operates as an **inventory-based e-commerce entity** selling gifts, toys, crockery, decorative items, accessories, chocolates, packaged confectionery, personalised products, and event decoration combos directly from its own store inventory to consumers.

## 3. Tax & Sectoral Registration Disclosures
- **GSTIN**: {{gstinDisplay}}
- **FSSAI Licence / Registration (Packaged Food & Chocolates)**: {{fssaiDisplay}}
- **Legal Metrology (Packaged Commodities) Rules, 2011**: All pre-packaged retail items carry mandatory MRP, net weight/volume, month/year of manufacture/packing/import, customer care address, and country of origin on the physical unit package.
- **Digital Personal Data Protection Act, 2023**: Subject to applicable rules and commencement schedules; customer privacy requests are handled by the Grievance Officer below.

## 4. Official Contact & Statutory Nodal Channels
- **Business Email**: {{businessEmail}}
- **Support Telephone**: {{supportPhone}}
- **Working Hours**: {{workingHours}}
- **Delivery Service Area**: {{deliveryServiceAreas}}
- **Grievance Officer**: {{grievanceOfficerName}} | {{grievanceOfficerEmail}} | {{grievanceOfficerPhone}}`,
  },
  {
    slug: 'grievance-officer',
    title: 'Customer Support and Grievance Officer Details',
    summary:
      'Direct contact card for Customer Care and the Statutory Grievance Officer appointed under Indian E-Commerce Rules.',
    requiresReview: true,
    contentMarkdown: `# Customer Support & Grievance Officer Details

## 1. Level 1 — Customer Support Desk
For delivery status inquiries, personalised hamper modifications, party setup timing, or general product queries:
- **Phone**: {{supportPhone}}
- **Email**: {{businessEmail}}
- **Working Hours**: {{workingHours}}
- **Store Desk**: {{shopAddress}}

## 2. Level 2 — Statutory Grievance Officer
Appointed in accordance with the **Consumer Protection (E-Commerce) Rules, 2020** and the **Information Technology Act, 2000**:
- **Officer Name**: {{grievanceOfficerName}}
- **Officer Email**: {{grievanceOfficerEmail}}
- **Officer Phone**: {{grievanceOfficerPhone}}
- **Correspondence Address**: {{partnershipFirmAddress}}

## 3. Statutory Response Timelines
- **Formal Acknowledgement**: Within **48 hours** of complaint receipt.
- **Final Resolution**: Within **1 month (30 days / calendar month)** from the date of receipt.

To file an officially tracked complaint with uploaded photo/PDF proof, visit our [Grievance Redressal Portal](/grievance-redressal).`,
  },
];

export interface ComplianceFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  relatedSlug: LegalPageSlug;
}

export const COMPLIANCE_FAQS: ComplianceFaqItem[] = [
  {
    id: 'faq-delivery-time',
    category: 'Shipping & Delivery',
    question: 'How fast does GiftSolutionsOnline deliver in Nanded?',
    answer:
      'Ready stocked gifts ordered before cut-off hours are generally delivered within 1 day across serviceable Nanded areas. Surprise gifts can also be scheduled for a specific date.',
    relatedSlug: 'shipping-and-delivery',
  },
  {
    id: 'faq-party-setup',
    category: 'Party & Event Decoration',
    question: 'How does the 3–4 hour birthday party decoration setup work?',
    answer:
      'Once your decoration combo and venue slot are confirmed, our Nanded delivery & setup team arrives 3 to 4 hours before your event to install balloons, lights, and backdrop props. Setup charges vary by event size and distance.',
    relatedSlug: 'shipping-and-delivery',
  },
  {
    id: 'faq-custom-cancel',
    category: 'Cancellations & Customisation',
    question: 'Can I cancel a personalised photo mug, hamper, or resin art order?',
    answer:
      'Customised orders can be cancelled before artwork approval and fabrication begin. Once custom printing or handmade resin work starts, orders cannot be cancelled unless defective or incorrect.',
    relatedSlug: 'cancellation-policy',
  },
  {
    id: 'faq-damaged-item',
    category: 'Returns & Refunds',
    question: 'What if I receive a broken crockery item, wrong gift, or expired chocolate?',
    answer:
      'Please take a clear photo immediately and raise a ticket under "Damaged Product" or "Wrong Product Received" on our Grievance Redressal portal within 48 hours. Verified defective/wrong/expired items qualify for a 100% free replacement or full refund.',
    relatedSlug: 'return-and-refund',
  },
  {
    id: 'faq-refund-days',
    category: 'Returns & Refunds',
    question: 'How many days does a refund take?',
    answer:
      'Prepaid UPI/card refunds are returned to your original payment source within 5–7 business days after inspection approval. COD refunds are sent via NEFT/IMPS/UPI after bank verification.',
    relatedSlug: 'return-and-refund',
  },
  {
    id: 'faq-grievance-sla',
    category: 'Grievance Redressal',
    question: 'How long does it take to get a response on a formal complaint?',
    answer:
      'Under the Consumer Protection (E-Commerce) Rules, 2020, every complaint is assigned a unique ticket ID on submission, formally acknowledged within 48 hours, and resolved within one month from receipt.',
    relatedSlug: 'grievance-redressal',
  },
  {
    id: 'faq-privacy-data',
    category: 'Privacy & Data Rights',
    question: 'Is my photo upload or gift message shared with anyone?',
    answer:
      'No. Personal photos, custom names, and recipient phone numbers are used strictly to prepare and deliver your gift order, in alignment with our Privacy Policy and Indian data protection standards.',
    relatedSlug: 'privacy-policy',
  },
];
