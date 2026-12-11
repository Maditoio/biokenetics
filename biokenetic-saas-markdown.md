# Biokinetics Practice SaaS — AI Build Specification

## 1. Build objective

Build a staff-facing electronic patient record (EPR) application for independent biokinetics practices. Deploy one configurable SaaS application. After sign-in, staff enter the workspace of a practice where they have an active membership. Each practice manages its users, permissions, and records independently.

**Client workflow source.** *SHADRACK HASHONA BIOKINETICIST*, “Electronic Patient Record (EPR): System Overview and Workflow,” sections 1–14, supplies the clinical, scheduling, billing, reporting, and recordkeeping requirements. Sections 5 and 6 of this specification restate the operational requirements so the build can proceed from this file alone. Hashona Biokinetics is the first practice and configures its own name and branding through settings.

**Product owner requirements.** Build a reusable SaaS with practice-level isolation and login routing, configurable practice roles and action permissions, right-side modal drawers, and a Vercel deployment using Vercel Blob and PostgreSQL.

**Implementation defaults.** Use the stack and workflow decisions below where the brief leaves room for choice. Keep the first release invite-only with platform-assisted practice onboarding, staff-entered claim tracking, and manual payment recording. Future scope includes SaaS subscription billing, automated medical aid submissions, payment processing, patient accounts, and custom domains.

## 2. Stack and deployment

- Use Next.js App Router and TypeScript on Vercel with the Node.js runtime for database, file, and PDF operations. Use server-side validation and a typed data-access layer. Use an accessible dialog primitive for right-side drawers.

- Use managed PostgreSQL with connection pooling compatible with Vercel functions and interactive transactions. Select the provider and regions after the production data review in section 9. Keep SQL migrations versioned and use separate migration and runtime credentials. [Postgres on Vercel]([https://vercel.com/docs/postgres](https://vercel.com/docs/postgres))

- Use a maintained identity provider or auth library for verified accounts, secure sessions, invitations, password recovery where applicable, and MFA. Store authorization in PostgreSQL. The auth provider confirms identity and the application resolves the current practice membership and grants on the server.

- Use private Vercel Blob for referral letters, investigation files, clearance documents, and any persisted PDFs. PostgreSQL stores ownership, access rules, and file metadata. Use ZAR and Africa/Johannesburg as initial practice defaults. Store instants with time zone and calendar-only dates as dates. Format dates, times, and money using practice settings. [Vercel private Blob documentation]([https://vercel.com/docs/vercel-blob/private-storage](https://vercel.com/docs/vercel-blob/private-storage))

- Maintain separate development, preview, and production databases, authentication configurations, and Blob stores. Use synthetic data in development and previews. Document local setup, environment variables, migrations, preview verification, production deployment, and rollback. Keep credentials out of the repository.

## 3. Practice access and permissions

### Practice lifecycle and sign-in

1. A platform operator creates a practice with a unique slug and issues a first-owner invitation. Provision starter roles and practice settings in the same transaction as the practice. Provide an operator-only onboarding command or console that works without access to patient records.

2. An authorized practice admin invites a user by email and chooses a role from the practice. Invitations bind the intended practice, verified email, and role. Store tokens securely, expire them, and allow revocation and one-time acceptance.

3. On sign-in, route a user with one active membership to that practice. Show a practice picker for several active memberships and a switcher in the workspace. A user with zero active memberships sees an invitation or access screen. Revalidate membership on each protected request, including when resolving a saved workspace or a deep link.

4. Practice admins can view members, invite and revoke invitations, edit roles, assign roles, suspend access, and restore access subject to their own grants. Revocation and permission changes take effect on the next protected request. Clear practice-bound client state on workspace switch or sign-out.

5. Reserve ownership transfers for the current practice owner. Implement owner transfer, suspension, and role updates transactionally so every enabled practice retains an active owner. Keep platform operational privileges separate from workspace roles and make administrative changes auditable.

### Permission model

Use one practice-scoped role per membership in v1. A practice can copy a starter role and select individual grants in a permission grid. Persist stable permission keys and deny access by default. Use independent read, create, edit, and removal actions where the resource supports them. Grant additional actions separately where they carry different consequences.

| Area | Actions |

| --- | --- |

| Patient demographics | Read, create, edit, archive, restore |

| Medical history and clinical documents | Read, create, edit, delete draft, sign or finalise, amend signed record, upload or download attachments |

| Assessments, SOAP, treatment, reassessments and discharge | Read, create, edit draft, delete draft, sign, amend |

| Exercise programmes | Read, create, edit draft, delete draft, publish revision, retire |

| Appointments | Read, create, edit, cancel, delete erroneous draft where supported |

| Invoices | Read, create, edit draft, delete draft, issue, void |

| Payments and claims | Read, record, update claim, reverse payment |

| Reports and exports | Read, generate, export or download, scoped to the underlying data |

| Practice administration | Read members, invite, assign role, suspend or restore membership, manage roles, edit settings, read audit |

Seed starter roles. **Owner** can administer the practice and grant workspace access. **Practice Admin** manages practice settings, users, and permitted roles. **Clinician** handles patient and clinical workflows. **Reception** handles intake and scheduling. **Billing** can maintain financial records and see the minimum patient identifiers and service details needed for billing. Clinical and financial grants are explicitly configured, including for owners and administrators. Give practices a way to review effective permissions for a member.

Restrict a delegated admin to editing or assigning non-protected roles whose current and resulting grants are within that admin's authority. Check both the target member's existing role and the requested new role when changing memberships. Prevent self-escalation, editing a protected or more privileged role, or weakening owner safeguards by changing a role used by other members. Require explicit dependencies for actions such as edit plus read. Explain invalid combinations in the permission editor.

### Isolation enforcement

- Use workspace URLs such as `/p/[practiceSlug]/patients/[patientId]`. Resolve the slug to a validated practice context on the server. For each protected request, check the authenticated user, current active membership, required action, and resource ownership before returning data or changing state. Treat URL parameters, form fields, client state, and job payloads as inputs to validate.

- Scope all practice-owned rows with `practice_id NOT NULL`. Require composite foreign keys such as `(practice_id, patient_id)` and use patient-aware composite keys when linking a SOAP note to an encounter or a payment to an invoice. Put tenant filters on lookups, joins, lists, counts, search, reports, exports, and background work. Use response shapes that omit fields the caller may not read.

- Enable and force PostgreSQL row-level security on tenant tables. Use a least-privilege runtime role without table ownership or `BYPASSRLS`. Establish authorized tenant context transaction-locally on the same connection as the queries and fail closed when absent. Apply policies to reads and writes. Resolve initial memberships with a narrow identity-scoped bootstrap query or function that returns only the signed-in user's workspace metadata. Test transaction reuse with the actual pool configuration. [PostgreSQL row security]([https://www.postgresql.org/docs/17/ddl-rowsecurity.html](https://www.postgresql.org/docs/17/ddl-rowsecurity.html))

- Route files through authorized endpoints using application attachment IDs. Derive Blob paths on the server using opaque identifiers. Recheck practice membership, record permissions, and attachment state before streaming. Apply private, no-store responses to files and sensitive application pages. Keep authenticated patient data out of shared caches, public URLs, client persistence, error logs, tracing payloads, and analytics. Return a generic missing response for records outside the authorized practice.

## 4. Data and record integrity

| Domain | Core records |

| --- | --- |

| Platform and access | Users, practices, practice settings, memberships, invitations, roles, role grants, audit events |

| Patient and file intake | Patients, medical history versions, attachments |

| Care | Assessments, treatment sessions, SOAP notes, exercise programmes and programme versions/items, reassessments, discharge summaries |

| Scheduling | Appointments and status changes |

| Finance | Invoices and line items, payments and reversals, medical aid claims and claim status history |

| Reporting | Progress report drafts and issued versions when saved, export audit events |

- Assign each patient an immutable, practice-unique File ID at registration using a concurrency-safe database mechanism. Use the patient’s internal ID for foreign keys and display the permanent File ID throughout the workspace. Keep one record per patient per practice. Creating, searching, and duplicate detection stay within that practice.

- Normalize valid South African ID values. Store the full identifier encrypted with restricted reveal and use a practice-scoped keyed lookup value for exact search and a partial unique index for supplied ID values. Validate date of birth consistency where applicable. Support patients without a South African ID. Warn of likely duplicates using normalized name, date of birth, and contact details. Let authorized staff review possible matches. Avoid treating shared contact details as proof of duplication.

- Record the date of care separately from system creation and update timestamps. Record author and actor IDs. Use draft and signed states for clinical entries. Safe deletion applies to eligible drafts. Preserve signed content and use signed amendments showing author, time, reason, and prior version. Archive patient profiles and keep their File IDs and history available to authorized staff. Treat permanent purge as a separate approved data-retention process.

- Commit linked writes and audit events transactionally. Use optimistic concurrency for edits, unique constraints for identifiers, and idempotency for actions that can be retried, especially invitation acceptance, payment recording, and file finalization. Write explicit migrations and database constraints for state and relationship invariants.

- Use integer minor units or exact decimal for money. Invoice totals and balances are computed from line items, valid payments, and reversals. Payment amount, payer, method, and date remain traceable. Preserve issued invoice snapshots and handle corrections through voiding and reissuance or traceable payment reversals. Reject overpayments in v1 and send concurrent or duplicate submissions through the same server-side validation.

## 5. Patient and clinical workflows

The patient workspace is the entry point for the full journey. The default sequence is intake, history, baseline assessment and SOAP, treatment and programme progression, reassessment, continued care or discharge, and billing or reporting. The same patient can have recurring visits, updated history, and later follow-up. Scheduling and finance can operate in parallel with care.

| Module | Required behavior and fields |

| --- | --- |

| **Patient intake** | Capture first name and surname, South African ID if available, date of birth, gender, contact details, address, email, medical aid and membership number when applicable, primary condition or referral reason, referring practitioner or source, registration date, and status. Assign the permanent File ID. Search by File ID, SA ID, name, and contact details. Show a duplicate warning or block confirmed duplicates. |

| **Medical history** | Capture presenting complaint and history of the current condition, prior injuries, surgeries and admissions, diagnoses and comorbidities, medications and prior treatments, prior rehabilitation or biokinetics, allergies and precautions, relevant family and social history, occupational and sport/activity history, and lifestyle and risk factors. Record relevant investigations, referrals, medical clearance and restrictions. Let clinicians update the history while preserving earlier versions. |

| **Baseline assessment** | Record dated subjective findings and symptoms, pain severity and location, posture, range of motion (ROM), strength and endurance, flexibility and muscle length, coordination and neuromuscular control, balance and proprioception, functional movement, relevant cardiovascular or respiratory findings, anthropometrics/body composition, and outcome measures. Capture interpretation, impairments, functional limitations, rehabilitation goals, and proposed treatment. Support optional fields for tests that are clinically inapplicable. |

| **SOAP notes** | Capture four labelled fields. Subjective includes symptoms, pain change, functional difficulties, response and patient-reported progress or setbacks. Objective includes ROM, strength, functional performance, posture or movement, balance or coordination, exercise performance and tolerance, and other measurements. Assessment contains clinical interpretation, status, response, and remaining impairments. Plan contains intervention, exercise dosage and progression, programme changes, home exercise, referrals or investigations, and next visit or reassessment. Link every note to the patient and to its assessment, treatment session, or reassessment when applicable. |

| **Treatment sessions** | Record an individual visit with File ID, date, weekday derived from the date, start/end times, treated condition, actual interventions and exercises, sets/reps/duration/intensity/resistance, tolerance and response, pre/post pain where relevant, adverse events or concerns, and next-session recommendations. Optionally link the appointment and label planned and performed activities in the UI. Preserve the session and its SOAP note in the timeline. |

| **Exercise programmes** | Capture programme name, issue date, review date, status, and ordered items with exercise name and description, sets/reps or duration, frequency, resistance or intensity/load, instructions, and precautions. Allow clinicians to create a new version from an existing programme and review prior published versions and dosage. |

| **Reassessment** | Capture current pain and symptoms, ROM, strength and endurance, balance and neuromuscular control, functional capacity and movement quality, cardiovascular fitness when relevant, anthropometrics or body composition, outcome measures, and patient-reported function. Let staff compare chosen measurements and goals with baseline and previous reassessments. Preserve measure name, date, units, and relevant side or scale so comparisons are meaningful. Document interpretation, progress, remaining impairments, and plan changes. |

| **Discharge** | Add a dated discharge summary with status, goal outcomes, recommendations and follow-up. Allow authorized staff to reopen care on the same file. Retain the original discharge and care history. |

## 6. Scheduling, finance and reporting

**Appointments.** Provide a calendar and list filterable by date, status, and responsible practitioner where assigned. Link the selected patient and display name and File ID. Capture start and end, type, status, reason, and notes. Support booked, attended, cancelled, and did not attend. Keep appointment status history and let an attended visit start a linked treatment entry with appointment fields prefilled. Warn about scheduling overlaps and let the practice confirm legitimate overrides.

**Invoicing and payments.** Create invoices with practice-unique numbers, patient File ID, invoice date, service dates, descriptions, and amounts. Allow a line to link to a service or treatment visit while showing finance staff only permitted billing fields. Record partial or full payments with amount, payer type (patient or medical aid), date, method, and reference. Show paid total and outstanding balance after deductions. Provide invoice lists by patient, date, and balance to find unpaid accounts.

**Medical aid claims.** Store the claim reference and links to the relevant invoice and service lines. Track not submitted, submitted, pending, paid, rejected, and partially paid, with status dates and relevant notes. Allow a rejected claim to return to submitted while preserving the original status history. Show outstanding claims separately from unpaid balances. Changing claim status must leave balance calculation tied to actual payment entries.

**Patient workspace and progress reports.** Provide overview and dated timeline, medical history, baseline and reassessments, SOAP and sessions, exercise programmes, appointments, billing, attachments, and reports based on permissions. Use a clinical progress report template with baseline, treatment received, reassessment findings, progress against goals, and recommendations for follow-up or discharge. Let practitioners review and edit report drafts before issuing. Generate a print-ready PDF with practice branding, File ID, reporting period, and clinician details. Apply the same access rules when previewing, generating, or downloading a report. Keep clinical narratives and financial details in separately authorized views and exports.

## 7. Interface

- Use a practice-branded shell with the active practice and switcher, navigation based on permissions, patient search, and task-focused patient pages. Show loading, empty, error, and restricted states. Use consistent form labels, units, and validation messages.

- Open create, edit, and quick detail actions in a modal drawer sliding in from the **right edge**. Examples include registration, appointment booking, treatment and SOAP, payment entry, invitations, and role edits. Keep the selected row and list filters behind the drawer. Use a wide drawer or dedicated screen for large comparisons and reports. On small screens, allow the drawer to fill the viewport.

- Use an accessible title, keyboard operation, focus trap and restoration, Escape behavior, reduced-motion support, scrollable form body, and sticky action footer. Confirm before discarding unsaved changes. Keep entered values visible after validation or save failures. Prevent repeated submissions. On success, refresh the affected view and show a confirmation.

- Provide explicit confirmation and capture a reason for sensitive state changes such as archiving a patient, amending a signed note, voiding an invoice, reversing a payment, or issuing a role that changes access.

## 8. Attachments and audit

- Store practice ID, patient ID, optional record link, original display name, Blob path, content type, size, checksum, uploader, and status. Use an allowlist such as PDF, PNG, and JPEG for v1 with a configurable file-size limit. Confirm file type and size server-side and scan before making attachments downloadable. Use upload intents, pending records, verified upload completion, and retryable cleanup for orphaned files. If direct upload is needed, authorize a short-lived upload for one server-selected path and validate the result before linking it. [Vercel private Blob documentation]([https://vercel.com/docs/vercel-blob/private-storage](https://vercel.com/docs/vercel-blob/private-storage))

- Capture audit events for sensitive reads, writes and state changes, exports, downloads, user and role administration, and relevant permission denials. Record practice, actor, action, target type and ID, timestamp, outcome, and amendment or state-change reason when applicable. Restrict access and protect audit records from ordinary updates or deletion. Keep diagnoses, note bodies, raw IDs, credentials, and full request bodies out of event payloads and observability tools.

## 9. Production data safeguards

The patient brief calls for POPIA-aligned handling. Build support for secure access, documented retention and deletion, correction and export requests, breach response, backups, and recovery. Use HTTPS, secure session cookies, verified identity, MFA for privileged accounts, and protected encryption keys. Rate-limit sign-in, invite, search, upload, and export operations as appropriate. Verify backup and restore of both record data and attachment access. Document how an authorized operator recovers service while limiting production access.

Before using real patient data, have the product owner and practice confirm their processing responsibilities and operator agreements, permitted processing and data locations, cross-border arrangements if applicable, retention and disposal periods, and incident procedure. Review Vercel functions, Blob, PostgreSQL, authentication, email, error tracking, and backups for data handling. Use synthetic data through development and demonstration. These are deployment decisions and should be recorded before production onboarding. [POPIA]([https://www.justice.gov.za/legislation/acts/2013-004.pdf](https://www.justice.gov.za/legislation/acts/2013-004.pdf)) · [2026 health information processing regulations]([https://www.gov.za/sites/default/files/gcis_document/202603/54268gon7198.pdf](https://www.gov.za/sites/default/files/gcis_document/202603/54268gon7198.pdf))

## 10. Build sequence and acceptance

1. **SaaS foundation.** Implement migrations, authentication, practice provisioning, membership and invitation flows, permission enforcement, workspace shell, drawers, and audit. Seed two practices with overlapping File IDs and users with different access.

2. **Intake and care.** Deliver patient search and registration, history and attachments, assessments, SOAP, treatment, versioned programmes, reassessment comparison, discharge, and patient timeline. Release each workflow through the real UI and database.

3. **Scheduling, finance and reports.** Deliver appointments, invoices, payments, claims, and progress report/PDF. Apply per-action checks throughout.

4. **Release handoff.** Run linting, type checks, migration tests, integration tests and end-to-end tests in a production-like preview. Supply the repository, migration and demo seed commands, demo sign-in instructions, environment variable template, and a Vercel deployment and recovery guide.

### Required verification

- Sign in as a one-practice user and land in that practice. As a multi-practice user, switch and see only the chosen practice’s data. Confirm direct links respect current membership. Suspend a user with an existing session and verify that further protected actions are denied.

- Attempt cross-practice record lookup, write, search, linking, PDF export and download, and file access with a valid identifier from another practice. Verify isolation in the app, in database policies under the runtime role, and when a pooled connection is reused.

- Give a practice role permission to view and create appointments only. Verify edit and cancellation are denied in both the UI and server. Verify reception cannot view notes, billing cannot download clinical files, and role editors cannot escalate privileges or remove the last owner. Confirm role edits take effect without a fresh login.

- Register a patient, reject a concurrent exact-ID duplicate in the same practice, then progress through assessment, SOAP, attended treatment, exercise revision, reassessment, discharge and progress report. Verify earlier records remain available, cross-patient links fail, and signed amendments retain author, date, reason, and previous content.

- Issue an invoice for R1,000, record a R250 patient payment and a R500 medical aid payment, and verify the balance is R250. Check claim status history, duplicate payment retries, concurrent payments, and traceable reversal. Verify the billing role can complete the workflow using billing data alone.

- Upload a supported attachment, deny access while pending review, and download it after clearance as an authorized user. Verify lost access blocks future downloads, failures do not publish broken references, and audit records exist for the required events.

- Verify the right-side drawers on desktop and mobile using keyboard and touch. Check focus return, unsaved-change handling, validation, and recovery after server errors.

- Demonstrate backup recovery and confirm that a preview deployment uses isolated services and synthetic data.

### Decisions to confirm before live onboarding

- Clinical templates, measurement scales, mandatory fields, and attendance and discharge conventions the first practice uses.

- Invoice layout, numbering format, tax treatment, and medical aid service codes or remittance details that the first practice expects. Preserve manual claim tracking for the initial build.

- Staff role assignments and which clinical or financial functions each administrator needs, plus the PostgreSQL provider, service regions, retention schedule, and file limits. Apply the implementation defaults with synthetic records while these details are confirmed.