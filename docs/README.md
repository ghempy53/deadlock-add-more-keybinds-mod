# Add More Keybinds development

**[J52 tests slot memory](slot-memory.md).** When Settings first becomes visible, the mod checks whether two sample numbers can survive a full game restart in order. The test leaves real bindings and labels untouched. Skip all key edits. [Install and rollback](download.md) · [Editor controls](usage.md)

## Resume here

**[All six keys worked on J51](history.md#j51-on-windows).** After the automatic Hideout query listed I, L, O and U, the player confirmed that Space, J, I, L, O and U each triggered Jump. The existing bindings passed the restart test. Leave all six intact.

[On J50](history.md#j50-after-restart), the Jump row showed Space and J after relaunch. The usual **+** appeared on hover. On J51 the Settings watcher started and the four-field editor attached. The idle Base Settings row still showed only Space and J. The Hideout query gives no slot numbers, so it cannot tell which two console keys the player chose in the editor.

The [J50 Windows run](history.md#windows-test-after-pr-53) finished the map investigation. Skip further hover tests. A blank slot can hide a working console bind. The README warns players, and the editor can flag known conflicts. A general in-game warning remains a proposal.

| Question | Where to start |
| --- | --- |
| What did Windows prove? | [Test history](history.md) and [failed approaches by experiment](diagnostic-audit.md). Gameplay survived a restart. Extra labels disappeared. |
| Which F7 warnings also occur without mods? | [Vanilla Hideout baseline](vanilla-hideout.md) compares startup messages and key file saves on build 10973. |
| Where does the UI change? | [How it works](build.md#how-it-works). Original keys open the native popup. The extra **+** and extra keycaps open an editor inside Settings. Both paths keep their existing controls. |
| Can a new save overwrite a key? | [Conflict handling](build.md#conflict-checks) and [guarded save](../src/guarded_save.js). A known conflicting owner can block edits. Without a reader, another command can remain hidden. |
| Which files ship? | [Build and verify](build.md), [reviewed digests](../tests/build-digests.json) and [package checks](../tests/test_build.py). Check the assembled scripts and the bundled storage page. |
| How do older logs map to builds? | [Archived VPKs](../archive/README.md), [earlier build notes](archived-builds.md) and [the J46 review with follow-up](review.md#follow-up-after-the-review). A log prefix alone cannot identify a file. |

## What remains unverified

The [editor simulations](../tests/slot_editor.test.js) cover both entry paths with the storage test present. A successful [Windows check](slot-memory.md) would establish storage for the sample pair only. Real labels still need player separation and safeguards against stale assignments.

The [guarded save](../src/guarded_save.js) waits for a changed native pair before requesting extra edits. [Simulations](../tests/guarded_save.test.js) cover failures and partial changes. Changing an original key and an extra in one confirmation remains unverified on Windows. The successful restart test covered an edit to the extras alone.

When a new result arrives, add the version, starting state, action, outcome and remaining uncertainty to [history](history.md). Refresh the summary above and the affected player instructions. Keep player files and raw logs private. For a package change, check the root download, rollback and [snapshot](build.md#rebuild-and-review-a-change) together.
