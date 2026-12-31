# Add More Keybinds development

**[J69 on Mac](history.md#j69-on-mac)** uses the native Jump dialog for the original keys, **+** and assigned extra keys. Start with the [Windows check through **+**](usage.md#j69-windows-check). Delivery from the Settings row still needs a real click.

**[J68 on Windows](history.md#j68-on-windows)** passed the single-click return, mouse conflict and rejected-key checks. The separate **+** editor stopped listening when the player clicked J. They want the same editable fields from every entry point. The last confirmed order was Space, J, H, empty.

**[J67 on Windows](history.md#j67-on-windows)** passed the warning, cursor, opacity, mouse conflict and **+** editor checks. Slot 2 missed a click while either extra was listening in the native popup. F1 blocked Confirm without showing its name. The player cancelled the previews. Last saved order was Space, J, H, empty.

**[J66 on Windows](history.md#j66-on-windows)** showed a persistent “Unsupported key” warning when leaving slot 3. The visual comparison resumed on J67.

**[J65 on Windows](history.md#j65-on-windows)** passed the J/Y swap, console cleanup, restart and replacement sequence. Current order is Space, J, H, empty.

**[J64 on Windows](history.md#j64-on-windows)** exposed a hidden Jump command on Y after replacing it in native slot 2. Manual cleanup while Y was native preserved Jump after restart. Replacing it with J then stopped Y from jumping. Last saved order was Space, J, H, empty.

**[J61 on Windows](history.md#j61-on-windows)** accepted H after one click on slot 3. Middle mouse needed a second click. All tested side buttons registered. Mouse and wheel icons were faint. Both J/Y swap previews worked. The J in slot 3 was hard to see.

**[J62 on Mac](history.md#j62-on-mac)** targets one-click mouse capture and full-opacity feedback. That capture path remains in J65. [Install and rollback](download.md)

## Resume here

**[J60 on Windows](history.md#j60-on-windows)** confirmed a brief flash across the whole popup before scrolling. This closes dedicated Windows testing for flicker. [J61](history.md#j61-on-mac) makes one final adjustment to the native opening animation. Its visual effect is unverified. Continue Jump validation without another flicker test.

**[J59 on Windows](history.md#j59-on-windows)** passed repeated Reset, outside-click cancellation and wheel-down conflict detection. Keep background clicks equivalent to Cancel. The player noticed a possible flash across the popup when selecting H again. [J60](history.md#j60-on-mac) changes where the mod applies its styles and keeps the selected field highlighted during the switch to mouse capture.

**[J58 on Windows](history.md#j58-on-windows)** passed the Confirm color, unchanged Confirm, conflict and single-slot clear checks. Reset inside the extra editor cleared only slots 3 and 4. Clicking the gray Reset again closed the popup. The saved state after that click is unknown. [J59](history.md#j59-on-mac) adds a click target behind the disabled button.

**[J57 on Windows](history.md#j57-on-windows)** passed the Space color check and the Hideout check after cleanup. Confirm still changed color between the original and extra fields. [J58](history.md#j58-on-mac) keeps Confirm available on an unchanged draft.

**[J56 on Windows](history.md#j56-on-windows)** showed all four keys in order with Reset and fixed the idle J. J, Y and H turned green when selected. Space stayed gray. [J57](history.md#j57-on-mac) corrected the focused Space keycap.

**[J54 restored Space → J → Y → H after restart](history.md#j54-on-windows).** All four keys worked individually and opened the correct field. The player also removed four verified older console bindings. I, L, O and U stopped triggering Jump in that session and remained inactive in the Hideout on J57.

Confirm can remove a restored extra when no reader is available. A hidden reassignment can be lost. Keep the [remaining Jump checks](confirmed-slots.md#validation-gates-for-development) in scope.

**[J53 reached Settings on Windows](history.md#j53-on-windows).** The editor attached and reported `local=BLANK account=READY`. The local page did not respond. Settings found a usable account identifier on this run. Account separation and stability still need Windows evidence. Skip further local page tests unless new evidence changes the approach.

**[J52 passed the restart test](history.md#j52-on-windows).** The same HTTPS page returned `FOUND 3=85566,4=48558` after the first launch reported `NEW` with that pair. The sample never entered the editor. No repeat needed. Keep every binding unchanged.

**[All six keys worked on J51](history.md#j51-on-windows).** After the automatic Hideout query listed I, L, O and U, the player confirmed that Space, J, I, L, O and U each triggered Jump. The existing bindings passed that restart test. See J54 above for the later cleanup request.

[On J50](history.md#j50-after-restart), the Jump row showed Space and J after relaunch. The usual **+** appeared on hover. On J51 the Settings watcher started and the four-field editor attached. The idle Base Settings row still showed only Space and J. The Hideout query gives no slot numbers, so it cannot tell which two console keys the player chose in the editor.

The [J50 Windows run](history.md#windows-test-after-pr-53) finished the map investigation. Skip further hover tests. A blank slot can hide a working console bind. The README warns players, and the editor can flag known conflicts. J53 added a short warning in both Jump editors. The warning fit in both the J54 **+** editor and the native popup opened through J on Windows at 2560 × 1440.

| Question | Where to start |
| --- | --- |
| What did Windows prove? | [Test history](history.md) and [failed approaches by experiment](diagnostic-audit.md). On J54, the saved order and gameplay both survived a restart. |
| Which F7 warnings also occur without mods? | [Vanilla Hideout baseline](vanilla-hideout.md) compares startup messages and key file saves on build 10973. |
| Where does the UI change? | [How it works](build.md#how-it-works). J69 routes every Jump entry point to the same native popup. Older builds retain their separate Settings editor. |
| Can a new save overwrite a key? | [Conflict handling](build.md#conflict-checks) and [guarded save](../src/guarded_save.js). A known conflicting owner can block edits. Without a reader, another command can remain hidden. |
| Which files ship? | [Build and verify](build.md), [reviewed digests](../tests/build-digests.json) and [package checks](../tests/test_build.py). Check the assembled scripts and compare the [deployed page](confirmed-slots.md#storage-and-privacy) with its reviewed source. |
| How do older logs map to builds? | [Archived VPKs](../archive/README.md), [earlier build notes](archived-builds.md) and [the J46 review with follow-up](review.md#follow-up-after-the-review). A log prefix alone cannot identify a file. |

## What remains unverified

The [J53–J69 simulations](../tests/slot_memory.test.js) exercise native and archived entry paths, a fresh script context, account changes and interrupted writes. [J52](slot-memory.md) proved only the synthetic HTTPS case. Check the [Windows gates](confirmed-slots.md#validation-gates-for-development) before relying on real labels or adding other actions.

The [guarded save](../src/guarded_save.js) waits for a changed native pair before requesting extra edits. [Simulations](../tests/guarded_save.test.js) cover failures and partial changes. Changing an original key and an extra in one confirmation remains unverified on Windows. The successful restart test covered an edit to the extras alone.

When a new result arrives, add the version, starting state, action, outcome and remaining uncertainty to [history](history.md). Refresh the summary above and the affected player instructions. Keep player files and raw logs private. For a package change, check the root download, rollback and [snapshot](build.md#rebuild-and-review-a-change) together.
