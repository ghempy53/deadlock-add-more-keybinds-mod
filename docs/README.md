# Add More Keybinds development

**J50 is a private map experiment for client 6913.** Only Jump / mantle has four slots. Other keybind rows share the hover styling. [Install and rollback](download.md) · [Editor controls](usage.md)

## Resume here

In [both J49 runs](history.md#windows-test-after-pr-52), calibration failed before the first hover. The map showed no command for I or L despite earlier evidence for Jump. **Leave both keys protected.** The [J50 check](binding-research.md#one-windows-check) tests whether the populated map itself can answer command queries or exposes numeric action IDs. [Read the controls separately](keybind-map.md#reading-f7). J50 has no Windows result yet. Keep the J48 broad scan retired.

| Question | Where to start |
| --- | --- |
| What did Windows prove? | [Test history](history.md) and [failed approaches by experiment](diagnostic-audit.md). The original four keys worked across a client restart. J48 did not test saving. |
| Which F7 warnings also occur without mods? | [Vanilla Hideout baseline](vanilla-hideout.md) compares startup messages and key file saves on build 10973. |
| Where does the UI change? | [How it works](build.md#how-it-works). Original keys open the native popup. The extra **+** and extra keycaps open an editor inside Settings. Test both paths. |
| Can a new save overwrite a key? | [Conflict handling](build.md#conflict-checks) and [guarded save](../src/guarded_save.js). A known conflicting owner can block edits. Without a reader, another command can remain hidden. |
| Which files ship? | [Build and verify](build.md), [reviewed digests](../tests/build-digests.json) and [package checks](../tests/test_build.py). Compare the assembled scripts and the four overridden layouts. |
| How do older logs map to builds? | [Archived VPKs](../archive/README.md), [earlier build notes](archived-builds.md) and [the J46 review with follow-up](review.md#follow-up-after-the-review). A log prefix alone cannot identify a file. |

## What remains unverified

J50 retains the J48 save path. It checks known owners again and waits for a changed native pair before requesting extra edits. [Simulations](../tests/guarded_save.test.js) cover failures and partial changes. On Windows, persistence of a **newly assigned** key and the mixed save still need independent evidence. Reusing a key that worked before the test cannot show that the edit took effect. Keep gameplay, labels on reopen and labels after restart separate.

When a new result arrives, add the version, starting state, action, outcome and remaining uncertainty to [history](history.md). Refresh the summary above and the affected player instructions. Keep player files and raw logs private. For a package change, check the root download, rollback and [snapshot](build.md#rebuild-and-review-a-change) together.
