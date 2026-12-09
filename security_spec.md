# Security Specification — Kairos

## Data Invariants
1. All workspace documents belong strictly to `/users/{userId}` and its subcollections (`tasks`, `habits`, `projects`, `courses`, `clients`, `finance`, `vault`).
2. Every document requires `ownerId == request.auth.uid` and `request.auth.token.email_verified == true` for writes.
3. No user can read, list, create, update, or delete another user's profile or workspace records (PII isolation).
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
5. All document IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all strings and arrays have strict upper bounds (`currencyCode <= 8`, `enabledModules <= 6`, `completedDates <= 62`, `actionSteps <= 15`, `weeklyResetDoneIds <= 20`).
6. Terminal lock on `ProjectOrGoal` once `status == 'completed'` unless explicitly reopened? Actually, users in a personal OS may uncheck or reopen a completed goal/project or delete it—Wait: per Pillar 6 of Eight Pillars, if an entity has terminal status locking or action-based updates, let's keep `tasks` and `projects` update actions explicitly allowlisted via `affectedKeys().hasOnly(...)`!

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/uid1/tasks/task1` with `auth == null` -> DENIED.
2. **Cross-user read**: `GET /users/uid1/tasks/task1` with `auth.uid == 'uid2'` -> DENIED.
3. **Cross-user list**: `LIST /users/uid1/finance` with `auth.uid == 'uid2'` -> DENIED.
4. **Unverified email write**: `CREATE /users/uid1/tasks/task1` with `email_verified: false` -> DENIED.
5. **Identity spoofing**: `CREATE /users/uid1/tasks/task1` with `ownerId: 'uid2'` while `auth.uid == 'uid1'` -> DENIED.
6. **Shadow / Ghost field injection**: `CREATE /users/uid1/tasks/task1` with `{ ..., isAdmin: true }` -> DENIED (`hasOnly` rejects).
7. **Update shadow field**: `UPDATE /users/uid1/tasks/task1` adding `{ shadowFlag: 'x' }` -> DENIED (`affectedKeys().hasOnly(...)` rejects).
8. **Immutable field mutation**: `UPDATE /users/uid1/tasks/task1` changing `ownerId` or `createdAt` -> DENIED.
9. **Client timestamp forgery**: `CREATE /users/uid1/tasks/task1` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> DENIED.
10. **ID Poisoning**: `CREATE /users/uid1/tasks/../../other` or 500-char ID -> DENIED (`isValidId` rejects).
11. **Array / Payload bloat (Denial of Wallet)**: `UPDATE /users/uid1/habits/h1` with `completedDates` length 100 or `body` length 50000 -> DENIED.
12. **Type poisoning**: `UPDATE /users/uid1/finance/f1` setting `amount: "9999"` (string instead of number) -> DENIED (`isValidFinance` rejects).
