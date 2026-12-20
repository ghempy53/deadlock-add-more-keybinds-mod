# J53 · Confirmed Jump labels

## First Windows check

After merge, [install one copy from main](download.md). From the Hideout open **Base Settings → Keybinds → Movement** and leave it open for ten seconds. In **F7** report just the line beginning `[Jump] J53 local=`, or say it was missing. **Stop without editing any keys.** If the game fails to launch, restore the previous VPK and stop.

The positive result on a fresh profile is `[Jump] J53 local=EMPTY account=READY`. This would establish that Settings could read a new local record namespace. It says nothing about free inputs. An unavailable account is a separate problem from a blank page. No prior extra assignments have been imported. No console commands, synthetic test writes, or restart are needed for this check.

| Local status | Interpretation |
| --- | --- |
| EMPTY, FOUND, CLEARED | The page read an absent record, a valid pair or an explicit clear. Check unexpected records before editing. |
| READY with account=UNAVAILABLE | Page script and storage API present, no usable account. No record read or write. |
| BLANK, TIMEOUT, PAGE_ONLY | Blank navigation, no response, or no usable handshake. None proves the store is empty. |
| INVALID, DENIED, STALE, MISMATCH | Incompatible input, inaccessible storage, conflicting revision, or failed readback. Preserve the session and investigate before editing. |
| PANEL_FAILED, LOST, RELOADED, SEND_FAILED, NO_REPLY, BAD_REPLY | Browser or transport failure. No permission to infer ownership or resend gameplay commands. |
| SAVED | Exact readback of a completed Confirm. Unexpected during the initial read-only test. |

## Why local first

[J52 on Windows](history.md#j52-on-windows) established restart durability for two sample numbers on HTTPS. Its `s2r://` test stopped at a blank navigation. J53 tries the hostless file URL `file:///panorama/amk-v1.html` for the [packaged page](../src/amk-v1.html). There is no loose file, disk installation step or network fallback. The [pinned news layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_news_post.xml#L9) uses CitadelHTMLPanel. Its presence does not establish that a browser can resolve a VPK entry through a file URL.

On Mac, an offline Chrome profile loaded the extracted HTML, saved an ordered keyboard/mouse pair, read it after closing and relaunching Chrome, replaced it with a wheel assignment, cleared it and read back the clear on a third launch. [Browser behavior for file URLs can vary](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). Only Windows can establish the in-game result.

If the local route fails, the maintainer approved a separate static page at the repository's `amk-v1.html` GitHub Pages path. J53 does not load that endpoint. Keep the synthetic [J52 page](../src/amk-j52.html) unchanged. Check deployed bytes before switching transport. A hosted version would expose normal page-request metadata to GitHub. The [fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) stays in the browser. Any code served on the same origin could access that origin's storage. Treat the host and the current deployment as trusted dependencies.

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
