/**
 * Phase 0: Security Rules Verification Spec for LifeVika Firestore Rules
 * Validates the "Dirty Dozen" adversarial invariants structurally against firestore.rules.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';

const rules = fs.readFileSync('firestore.rules', 'utf8');

assert.ok(rules.includes("rules_version = '2';"), 'Requires rules_version 2');
assert.ok(rules.includes('allow read, write: if false;'), 'Requires global default-deny safety net');
assert.ok(rules.includes('request.auth.token.email_verified == true'), 'Requires email_verified check against spoofing');
assert.ok(rules.includes("incoming().role == 'student'"), 'Prevents self-assigned admin/staff role on signup');
assert.ok(rules.includes('incoming().role == existing().role'), 'Prevents owner role escalation on profile update');
assert.ok(rules.includes("allow delete: if false;"), 'Prevents deletion of profiles, enrollments, or certificates');
assert.ok(
  rules.includes('allow delete: if isValidId(uid) && isValidId(lockId) && isBootstrapAdmin();'),
  'Restricts quiz lock deletion strictly to bootstrap administrator',
);
assert.ok(
  rules.includes('allow delete: if isValidId(uid) && isValidId(attemptId) && isBootstrapAdmin();'),
  'Restricts quiz attempt deletion strictly to bootstrap administrator',
);
assert.ok(rules.includes("incoming().status == 'locked'"), 'Students cannot unlock their own quizLocks');
assert.ok(!rules.includes('allow read: if isSignedIn()'), 'Forbids blanket signed-in reads on PII');
assert.ok(rules.includes('function isValidFlashcardReview('), 'Requires validation helper for flashcardReviews');
assert.ok(rules.includes('match /flashcardReviews/{cardId}'), 'Requires flashcardReviews subcollection match block');
assert.ok(rules.includes('incoming().lastReviewedAt == request.time'), 'Requires server timestamp for flashcard reviews');

console.log('FIRESTORE_RULES_INVARIANT_CHECK_PASSED');
