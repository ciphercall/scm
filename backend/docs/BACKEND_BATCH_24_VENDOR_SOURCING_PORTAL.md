# Backend Batch 24: Vendor Sourcing Portal

## Overview

This batch extends the existing SCM vendor, RFQ, and quotation workflow so procurement can:

- classify vendors by onboarding profile (`local` or `fixed`)
- classify vendors by sourcing role (`manufacturer` or `reseller`)
- target RFQs to specific vendor classes or keep them open to all eligible vendors
- send vendor-specific quotation invitation links by email
- accept quotation submissions from a tokenized public portal until the associated RFQ expires

## Active implementation tracker

| Step | Area | Status | Notes |
| --- | --- | --- | --- |
| 1 | Normalize vendor contract | Complete | Vendor semantics now use `local` or `fixed` plus `manufacturer` or `reseller`, fixed-vendor profile requirements are enforced during create or promotion, and the focused backend feature suite passes. |
| 2 | Add RFQ vendor targeting contract | Complete | `rfqs` now persist `targetVendorCategory` and `targetVendorType`, scope validation blocks mismatched invited vendors, and suggested vendor queries only surface scope-matching active approved vendors. |
| 3 | Add invitation token and mail pipeline | Complete | `rfq_vendors` now store invitation token, expiry, email recipient, sent timestamp, and viewed or responded timestamps, and RFQ send dispatches the vendor invitation mailer. |
| 4 | Add public quotation submission API | Complete | Public `GET` and `POST /api/v2/vendor-quotation-portal/{token}` endpoints now expose RFQ and vendor detail, live expiry metadata, and persist portal submissions through `vendor_quotations`. |
| 5 | Harden tests and canonical docs | Complete | Focused portal and classification feature tests pass, the two new migrations are marked as ran in the live Docker batch-8 database, the public routes are visible in `route:list`, and the canonical backend plus frontend guides are updated. |

## Planned backend changes

### Vendor master

- Narrow active procurement vendor onboarding to `local` and `fixed`
- Repurpose active procurement vendor type to `manufacturer` and `reseller`
- Preserve compatibility aliases in API resources so older vendor pages continue to read expected fields during rollout
- Enforce detailed profile requirements when a vendor is created as `fixed` or promoted from `local` to `fixed`

### RFQ workflow

- Add RFQ-level targeting fields for vendor onboarding category and vendor business type
- Reject invited vendors that do not match the RFQ scope
- Rework suggested-vendor logic to use active, approved, scope-matching vendors

### Invitation pipeline

- Generate per-vendor invitation tokens on RFQ send
- Bind token expiry to the associated RFQ due date
- Track viewed and responded timestamps on the invitation record
- Send vendor invitation emails through Laravel mailables

### Public quotation submission

- Expose a tokenized public read endpoint for invited vendors
- Expose a tokenized public submit endpoint for quotation responses
- Persist portal submissions through the live `vendor_quotations` table instead of a parallel table
- Mark invitation status as viewed or quotation submitted as the vendor progresses

## Verification target

- fixed-vendor validation rejects incomplete profile promotion
- RFQ targeting rejects mismatched vendor category or type
- sending an RFQ generates invitation tokens and sends emails to eligible vendors with email addresses
- public portal reads and submissions stop working when the RFQ expires or closes
- quotation submission through the public portal updates `rfq_vendors` response state and `quotationsReceived`

## Verification record

- `tests/Feature/VendorSourcingClassificationTest.php` and `tests/Feature/RfqInvitationPortalTest.php` pass together with `OK (6 tests, 46 assertions)` inside the Docker Laravel runtime.
- The live development database reports `2026_04_21_183000_normalize_vendor_sourcing_classifications` and `2026_04_21_183100_add_rfq_invitation_portal_contract` as `Ran` in migration batch `8`.
- `php artisan route:list | grep vendor-quotation-portal` in the live container returns both the public `GET` and `POST` token routes.