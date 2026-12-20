# Repository review and plan

Reviewed at `76c7a42` (PR #46 merged). This review changes no code. It records the current state, findings with evidence and a proposed order for follow-up PRs. Line references point to that commit.

## Follow-up after the review

The review below describes the PR #46 baseline. The [J48 build](build.md#current-guarded-binding-test) adds ownership checks, safer save ordering, named reader modules, package checks and CI. It moves the unused J32 templates to [the archive](../archive/j32/). The original counts and paths below refer to that earlier checkout.

Replaying the J46 package in a simulated Panorama runtime exposed an additional issue. A service could identify another command on I while the editor still accepted I for Jump. A refused native save could also leave a removal already issued. The new [editor cases](../tests/native_editor.test.js) and [save cases](../tests/guarded_save.test.js) cover these risks. No Windows result yet establishes automatic detection or persistence of newly assigned keys.

A few qualifications matter when using this review. Of the 401 baseline Node cases, 14 loaded both assembled J46 scripts. Counting the 17 discovery editor cases with the 216 older diagnostic cases gives 233. For R10 the defect was creating a directory that already existed. Packing a second resource under a different directory worked. In the J45 Windows trace Settings saw no matching reply by its deadline. That observation alone cannot distinguish a late reply from a disconnected HUD.

**The [J48 Windows result](history.md#windows-test-after-pr-48) met the stopping condition for the J46 scan.** All three contexts returned no reader. No repeat is needed. [Earlier build notes](archived-builds.md) now hold the historical log guides from R13. The rest of this document preserves the original review and roadmap. Check [current status](README.md) before acting on a recommendation.

## Summary

- **What it does.** One VPK gives **Jump / mantle** four key slots in Settings. Slots 1–2 are Deadlock's native bindings. Slots 3–4 are console binds that the mod writes with `bind "<key>" "+in_mantle"`.
- **At review time.** Earlier Windows checks showed working extra keys and blank slots after a restart. The [diagnostic audit](diagnostic-audit.md) identifies which builds received a Windows test.
- **Biggest risk.** The shipped scripts have no single source file. `tools/build.py` assembles them by slicing text out of archived experiment files, so the default build depends on code that looks retired.
- **Biggest opportunity.** Make the shipped output reviewable and tested in CI, and gate further diagnostics on an explicit stop rule. Most of the work then becomes cheap and needs no in-game check.
- **No high-severity correctness bug was found in the shipped path.** Console commands are limited to an allow-listed key set (`src/extra_jump.js:17-19`, `:503-507`). The build fails fast on hash and marker drift. Logs exclude raw command strings.

Verified here: `node --test tests/*.test.js` passed (401 tests, about 4 s). `lua5.1 tests/vcfg_reader.lua` passed. Doc links and anchors resolved, with 0 broken. Not run: `python3 tools/build.py`, because Modlock is not installed in this environment. Package verification and byte-identical rebuilds were therefore not re-checked.

## Architecture map

`tools/build.py` patches Valve's layouts, which are pinned at GameTracking `f01138fa…` (client 6913) and checked by SHA-256. It inserts the mod's templates at exact string markers, compiles with Modlock v0.1.150, then decompiles and verifies the package.

| Build | Flag → output | Package entries | Sources |
| --- | --- | --- | --- |
| **J46 native at review** | none → `add-more-keybinds-jump-native.vpk` (root at #46) | the four standard entries + `layout/hud_hideout.vxml_c`, `scripts/amk_discovery.vjs_c`, `cfg/amk_j44_control.vcfg` | Settings script = `extra_jump.js` + head of `discovery_editor.js` + `native_editor.js` + reader (`native_surfaces.js`, `binding_context.js`, `native_reader.js`, plus sections sliced from `profile_check.js`, `discovery_reader.js` and `lookup_check.js`). HUD script = `native_hud.js` + the same reader. |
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

Test-only: `src/jump_boot.lua` and `src/jump_reader.lua` (the J30–J32 Lua handshake, run by `tests/vcfg_reader.lua`), and `src/vcfg_reader.js` (via `script_source(replay_32=True)` in `tests/binding_check.test.js`). Unreferenced anywhere: `src/vcfg-check.xml` and `src/vcfg-status.xml` (see R7).

Tests import `build.script_source(…)` and `build.discovery_hud(…)`, so they exercise the assembled scripts, not the raw files. `tests/panorama.js` is a fake Panorama runtime. Its Settings tree is built by hand (`tests/panorama.js:90`), apart from the row inventory, which comes from the pinned XML (`tests/panorama.js:11`).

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
| R10 | Low | Confirmed | `pack_resource` unpacks to a fixed `files` directory and calls `mkdir()` without `exist_ok`, so a variant can add only one extra resource. | `tools/build.py:320-328` | Use a temporary directory and `mkdir(parents=True, exist_ok=True)`, and support several resources. | XS |
| R11 | Low | Confirmed | The Settings watcher reschedules every 250 ms for as long as the Settings panel exists, including while hidden. Each tick is cheap, but there is no limit. | `src/native_editor.js:181-208` | Pause while hidden and resume on show, or reuse the visibility hook the editor already has. | S |
| R12 | Low | Confirmed | The first test run needs network: `bindingRows()` downloads `popup_settings.xml` into `build/reference/`. | `tests/panorama.js:11-21`; `tools/build.py:53-66` | Document it, and cache it in CI. | XS |
| R13 | Low | Confirmed | `docs/build.md` mixes build instructions with about 150 lines of J17–J33 log interpretation, which hides the current-build steps. | `docs/build.md:96-218` | Move the historical sections into `docs/history.md` or a research appendix. | S |
| R14 | Low | Confirmed | About 216 of 401 tests and most of `src/` target archived variants. They also guard the sections R1 slices, so they cannot simply be deleted. | `tests/*_check.test.js`, `tests/binding_*.test.js` | After R1, decide which variants still need rebuilds. Freeze the rest as binaries in `archive/`. | M |
| R15 | Info | Confirmed | The repository is public with no `LICENSE`. | repo root | The maintainer chooses a licence. | XS |

What is already strong:

- Hash-pinned inputs, an exact-marker patcher and a decompile-and-compare check of the package.
- A key allow-list in front of every console command.
- A careful "what this does not establish" discipline in the docs.
- Commit-pinned download links in PRs.
- Zero broken doc anchors.

## Roadmap

Historical proposals from #47. The [follow-up](#follow-up-after-the-review) records work completed since then. Compare Valve revisions only on request.

Each step is a small PR that can be reviewed on its own. Steps 1–4 do not change the shipped VPK, so they need no Windows check. The snapshots from step 2 prove that.

0. **Completed in J48.** The [Windows check](binding-research.md#one-windows-check) returned zero readers in all three contexts.
1. **CI** (R3, R12): run the Node suite and the Lua replay on every PR.
2. **Snapshot the shipped output** (R1, first half; R6): commit the assembled Settings and HUD scripts and the patched layouts as fixtures, with a test that rebuilds and compares them. Add a `patch()` test.
3. **Housekeeping** (R7, R9, R10): delete the orphans, make the splice strict, make `pack_resource` robust. The snapshots must be unchanged.
4. **Extract the sliced sections into modules** (R1, second half): move the parts of `profile_check.js`, `lookup_check.js`, `discovery_reader.js` and `discovery_editor.js` that the live build uses into dedicated files. Snapshots must be byte-identical, so no Windows check is needed. Archived variants keep rebuilding.
5. **Product decision** (R5, R14): choose the default download. Depending on J46, either turn a working reader into the preview, or ship the standard editor as the product and freeze the archived experiments. Needs a Windows check.
6. **Game-update guard** (R4): a pinned-digest comparison tool and a supported-client note on each download.
7. **Overwrite notice** (R2) and the **mixed-confirm check** (R8): small UI changes. Needs a Windows check.
8. **Docs restructure** (R13).

## Open questions for the maintainer

1. Should players get the standard editor by default, with the diagnostic build opt-in (R5)?
2. What J46 outcome ends the search for a reader, and is a manual-only editor an acceptable final product?
3. Should every archived variant stay rebuildable, or are the committed binaries enough for older ones (R14)?
4. Is client 6913 still current? This environment could not check GameTracking `HEAD`.
5. Which licence, if any (R15)?
6. Is support for actions other than Jump in scope? The repository name suggests it.
7. Do you want `@claude` on PRs through the Claude GitHub App or Action? That needs an app install or an API key secret, which only you can add.
