# LifeVika Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All:** Every unmatched Firestore path is denied (`read, write: if false`).
2. **Self-Assigned Role Prevention:** A newly authenticated user creating `/users/{uid}` MUST have `role == 'student'`, `accountStatus == 'active'`, verified email (`request.auth.token.email_verified == true`), and `uid == request.auth.uid`. Students can NEVER create or modify `/admins/{uid}` or mutate `role`, `accountStatus`, `uid`, `email`, or `memberNumber` on `/users/{uid}`.
3. **Permanent Academic Integrity Records:**
   - `/users/{uid}/quizAttempts/{attemptId}` is append-only (`update: false`, `delete: false`).
   - `/users/{uid}/quizLocks/{lockId}` can only be created with `status == 'locked'` and `permanentlyRetained == true`; students can NEVER unlock (`update`) or delete (`delete: false`) lock records. Only administrators can unlock a quiz lock.
4. **Master Gate & PII Isolation:** Every subcollection under `/users/{uid}` checks `exists(/databases/$(database)/documents/users/$(uid))` on `get`, `create`, and `update` (and avoids `get`/`exists` on `list`), and all personal PII reads (`get` and `list`) are strictly restricted to `isOwner(uid)` or `isAdmin()`.
5. **Certificate Integrity:** Students cannot revoke, restore, or alter issued `/users/{uid}/certificates/{certId}` documents; updates are strictly admin-only and deletes are disabled.
6. **Spaced Repetition Integrity:** `/users/{uid}/flashcardReviews/{cardId}` is strictly owner-isolated, requires parent `/users/{uid}` existence and verified email, validates `intervalDays` (0–365), `easeFactor` (1.3–3.0), `repetitions` (0–1000), `totalReviews` monotonic growth, and server-stamped `lastReviewedAt == request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. Student attempts to create `/users/{uid}` with `"role": "admin"`. -> `PERMISSION_DENIED`
2. Student attempts to create `/users/{uid}` with `"role": "staff"`. -> `PERMISSION_DENIED`
3. Student attempts to update `/users/{uid}` changing `"role"` or `"accountStatus"`. -> `PERMISSION_DENIED`
4. Student attempts to create `/admins/{uid}` directly to elevate privileges. -> `PERMISSION_DENIED`
5. Unverified user (`email_verified == false`) attempts to read or write `/users/{uid}` even if email matches `lifevikasupport@gmail.com`. -> `PERMISSION_DENIED`
6. Student A attempts to read `/users/{uidB}` or `/users/{uidB}/certificates/{certId}` or `/users/{uidB}/flashcardReviews/{cardId}` for Student B. -> `PERMISSION_DENIED`
7. Student attempts to update `/users/{uid}/quizLocks/{lockId}` to set `"status": "unlocked"`. -> `PERMISSION_DENIED`
8. Student attempts to create `/users/{uid}/quizLocks/{lockId}` with `"status": "unlocked"`. -> `PERMISSION_DENIED`
9. Student attempts to delete `/users/{uid}/quizLocks/{lockId}`, `/users/{uid}/quizAttempts/{attemptId}`, or `/users/{uid}/flashcardReviews/{cardId}`. -> `PERMISSION_DENIED`
10. Student sends a shadow/ghost field (`"isVerified": true`) in `/users/{uid}` or `/users/{uid}/flashcardReviews/{cardId}` create or update payload. -> `PERMISSION_DENIED`
11. Student passes an oversized (>128 chars) or invalid-character path ID for `{courseId}` / `{lockId}` / `{cardId}`. -> `PERMISSION_DENIED`
12. Student sets a spoofed past/future `createdAt`, `updatedAt`, or `lastReviewedAt` timestamp instead of `request.time`. -> `PERMISSION_DENIED`
