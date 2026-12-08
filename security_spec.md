# Bread Finance Security Specification

## 1. Data Invariants
1. Every customer profile at `/customers/{userId}` must have `uid == request.auth.uid == userId` and is strictly private (`allow list: if false`, `allow get` only by owner).
2. Every loan application at `/loanApplications/{loanId}` must belong to `request.auth.uid` (`userId == request.auth.uid`). `userId` and `createdAt` are immutable after creation. Once `status == 'Closed'`, no further updates are permitted.
3. Every insurance policy at `/insurancePolicies/{policyId}` must belong to `request.auth.uid`. `userId` and `createdAt` are immutable. Once `status == 'Cancelled'`, no further updates are permitted.
4. Every repayment at `/repayments/{repaymentId}` must reference an existing loan document at `/loanApplications/$(loanId)` whose `userId == request.auth.uid`. Repayments are append-only immutable financial ledger records (`update` and `delete` denied).
5. All server timestamps (`createdAt`, `updatedAt`, `paidAt`) must equal `request.time`.
6. Unverified users (`email_verified != true`) and unauthenticated callers cannot read or write any Firestore documents.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/customers/userA` -> `PERMISSION_DENIED`.
2. Unverified email token writing `/customers/userA` -> `PERMISSION_DENIED`.
3. Cross-tenant `get` on `/customers/userB` by `userA` -> `PERMISSION_DENIED`.
4. Blanket `list` query on `/customers` -> `PERMISSION_DENIED`.
5. Shadow field injection (`{ ...validCustomer, role: "admin" }`) -> `PERMISSION_DENIED`.
6. Identity spoofing on `/loanApplications` (`userId: "victimUid"`) -> `PERMISSION_DENIED`.
7. Client-forged timestamp (`createdAt: new Date(0)`) -> `PERMISSION_DENIED`.
8. Oversized ID poisoning (`1500`-char document ID) -> `PERMISSION_DENIED`.
9. Modifying immutable `principalAmount` or `userId` on loan update -> `PERMISSION_DENIED`.
10. Updating a terminal `'Closed'` loan application -> `PERMISSION_DENIED`.
11. Creating a repayment referencing another user's `loanId` -> `PERMISSION_DENIED`.
12. Deleting or mutating an immutable repayment receipt in `/repayments` -> `PERMISSION_DENIED`.
