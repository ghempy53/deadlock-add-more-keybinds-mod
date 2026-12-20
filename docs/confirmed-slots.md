# J54 · Confirmed Jump labels over HTTPS

## First Windows check

1. After merge, [install one copy from main](download.md). Keep the previous VPK outside the game folders for rollback.
2. From the Hideout open **Base Settings → Keybinds → Movement**. Leave Settings open for 15 seconds.
3. In **F7** report just the line beginning `[Jump] J54 https=`, or say it was missing. **Stop without editing any keys.** If the game fails to launch, restore the previous VPK and stop.

Expect `[Jump] J54 https=EMPTY account=READY` on the first visit. That would confirm the page could read browser storage and found no record for this account and action. It says nothing about free inputs. Older assignments have no recorded slot order and will not be imported. No console commands, synthetic test writes or restart are needed.

| HTTPS status | Interpretation |
| --- | --- |
| EMPTY, FOUND, CLEARED | The page read an absent record, a valid pair or an explicit clear. Investigate unexpected records before editing. |
| SKIPPED with account=UNAVAILABLE | No usable local identity. Settings skipped the page request. |
| BLANK, TIMEOUT, PAGE_ONLY | Blank navigation, no response, or no usable handshake. None proves the store is empty. |
| INVALID, DENIED, STALE, MISMATCH | Incompatible input, inaccessible storage, conflicting revision, or failed readback. Preserve the session and investigate before editing. |
| PANEL_FAILED, LOST, RELOADED, SEND_FAILED, NO_REPLY, BAD_REPLY | Browser or transport failure. Never infer ownership or replay gameplay commands from this result. |
| SAVED | Exact readback of a completed Confirm. Unexpected during the initial read-only test. |

## Why HTTPS

[J52 on Windows](history.md#j52-on-windows) established restart durability for two sample numbers over HTTPS. Its `s2r://` navigation was blank. [J53](history.md#j53-on-windows) tried the packaged page at `file:///panorama/amk-v1.html` and again received no usable reply. The [pinned news layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_news_post.xml#L9) uses CitadelHTMLPanel. Its presence alone cannot establish support for VPK file URLs.

J54 requests the same [reviewed page](../src/amk-v1.html) directly over HTTPS. It skips the two failed local routes and leaves the [synthetic J52 page](../src/amk-j52.html) unchanged. Both the account lookup and the new page protocol need verification together in Deadlock.

## Storage and privacy

Settings uses [one static page](https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-v1.html) only when the local account is available. GitHub receives normal request metadata, including the IP address. The game sends its requests, including the derived account code and any confirmed keys, through [URL fragments](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) that stay in the browser. The page replies through the document title. The script makes no additional network requests and receives no raw Steam ID. The editor can still work in the current session if the page fails.

[Browser storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) belongs to the origin. Other scripts served from `ghempy53.github.io` can access that storage in the same browser profile. Treat the host and the deployed code as trusted dependencies. Label records can outlive the VPK and do not sync to other computers.

The reviewed `gh-pages` commit is `c21044a198c2b4899c3701805ca11bcea94a2a72`. Both the J54 and J52 URLs returned HTTP 200 without redirects and matched the reviewed source bytes. The J54 page SHA-256 is `2d509dc024453ee5c33e0e82680756e5a3c9e720efb464e6d807b5f0b5f2dfda`. This check describes the tested deployment. The VPK cannot pin future responses.

## State and safety

- [Account](../src/slot_account.js) reads a unique local-only name panel under this Settings instance. The [pinned ranked layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hideout/hideout_in_world_ranked.xml#L65) uses the same control. Optional local player fields must agree. An invalid, ambiguous or unavailable identity disables persistent metadata. No generic shared profile exists. A change invalidates drafts and session authority. A native popup unable to match the Settings context can fall back to its stock controls.
- The local namespace is the first 128 bits of a domain-separated SHA-256 digest of the canonical account number. This guessable pseudonym provides record separation only. There is no encryption, authentication or guarantee of separate browser profiles. Never request account IDs from testers.
- [Settings](../src/slot_memory.js) owns one noninteractive browser per attempt. Once the page announces readiness, commands go through fragments, replies through titles. A random document challenge and distinct request IDs reject unrelated replies. An initial fragment cannot replay a write. The page strips fragments, permits a single hashed inline script and disallows network resources. No binding, identifier or exception contents appear in storage diagnostics.
- The storage key is `amk.slots.<namespace>.mantle`. The stable action ID selects an independent record. Its value is `1:<revision>:<slot3>:<slot4>`. Use canonical physical keys and `-` for empty. Reject gaps, duplicates, noncanonical values and unsupported schema versions. Revision zero denotes absence. A clear writes a new revision with two empty positions. The page compares revisions before replacing one whole record, then verifies exact readback. Web Locks protect simultaneous writers where available. Without locks, only a single writer is supported.
- Both dialogs publish only after [guarded Confirm](../src/guarded_save.js) completes. A mixed edit waits for the native row. A partial command batch may change session state without changing metadata. With no live reader, successful dispatch remains a request. No storage acknowledgement can prove gameplay. A newer Confirm supersedes pending metadata. A lost acknowledgement is reconciled by rereading before another write. An independently changed record wins on disk and requires fresh confirmation. Abrupt process exit can lose an outstanding write.
- Restored labels never populate the current-session request set. A retained or reordered label stays untrusted. Clearing or replacing it without current ownership evidence leaves its old gameplay binding alone. The existing fresh-request path still checks known owners on Confirm. Unseen console bindings remain at risk if a player explicitly assigns an occupied input. Opening Settings never replays commands.

## Validation gates for development

Advance one observation at a time after the initial read. Keep all previously working keys unchanged. Do not use a blank field as proof of availability. Use a separate test profile if safe inputs or native edits cannot be established on the current one.

| Gate | Evidence needed before moving on |
| --- | --- |
| Fresh Confirm | Two independently verified unused inputs, no changes on Cancel, then Confirm and exact order after reopening Settings. |
| Durable labels and gameplay | Full game exit and restart. Check all four keycaps before editing, then verify each key separately in the Hideout. Compare both native buttons, each extra cap and the plus when a slot is open. |
| Editing | Replace each extra independently, reorder, clear one with compaction, clear both and Reset. Check cancellation, fresh versus restored ownership, residual gameplay and another restart. |
| Input and conflicts | Duplicate rejection, known and hidden conflicts, mouse buttons, both wheel directions, mixed native and extra changes, partial saves and native refusal. Never change protected keys without specific authorization. |
| Isolation and recovery | Storage loss and recovery, different accounts on one machine in A/B/A order, multiple consecutive game restarts and a Windows reboot. Keep raw logs and account information private. |

A restored label surviving restart is only one gate. Resolve any unsafe ownership or removal behavior before expanding beyond Jump. Keep release cleanup and publication materials behind the validated release candidate.
