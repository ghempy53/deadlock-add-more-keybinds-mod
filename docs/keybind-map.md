# Can a loaded Keybind Map recover console assignments?

**Hold the Windows build.** J48 never inspected a live map key. The pinned styles show a `.Bound` class. Even if every occupied key carried it, that flag alone could not identify which keys run `+in_mantle`. The [command swap test](#same-keys-different-commands) demonstrates the difference.

**Windows evidence.** In [#12](history.md#windows-test-after-pr-12) the player reported no command on either L or I while both keys triggered Jump. The hover instructions specified no Shift. The reply did not independently confirm the modifier state. In [J48](history.md#windows-test-after-pr-48) the map and keyboard were absent from the HUD and Settings samples. Neither run inspected a live key's internal state. The [saved profile](binding-research.md#where-the-assignments-are-stored) identified the command for both keys. A later save of the same size cannot establish its contents.

## From Settings to the tooltip

The following is a static trace at client 6913, GameTracking `f01138fa6ce7`. [Valve describes the map](https://www.playdeadlock.com/cityneversleeps) as a way to inspect and assign commands. The resources do not include the native implementation.

| Stage | Evidence and limit |
| --- | --- |
| Open | [View Keybind Map][open] invokes `CitadelShowKeybindMapPopup()`. The [popup][popup] starts with `Hidden`, includes a layout selector and owns `CitadelKeybindMapView` with ID `KeybindMapView`. [Share][preview] embeds the same type as `PreviewKeybindMap` and can display a different scope. |
| Populate | [Client symbols][walk] associate both opening handlers with `SettingsMenu_ForEachKeybindMapKeyBinder` and Settings binder traversal. The Settings XML declares 99 ordinary and 12 ping binders in 12 hotkey subsections. These counts describe available rows. They cannot establish which rows the native code accepts or exclude a second source. |
| Build keys | The [view][view] declares an empty `KeybindMapKeyboard` and a mouse panel with a body. The [styles][keys] describe generated `.KeybindMapKey` children, including `.Bound`, `.Reserved`, `OtherKeys` and a `.NotClickable` view. [Labels and images][faces] and [keyboard glyphs][glyph] are alternative presentations. No XML field ties an individual key to an engine command. |
| Interpret a key | [Shift changes the map to chords][hint]. The [modifier container][chords] uses `.Shown` and each badge uses `.Used`. The [map layout][layout] can differ from the [key position setting][position]. A secondary legend, a modifier or a key grouped under Other Keys cannot safely be treated as a standalone physical key. |
| Hover | [Client strings][events] name show, hide and activation events. No matching invocation or argument contract appears in the pinned XML or JavaScript. The [tooltip layout][tooltip] supplies a glyph, caption and empty group host. [Styles][rows] describe command rows, chord glyphs, scopes and hero counts. Legend and missing-bind views reuse this presentation. |
| Find the owner | In both [HUD][hud] and [dashboard][dashboard], `TooltipManager` is a sibling of `PopupManager`. An [overlay][overlay] declares another tooltip manager. A global search could return a stale or unrelated tooltip. These declarations do not prove where a particular hover is delivered. |
| Activate or close | [Bind Command][edit] has scope and name labels, an empty `ReplaceRadios` host and two selected-command glyphs. None declares a read-only link to the engine table. The [command-name variable][delete] appears in deletion confirmation text. Players can [suppress that confirmation][suppress]. Never invoke deletion to read the variable. Cancel and Close on the map use `UIPopupButtonClicked()`. The layout gives no guarantee of immediate destruction. |

Across 482 stylesheets, the only two [`.NoBinds` selectors][caption] change the paper and caption. A separate `.HasCaption` rule reveals the caption. There is no CSS evidence of command rows hidden by `.NoBinds`. Native code could still keep unrendered data or set visibility directly. No inspected resource demonstrates a readable per-key command attribute, a scancode lookup, or an event carrying all owners.

**Automatic use.** The two view instances have enclosing popups that supply context. No inspected script initializes a standalone map with an active profile. Hiding or disabling a new view would establish neither population nor safe focus behavior. Opening the real popup or synthesizing hovers could affect input, sound and visible UI. The single-VPK path needs a read-only value available on a normal Settings visit without any of those actions.

## Same keys, different commands

The [Mac simulation](../tests/native_editor.test.js) uses the assembled J48 editor, an empty session cache and a fixed native pair. Every non-Jump key below has another synthetic command. The test deliberately gives the map perfect occupancy information, even though the real map may expose less.

| Occupied keys in every case | Engine Jump extras | With flags alone | With a simulated command reader |
| --- | --- | --- | --- |
| B, I, L, V | I, L | blank | I, L |
| B, I, L, V | B, V | blank | B, V |
| B, I, L, V | none | blank | blank |
| B, I, L, V | I, L again | blank | I, L |

The flags and key labels are identical in all four cases. Subtracting known Settings keys still leaves the same candidates. The mock answers both arrow controls, leaves the invented key unanswered and returns individual commands. The row and dialog follow changes after reopen and Cancel. No console command, native save or session-cache write is needed. The test supplies the missing information explicitly. It establishes no Windows API.

## Reading J48 correctly

- [Context discovery](../src/binding_context.js) includes the view and keyboard host. [Settings](../src/native_editor.js) takes two samples at the start of a qualifying visit. The native dialog checks its own targets. A map appearing after both samples does not trigger another read during that Settings visit. The diagnostic never visits individual map keys or tooltip rows as reader targets.
- Adding or removing the mock map between samples produced one lookup job and `local=changed` with a blank preview. Moving the same mock reader from the keyboard to a key or tooltip child changed a successful preview to zero calls. A hidden map with a mock reader still produced a preview on reopen. The mere presence of a panel cannot prove freshness.
- [File counters](../src/shared/profile_samples.js) exclude a [separate input config check](../src/native_reader.js). In simulation `caches=0` coexisted with a successful `Input.config` result. A blocked accessor produced `config-blocked=Input` with `blocked=0` on the file line. No getter ran.
- After successful calibration a simulated named reader returning `undefined` for all target inputs produced the same `saved-none` as explicit empty strings. Use neither as permission to overwrite. The [actual J48 run](history.md#windows-test-after-pr-48) reported zero jobs and ended with `no-reader` locally, in HUD replies and in both popups. No arrow calibration failure or empty binding table was observed.

## Other sources checked

- The [Enhanced Settings package][enhanced] reads native controls and the Settings Share export. Inspection of `panorama/scripts/settings_config/native.vjs_c` (DATA lines 130–146 and 340–412) shows calls to open Share, read `ExportCode` and use the clipboard. Its [decoder][decoder] treats four ordinary key fields as two key/modifier pairs. The [community ID table][ids] labels `0x7d225076` as Jump. Locally, applying its documented MurmurHash2 seed `0x44534554` to the 99 ordinary binder names matched 98 table IDs, including `Mantle`. Only `ShopBrowseBuilds` was absent. Identifying an action does not add keys to the [player's Base export](binding-research.md#where-the-assignments-are-stored).
- [Chat wheel][wheel] reads populated phrase labels. [QOLLOCK][qol] uses the native action renderer already tested for Jump. [Key Display][display] stores settings supplied by the mod itself. None demonstrates a first-install read of existing console assignments.
- [Dota's tutorial][dota] passes a numeric action to `Game.GetKeybindForCommand`. Its alternate helpers return fixed mouse buttons or repeat the query. [CS2's scoreboard][cs] looks up a setting and localizes a `bind_*` field on a particular label. Its [instructor][instructor] uses an indexed lookup with a native prompt handle. No equivalent Deadlock producer was identified. J48 inventories some method names without invoking them. The [J42 formatter check](history.md#windows-test-after-pr-42) did not receive keys for the control commands.
- The [account sync file][account] declares a version and integer ID/value lists. The [update protocol][protocol] contains no named binding fields. No correspondence to the engine key table or Panorama reader was found. Changing the [input mode][mode] would affect player controls and supplies no read-only access.

## What would change the decision?

Reopen this route when a Deadlock implementation, captured control or supported interface shows a **command and physical key together** for a console-only assignment. A field populated only after manual hover also needs a safe automatic initialization path. A native Jump label alone establishes only that the native display works.

First run the swap control above. Check a known native action, a different occupied command and an invented input. Reject stale scope, a changed panel, a partial list, a compound command or disagreement between reads. A future diagnostic must distinguish missing host, uninitialized children, inaccessible field, failed calibration, a late or stale result and an explicit complete negative. Only a stable owner match would justify a read-only preview trial. Native-only results with passing controls would retire that specific source. Unavailable or incomplete data would leave ownership unknown. Discovery must never authorize a write.

### Reproduce locally

Use an unpacked [pinned snapshot][pin] and the [build prerequisites](build.md). The map audit verifies a digest across 475 layouts, six scripts, 482 stylesheets, client strings, English Citadel labels and convars. It reads no player files.

```sh
python3 -B tools/audit_binding_sources.py --map /path/to/GameTracking-Deadlock
node --test tests/native_editor.test.js
python3 -B tests/test_build.py
```

The Python package test compares the assembled scripts with the compiled VPK. No Windows check is needed.

[open]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L310-L312
[popup]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_keybind_map.xml#L10-L41
[preview]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings_share_preview.xml#L10-L29
[walk]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L2886-L2887
[view]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_keybind_map_view.xml#L7-L12
[keys]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_keybind_map_view.css#L34-L108
[faces]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_keybind_map_view.css#L199-L246
[glyph]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_ui_keyboard_glyph.css#L313-L368
[hint]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L3504-L3517
[chords]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_keybind_map_view.css#L137-L191
[layout]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/convars.txt#L3226-L3227
[position]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/convars.txt#L7915-L7916
[events]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L22202-L22206
[tooltip]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/tooltips/citadel_tooltip_keybind_map.xml#L7-L15
[rows]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/tooltips/citadel_tooltip_keybind_map.css#L116-L243
[hud]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L375-L377
[dashboard]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/dashboard.xml#L218-L221
[overlay]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_and_db_overlay.xml#L15
[edit]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_bind_key.xml#L40-L73
[delete]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L3581-L3582
[suppress]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/convars.txt#L4693-L4694
[caption]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/tooltips/citadel_tooltip_keybind_map.css#L14-L103
[account]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/Protobufs/citadel_gamemessages.proto#L62-L66
[protocol]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/Protobufs/citadel_gcmessages_client.proto#L1242-L1256
[mode]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/convars.txt#L5710-L5711
[pin]: https://github.com/SteamTracking/GameTracking-Deadlock/tree/f01138fa6ce761352d3e3cc76661d6b9731602ad
[enhanced]: https://github.com/ItzMeFluffyBT/shareable-settings-configs/blob/3192dd5993784ca7cd6cb3ba1f5143494c656d14/downloads/settings-config.vpk
[decoder]: https://github.com/ItzMeFluffyBT/shareable-settings-configs/blob/3192dd5993784ca7cd6cb3ba1f5143494c656d14/settings-reader.js#L1589-L1621
[ids]: https://github.com/ItzMeFluffyBT/shareable-settings-configs/blob/3192dd5993784ca7cd6cb3ba1f5143494c656d14/settings-reader.js#L676-L738
[wheel]: https://github.com/GPSolo/qollock-chatwheel/blob/b086c61a1732e5923fabbc427151b790391bfe1f/src/panorama/scripts/cw_chatwheel.js#L91-L116
[qol]: https://github.com/civo7/QOLLOCK/blob/6f986ab97f7b06da59655a58c9893a9f9d96193e/panorama/scripts/manifests/ql_keyboard/manifest.js#L30-L55
[display]: https://github.com/alexandrehrl/deadlock-key-display/blob/8c9b8f2ea6dd4d8a7b9fccc07f851e837601318a/index.html#L4-L16
[dota]: https://github.com/SteamTracking/GameTracking-Dota2/blob/a8e2e7c15dde7469cdb35a8440b36f402cc32590/content/dota_addons/npx_2019/panorama/scripts/custom_game/npx_hud_main.js#L235-L283
[cs]: https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/panorama/scripts/scoreboard.js#L1185-L1191
[instructor]: https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/panorama/scripts/hud/hudinstructor.js#L5-L13
