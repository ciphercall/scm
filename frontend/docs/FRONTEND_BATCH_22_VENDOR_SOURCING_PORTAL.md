# Frontend Batch 22: Vendor Sourcing Portal

## Overview

This batch aligns the live SCM vendor, RFQ, and quotation pages with the new sourcing contract:

- vendor onboarding category is `local` or `fixed`
- vendor business type is `manufacturer` or `reseller`
- RFQs can target a vendor category, a vendor type, or remain open to all vendors
- invited vendors receive a tokenized public quotation page with RFQ detail, countdown, and submission inputs

## Active implementation tracker

| Step | Area | Status | Notes |
| --- | --- | --- | --- |
| 1 | Update vendor master UI | Complete | Vendor create, update, filters, details, and grid summaries now use the new classification language, touched selects are searchable, and the frontend build completes successfully. |
| 2 | Update RFQ targeting UI | Complete | RFQ create and update now expose searchable vendor onboarding and business-type scope selectors, prune invited vendors to matching options, and show the active scope in the header and sidebar. |
| 3 | Add public vendor quotation portal | Complete | `/vendor-quotation-portal/:token` now renders a portable public quotation form with RFQ detail, vendor context, buyer instructions, live expiry countdown, and token-based submission through the backend portal endpoints. |
| 4 | Align quotation management surfaces | Complete | Internal quotation capture now surfaces RFQ sourcing scope and invited vendor classification labels so procurement can see the constrained invitation set before pricing. |
| 5 | Verify build and update canonical docs | Complete | The frontend production build completes with `EXIT 0`, only chunk-size warnings remain, and the canonical frontend and backend SCM guides now describe the live portal contract. |

## Planned frontend changes

### Vendor pages

- Replace legacy vendor type options with `manufacturer` and `reseller`
- Limit active onboarding category options to `local` and `fixed`
- Surface the distinction between quick local entry and fixed-vendor detail requirements
- Keep vendor selectors searchable on touched routes

### RFQ pages

- Add vendor category and vendor type scope selectors to the RFQ targeting section
- Restrict invited-vendor choices to the selected sourcing scope
- Preserve the existing compact, search-first RFQ layout instead of reintroducing large legacy forms

### Public quotation page

- Add a top-level public route outside the authenticated app shell
- Show RFQ code, title, due time, and item detail as read-only context
- Prefill registered vendor information when available
- Capture price, lead time, brand, origin, payment terms, and delivery notes in one portable form
- Show a live remaining-time counter tied to the RFQ expiry returned by the API

## Verification target

- vendor create or update reflects the new classification labels without runtime errors
- RFQ vendor targeting filters only matching vendors in the selector
- public quotation portal loads through tokenized access and blocks expired invitations cleanly
- frontend production build completes successfully after the new route and services are added

## Verification record

- `npm.cmd run build` completes successfully with `EXIT 0` after the RFQ scope changes, public portal route, and quotation service additions.
- The RFQ form now filters invited vendors by `local` or `fixed` and `manufacturer` or `reseller` scope before selection.
- The public vendor quotation portal reuses the backend expiry timestamp for a live remaining-time display and submits through the unauthenticated token endpoint.
- The mounted vendor update form now treats approval status as read-only context so basic vendor edits no longer imply an unsupported approval-state write path.
- Stale legacy vendor helper metadata has been aligned to the active `local` or `fixed` and `manufacturer` or `reseller` sourcing contract.