# Building the Jump prototype

The J69 test build writes **`add-more-keybinds-jump-native-editor.vpk`** to the repository root. Run the commands below there. Use `--input` to rebuild J68, `--warning` for J67, `--native-fields` to rebuild J66, `--promotion` to rebuild J65, `--removal` to rebuild J64, `--edits` to rebuild J63, `--one-click` to rebuild J62 or `--steady` to rebuild J61 in `archive/`. See [archived variants and flags](../archive/README.md) and the [earlier build notes](archived-builds.md) for older packages.

## Test a checkout

Use Python 3.11 or newer, Node.js 20 or newer and Lua 5.1. These checks need no game installation, player profile or Modlock.

```sh
python3 -B tests/test_build.py
node --test tests/*.test.js
lua5.1 tests/vcfg_reader.lua
```

On the first run the builder downloads the pinned [settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410), [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml), [Keybind Map popup](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_keybind_map.xml#L10-L41) and [Hideout layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud_hideout.xml). Each file in `build/reference/` must match its SHA-256 digest. Once those four files are cached, the checks above work offline.

These checks run locally. The repository uses no CI/CD, so run all three before opening a pull request and report the results in it. Node simulates Panorama and Lua replays the archived reader. These tests cannot establish whether the Windows client exposes a particular binding.

## Inspect the assembled scripts

Inspect the J69 editor, Hideout script and storage code below. Substitute `live=68` for the last separate editor, `live=67` for the navigation warning build, `live=66` for the original native field styling, `live=65` for the offset cursor, `live=64` for the removal build, `live=63` for the warning preview, `live=62` for the original one-click build, `live=61` for the popup animation test, `live=60` for the capture test, `live=59` for the Reset test, `live=58` for the Confirm test, `live=57` for the selected Space test, `live=56` for the idle keycap test, `live=55` for the native tint test, `live=54` for the first HTTPS label build, `live=53` for the packaged page test, `live=52` for the archived synthetic check or omit `live=True` to inspect J48.

```sh
(cd tools && python3 -B -c 'import build, sys; sys.stdout.buffer.write(build.script_source(protected=True, live=True))')
(cd tools && python3 -B -c 'import build, sys; sys.stdout.buffer.write(build.discovery_hud(protected=True, live=True))')
cat src/slot_account.js src/slot_memory.js src/amk-v1.html
```

## Rebuild and review a change

Install [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150) on your PATH, set `MODLOCK` to its absolute path or place it at `.tools/modlock`. Run `python3 tools/build.py` to compile J69 and verify the decompiled resources.

[The Python tests](../tests/test_build.py) check seven entries, their CRCs and the compiled script data. The Settings and Bind Hotkey layouts change. The Hideout layout and calibration file match J68, and the Hideout script changes only version markers. Archive checks compare J46 and J48–J68 scripts with their assemblies.

J69 selects the `// @unified` blocks. [Jump entry](../src/shared/jump_entry.js) keeps the extra controls in the real binder and leaves native activation in place. Settings records a short-lived request on that binder. A positive stock activation or arrival of the popup suppresses the backup. When only pointer events arrive, one delayed `Activated` request targets the same native container. A request expires after one second. No code in Settings constructs a substitute popup.

[Entry tests](../tests/jump_entry.test.js) simulate a working stock handler, delayed and ignored delivery, readiness of the original glyphs, listener release, conflict checks, Cancel and native confirmation. [Earlier client tests](history.md#windows-test-after-pr-7) failed with other activation targets. The game must still demonstrate that a click on **+** opens **Bind Hotkey** and transfers input to the requested slot. [The snapshot](../tests/build-digests.json) records the assembled inputs and every VPK.

J68 and J69 select the `// @inputFix` blocks in [extra_jump.js](../src/extra_jump.js). The click target for slot 2 sits in the same row as the native field. It uses the existing field dimensions and stays outside layout flow. The native XML still owns capture. [Return tests](../tests/secondary_return.test.js) cover missing activation, late release, cancellation and actual keyboard delivery. [Rejected key previews](../tests/rejected_key.test.js) are separate from saved keys and command planning.

J67 through J69 select the `// @warning` blocks in [extra_jump.js](../src/extra_jump.js). A left click ends temporary capture. A field or trash press gives an unidentified rejection up to 15 samples to resolve while the target activates. [Navigation tests](../tests/capture_navigation.test.js) compare this with J66. The save path is unchanged.

J65 through J69 select the `// @promotion` blocks in [extra_jump.js](../src/extra_jump.js) and [guarded_save.js](../src/guarded_save.js). The [swap regression](../tests/slot_memory.test.js) runs the same J/Y sequence on J64 through J68. It simulates the native Settings update and checks issued commands. Only Windows can verify gameplay.

J64 through J69 select the `// @removal` blocks after shared module expansion. J63 through J69 select the `// @plan` blocks and [shared Jump plan](../src/shared/jump_plan.js). Both hosts use the same compacted set differences for command planning. Confirm checks all additions before starting, then the guard rechecks each command. Interrupted dispatches retain attempted key names locally for the current account epoch. The reminder does not verify execution or survive restart. With no reader, Confirm permits guarded removal of a dropped session assignment or restored extra. A hidden reassignment can be lost.

J62 through J69 select the `// @oneclick` blocks in [extra_jump.js](../src/extra_jump.js). Earlier builds keep the `// @legacyOneclick` alternatives where present. Each section ends at `// @endoneclick`. Only J62 through J65 append [capture_feedback.css](../src/capture_feedback.css). Only J65 adds [caret.css](../src/caret.css). J66 through J68 omit both exceptions while keeping one-click capture. Package tests compare J66 with the J61 stylesheet and J65 scripts and layouts. Later builds retain the J66 stylesheet. See the [Windows check](usage.md#j68-windows-check).

J61 introduced the `// @steady` through `// @endsteady` block. When an extra field first borrows the native recorder, the script marks only the native Jump popup with `AMKSteadyCapture`. The builder appends [steady_capture.css](../src/steady_capture.css) to disable the three entrance animations on that popup, its background and its shadow. Masks, the `Hidden` transition, focus and gameplay are unchanged. The visual effect remains unverified on Windows.

J60 through J69 select the `// @capture` sections in [extra_jump.js](../src/extra_jump.js) and [native_editor.js](../src/native_editor.js). Earlier builds use `// @legacyCapture` where present. Each section ends at `// @endcapture`. The editor scopes styling to `PopupContent`, keeps the selected field highlighted during capture and avoids hiding unchanged keycaps.

J59 through J68 include the `// @reset` through `// @endreset` block. It enables hit testing on the [extra editor’s footer](../src/row-editor.xml) and adds a click handler that takes no action. [On J59](history.md#j59-on-windows), a second click on the disabled Reset left the popup open. Clicking outside the extra editor still cancels.

J58 through J69 use the `// @confirm` sections. Earlier builds use the `// @unconfirmed` alternatives where present. Each section ends at `// @endconfirm`. The builder appends [confirm.css](../src/confirm.css) after [idle_keys.css](../src/idle_keys.css) and [focus_key.css](../src/focus_key.css) in [the base stylesheet](../src/extra_jump.css). J57 retains the idle and focus rules. J56 retains only the idle rules.

After an intentional change, rebuild first. Generate a candidate snapshot and review it before replacing the checked-in one.

```sh
python3 -B tests/test_build.py --snapshot > build/build-digests.json
diff -u tests/build-digests.json build/build-digests.json
```

Investigate unexpected changes, especially to archived packages. When the differences match the intended change, copy the candidate to `tests/build-digests.json` and rerun all three checkout checks. Commit the matching source, VPK and snapshot together. Keep raw logs and player data out of commits.

## Slot memory experiment

J55 through J69 retain the [J54 account and storage design](confirmed-slots.md). These builds request the [hosted page](confirmed-slots.md#storage-and-privacy) only after resolving the account and use the same saved records. J53 packages the HTML. Run the slot and page tests with the full Node suite.

The [reviewed HTML](../src/amk-v1.html) has a hash-pinned inline script. Preserve the page bytes for J53 rollback. Review any future page change, including the content security policy, separately from the package build. Compare the served bytes with the reviewed source before a handoff. The builder performs no deployment.

The [J52 probe](../src/slot_probe.js) remains reproducible with the [original page](../src/amk-j52.html). It has no role in the current editor.

## Archived J51 persistence check

Only `--persistence-check` includes the `// @persistence` sections in the [save path](../src/guarded_save.js) and [Hideout](../src/native_hud.js). The [F7 trace](../src/persistence.js) queries Jump at `SAVE`, `CLOSED` and `HIDEOUT`. The first two require an extra command during Confirm. The editor never imports the reply. See the [J51 Windows result](history.md#j51-on-windows) and run `node --test tests/persistence.test.js` to replay the trace.

## Archived Keybind Map experiment

In J50 the [observer](../src/live_map.js) loads only in `popup_keybind_map.xml`. The shared map view, Settings Share and tooltip layouts stay stock. The script observes generated keys and tooltip children and checks three live map panels for named readers during the [archived check](binding-research.md#completed-j50-check). Its results cannot populate a preview or authorize an edit. See the [experiment and interpretation](keybind-map.md#live-experiment). Run `node --test tests/live_map.test.js tests/live_editor.test.js` for the J50 simulations.

## Guarded editor

[The builder](../tools/build.py) composes the editor and Hideout scripts from named [shared modules](../src/shared/) for profile parsing, input services, engine lookups and previews. `// @shared` includes expand at build time. Sections marked `// @guarded` select current code, with optional `// @original` alternatives for archived builds. Both branches end at `// @endguarded`.

After the J48 assembly step, [live_version](../tools/live_version.py) applies the J69 prefixes and substitutes [fixed targets](../src/live_targets.js) for the broad interface inventory. The [reader](../src/native_reader.js) retains the guarded checks in the [Hideout](../src/native_hud.js), [Settings and Bind Hotkey](../src/native_editor.js). The map stays outside editor lookups. The Hideout runs its check on request. [Owner checks](../src/binding_owners.js) and [save guards](../src/guarded_save.js) still apply.

Run `node --test tests/binding_owners.test.js tests/guarded_save.test.js` for the J48 safeguards. Run `node --test tests/native*.test.js tests/binding_context.test.js` to compare with J46. The [J48 Windows result](history.md#windows-test-after-pr-48) covers the read-only paths. The [diagnostic audit](diagnostic-audit.md) rules out repeating this scan without new evidence.

## How it works

- The [stock row](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml) hides its add control when both original keys are assigned. The extra plus shares the second key's container, after any assigned extra keys. It appears on hover while an extra slot is free.
- Settings creates the keyboard and mouse panels in `src/jump-row.xml` before moving each group into the Jump binder. Settings imports the glyph stylesheet. The binder has its own style includes.
- At startup the script finds the native keybind rows in Settings, including Quick Ping. Each binder refreshes its own keycaps on entry so replacement glyphs pick up the same styling. Only the pointed key reveals the stock inset and gray lettering or mouse artwork. The OR separators sit outside the click targets. The game retains its `customBinding` markers, tooltips and native click handlers. Jump uses the same hover logic for all four slots.
- Clicking **+** requests the first empty extra slot based on the keys available when the popup is ready. Clicking a filled extra requests that slot. The first binding popup consumes the request, and only a matching Jump edit can use it. A click on an original key supersedes a pending request. With only one original key assigned, the stock add control still adds the second.
- `src/editor.xml` adds two fields to Bind Hotkey. The script reuses whichever native field is already listening or requests the [game's capture event](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml#L20-L76). It watches both native keys for a changed value. A lost cursor alone cannot copy a stale key. The display uses the game's [keycap structure](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_glyph.xml) and stylesheet with explicit text or mouse icons.
- In the native Jump dialog, J69 requests keyboard, mouse button and wheel capture on the first click in slot 3 or 4 when both original bindings are unchanged. If the player has already edited an original key, the extra field uses text input to preserve the pending edit.
- When borrowing a native recorder, the script uses its temporary binding to read the new input. Before clearing either disposable draft the script disables native Confirm, Reset and the original trash buttons. It keeps both original fields clickable. A transparent hit target lets the player switch back while leaving the stock activation handler available for capture retries. [Scoped Reset styles](../src/unified.css) expose the extra Reset only while Jump borrows the recorder. This stages clearing slots 3 and 4. Stock Reset returns with the original controls.
- The native dialog checks its live pair against slots 3 and 4 on changes and again on Confirm. Selecting a field alone keeps Confirm green. Duplicate assignments disable Confirm, and native validation still applies. With a borrowed listener the check uses the four visible drafts and ignores the temporary recorder.
- The [stock binding style](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/citadel_popup_keybind.css) fades a key to 5% opacity behind the centered cursor. On [J56](history.md#j56-on-windows), idle J returned to gray but selected Space also appeared gray. J57 uses the existing `AMKPrimary` and `AMKSecondary` panels for gray idle labels and a faint green copy of Space when selected without a modifier. The native fields still handle capture and conflicts. In J66 through J69 the same 0.25 s fade applies to keyboard, mouse, wheel and conflicting keys. The cursor and warning remain separate from the faded key. The native popup uses the stock cursor and [shared field styling](../src/extra_jump.css). The 0.5 s alternating animation and native fields stay unchanged. The player [confirmed the fade on J67](history.md#j67-on-windows). Unsupported input has its own warning and leaves the previous draft intact.
- Native Backspace stays bindable. When protecting a pending original edit, a focused, hidden text entry starts with one placeholder character even for empty slots. Removing the placeholder registers Backspace. The entry reports text changes, so other ways of deleting the placeholder could look identical. The extra-key command uses `backspace`. The experimental reader also recognizes scancode 42.
- The editor uses `CitadelConCommand` for extra assignments and cleanup of their redundant console commands. A mixed edit requires the untouched native controls, a valid pair and the game's enabled Confirm. The editor requests native confirmation first and waits for the Settings row to show the requested pair before changing extra keys. A dismissed popup alone cannot authorize the extra commands. The script attempts additions before removals and rechecks ownership before each command. After borrowing a recorder, a fresh secondary capture can restore the native save controls when the original primary is intact and both glyphs and conflict checks agree. Other original changes remain previews until there is a validated native draft. Confirming extra keys discards any temporary native recording through Cancel.

## Conflict checks

The editor compares the four displayed Jump keys with each other and with the loaded Settings rows. It reads assigned primary and secondary glyphs, includes Quick Ping controls and recognizes any other row using the same extra-slot template. The check runs again on Confirm. Stock conflict details stay on the original fields. The extra fields can copy an action name from the matching native duplicate glyph or a Settings row. A delayed warning on the other recorder cannot reject the new key.

The Shop, spectator and replay sections have separate input contexts. A match confined to those sections does not block Jump by itself. A native rejection still takes precedence. This policy uses the game's [Shop](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L3667) and [spectator descriptions](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L4255) and the [Windows Shop check](history.md#windows-test-after-pr-19). Exact sharing rules outside that test still need in-game verification. The original pair keeps existing shared defaults such as Space for Jump and Zipline.

Where Panorama exposes a saved binding table, the editor checks candidate key names and supported scancodes against both known user files. A nonempty command other than a standalone `+in_mantle` blocks replacement. The [owner check](../src/owner_guard.js) keeps known conflicts for the edit and checks for new ones on Confirm. The editor skips removing an extra key that has a different known owner. Command arguments are never copied to a label or log.

A saved file may be stale. An absent reader or missing entry leaves ownership unknown and the normal edit path remains available. The editor checks live binding values after commands when available. Without a live reader the session can track issued requests, but their success and persistence remain unverified.

`tests/conflict_details.test.js` reads the pinned Settings XML and simulates both key positions on each of the 110 other actions against each Jump slot. It also simulates 43 supported extra keys with saved command owners. The tests supply the panel state and file reader. They cannot verify live console ownership, inactive hero settings or the rendering of native glyphs.

## After a game update

For a requested comparison, inspect all three popup layouts, the Hideout layout, map and tooltip controls, binder and glyph styles, localized labels and Jump action against the target client. Keep the known working package. When adopting a new target, update `REV`, the relevant pinned hashes and the cached files together after reviewing changes. The [offline source audit](binding-research.md#reproduce-the-checks) has a separate pin. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
