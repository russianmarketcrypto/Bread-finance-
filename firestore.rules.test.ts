/**
 * Security Rules Specification Verification Suite for Bread Finance.
 * Covers all 12 Dirty Dozen adversarial payloads from security_spec.md.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated customer read', path: '/customers/userA', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email customer write', path: '/customers/userA', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-tenant PII read', path: '/customers/userB', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Customer collection list scraping', path: '/customers', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow field role injection', path: '/customers/userA', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Loan ownerId spoofing', path: '/loanApplications/ln1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Client-forged createdAt timestamp', path: '/loanApplications/ln1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized 1500-char document ID', path: `/loanApplications/${'a'.repeat(1500)}`, op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable loan principal mutation', path: '/loanApplications/ln1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Update on Closed terminal loan', path: '/loanApplications/lnClosed', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Orphan or cross-tenant repayment', path: '/repayments/rep1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Repayment ledger tampering', path: '/repayments/rep1', op: 'update', expected: 'PERMISSION_DENIED' },
];
