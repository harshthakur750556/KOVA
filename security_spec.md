# KOVA Firestore Security Specification
- Strict User Ownership under `/users/{userId}`, `/users/{userId}/tracks/{trackId}`, and `/users/{userId}/playlists/{playlistId}`.
- Every read and write requires `request.auth != null && request.auth.uid == userId`.
- Strict field whitelists, immutable owner UIDs, enum checks, numeric bounds, and default deny.
