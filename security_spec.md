# ENDoffice Security Specification

## 1. Data Invariants
- A user profile `/users/{userId}` can only be read or written by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
- A cloud file `/users/{userId}/files/{fileId}` strictly belongs to `userId`, stores compressed base64 payload under 850,000 bytes, and enforces immutable `ownerId` and `createdAt`.
- A binary chunk `/users/{userId}/files/{fileId}/chunks/{chunkId}` cannot be read or written unless the parent file exists and its `ownerId` matches `request.auth.uid`.
- No PII (email, phone, address) is stored in Firestore documents; email is read directly from Firebase Auth.
- All timestamps (`createdAt`, `updatedAt`) are strictly verified against `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Be Denied)
1. Unauthenticated `get` on `/users/uid1/files/f1`
2. Cross-user `list` on `/users/uid2/files` while signed in as `uid1`
3. Unverified email user `create` on `/users/uid1/files/f1` (`email_verified: false`)
4. Shadow field injection on `CloudFile` create (`{ ..., isAdmin: true }`)
5. Identity spoofing on `CloudFile` create (`ownerId: 'otherUser'`)
6. Mutating immutable `ownerId` or `createdAt` on `CloudFile` update
7. Client-forged `updatedAt` timestamp not equal to `request.time`
8. Poisoned document ID (`fileId` > 128 chars or containing special chars)
9. Oversized `compressedPayload` (> 850,000 chars)
10. Invalid `fileType` enum value (e.g. `'exe'`)
11. Orphaned `FileChunk` create where parent `/users/uid1/files/missing` does not exist
12. Value poisoning on `FileChunk` (`index: 99` exceeding max chunk count or `data` not a string)
