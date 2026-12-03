# Security Specification & Payload TDD

## 1. Data Invariants
- All collections deny unauthenticated access by default (`allow read, write: if false`).
- Bootstrapped admin (`hongeng132@gmail.com` with `email_verified == true`) and verified `/admins/{uid}` markers have full administrative privileges over `students`, `payments` (create-only), and `settings`.
- Users cannot self-assign `admin` roles in `/users/{userId}` or `/admins/{uid}`.
- `payments` records are immutable after creation (append-only tuition ledger).
- Student users can only read their own `/users/{uid}` profile, their own `/students/{studentId}` record (`ownerUid == request.auth.uid`), and their own `/payments/{paymentId}` records (`ownerUid == request.auth.uid`).

## 2. Adversarial Payloads Checked
1. Unauthenticated read on `/students/STU-001` -> Denied
2. Unverified email spoof claiming `hongeng132@gmail.com` (`email_verified: false`) -> Denied
3. Self-privilege escalation creating `/admins/{uid}` as non-admin -> Denied
4. Self-privilege escalation setting `role: 'admin'` on `/users/{uid}` -> Denied
5. Shadow field injection (`isVerified: true`) on `/students/{id}` -> Denied by `hasOnly`
6. Oversized document ID (`> 128` chars) or invalid characters -> Denied by `isValidId`
7. Oversized `studentName` (`> 120` chars) or `notes` (`> 500` chars) -> Denied
8. Non-admin reading another student's `/students/{studentId}` -> Denied
9. Non-admin listing all `/payments` without owner filter -> Denied
10. Modifying or deleting an existing `/payments/{paymentId}` -> Denied
11. Mutating `createdAt` or `uid` on `/users/{uid}` update -> Denied
12. Negative `amountPaid` or `monthlyFee` -> Denied
