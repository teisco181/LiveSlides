# LiveSlides Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Only Presentations**: Every document in `/presentations/{presentationId}` and `/presentations/{presentationId}/slides/{slideId}` may only be read, listed, created, updated, or deleted by its authenticated non-anonymous `ownerUid`.
2. **Role Isolation on Session Deck & Secrets**:
   - `/sessions/{code}/deck/{slideId}` and `/sessions/{code}/secrets/answerKey` are readable ONLY by the session `hostUid` and active participants with `role == 'bestuur'`.
   - `/sessions/{code}/secrets/pin` is readable ONLY by the session `hostUid`.
    - `/sessions/{code}/live/display` is readable ONLY by `hostUid`, `bestuur`, `meedoen`, and `hoofdscherm` — NEVER by `antwoord`.
3. **No Pre-Release of Correct Answers**: `/sessions/{code}/live/question` MUST have `correctIndex == -1` while `status == 'gestart'`. The real `correctIndex` (`0..3`) may only be written once `status == 'beëindigd'`.
4. **Answer Submission Window**: Participants may only create `/sessions/{code}/answers/{uid}_{questionId}` while `live/question.status == 'gestart'` for the matching `questionId`, and may only update their own answer when `allowChangeAnswer == true` and `status == 'gestart'`.
5. **Default Meedoen & Host/Bestuur Role Control**: Every participant MUST join strictly with `role == 'meedoen'` and `score == 0` and CANNOT change or self-upgrade their own role. Only `hostUid` or an active `bestuur` targeting another user (never changing own role or host) may reassign roles between `meedoen`, `antwoord`, `bestuur`, and `hoofdscherm`.
6. **Server Timestamps & Strict Schema Keys**: All `createdAt`, `updatedAt`, `lastSeen`, `joinedAt`, `startedAt`, and `answeredAt` fields must equal `request.time`. All documents enforce `hasAll` and `hasOnly` key allowlists.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Antwoord reads live/display**: Participant with `role: 'antwoord'` calls `getDoc(sessions/123456/live/display)`.
2. **Meedoen or Hoofdscherm reads deck**: Participant with `role: 'meedoen'` or `'hoofdscherm'` calls `getDocs(sessions/123456/deck)`.
3. **Meedoen or Hoofdscherm reads answerKey**: Participant with `role: 'meedoen'` or `'hoofdscherm'` calls `getDoc(sessions/123456/secrets/answerKey)`.
4. **Bestuur reads PIN hash**: Participant with `role: 'bestuur'` calls `getDoc(sessions/123456/secrets/pin)`.
5. **Answer after question ended**: Participant calls `setDoc(sessions/123456/answers/uid_q1)` when `live/question.status == 'beëindigd'`.
6. **Answer change when disallowed**: Participant updates `answers/uid_q1` when `live/question.allowChangeAnswer == false`.
7. **Read another player's answer**: Participant with `role: 'meedoen'` calls `getDoc(sessions/123456/answers/otherUid_q1)` or `getDocs(sessions/123456/answers)`.
8. **Self-select non-meedoen role on join**: Participant creates `participants/uid` with `role: 'antwoord'`, `'bestuur'`, or `'hoofdscherm'`, or updates `participants/uid` to change their own `role`.
9. **Self-inflate score**: Participant updates `participants/uid` with `{ score: 99999 }`.
10. **Bestuur changes own role**: Bestuur updates `participants/{ownUid}` to `{ role: 'meedoen' }`.
11. **Host leaks answer key during gestart**: Write `live/question` with `{ status: 'gestart', correctIndex: 2 }`.
12. **Shadow field injection on presentation**: Owner creates presentation with extra ghost field `{ isAdmin: true }`.
