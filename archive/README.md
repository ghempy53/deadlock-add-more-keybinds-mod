# Archived Jump packages

Use the [current test build](../docs/download.md) unless you need a rollback or want to reproduce an earlier experiment. Keep one Jump VPK enabled at a time. Close Deadlock before replacing it.

J49 contains the [first map observer](../src/j49/live_map.js). Its full-keyboard check failed before the first hover. J48 keeps the guarded editor without the map observer. The [standard editor](add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. All three can miss console-only assignments after a restart.

| Earlier experiment | Reference | Rebuild flag |
| --- | --- | --- |
| [Binding checks](add-more-keybinds-jump-check.vpk?raw=true) | [#33](../docs/history.md#windows-test-after-pr-33) | `--binding-check` |
| [Dashboard file access](add-more-keybinds-jump-files.vpk?raw=true) | [#35](../docs/history.md#windows-test-after-pr-35) | `--file-check` |
| [Native controls](add-more-keybinds-jump-controls.vpk?raw=true) | [#39](../docs/history.md#windows-test-after-pr-39) | `--control-check` |
| [Console text](add-more-keybinds-jump-engine.vpk?raw=true) | [#40](../docs/history.md#windows-test-after-pr-40) | `--engine-check` |
| [HUD prompts](add-more-keybinds-jump-hud.vpk?raw=true) | [#41](../docs/history.md#windows-test-after-pr-41) | `--hud-check` |
| [Localization](add-more-keybinds-jump-tokens.vpk?raw=true) | [#42](../docs/history.md#windows-test-after-pr-42) | `--token-check` |
| [Engine lookup](add-more-keybinds-jump-lookup.vpk?raw=true) | [#43](../docs/history.md#windows-test-after-pr-43) | `--lookup-check` |
| [Profile access](add-more-keybinds-jump-profile.vpk?raw=true) | [#44](../docs/history.md#windows-test-after-pr-44) | `--profile-check` |
| [HUD and Settings discovery](add-more-keybinds-jump-discovery.vpk?raw=true) | [#45](../docs/history.md#windows-test-after-pr-45) | `--discovery-check` |
| [Native binding reader](add-more-keybinds-jump-native.vpk?raw=true) | [J46 log guide](../docs/binding-research.md#what-j46-measures) | `--native-check` |
| [Guarded Jump editor](add-more-keybinds-jump-guarded.vpk?raw=true) | [J48 Windows result](../docs/history.md#windows-test-after-pr-48) | `--guarded-check` |
| [Live Keybind Map](add-more-keybinds-jump-map.vpk?raw=true) | [J49 Windows result](../docs/history.md#windows-test-after-pr-52) | `--map-check` |
| [Keybind Map controls](add-more-keybinds-jump-map-controls.vpk?raw=true) | [J50 Windows result](../docs/history.md#windows-test-after-pr-53) | `--map-controls` |
| [Jump save and restart trace](add-more-keybinds-jump-persistence.vpk?raw=true) | [J51 Windows result](../docs/history.md#j51-on-windows) | `--persistence-check` |
| [Synthetic slot memory](add-more-keybinds-jump-slot-memory.vpk?raw=true) | [J52 Windows result](../docs/history.md#j52-on-windows) · [PR #56](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/56) | `--slot-probe` |
| [Packaged label storage](add-more-keybinds-jump-labels.vpk?raw=true) | [J53 Windows result](../docs/history.md#j53-on-windows) · [PR #57](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/57) | `--local-labels` |
| [HTTPS label storage](add-more-keybinds-jump-https.vpk?raw=true) | [J54 Windows result](../docs/history.md#j54-on-windows) · [PR #58](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/58) | `--https-labels` |
| [Native keycap tint](add-more-keybinds-jump-tint.vpk?raw=true) | [J55 Windows result](../docs/history.md#j55-on-windows) · [PR #59](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/59) | `--tint` |
| [Gray idle keycaps](add-more-keybinds-jump-idle.vpk?raw=true) | [J56 Windows result](../docs/history.md#j56-on-windows) · [PR #60](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/60) | `--idle` |
| [Selected Space keycap](add-more-keybinds-jump-focus.vpk?raw=true) | [J57 Windows result](../docs/history.md#j57-on-windows) · [PR #61](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/61) | `--focus` |
| [Green Confirm button](add-more-keybinds-jump-confirm.vpk?raw=true) | [J58 Windows result](../docs/history.md#j58-on-windows) · [PR #62](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/62) | `--confirm` |
| [Disabled Reset button](add-more-keybinds-jump-reset.vpk?raw=true) | [J59 Windows result](../docs/history.md#j59-on-windows) · [PR #63](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/63) | `--reset` |
| [Native mouse capture](add-more-keybinds-jump-capture.vpk?raw=true) | [J60 Windows result](../docs/history.md#j60-on-windows) · [PR #64](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/64) | `--capture` |
| [Popup animation during capture](add-more-keybinds-jump-steady.vpk?raw=true) | [J61 Windows result](../docs/history.md#j61-on-windows) · [PR #65](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/65) | `--steady` |
| [One-click capture](add-more-keybinds-jump-one-click.vpk?raw=true) | [J62 Mac checks](../docs/history.md#j62-on-mac) · [PR #66](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/66) | `--one-click` |
| [Removal preview](add-more-keybinds-jump-edits.vpk?raw=true) | [J63 Mac checks](../docs/history.md#j63-on-mac) · [PR #67](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/67) | `--edits` |
| [Confirmed removal](add-more-keybinds-jump-removal.vpk?raw=true) | [J64 Windows result](../docs/history.md#j64-on-windows) · [PR #68](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/68) | `--removal` |
| [Native swap cleanup](add-more-keybinds-jump-promotion.vpk?raw=true) | [J65 Windows result](../docs/history.md#j65-on-windows) · [PR #69](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/69) | `--promotion` |
| [Native field styling](add-more-keybinds-jump-native-fields.vpk?raw=true) | [J66 Windows result](../docs/history.md#j66-on-windows) · [PR #70](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/70) | `--native-fields` |
| [Navigation warning](add-more-keybinds-jump-warning.vpk?raw=true) | [J67 Windows result](../docs/history.md#j67-on-windows) · [PR #71](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/71) | `--warning` |
| [Single-click return and rejected keycaps](add-more-keybinds-jump-input.vpk?raw=true) | [J68 Windows result](../docs/history.md#j68-on-windows) · [PR #72](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/72) | `--input` |

Run `python3 tools/build.py --input` for J68, `--standard` for the standard editor or another flag from the table. These commands write to this folder. The [default build](../docs/build.md) writes `add-more-keybinds-jump-native-editor.vpk` to the repository root for the [J69 Windows check](../docs/usage.md#j69-windows-check). The [package checks](../tests/build-digests.json) track each archive by its SHA-256 digest.

The two [J32 XML snippets](j32/) are retained for research. No package uses them.
