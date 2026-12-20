# Repository review and plan

**After PR #52.** [J49 on Windows](history.md#windows-test-after-pr-52) reached the live map twice. Neither run established command ownership. [J50](diagnostic-audit.md#j50-comparison) checks the populated map hosts and individual controls. See the [development guide](README.md) for the current package. The review below preserves the earlier decisions.

Reviewed at `76c7a42` (PR #46 merged). Status updated at `89b6241` (PR #49 merged). This review changes no code. Findings keep their original evidence, with line references at `76c7a42`. The [finding status](#finding-status-at-89b6241) table records that follow-up. Check [current status](README.md) before acting on a recommendation.

## Follow-up after the review

Two PRs informed the status update at `89b6241`.

- **[PR #48](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/48), J48 guarded build.** It added:
  - ownership checks before saving
  - native-first save ordering
  - named reader modules in `src/shared/`
  - reviewed digests and package checks in `tests/test_build.py`
  - a CI workflow, removed again in #51: the repository uses no CI/CD

  It also moved the J32 templates to [the archive](../archive/j32/). J46 is now an archived package with the `--native-check` flag.
- **[PR #49](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/49), docs.** It added [earlier build notes](archived-builds.md), a [development guide](README.md) and the J48 Windows result.

**The [J48 Windows result](history.md#windows-test-after-pr-48) met the stop rule for the broad scan.** Settings, both native popup entries and the Hideout all returned zero readers. HUD replies arrived, so a missing reply no longer explains blank fields. No repeat of the J46 or J48 procedure is needed. Saving a newly assigned key with J48 has not been tested on Windows.

Replaying J46 in simulation exposed two more issues. A service could identify another command on I while the editor still accepted I for Jump. A refused native save could also leave a removal already issued. J48 addresses both in simulation: see the [editor cases](../tests/native_editor.test.js) and [save cases](../tests/guarded_save.test.js).

Corrections to the original text:

- Of the 401 baseline Node cases, only 14 loaded both assembled J46 scripts. Adding the 17 discovery editor cases to the 216 older diagnostic cases gives 233.
- In the J45 trace, Settings saw no matching reply by its deadline. That alone cannot distinguish a late reply from a disconnected HUD.
- R10 is corrected in place below.

Verified at `89b6241`:

- `python3 -B tests/test_build.py` passed 8 checks.
- `node --test tests/*.test.js` passed 429 tests.
- `lua5.1 tests/vcfg_reader.lua` passed.
- Not run here: the Modlock build. The PR reports byte-identical rebuilds of all 12 packages. `tests/test_build.py` checks each packaged script against its assembly when run locally, but does not rebuild with Modlock.

## Summary

- **What it does.** One VPK gives **Jump / mantle** four key slots in Settings. Slots 1–2 are Deadlock's native bindings. Slots 3–4 are console binds that the mod writes with `bind "<key>" "+in_mantle"`.
- **At review time.** Earlier Windows checks showed working extra keys and blank slots after a restart. The [diagnostic audit](diagnostic-audit.md) identifies which builds received a Windows test.
- **Biggest risk at review.** The shipped scripts had no single source file. `tools/build.py` assembled them by slicing text out of archived experiment files, so the default build depended on code that looked retired. *Largely addressed in #48* (R1).
- **Biggest opportunity at review.** Make the shipped output reviewable and tested in CI, and gate further diagnostics on an explicit stop rule. *Reviewable and tested locally since #48. CI was declined: the repository uses no CI/CD. The stop rule was met in J48.*
- **Now.** The open items are product decisions: the default download (R5) and hidden-bind overwrites without a reader (R2). Engineering hygiene is in place.
- **No high-severity correctness bug was found in the shipped path.** Console commands are limited to an allow-listed key set (`src/extra_jump.js:17-19`, `:503-507`). The build fails fast on hash and marker drift. Logs exclude raw command strings. J48 keeps this: its only console commands are in `src/guarded_save.js:66`.

Verified at review: `node --test tests/*.test.js` passed (401 tests, about 4 s). `lua5.1 tests/vcfg_reader.lua` passed. Doc links and anchors resolved, with 0 broken. Not run: `python3 tools/build.py`, because Modlock is not installed in this environment. For current results, see the [follow-up](#follow-up-after-the-review).

## Architecture map

`tools/build.py` patches Valve's layouts, which are pinned at GameTracking `f01138fa…` (client 6913) and checked by SHA-256. It inserts the mod's templates at exact string markers, compiles with Modlock v0.1.150, then decompiles and verifies the package.

| Build | Flag → output | Package entries | Sources |
| --- | --- | --- | --- |
| **J48 guarded (root at #49)** | now `--guarded-check` → `archive/…-guarded.vpk` | same seven as J46 | Settings script = guarded variant of `extra_jump.js` + `guarded_save.js` + `owner_guard.js` + `shared/preview.js` + `native_editor.js` + reader (`native_surfaces.js`, `binding_context.js`, `native_reader.js`, `binding_owners.js`, `shared/profile_*.js`, `shared/input_services.js`, `shared/sdk_*.js`). HUD script = `native_hud.js` + the same reader. Prefixes are renamed from J46 to J48. |
| J46 native (root at review) | `--native-check` → `archive/…-native.vpk` | the four standard entries + `layout/hud_hideout.vxml_c`, `scripts/amk_discovery.vjs_c`, `cfg/amk_j44_control.vcfg` | Settings script = `extra_jump.js` + head of `discovery_editor.js` + `native_editor.js` + reader (`native_surfaces.js`, `binding_context.js`, `native_reader.js`, plus sections sliced from `profile_check.js`, `discovery_reader.js` and `lookup_check.js`). HUD script = `native_hud.js` + the same reader. |
| Standard editor | `--standard` → `archive/…-jump.vpk` | `popups/popup_settings.vxml_c`, `popups/citadel_popup_keybind.vxml_c`, `scripts/extra_jump.vjs_c`, `styles/extra_jump.vcss_c` | `extra_jump.js` unchanged, `extra_jump.css`, `jump-row.xml`, `row-editor.xml`, `editor.xml` |
| J45 discovery | `--discovery-check` | same seven as J46 | `discovery_*.js` + `profile_check.js` sections |
| J44 profile | `--profile-check` | 4 + Hideout + script + cfg marker | `profile_check.js` |
| J43 lookup | `--lookup-check` | 4 + Hideout + script | `lookup_check.js` |
| J42 tokens | `--token-check` | 4 + Hideout + script + `resource/keybindings_english.txt` | `token_check.js`, `token_check.txt` |
| J41 HUD | `--hud-check` | 4 + Hideout + script | `hud_check.js` |
| J40 engine | `--engine-check` | 4 + script | `engine_check.js` |
| J39 controls | `--control-check` | 4 + script | `control_check.js` |
| J35 files | `--file-check` | 4 + dashboard + script + cfg marker | `file_check.js` |
| J33 binding check | `--binding-check` | 4 | `jump_tables.js`, `windows_check.js`, `indexed_jump.js`, `binding_sources.js`, `lookup_sources.js`, `binding_check.js`, `binding-check.xml` |

Test-only: `src/jump_boot.lua` and `src/jump_reader.lua` (the J30–J32 Lua handshake, run by `tests/vcfg_reader.lua`), and `src/vcfg_reader.js` (via `script_source(replay_32=True)` in `tests/binding_check.test.js`). At review, `src/vcfg-check.xml` and `src/vcfg-status.xml` were unreferenced (R7). They now live in `archive/j32/`.

Since #48, sources select the current build with `// @guarded` / `// @original` markers (`tools/build.py:166`) and include named modules with `// @shared` (`tools/build.py:192`). The assembled outputs are pinned in `tests/build-digests.json`.

Several suites import `build.script_source(…)` and `build.discovery_hud(…)` to test assembled scripts. At review, only 14 cases loaded both J46 scripts. The rest test smaller modules or historical variants. `tests/panorama.js` is a fake Panorama runtime. Its Settings tree is built by hand (`tests/panorama.js:90`), apart from the row inventory, which comes from the pinned XML (`tests/panorama.js:11`).

## What the experiments established

Condensed from [the diagnostic audit](diagnostic-audit.md) and [history](history.md). Every row comes from one Windows profile (Space/J native, I/L console).

| PRs | Question | Result |
| --- | --- | --- |
| #3–9 | Can the mod capture and launch? | Capture works. #8 crashed on launch with a console layout override. #9 is the four-field editor. |
| #10–13, #17–23 | Do native prompts or the keybind map list extra keys? | No. They show only the native pair. |
| #23–27 | Do confirmed extras persist on screen? | Only for the session, through the `amk_jump_keys` cache. They are blank after a restart. |
| #7, #14–17, #24–25, #28–29 | Can console output (`key_findbinding`) reach Panorama? | F7 prints I/L. No text reaches the script. |
| #30–32 | Can client Lua read the profile? | Registration was never confirmed. Lua was removed in #33. |
| #33–34 | Do native conflict warnings see console keys? | J was flagged. I and L were not. |
| #35 | Can Panorama read files? | No reader was found. The existence check is unreliable. |
| #36–39 | Do hidden native binders expose command keys? | The fields are empty. |
| #40 | Can a detached output control read replies? | No readable output. |
| #41–42 | HUD activations, localization formatters? | No key identity. All command lookups were empty. |
| #43–44 | Engine lookup or profile/storage services? | No reader. |
| #45 | Broad HUD scan + preview UI | No reader. No matching HUD reply at the measurement deadline. |
| #46 | Live Bind Hotkey controls + context checks | Carried forward to [#48](history.md#windows-test-after-pr-48). No standalone #46 Windows result recorded. |
| #48 | Same comparison plus owner guard and guarded save | [No reader](history.md#windows-test-after-pr-48) in Settings, either native popup or the Hideout. HUD replies were delivered. Slots 3–4 stayed blank. Saving was not tested. |

## Findings

Severity: **High** = shipped behavior is wrong or unsafe. **Med** = real risk or a large maintenance cost. **Low** = worth fixing when nearby. Each finding is marked confirmed (verified in code) or suspected (needs an in-game or runtime check).

| ID | Sev | Status | Finding | Evidence | Proposed fix | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Med | Confirmed | The shipped scripts exist only as build output. The default build slices text between comment markers in archived `profile_check.js`, `discovery_reader.js`, `lookup_check.js` and `discovery_editor.js`, then patches them with `replace_once`. A PR diff does not show the shipped change. "Archived" files cannot be cleaned up without changing the live build. Markers fail fast, which limits but does not remove the risk. | `tools/build.py:160-248` | First, golden snapshots of the assembled scripts and patched layouts, checked by a test, so shipped changes show in review. Then extract the sliced sections into named modules, with snapshots proving byte-identical output. | S, then M |
| R2 | Med | Confirmed, documented | Confirm can silently replace a console bind that Settings cannot see. Removing an extra key runs `unbind "<key>"`, which clears whatever is on that key. The saved-owner guard needs `LoadKeyValuesFile`, which the tested Windows client lacks, so the guard never fires there. | `src/extra_jump.js:493-519`, `:55-80`; `docs/usage.md:44`, `:50` | No detection is available. Add an in-dialog notice when confirming a new extra key, and keep the usage warning. | S + Windows check |
| R3 | Med | Confirmed | No CI. The 401 Node tests and the Lua replay run only locally. All 46 PRs so far came from `codex/` agent branches, so nothing checks that an agent actually ran the suite. | no `.github/` | GitHub Actions: Node 20, Python 3.11, `lua5.1`, cache `build/reference/`. No secrets needed. | S |
| R4 | Med | Suspected | The VPK replaces full stock layouts pinned to client 6913. After a Deadlock update, the mod's copies of `popup_settings`, `citadel_popup_keybind` and `hud_hideout` shadow the new ones. New options could go missing or popups break. The build refuses on hash drift, but VPKs already distributed do not. | `tools/build.py:22-26`, `:374-376`; `docs/download.md:5`, `:13`; `docs/build.md:220-222` | A small tool that compares the pinned digests with GameTracking `HEAD`, run before each test release. State the supported client next to every download. | S |
| R5 | Med | Product question | The root download that README points players to is a diagnostic build. It overrides the Hideout HUD and probes for up to about 5 minutes. The stable editor is a rollback inside `archive/`. | `README.md:7`; `docs/download.md:3-13`; `src/native_hud.js:26`, `:69` | Decide whether the default download should be the standard editor, with diagnostics opt-in. | S (docs/layout) |
| R6 | Low | Confirmed | Layout patching (`patch()`) and package checks (`verify()`) run only in a Modlock build. No Node or Python test calls `patch()`, and the fake UI is hand-built. A marker or template change can pass the suite and fail only at build time. | `tools/build.py:79-127`, `:408-539`; `tests/panorama.js:90` | Test `patch()` for both layouts without Modlock: parse, check inserted IDs and that there is one script include. | S |
| R7 | Low | Confirmed | `src/vcfg-check.xml` and `src/vcfg-status.xml` are unreferenced. `tools/build.py` stopped using them in `84815c7`. | `git log -S'vcfg-status.xml' -- tools/build.py` | Delete them, or note why they are kept. | XS |
| R8 | Low | Suspected | Mixed native + extra Confirm in Bind Hotkey sends the extra `bind`/`unbind` first, then `CitadelConfirmKeyBind`. If the native save then fails, the extras are saved and the pair is not. This is guarded by requiring native Confirm to be enabled. | `src/extra_jump.js:1123-1134`, `:673-675` | Verify in game. If reproducible, dispatch the native confirm first and send extras only after the pair reads back. | S + Windows check |
| R9 | Low | Confirmed | One splice uses plain `str.replace` inside otherwise strict slicing. If that line drifts, `blocked` counting is dropped silently. | `tools/build.py:180` | Assert the count, as `replace_once` does. | XS |
| R10 | Low | Confirmed | `pack_resource` calls `mkdir()` without `exist_ok`, so packing a resource into a directory that already exists fails. A second resource in a different directory works. *Corrected after review.* | `tools/build.py:320-328` | Use a temporary directory and `mkdir(parents=True, exist_ok=True)`. | XS |
| R11 | Low | Confirmed | The Settings watcher reschedules every 250 ms for as long as the Settings panel exists, including while hidden. Each tick is cheap, but there is no limit. | `src/native_editor.js:181-208` | Pause while hidden and resume on show, or reuse the visibility hook the editor already has. | S |
| R12 | Low | Confirmed | The first test run needs network: `bindingRows()` downloads `popup_settings.xml` into `build/reference/`. | `tests/panorama.js:11-21`; `tools/build.py:53-66` | Document it, and cache it in CI. | XS |
| R13 | Low | Confirmed | `docs/build.md` mixes build instructions with about 150 lines of J17–J33 log interpretation, which hides the current-build steps. | `docs/build.md:96-218` | Move the historical sections into `docs/history.md` or a research appendix. | S |
| R14 | Low | Confirmed | About 216 of 401 tests and most of `src/` target archived variants. They also guard the sections R1 slices, so they cannot simply be deleted. | `tests/*_check.test.js`, `tests/binding_*.test.js` | After R1, decide which variants still need rebuilds. Freeze the rest as binaries in `archive/`. | M |
| R15 | Info | Confirmed | The repository is public with no `LICENSE`. | repo root | The maintainer chooses a licence. | XS |

### Finding status at 89b6241

"In simulation" means covered by tests but not yet observed on Windows.

| ID | Status | What changed | Current evidence |
| --- | --- | --- | --- |
| R1 | Largely addressed (#48) | Live sections moved into named modules in `src/shared/`. No source boundary depends on archived comments. Reviewed digests pin every assembled script and layout. **Remaining:** source files hold two variants behind `// @guarded` / `// @original` markers, so the live code isn't readable as one file. The digests show *that* a shipped script changed, not *what* changed. | `tools/build.py:160-212`, `src/shared/`, `tests/build-digests.json`, `tests/test_build.py:191-193` |
| R2 | Partly addressed (#48, #49) | Before any `bind`/`unbind`, the save rechecks known owners from files, live readers, popup results and HUD replies. A known foreign owner blocks the edit. The README now opens with "Choose unused keys". **Remaining:** J48 found no reader on Windows, so a hidden console bind can still be overwritten, and removing a key with no known owner still runs `unbind`. There is still no notice inside the dialog. | `src/guarded_save.js:47-69`, `src/owner_guard.js:47-63`, `README.md:5` |
| R3 | Won't do (maintainer policy) | The repository uses no CI/CD. The workflow added in #48 was removed in #51. Contributors run `tests/test_build.py`, the Node suite and the Lua replay locally and report the results in each PR. | `CLAUDE.md`, `docs/build.md:17` |
| R4 | Open, deferred | No digest comparison against GameTracking `HEAD`. The roadmap note records "Compare Valve revisions only on request". Downloads name client 6913. | `docs/download.md:5` |
| R5 | Open | At #49 the root download was J48. It overrides `hud_hideout` and probes for up to about 5 minutes. The broad scan is retired in the docs ([guide](README.md)), but J48 still ships it, and HUD replies now also feed the owner guard. On the tested client the probe found no reader. Rollback to the standard editor is documented. | `README.md:7-13`, `src/native_hud.js:26`, `:81`, `docs/download.md` |
| R6 | Addressed (#48) | `patch()` is tested for both layouts, including missing and ambiguous anchors. The Hideout and the current package are checked without Modlock. | `tests/test_build.py:103-183` |
| R7 | Addressed (#48) | Moved to `archive/j32/` and documented there, not deleted. | `archive/README.md:22` |
| R8 | Addressed in simulation (#48) | The native pair is confirmed first. Extras are requested only after the row shows the expected pair (up to 21 polls of 50 ms), bind before unbind, stopping on the first failed step. If the native pair never appears, extras are skipped and `save=native-unverified` is logged. A partial native-only save is still possible. Not observed on Windows. | `src/guarded_save.js:71-124` |
| R9 | Addressed (#48) | `replace_count(…, 2)`; two more `str.replace` calls in `patch()` became `replace_once`. | `tools/build.py:212` |
| R10 | Addressed (#48) | Temporary directory and `mkdir(parents=True, exist_ok=True)`, with a test. | `tools/build.py:365`, `tests/test_build.py:143` |
| R11 | Open | Still polls every 250 ms while the Settings panel exists. In J48 the watcher also keeps running in manual sessions, to refresh owner checks. | `src/native_editor.js:223-252` |
| R12 | Addressed (#48) | The first-run download of the three pinned layouts is documented. Once they are cached in `build/reference/`, the checks run offline. | `docs/build.md:15` |
| R13 | Addressed (#49) | Historical log guides moved to [earlier build notes](archived-builds.md). | `docs/build.md`, `docs/archived-builds.md` |
| R14 | Partly addressed | The live build no longer slices archived files, so archived variants could be frozen independently. Decision pending. | `archive/README.md` |
| R15 | Open | No licence file yet. | repo root |

What is already strong:

- Hash-pinned inputs, an exact-marker patcher and a decompile-and-compare check of the package.
- A key allow-list in front of every console command.
- A careful "what this does not establish" discipline in the docs.
- Commit-pinned download links in PRs.
- Zero broken doc anchors.

## Roadmap

Proposals from #47, with status at `89b6241`. Compare Valve revisions only on request.

0. ~~Run the J46 Windows check.~~ **Done in J48.** Zero readers in all three contexts. The stop rule is met.
1. ~~**CI** (R3, R12).~~ **Won't do.** The repository uses no CI/CD. The #48 workflow was removed in #51. Tests run locally before each PR.
2. ~~**Snapshot the shipped output** (R1, first half; R6).~~ **Done in #48**, as SHA-256 digests rather than content fixtures, plus `patch()` tests.
3. ~~**Housekeeping** (R7, R9, R10).~~ **Done in #48.** The orphans were archived rather than deleted.
4. ~~**Extract the sliced sections into modules** (R1, second half).~~ **Done in #48** with `src/shared/`. It adds variant markers (see R1 status).
5. **Product decision** (R5, R14). **Next.** The reader search has ended without a source. Decide whether the root download should:
   - keep the Hideout override and probe, which now also feed the owner guard, or
   - drop them for a lighter editor build, and freeze the archived experiments.

   Needs a Windows check.
6. **Game-update guard** (R4). Deferred by the maintainer.
7. **Overwrite notice** (R2). Still open. The mixed-confirm fix (R8) is done in simulation. It still needs a Windows save test with a **newly assigned** key, which also covers persistence ([what remains unverified](README.md#what-remains-unverified)).
8. ~~**Docs restructure** (R13).~~ **Done in #49.**

## Open questions for the maintainer

1. Should players get the standard editor by default, with the diagnostic build opt-in (R5)? *Still open. See the [current default](build.md).*
2. ~~What J46 outcome ends the search for a reader?~~ *Answered: J48 met the stop rule. A new experiment needs a specific source and a positive control ([criteria](binding-research.md#what-would-justify-automatic-import)).* Still open: is a manual-only editor an acceptable final product?
3. Should every archived variant stay rebuildable, or are the committed binaries enough for older ones (R14)? *Still open. #48 reports that all 12 packages rebuild byte for byte. That is unverified here, because Modlock is not installed.*
4. Is client 6913 still current? *Unchecked: revision comparison is deferred (R4).*
5. Which licence, if any (R15)? *Still open.*
6. Is support for actions other than Jump in scope? *Still open. The docs now say only Jump has four slots.*
7. ~~Do you want `@claude` on PRs through the Claude GitHub App or Action?~~ *Answered: no. The repository uses no CI/CD.*
