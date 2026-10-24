# Priced tour and hotel purchase journey

New confirmations of priced tour/hotel selections record journey_version=2.
Existing signed purchases are not repriced or rewritten.

- Installments: authoritative plan and deposit (existing 30–90% monetary bounds),
  traveler details, verified deposit, cheque details/upload, authorized cheque
  review/activation, actual supplier issuance and private downloads.
- Cash: traveler details, verified full payment, supplier/finance review and actual
  issuance. No cheque or installment schedule is created.

The initial checkout always includes the owned request's selected itinerary,
hotel, room, stay and party, even when a price cannot yet be calculated. Pending
manual availability review no longer hides priced checkout. Live catalog price,
date/capacity checks and explicit rejected reviews still gate confirmation.
The customer accepts the fact that a priced selection/payment is not issuance;
operations must approve fulfillment before financial activation/issuance.
Missing currency conversion or unpriced inventory is never guessed.

Routes: /checkout/:requestId, /travelers, /payment, /guarantee, /documents.
The canonical step is derived from the owned server case, not browser parameters.
Refresh/focus polls resume that step; expired sessions clear private client state.
Customer dashboard links return to the same journey.

The existing real-provider boundary is services/admin/gateway.py. Its provider
remains unavailable until an actual provider adapter and credentials are supplied.
Only authenticated server-to-provider verification may credit an attempt. A
callback query parameter, receipt upload or staff click cannot mark it paid.
Opt-in demo payments remain visibly simulated and cannot issue real documents.

Staff workflow: /admin/bookings for paid fulfillment reviews; the case page for
traveler review, the authorized cheque or cash approval, and supplier issuance.
For v2 transport-inclusive tours, issuance requires both passenger ticket files
(group or individual) and a separately referenced hotel voucher. Files stay
private, case-owned and downloadable only by the owner or authorized staff.
Approval of a cheque activates the existing installment progress, not fictitious
airline/hotel reservations. Until actual documents are registered, the customer
sees a truthful pending-issuance state.

Tests use disposable databases/users and a fake provider only in tests:
tests/checkout/test_checkout.py, tests/unit/checkout-journey.test.ts,
tests/payment-choices/journey.spec.ts. No customer data is modified by test runs.
