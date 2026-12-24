# Digital Elites community chat · 5.0 RC2

Draft. Apply chat.sql **once** to a staging copy with existing 3.8 security policies first. The new UI depends on de_chat and the de-chat private bucket. Verify production backup and approval before migration and deployment. Keep the RC1 deployment available for rollback. Avoid destructive SQL rollback as it would lose new posts and votes.

## Behavior

- Single active-members group. Replies link to messages in the latest 100. Removing a parent clears that relationship. The existing admin moderation action remains.
- Files are sent one at a time as application/octet-stream, up to 50 MiB subject to account limits. Random storage names. Short-lived signed download links (5 minutes). Browser playback depends on codec support. Voice recordings stop at five minutes, with preview and discard before sending.
- Polls have 2–8 choices and a single replaceable vote per member. Only aggregate totals and the current member's own choice are returned.
- Group calls use WebRTC mesh with up to six active members, a 40-second heartbeat expiry and one device per member. Open Chat to see the Join button. Calls end locally on leaving the chat. External STUN is configured. No TURN relay, recording, push ringing, or guaranteed connectivity. Participants can learn network addresses. Inform users before rollout. Calls and stored messages do not provide a verified WhatsApp-equivalent end-to-end encryption model.
- Screen sharing replaces camera video where getDisplayMedia is supported. No native Android MediaProjection implementation. Rebuild and sign the Android wrapper for mic/camera permission changes.
- Before wider release, test two physical devices on separate networks, add authenticated TURN if needed, verify device permissions, upload quotas, file scanning, orphan cleanup after moderation and deletion, and retention for inactive signaling data. No automatic file scanning or scheduled cleanup is configured.

## Tests

Use the fixture build described in RELEASE-3.8-MAINTENANCE.md. Run node chat.test.mjs and DE_CHROMIUM=/path/to/chromium python tests/chat_ui.py. The default browser test uses local simulated API endpoints, synthetic capture and device controls. DE_REQUIRE_MEDIA=1 additionally requires both peer connections to reach connected state. The isolated runner returned zero ICE candidates in that mode. Verify actual audio, camera and screen reception separately before marking calls as production ready.
