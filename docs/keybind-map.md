# Can a loaded Keybind Map recover console assignments?

**[J50 checks the populated map and its generated controls](#live-experiment).** J48 never inspected a live map key. The pinned styles show a `.Bound` class. Even if every occupied key carried it, that flag alone could not identify which keys run `+in_mantle`. The [command swap test](#same-keys-different-commands) demonstrates the difference.

**Windows evidence.** In [#12](history.md#windows-test-after-pr-12) the player reported no command on either L or I while both keys triggered Jump. The hover instructions specified no Shift. The reply did not independently confirm the modifier state. In [J48](history.md#windows-test-after-pr-48) the map and keyboard were absent from the HUD and Settings samples. Neither run inspected a live key's internal state. [Both J49 runs](history.md#windows-test-after-pr-52) reached the generated keys. Both failed calibration before hover. The screenshots agree with the empty captions for I and L. The [saved profile](binding-research.md#where-the-assignments-are-stored) identified the command for both keys. A later save of the same size cannot establish its contents.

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

## Live experiment

**Can the open map report an assignment that the visible command rows omit?** [J49](../src/j49/live_map.js) inspected the generated keys and tooltip children. J48 never reached the populated map hosts. J50 checks those hosts directly and also looks for numeric action IDs on keys and rows. The [observer](../src/live_map.js) cannot populate the editor, request a popup, simulate hover, issue console commands or write a binding. [One manual comparison](binding-research.md#one-windows-check) tests the data source. Automatic access during an ordinary Settings visit remains separate.

### Independent evidence

- **Visible controls.** Require unique, stable, visible main keys for both Jump slots and Move right, using the current Settings rows. Recheck visible legends to catch an in-place layout change. A hidden auxiliary key leaves board coverage partial. It no longer blocks a different, eligible key. A missing or changed control still blocks calibration. A visible native action can coexist with other actions on the same key.
- **String attributes.** Check the declared [Jump and Move right binders][binders] and [Escape button][popup] against an invented attribute. A failed check may mean native code consumed the XML field. Even three readable fields cannot establish that generated keys store the same data.
- **Numeric attributes.** The [client strings][numeric] list integer reads. Compare nonzero values from `GetAttributeInt` on the key, groups host, group, row, command and setting with the [community action IDs][ids] for Mantle (`0x7d225076`) and MoveRight (`0x67b0b028`). Try only `command`, `bind`, `action` and `setting`. Require an absent attribute to return the supplied default and a hit to repeat under a different default. The map may use a different namespace. A useful signal must track the same field on both Jump keys and distinguish the Move right control. Treat even that result as an action clue.
- **Direct lookups.** Check only `GetBindingForKey` and `GetCommandForKey` on the live popup, view and keyboard. The names are speculative. Inspect descriptors before hover. Invoke an available method for a stable, uniquely identified hover with matching native target and glyph, then again after release. Test an invented name, [two default arrows][arrows], the legend and a US-position scancode spelling in both cases. Each method gets at most ten calls per phase. Remapped arrows can prevent calibration. Native slots can return blank in the console namespace. Compare channels independently and reject disagreement, including between different hosts. No pre-hover lookup of all keys is attempted.

### Native lifecycle and ownership

- The [Settings button][open] invokes the native opening event. The [popup layout][popup] keeps the same override as J49. Its single script include runs in that popup's context, independently of Settings sample times. Neither the shared view nor the Share, tooltip, console or startup layouts are patched. No script calls the event itself.
- The layout declares a **type** `PopupKeybindMap`, with no root ID. Its `CitadelKeybindMapView` child has **ID** `KeybindMapView`. `KeybindMapKeyboard` is a Panel ID. `KeybindMapKey` and `KeybindMapTextKey` are **classes**. `KeyLabel`, `SecondaryLabel`, `KeyImage` and `ChordModifiers` are ID selectors. The native population order, object lifetimes, keyboard layout and actual control types have no verified JS contract.
- Never treat an instantiated popup as ready. [Hidden popups can still report visible][hidden]. Check the footer, type, ID, ancestry, visibility and validity, reject preview and nonclickable views, then compare ordered key objects on successive ticks. Check the current `PopupManager` ancestor for the Settings controls. Without that owner, the observer can report local structure only. A sibling [tooltip manager][dashboard] may be missing or a different manager may own the active tooltip. Never search other windows for a substitute.
- The [tooltip wrapper][base] must have `.TooltipVisible` because [opacity defaults to zero][opacity]. `KeybindMapTooltip` is a [style class][container], while `KeybindMapTooltipBody`, `KeyGlyph`, `KeybindMapTooltipCaption` and `KeybindMapTooltipGroups` are [IDs][tooltip]. Group, row, command, setting, scopes, scope icon, hero count and chord selectors are **classes** with the `KeybindMapTooltip` prefix. Inspect descendants even when hidden. A visible command control must be in a row under the current groups host to calibrate a native action.
- [Hover][hover] and [tooltip target][target] names in client strings are leads. Try `BHasHoverStyle()` on the generated controls and `GetTooltipTarget()` on the wrapper and contents if available. J49 reported matching targets in both runs. Require a neutral interval, unique current key, a stable tooltip with a matching main glyph and no contradictory target. After a quiet interval, allow up to three transit ticks with complete hover coverage and no intervening tooltip only when the destination also matches the native target. A lone matching legend in the tooltip can recover a sample for inspection but cannot pass a control. Ignore legends, missing-bind views, other-key groups, multiple visible wrappers and noncurrent tips for attribution. Retained command nodes with identical payload after a key change pose a stale-data risk. Identity and timing checks reduce this risk without proving native refresh.
- [Cancel and both close controls][popup] stay native. Hidden or replaced panels discard the observation and calibration. If the same popup returns during the grace period, it starts a new epoch. A new popup runs a fresh script. A previously closed and reused layout after the deadline might never rerun it. The script neither forces initialization nor retains a permanent listener.

### Reading F7

Filter for **`[Jump] J50`**. Confirm package identity separately by hash. The tag identifies executing code. The Mac simulations exercise a constructed panel tree and artificial methods. The [Windows result](history.md#windows-test-after-pr-52) documents the limits of the live readings.

| Marker | Interpretation |
| --- | --- |
| `hud loaded`, `ui watch=ready`, `ui mapAtSample` | Guarded editor context and a point-in-time Settings observation. A missing view then is normal. A later visible map without `map init` leaves loading or an override conflict unresolved. |
| `map init=ok self=pass` | Synthetic command, arrow, numeric ID, scancode, sentinel and stability checks ran. `end=init-failed` or `self-failed` stops the run. This cannot validate an engine API. |
| `waiting`, `epoch`, `reset` | Distinguish wrong owner, missing view or host, zero keys, unsupported traversal, inaccessible data, hidden, replaced or reused controls. A timeout can be a timing failure. |
| `keyboard`, `unique`, `stable`, `types` | Two baseline passes over the same key objects. `usable` counts eligible unique keys. At least 26 are required. `excluded` counts failed visible paths on pass two. A partial keyboard can have usable controls. `reason` reports which gate failed. There is no verified expected keyboard total. Counts include limited inspections separately. `exactClues` counts second-pass keys with an exact string, including uncertain ones. |
| `key`, `id`, `role`, `hover` | Only sampled keys are named. A fallback based solely on the glyph stays unverified. Main legends and simple IDs are hints. A named button or supported scancode is stronger. Numeric button codes stay opaque. Reject ambiguous, unsupported or conflicting identities. Secondary legends and modifier glyphs never identify a physical key. A non-US layout can defeat the Latin scancode comparison. |
| `state`, `pre`, `during`, `post` | Bound and Reserved describe styling. No flag means no observed occupancy flag. The first two passes can precede hover only with sufficient hover coverage and no active tip. A post sample requires two quiet observations after release. Compare the same key, scope and epoch. An uncertain baseline, hover already in progress or a quick transition leaves timing unresolved. |
| `tip`, `target`, `glyph`, `shown`, `ui` | Compare the link and visible command category with **all** inspected clues. `hidden.` identifies panel or ancestor visibility flags. CSS opacity, clipping and what the player saw still require visual confirmation. A caption plus `.NoBinds` and no command rows can describe an empty **display** only. |
| `keyFields`, `tipFields` | Counts of visited nodes, panels with the attribute method, present data properties from the command list, panels with a dialog reader and eligible lookup methods. `blocked` counts skipped accessors, `bad` invalid results or failed sentinels, `errors` exceptions and `cut` truncation. `unsupported` lacks these interfaces, `no-reader` yielded no recognized value or lookup, `unanswered` differs from an explicit `blank`, and `unsampled` has no evidence. |
| `controls` | Current Jump primary, secondary, then Move right primary, read from the same Settings context. `located` only identifies the corresponding unique keys. Each `ok` requires a linked, bound control with matching visible command text. `fail`, `failed` or `pending` prevents a calibrated negative. A different action is the negative Jump control. No independently empty key is assumed. |
| `entry`, `hiddenCaption`, `link` | Quiet entry, brief crossing or unverified timing. Release waits through brief crossings for two consecutive quiet ticks. On a repeat, only a hidden localized empty caption is ignored in the tooltip content comparison. A changed link and a changed caption are reported separately. |
| `attrsJump/Right/Back`, `idsPre/Key/Tip`, `ids` | Static field checks, then numeric action clues before hover, on the hovered key and in the tooltip. The release line reports the key again. `no-sites` means no eligible nodes. `unsupported` means no usable integer method. `none` means no accepted nonzero value. `limited` flags an incomplete check. |
| `hosts`, `hostDwell`, `hostRepeat` | Receiver and method, then arrow checks, key spelling and result category. `no-reader` means neither data method appeared on any host. `unsampled` means the gate prevented a check. `hostDwell` compares with the prior visit. `hostRepeat` compares the single hover lookup with one lookup after release. `stable=2` applies only to the key and tooltip. A direct lookup with `hostTiming=unverified` cannot validate tooltip rows. `same` may simply mean the reader stayed absent. |
| `owner`, `stable=2`, `repeat` | Two matching observations during this dwell. Repeat compares to a prior dwell of that key. This field covers key and tooltip evidence only. Candidates classify exact strings or a different command-shaped value. Treat contradictions, inaccessible data, stale rows, modifier or hero hints and failed controls as inconclusive. `occupied-unknown` has occupancy evidence alone. **No engine assignment or empty slot is certified by J50.** |
| `end` | No further tick is scheduled. Native destruction may cancel the callback before this line. Missing completion leaves cleanup unobserved. |

The field list covers `command`, `bind_key_command`, `bind_name`, `bind`, `action`, `setting` and `command_name` through fixed string attributes, ordinary data descriptors and optional dialog variables. Compare the localized command subtitle to the popup baseline. Check button, key name and scancode fields separately. Only two speculative command methods are tried on generated nodes, `GetBindingForKey` and `GetCommandForKey`, after a missing-name control. This control rejects constant responders. It cannot validate a reader that answers only plausible names. Command arguments, raw text, account data and a list of all bindings stay out of F7. A Jump action name, token, exact standalone command and compound command have different meanings.

The budget is one scheduled callback every 200 ms, up to 450 ticks. Initial unready states get 50 ticks and interrupted sessions get 15. A changing board can exhaust the epoch or line budget earlier. The two baseline passes inspect up to 32 keys per tick. Limits include 160 keys, 24 nodes per key, 32 tooltip wrappers, 96 tooltip tree nodes, 10 descendant levels and six optional reader methods per key or tooltip sample. Host checks are separate and bounded as above. A dwell needs at least five ticks, or eight for a missing tooltip. The observer emits up to 36 detail lines plus completion. Before the first dwell, up to two quiet retries can recover late labels or Settings controls on an already mounted keyboard. A calibrated board gets no further full pass.

### Decisions after the session

| Observation with the intended controls established | What to do |
| --- | --- |
| Both console-only keys show the exact command before hover, while the other action differs | Check the same field against independent changed and empty profiles and the [swap control](#same-keys-different-commands). Trace a supported read-only initializer or underlying producer on an ordinary Settings visit before any preview. |
| Exact evidence appears only during or after hover, including in collapsed rows | Test whether it follows the new key and clears correctly. Trace the producer. Avoid synthesized hover and automatic popup opening. |
| A host returns exact commands with valid arrows and sentinel, stable across visits and release | Check a different assignment and a cleared profile before considering automatic access. A position-only match needs an independent physical key check. |
| Numeric IDs track both Jump controls and distinguish Move right | Compare the identical field and role on console-only keys. Investigate the producer separately from any engine assignment. |
| Both host methods are absent on a specific live panel | Retire these two method names on that receiver for this setup. |
| Numeric IDs cannot be calibrated | Leave that channel inconclusive and evaluate the direct lookups separately. |
| Occupancy follows the console keys without command evidence | Record that distinction. Retire occupancy as an import mechanism. |
| Native controls pass and only native keys identify Jump, or console keys match the empty display | Retire the tested label, attribute or row path for this build and setup. The engine table may still contain the assignments. |
| A relevant native value appears inaccessible from JS | Document the specific access boundary. Seek a supported producer before another test. |
| Missing, partial, stale, ambiguous, conflicting or uncalibrated evidence | Record the failing stage, including possible competing overrides. Resolve that specific gap before inferring a negative. |

An unavailable independent empty control leaves false positives on free keys untested. Even an independently confirmed assignment may lose to a native override. The map cannot supply an original slot order from a table that lacks one. The experiment never treats an observation as permission to edit.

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

- A local copy of [Deadlock Ranks](https://gamebanana.com/mods/728984) (SHA-256 prefix `f5aab5cc47d6`) shared no resource paths with J50. Its 14 scripts included an integer attribute fallback for a hero ID in `dlr_common`. Its settings code uses an external HTML bridge and its own preferences. Neither mechanism demonstrated a reader for existing bindings. No bridge request, third-party code or external dependency is part of J50.
- The [Enhanced Settings package][enhanced] reads native controls and the Settings Share export. Inspection of `panorama/scripts/settings_config/native.vjs_c` (DATA lines 130–146 and 340–412) shows calls to open Share, read `ExportCode` and use the clipboard. Its [decoder][decoder] treats four ordinary key fields as two key/modifier pairs. The [community ID table][ids] labels `0x7d225076` as Jump. Locally, applying its documented MurmurHash2 seed `0x44534554` to the 99 ordinary binder names matched 98 table IDs, including `Mantle`. Only `ShopBrowseBuilds` was absent. Identifying an action does not add keys to the [player's Base export](binding-research.md#where-the-assignments-are-stored).
- [Chat wheel][wheel] reads populated phrase labels. [QOLLOCK][qol] uses the native action renderer already tested for Jump. [Key Display][display] stores settings supplied by the mod itself. None demonstrates a first-install read of existing console assignments.
- [Dota's tutorial][dota] passes a numeric action to `Game.GetKeybindForCommand`. Its alternate helpers return fixed mouse buttons or repeat the query. [CS2's scoreboard][cs] looks up a setting and localizes a `bind_*` field on a particular label. Its [instructor][instructor] uses an indexed lookup with a native prompt handle. No equivalent Deadlock producer was identified. J48 inventories some method names without invoking them. The [J42 formatter check](history.md#windows-test-after-pr-42) did not receive keys for the control commands.
- The [account sync file][account] declares a version and integer ID/value lists. The [update protocol][protocol] contains no named binding fields. No correspondence to the engine key table or Panorama reader was found. Changing the [input mode][mode] would affect player controls and supplies no read-only access.

## Original offline recommendation

The original offline recommendation was to wait until a Deadlock implementation, captured control or supported interface shows a **command and physical key together** for a console-only assignment. A field populated only after manual hover also needs a safe automatic initialization path. A native Jump label alone establishes only that the native display works.

First run the swap control above. Check a known native action, a different occupied command and an invented input. Reject stale scope, a changed panel, a partial list, a compound command or disagreement between reads. A future diagnostic must distinguish missing host, uninitialized children, inaccessible field, failed calibration, a late or stale result and an explicit complete negative. Only a stable owner match would justify a read-only preview trial. Native-only results with passing controls would retire that specific source. Unavailable or incomplete data would leave ownership unknown. Discovery must never authorize a write.

### Reproduce locally

Use an unpacked [pinned snapshot][pin] and the [build prerequisites](build.md). The map audit verifies a digest across 475 layouts, six scripts, 482 stylesheets, client strings, English Citadel labels and convars. It reads no player files.

```sh
python3 -B tools/audit_binding_sources.py --map /path/to/GameTracking-Deadlock
node --test tests/native_editor.test.js
python3 -B tests/test_build.py
```

The Python package test compares the assembled scripts with the compiled VPK. The offline work did not test a live instance. The [new check](binding-research.md#one-windows-check) addresses that gap.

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
[ids]: https://github.com/ItzMeFluffyBT/shareable-settings-configs/blob/3192dd5993784ca7cd6cb3ba1f5143494c656d14/settings-reader.js#L676-L751
[wheel]: https://github.com/GPSolo/qollock-chatwheel/blob/b086c61a1732e5923fabbc427151b790391bfe1f/src/panorama/scripts/cw_chatwheel.js#L91-L116
[qol]: https://github.com/civo7/QOLLOCK/blob/6f986ab97f7b06da59655a58c9893a9f9d96193e/panorama/scripts/manifests/ql_keyboard/manifest.js#L30-L55
[display]: https://github.com/alexandrehrl/deadlock-key-display/blob/8c9b8f2ea6dd4d8a7b9fccc07f851e837601318a/index.html#L4-L16
[dota]: https://github.com/SteamTracking/GameTracking-Dota2/blob/a8e2e7c15dde7469cdb35a8440b36f402cc32590/content/dota_addons/npx_2019/panorama/scripts/custom_game/npx_hud_main.js#L235-L283
[cs]: https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/panorama/scripts/scoreboard.js#L1185-L1191
[instructor]: https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/panorama/scripts/hud/hudinstructor.js#L5-L13

[hidden]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/popups_shared.css#L23-L30
[base]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/tooltips/tooltip_base.xml#L7-L15
[opacity]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/tooltips/tooltip_base.css#L126-L139
[container]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/tooltips/tooltip_base.css#L225-L290
[hover]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L18092
[target]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L25815
[binders]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L401-L404
[numeric]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L25734-L25736
[arrows]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/cfg/user_keys_default.vcfg#L15-L16
