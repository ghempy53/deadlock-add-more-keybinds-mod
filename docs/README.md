# Add More Keybinds development

**J49 is a private map experiment for client 6913.** Only Jump / mantle has four slots. Other keybind rows share the hover styling. [Install and rollback](download.md) · [Editor controls](usage.md)

## Resume here

The [latest Windows test](history.md#windows-test-after-pr-48) reached the Hideout, Settings and both native entry points. The panels exchanged replies successfully. None of the tested controls exposed existing console assignments. **Retire the broad scan.** A new detection experiment needs a [specific source and a positive control](binding-research.md#what-would-justify-automatic-import). The [loaded map investigation](keybind-map.md) found a gap in J48 coverage. Even a complete list of occupied keys cannot identify which command owns them. The maintainer authorized [one J49 comparison](binding-research.md#one-windows-check) of generated keys and tooltip rows. [Interpret the log](keybind-map.md#reading-f7) before proposing any automatic import. Windows results are pending.

| Question | Where to start |
| --- | --- |
| What did Windows prove? | [Test history](history.md) and [failed approaches by experiment](diagnostic-audit.md). The original four keys worked across a client restart. J48 did not test saving. |
| Where does the UI change? | [How it works](build.md#how-it-works). Original keys open the native popup. The extra **+** and extra keycaps open an editor inside Settings. Test both paths. |
| Can a new save overwrite a key? | [Conflict handling](build.md#conflict-checks) and [guarded save](../src/guarded_save.js). A known conflicting owner can block edits. Without a reader, another command can remain hidden. |
| Which files ship? | [Build and verify](build.md), [reviewed digests](../tests/build-digests.json) and [package checks](../tests/test_build.py). Compare the assembled scripts and the four overridden layouts. |
| How do older logs map to builds? | [Archived VPKs](../archive/README.md), [earlier build notes](archived-builds.md) and [the J46 review with follow-up](review.md#follow-up-after-the-review). A log prefix alone cannot identify a file. |

## What remains unverified

J49 retains the J48 save path. It checks known owners again and waits for a changed native pair before requesting extra edits. [Simulations](../tests/guarded_save.test.js) cover failures and partial changes. On Windows, persistence of a **newly assigned** key and the mixed save still need independent evidence. Reusing a key that worked before the test cannot show that the edit took effect. Keep gameplay, labels on reopen and labels after restart separate.

When a new result arrives, add the version, starting state, action, outcome and remaining uncertainty to [history](history.md). Refresh the summary above and the affected player instructions. Keep player files and raw logs private. For a package change, check the root download, rollback and [snapshot](build.md#rebuild-and-review-a-change) together.
