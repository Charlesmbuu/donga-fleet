# Integration Boundaries

No external payment, messaging, mapping, or corporate-system integration is
currently active. Public requests and recruitment applications are stored in
DongaFleet's private Supabase database. The application does not send SMS,
WhatsApp messages, emails, payments, or route requests on a user's behalf.

## M-Pesa Daraja

Before implementation, obtain an approved Daraja application, business
Shortcode/Paybill/Till details, consumer key and secret, passkey where
applicable, callback URL/domain, and the required production access approval.
Credentials must be stored server-side in a secret manager, never in browser
environment variables. The implementation must validate callbacks, prevent
replay/duplicate posting, reconcile provider references, and retain human
approval for transfers and exceptional financial actions.

## SMS and WhatsApp Business

Before implementation, obtain an approved provider account, sender ID or
WhatsApp Business profile, templates and required opt-in/consent language,
delivery callback configuration, and the organization's approved messaging
policy. Provider credentials and webhook signing secrets must remain
server-side. No messages are currently sent.

## Mapping and route services

Before implementation, obtain an approved provider account and API key, confirm
commercial usage and billing limits, restrict keys to the required server-side
environment, and document location-data consent and retention. There is no
mapping, geocoding, distance calculation, or live route integration today.

## Corporate customer systems

Before implementation, agree on the data-sharing purpose, permitted fields,
retention, support owner, security contact, and incident process. Obtain
technical API documentation, scoped credentials, sandbox access, and written
partner approval. No customer-system API is currently connected.

## Public intake operations

The website lists only services an authorized manager has explicitly marked
active and published. Intake forms require a published business profile and
service listing; service requests cannot be submitted for unpublished
services. Public submissions are validated by PostgreSQL functions and cannot
read customer or application records.

The `/book` flow currently requests only published motorcycle transport or
delivery services. Status access uses a random customer-held access code;
customers must save the code because there is no account recovery or OTP flow.
Dispatch and rider status changes use database-enforced role and assignment
checks. A completed booking is not automatically priced or charged. An
authorized operator may link one manually confirmed cash, M-Pesa, or bank
receipt as a pending transaction; there is no provider payment confirmation or
automatic posting.

These public database functions do not yet include CAPTCHA, IP-based rate
limiting, automated email delivery, or document upload. Before broad public
promotion, configure an approved anti-abuse layer (such as a rate-limiting
edge endpoint and CAPTCHA) and confirm data-retention/privacy notices. Do not
describe these safeguards or integrations as active until implemented and
verified.
