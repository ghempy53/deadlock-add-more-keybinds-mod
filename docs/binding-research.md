# Can one VPK find existing console bindings?

**No tested source recovered the existing console keys on first open.** In the [J48 Windows test](history.md#windows-test-after-pr-48), Settings received the Hideout and live Bind Hotkey results. No tested control exposed a reader. Earlier tests confirmed that I and L triggered Jump despite Settings showing only Space and J.

The goal remains one VPK with no setup, console input or external tools. Reconfirming keys or caching a previous session misses the first-install case. Before another detection experiment, check the [prior evidence](diagnostic-audit.md) and require a [new source of assignment data](#what-would-justify-automatic-import).

## Where the assignments are stored

| Source | Evidence from this player |
| --- | --- |
| [Saved engine table](history.md#windows-test-after-pr-13) | The supplied `user_keys.vcfg` recorded I and L under `config.bindings`, both with the exact command `+in_mantle`. Neither Space nor J appeared there. |
| [Personal key list][personal] | The only Mantle record in `citadelkeys_personal.lst` held SPACE and J. None of 148 base records or six hero overrides contained I, L or the corresponding scancode names. |
| Hero settings | The supplied `citadel_hero_settings.lst` contained crosshair, sensitivity and ability options. It had no assigned keys. |
| Base keybind export | The checksum passed. The 141 records contained a single SPACE/J pair and no I, L or corresponding scancode strings. Each record's key fields matched a combination in the personal list. This comparison does not identify every numeric action ID. |

These observations cover one profile. The earlier VCFG finding and later list files came from different tests. No personal files or share codes are distributed with the mod. The [Toggle Crouch observation](history.md#eight-observations) shows why even an exact saved assignment needs a check against the game's current action context.

The [player's save log](history.md#windows-test-after-pr-29) distinguishes Steam Remote Storage's `user_keys.vcfg` from the local `cfg/user_keys_0_slot0.vcfg`. A [public log][save] also lists `cfg/user_keys_0_slot0.vcfg_lastclouded`. Players have reported [Steam userdata under remote][remote] and [the local game cfg directory][local]. The [game configuration][paths] names `USRLOCAL` for user settings and `MOD` for legacy settings. The [engine][steam-path] can choose a profile-specific root. A plain relative filename in Panorama does not establish which location it resolves to. A [native Steam file reader][steam-read] also needs a callable interface in the running layout.

The [startup audit](../tools/audit_binding_sources.py) covered 63 files in the pinned snapshot. It found no matching profile reader or command binding lookup in those configuration files, scripts and Pulse resources. A [core default file][lighting] even assigns I and L to lighting commands. The [Citadel default file][key-default] repeats K and uses `+jump` for a controller button. Neither file can supply a player's extra keys.

## One Windows check

**Preserve the current evidence first.** If the game is still open after losing keys, follow the [read-only comparison](persistence-files.md) before another exit. Do not reassign those keys.

1. Once that evidence is safe, [install J51](download.md) from main after merge. Enter the Hideout and wait five seconds without opening Settings.
2. Check F7 for `AMK51_HIDEOUT_BEGIN` through `AMK51_HIDEOUT_END`. Note only the player number and keys assigned to exactly `+in_mantle`. Omit unrelated commands. Close F7 and check Jump on the original key and each reported missing key.
3. **Stop here.** Report the keys that jumped and the keys the engine listed. If the markers or a known positive control are missing, report that gap. Do not infer that any key is free.

### Interpreting later saves

Only after the first check, if another fresh save is needed, use two independently confirmed unused keys. Leave existing assignments intact. Within five minutes of entering the Hideout, confirm the two extras together, wait one second in Settings and then exit Settings. Test both keys individually. Compare the [saved files](persistence-files.md) before quitting, after exit and after a full relaunch. Stop on a conflict or unexpected change.

| F7 marker pair | What it samples |
| --- | --- |
| `AMK51_SAVE` | The editor has dispatched at least one extra command. A partial batch can also produce this block. Check for `save=interrupted`. |
| `AMK51_CLOSED` | The Hideout observed the same Settings panel become inactive or disappear. Multiple saves in one visit share one exit. Closing just Bind Hotkey does not qualify. |
| `AMK51_HIDEOUT` | The HUD became active in the Hideout. A return from a match can trigger this too. Only a full relaunch tests persistence. |

Each pair ends in `_BEGIN` and `_END`. The [query](../src/persistence.js) uses [the engine command][find-command] between two fixed markers. [J29](history.md#windows-test-after-pr-29) showed that a person can read the response in F7 even when Panorama receives no text. J51 never captures, interprets or imports a reply. An empty block, `incomplete` marker, expired watcher or missing block is inconclusive. Confirm a suspected omission with a direct read-only per-key lookup before attributing it to a failed load. The UI can remember a key in the current session even if the engine rejected it.

## Completed J50 check

**[J50 was completed on Windows](history.md#windows-test-after-pr-53).** Keep this protocol for reference. No repeat is needed.

[J49 on Windows](history.md#windows-test-after-pr-52) left calibration unresolved. [J50](keybind-map.md#live-experiment) tests the open map, including numeric attributes and possible readers on the popup, view and keyboard. Stop if the game, Settings or the map behaves unexpectedly.

1. After merging, [install one copy](download.md) of `add-more-keybinds-jump-map-controls.vpk` from main in the existing Jump slot with Deadlock closed. Keep the previous copy outside the game folders.
2. In **Base Settings → Keybinds → Movement**, confirm Jump still lists Space and J, and Move right lists D. If they differ, stop. Open **View Keybind Map** and rest on the title for four seconds.
3. Hover **Space → I → D → L → J → D** for three seconds each. Move directly back to the title for two seconds between keys and after the last D. Keep Shift and all other modifiers released. Never click a key.
4. Close the map, wait four seconds, then capture the `[Jump] J50` lines and relevant Panorama errors in F7. Stop without edits or saves. No console commands or gameplay test are needed.

The order alternates expected command rows with the two previously empty displays and repeats D to check reuse. A second visit to the same key cannot stand in for a missing control. No independently empty key is assumed.

## Completed J48 check

**Completed in [J48](history.md#windows-test-after-pr-48).** The protocol allowed ten seconds in the Hideout and four seconds in **Settings → Keybinds → Movement** before reading Jump. It checked slots 3 and 4 two seconds after opening each original key, then the row one second after **Cancel**. The **+** editor and **Confirm** were outside this test.

The Hideout watcher lasts about five minutes once active. A popup-only result could first appear on the row **after Cancel**. That path has been simulated. Neither native entry returned keys in this run.

## What changed in J48

The J46 measurements below carry forward with the `[Jump] J48` prefix. A `saved-none` result means that the reader reported no matching extra Jump keys. [Even unanswered per-key queries can produce this result](keybind-map.md#reading-j48-correctly). Other commands can still occupy those keys. The [reader](../src/binding_owners.js) classifies assignments separately from the preview. Only occupied key names pass between layouts for conflict checks. The [editor](../src/owner_guard.js) keeps vetoes for this visit, checks again on Confirm and never infers that a missing result means a key is free.

When both kinds of binding change, the [save path](../src/guarded_save.js) asks Deadlock to update its pair first. It waits up to one second for the row to show that pair. It then requests replacements before removals. A failed check can stop the batch. If no live reader is available before or after a command, the mod may proceed on dispatch alone. `save=native-unverified` means the new pair could not be confirmed. `save=interrupted` means a request or its verification failed. Neither message includes raw exception text.

These checks cannot provide a transaction across the engine and the mod. A closed popup may interrupt a pending save. The session shows at most two extras, even if a partial change leaves more console assignments active. Without a working reader a free-key edit still relies on a player choosing an unused key. Neither absence of a warning nor a successful dispatch proves a command was saved.

## What J46 measures

The [live popup](../src/native_editor.js) is a different object from the extra editor opened with **+**. Inside [Valve's layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml) the two native fields have separate containers, glyphs and duplicate indicators. We inspect both instances and the dialog itself after the native glyphs load. No hidden editor is created. No control is clicked by the diagnostic.

The [Hideout](../src/native_hud.js) and [Settings](../src/native_editor.js) take independent samples. The [context checks](../src/binding_context.js) compare the window hierarchy, shared MenuBack prompts, the Hideout camera prompt and the keybind map if already loaded. These controls can reveal input services. A glyph or a matching action attribute alone cannot establish a binding.

The [inventory](../src/native_surfaces.js) checks fixed public property names, then looks for related method names on selected panels. It skips getters and limits the panel list to 16, nested expansion to 16 objects and emitted hints to 24 per pass. The [reader](../src/native_reader.js) runs at most eight lookup jobs per pass. It repeats after half a second. The key-name check rejects an invented input and requires two known arrow assignments. It tries both cases and [SDL scancodes](https://github.com/libsdl-org/SDL/blob/SDL2/include/SDL_scancode.h) as well as key names. Remapped arrows can make validation inconclusive. Indexed lookups must terminate. Button codes must convert back to their key names.

The live reader removes the two known native keys only after checking the full result. File reads retain the stricter overlap check. The editor accepts at most two additional known inputs with an exact `+in_mantle` assignment. Disagreement, stale replies, native conflicts or a change of profile view block the preview. The read-only check never writes player bindings or sends console commands. Logs contain structural information, method names, validation results and candidate Jump keys. They omit raw command strings and profile contents.

| Signal | How to interpret it |
| --- | --- |
| `self`, `reflected`, `errors`, `cutoff`, `blocked` | Check the synthetic controls and the expected native functions first. Reflection failures or incomplete coverage limit what a negative scan can establish. |
| `context`, `prompt`, `missing`, `targets` | Locate actual controls in each window. An unopened map may be missing. A prompt can show a label without exposing a reader. |
| `signatures`, `indexed`, `code`, `converters`, `byKey`, `jobs` | Distinguish hints from callable lookups. A trailing question mark indicates an unread getter. A code reader needs a matching converter. |
| `files`, `arrows`, `calls`, `scanOnly`, `overlap` | Check file and cache coverage, calibration, scancode-only mappings and overlap with the native pair. |
| `no-reader`, `no-table`, `saved-none` | No result-producing reader found, no usable table returned, or no matching extras in the tested data. None establishes that a physical key is unbound. |
| `hudLive`, `ack`, `stored`, `hud` | Distinguish presence, receipt, local storage and actual delivery. A local write can succeed on an isolated panel tree. A missing acknowledgement can also mean a paused or expired HUD. |
| `popup open`, `cursor`, `glyphsMatch`, `queued`, `popup=received` | Check recognition, active native field, consistency with the original glyphs, storage and receipt after dismissal. |
| `saved-keys-…`, `result=preview`, `shown` | Compare the reader, the accepted preview and the child keycaps. Confirm the final appearance visually. |

The [simulations](../tests/native_editor.test.js) supply artificial readers and test how a valid or rejected result travels between panels. The [Windows result](history.md#windows-test-after-pr-48) met the stopping condition for this scan. The self-tests passed and all three contexts returned zero readers.

### Keybind Map coverage

The [context check](../src/binding_context.js) only inspects an existing [KeybindMapView](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_keybind_map.xml#L29) and its [keyboard panel](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_keybind_map_view.xml#L7-L12). Both were absent from the J48 samples. The [Share preview][preview] has its own ID and can represent a different profile. The [visible map in #12](history.md#windows-test-after-pr-12) missed I and L. [Client symbols][iterator] associate both popups with Settings binder enumeration. The [loaded map investigation](keybind-map.md) traces the separate tooltip manager and the generated key controls. J48 did not target either. No evidence yet shows that they expose engine command ownership.

## What J45 measures

The [Hideout scan](../src/discovery_scan.js) skips the three generic helpers that occupied every slot in [J44](history.md#windows-test-after-pr-44). It groups duplicate names and ranks binding and storage methods ahead of generic file helpers. It visits at most 8,192 panels and 16,384 links in batches of up to 128 work items or 16 fresh inspections. It excludes Settings, chat, console, popup and HTML subtrees. A reported method name cannot establish that a reader works.

The [reader](../src/discovery_reader.js) runs separately in each layout. It repeats the calibrated profile checks and looks for additional input services and wrappers. [Another Panorama implementation](https://github.com/StrataSource/pano-typed/blob/520350a69edcc79ea3e41977b002f127e311048e/shared/apis.d.ts#L249-L264) documents `LoadKeyValues3File`. Deadlock may lack this method or reject the quoted VCFG marker. A key-to-command method must recognize two default arrow commands and reject a made-up key before checking the 43 supported inputs in both directions of traversal. Both reads must agree.

The [Hideout script](../src/discovery_hud.js) watches for a fresh request on the top panel for up to five minutes. The [Settings script](../src/discovery_editor.js) requests a new read on each visible base-settings visit. This tests whether the two contexts share an ancestor. A [Deadlock mod using root attributes](https://github.com/Hantu-Raya/Deadlock-mods-collection/blob/main/hp_colors_rewrite/FEATURES.md) also reports that some contexts are isolated. Settings can use its own verified read independently. A reply for another request, a changed mapping, mismatched sources or a native conflict cannot populate the preview.

| Report | Interpretation |
| --- | --- |
| `hud scan`, `hints`, `methods` | Coverage, limits, skipped trees, errors, suppressed helpers and up to 32 names. A question mark marks an unread getter. |
| `hud result`, `hud reply` | First Hideout sample and the fresh response to Settings. A size, method name or missing reader supplies no keys. |
| `ui local`, `hud=replied`, `result=preview` | Settings' own read, whether it received the current reply, and whether a pair or single key passed validation. |
| `ui row`, `ui native`, `ui extra` | Key names read back from the row, a dialog opened through an original key, or the extra editor. These labels still need a visual check. |

The [simulated tests](../tests/discovery.test.js) include I/L, B/V, single keys, different and missing sources, active edits, hero-specific views and stale replies. The display uses the existing keyboard and mouse glyphs. It never inserts test key names into the player's profile. Previewing keys does not modify the session cache. Extra-slot changes to a detected set cannot be confirmed in this build. The existing manual workflow remains available when there is no detected set.

## What J44 measures

[The last run](history.md#windows-test-after-pr-43) showed two successful saves. Can a script see either file? [J35](history.md#windows-test-after-pr-35) and [J41](history.md#windows-test-after-pr-41) searched for named file methods using property descriptors. The [new script](../src/profile_check.js) also resolves script identifiers directly, checks nested services and looks for public methods that a native wrapper resolves only by name. Existing HUD panels supply method names only. The script never calls a method just because it appeared in that list.

- **Game files.** Try `LoadKeyValues`, `LoadKeyValuesFile` and `FileToString` if exposed. Each reader must return the private VPK marker with its nested test value and correctly miss an absent filename before seeing the slot, bare and legacy paths. These paths can resolve differently under different services.
- **Steam storage.** The [engine log format](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/engine2_strings.txt#L4529) names a size check and a read. On a named Steam storage service, verify [existence](https://partner.steamgames.com/doc/api/ISteamRemoteStorage#FileExists) and [size](https://partner.steamgames.com/doc/api/ISteamRemoteStorage#GetFileSize) for a missing file before checking `user_keys.vcfg`. The VPK marker lives outside Steam storage. Only try a separate text reader there if it correctly misses the absent file and the saved file has a positive size. Require matching ASCII byte length. The [native buffer API][steam-read] is never called.
- **Already loaded data.** Inspect fixed saved-key properties and selected services' own `config.bindings` data. Skip accessor properties. A cached copy may be stale.

The test repeats after one second and reverses the order of the file paths. It accepts quoted KeyValues text or a returned table. A key must have the standalone command `+in_mantle`. Duplicate physical names, unsupported matches, compound commands and more than two matches prevent a positive result. F7 displays fixed source names, status, method hints, sizes and supported matches. The script never prints file contents or unrelated commands.

| Final report | Interpretation |
| --- | --- |
| `saved-keys-i,l` | A stable candidate on the test profile. Check which source supplied it. [Different and cleared profiles](#what-would-justify-automatic-import) still need verification before using the result. |
| `saved-none` | A readable binding table returned no exact matches. Its identity and freshness still need verification. |
| `no-reader`, `no-table` | No usable reader surfaced, or none supplied a usable table. Even `bytes-95` alone tells us nothing about individual keys. |
| `changed`, `disagreement`, `inconclusive`, `limit` | A result changed, sources disagreed, validation failed or the diagnostic reached its bounds. Leave existing assignments alone. |

The [simulations](../tests/profile_check.test.js) use artificial services. This experiment never sends console commands, reads console output, captures input or imports a key. The editor will still look the same even on a successful read.

## What J43 measures

The [community SDK header](https://github.com/alliedmodders/hl2sdk/blob/0af9332394a4eb3fb904610543d266f54b7ad820/public/cdll_int.h#L602-L606) describes `Key_LookupBindingEx`. A [Source HUD example](https://github.com/alliedmodders/hl2sdk/blob/4e0975afe5b2994c76ec9b40951b6347b8788463/game/client/hud_locator_target.cpp#L510-L530) increments the index to retrieve successive keys for one command. [Deadlock lists native input and game UI services](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/interfaces.txt#L21-L55). Only the Windows test can tell us whether Panorama exposes compatible JavaScript methods in this context.

The [script](../src/lookup_check.js) checks named services, one level of nested services and existing HUD panel types. It checks script identifiers directly because a name can be in scope without appearing on the global object. It skips detected getters and never calls an unfamiliar method just because its name looks relevant. It reads twice, one second apart.

- **Command to keys.** Check the two default arrows and a made-up command before requesting `+in_mantle`. Require an end to the list. Reject repeated keys, a third key and overlap with a recognized `+jump` response.
- **Key to command.** If [button-code converters](https://github.com/alliedmodders/hl2sdk/blob/0af9332394a4eb3fb904610543d266f54b7ad820/public/inputsystem/iinputsystem.h#L127-L129) and a [button reader](https://github.com/alliedmodders/hl2sdk/blob/0af9332394a4eb3fb904610543d266f54b7ad820/public/IGameUIFuncs.h#L16-L28) exist, verify each name converts back to itself. Check the arrows and 43 supported keys. Reverse the key order on the second pass. Only standalone `+in_mantle` counts. An engine button number alone cannot identify an SDL scancode.

| Report | Interpretation |
| --- | --- |
| `controls`, `services`, `hudTypes` | Two known Panorama methods, available service names and sampled types. A trailing plus marks the 512-panel limit. `skippedTrees`, `blocked` and `skipped` describe incomplete inspection. |
| `methods`, `indexed`, `code`, `converters` | Relevant names are clues. A question mark identifies a getter. A code reader needs converters. `no-reader` means neither path was usable here. |
| `controls-failed`, `conversion-failed`, `no-evidence` | A remapped arrow, unsupported key or missing response can prevent a result. No conclusion about whether a key is free. |
| `changed`, `readers-changed`, `disagreement` | The two samples or independent answers did not agree. |
| `native-overlap`, `unverified` | The existing tutorial pair matched at least one reported key or could not be read. The tutorial can only disqualify results. |
| `one-way-keys-…`, `both-keys-…` | One direction returned a stable candidate or both directions agreed. Check [other profiles](#what-would-justify-automatic-import) before importing anything. |

The [tests](../tests/lookup_check.test.js) use simulated services. The diagnostic never writes bindings, captures input, reads console output or changes input mode. F7 only displays the report.

## What J42 measures

[Dota's Panorama notes](https://www.dota2.com/reborn/updates/) describe key hints that take a dialog variable. CS2 has both [variable key hints](https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/resource/csgo_english.txt#L37168-L37170) and [HUD strings supplied by the game](https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/resource/csgo_english.txt#L31645-L31653). In the [Source SDK hint display](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/client/hud_hintdisplay.cpp#L530-L560), the display itself looks up a command. Each game can implement that translation differently. Deadlock's [glyph formats][client-format] and [Panorama strings](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/panorama_strings.txt#L1676-L1677) give us names to test, with no guarantee that a VPK can call them or read the engine table.

The [script](../src/token_check.js) compares expressions sent directly to Panorama with [private entries](../src/token_check.txt) added to the [English keybindings resource][english]. That file contains translations. The question is whether expanding a translation looks up a saved key. The script passes values on an invisible temporary panel or through `$.ConstructString` if available. It also checks existing `bind_*` variables on the Hideout panel without writing to it. The second sample runs one second later on a fresh panel, reversing the command order. No input handlers, console queries or Settings controls are involved.

| Report | Interpretation |
| --- | --- |
| `file`, `core`, `vars` | Did the private marker load, did the stock string resolve, and which methods followed two successive variable values? A file miss still allows direct expressions. |
| `BV`, `native`, `reference` | Literal letters test glyph formatting. A Mantle action panel alone supplies no key names. The existing tutorial pair only helps reject repeats of the native slots. |
| `+`, `bare`, `fields` | Read each slash-separated group in order as turn up, turn left, mantle, jump and an invented command. A value like `keys-i,l` is different from an echoed command or a request to draw an action panel. |
| `result` | A candidate requires stable readings, both [default arrow keys](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/cfg/user_keys_default.vcfg#L15-L27), a negative control and one or two distinct Mantle keys outside the native pair and other controls. A missing native pair yields `unverified` for a possible match. Changed or disagreeing readings cannot qualify. |

Remapped arrows, incomplete data or unsupported formats can all yield `no-evidence`. No result changes the menu or any assignment. Even a match needs [independent profiles](#what-would-justify-automatic-import) before automatic import.

## What J41 measures

The [script](../src/hud_check.js) runs in the [Hideout HUD][hideout-host]. Earlier tests reached HUD panels from Settings. This time the script checks the gameplay context itself. F7 is only the place to read the report.

**Before pressing keys.** The script checks for direct binding tables and two named key readers across HUD objects. If a KeyValues loader exists, it must recognize two [Citadel defaults][key-default] and reject a missing file before reading either user path. The script compares two readings per source and reports only standalone `+in_mantle` matches on supported keys. Name and scancode aliases must agree. No result can edit a key.

**During jumps.** The [tutorial][tutorial-keys] asks for the first Mantle binding. A temporary, transparent, noninteractive prompt asks for the full pair, following the [QOLLOCK HUD example][qol]. The game styles [action activation][activation] on the prompt. [QOLLOCK also checks this state][qol-pressed]. J41 compares changes on the prompt with its individual keycaps and four separate literal glyphs. It registers no input handlers. The script never assigns a key based on press order.

| Report | Interpretation |
| --- | --- |
| `cold` | `readers=0` means none of the tested interfaces were available. Method names alone are clues. `exact-i,l` means the same source returned those matches twice. File results list the user path first and local slot second. Test [other profiles](#what-would-justify-automatic-import) before trusting any result. |
| `ready` | Check `full=space/j` against `first`. The two `actions` groups indicate down, hold and up capabilities. `literals=4/4` confirms only that the four requested letters rendered. |
| `live` | Cumulative changes. `action` and `first` count activations on each prompt. `releases` tracks release separately. `caps` counts primary, secondary and both. `promptChanges` lists observed pairs as full prompt followed by tutorial. An action pulse without a key identity cannot distinguish I from L. |
| `literalEdges`, `overlap`, `multiple` | These count activations on the literal group, list lone glyphs that activated in the same sample as a prompt, and count ambiguous overlaps. Timing can miss or falsely correlate events. Even a perfect correlation would miss unused bindings. |
| `sampling=250`, `stop` | The sampling line confirms the loop ran even when all counts stayed zero. The script stops on leaving the Hideout, an error, ten reports or six minutes of sampling, whichever comes first. |

The [simulations](../tests/hud_check.test.js) supply artificial readers, tables and prompt changes. Four jumps with static labels never produce a mapping. A B/V profile and mixed name/scancode entries test the lookup independently of the four literal controls. The [Windows run](history.md#windows-test-after-pr-41) gave no individual key identity.

## What J40 measures

The [#29 test](history.md#windows-test-after-pr-29) got notifications without the text the player could see in F7. The [console layout][output-layout] uses separate display and input controls. The [J40 script](../src/engine_check.js) creates a temporary, transparent `ConsoleText` display with input disabled. It never opens or inspects the [engine window][engine-layout]. Whether the display receives anything outside that window is unknown.

A separate label checks ordinary text access. The test stops if it sees existing content. It then sends a unique `echo` and looks for that complete line in the new display's own text, its child labels and [`PostConsoleText`][post] events addressed to it. The listener is local to that temporary display and removed before logging. Only a source that received the marker can qualify. The script then surrounds a read-only [`key_findbinding +in_mantle` query][find-command] with fresh markers. A second query must independently return the same set of exact [player 0 assignments][assignment-lines]. No output becomes a command or changes a key.

| J40 result | Interpretation |
| --- | --- |
| `repeat-keys=i,l` | Both replies identified I and L. Verify changed and cleared profiles before using this in the editor. |
| `no-marker` | The temporary display did not expose the marker. No binding query ran. Compare `self`, `labels` and `posts`. A height change, callback count or dispatch return value alone cannot establish which keys are bound. |
| `prefilled`, `label-failed`, `wrong-type`, `setup-error` | Calibration stopped before the marker. These cannot tell us whether the keys exist. |
| `no-rows`, `incomplete`, `invalid-order`, `ambiguous`, `changed`, `disagreement` | The two replies could not establish the same supported keys. A key may still be bound. |
| `limit`, `read-error`, `interrupted` | Content exceeded the inspection bounds, the read failed, or the test lost the original Settings context. |

The independent `bare` comparison asks the localizer about `${in_mantle}`, `${jump}`, `${use}` and an invented name, in that order. [A CS2 resource][bare-example] uses the shorter spelling. Deadlock support is unverified. A literal, an empty value or the same response for the invented name cannot identify a key. This comparison never starts a binding query.

## What J39 measures

Start with the `reference`, `in_mantle` and `jump` lines. These describe the same three [native binders][field-layout] as #38. The original `binder` line still shows what the visibility check returned. The new lines inspect the [main key][glyph-layout] directly, leaving modifier keys separate. The [row flags][field-flags] and the `buttoncode` attribute are independent clues.

| Reading | Interpretation |
| --- | --- |
| `key-i@hidden-field`, `key-l@hidden-leaf` | I or L is present in a label. The suffix locates the first hidden panel on the path from the letter to the binder. The intentionally transparent host is outside this check. |
| `@active` | No local visibility flag hid that path. CSS, the host and the binder's assignment flags can still affect what a player sees. |
| `empty-main`, `blank-label`, `unbound-icon` | Respectively, a key container has no children, a text label has no text, or the control carries the [unbound icon][unbound-icon]. These describe the UI only. |
| `missing-field`, `missing-main`, `unknown-children`, `read-error` | The control or its contents could not be verified. Treat the result as inconclusive. |
| `lookup-`, `mixed-`, `unverified`, `+modifier` | Enumeration was incomplete, multiple values coexisted, the parent chain was wrong, or a modifier was present. Do not infer a plain binding from these cases. |
| `collapsed`, `unused`, `literal-codes` | Compare the collapsed Mantle prompt with an unassigned Move right secondary when available. Its key name is withheld. The I and L attribute controls are literal inputs, independent of the player's bindings. |
| `scoped-command`, `scoped-bare`, `scoped-invalid` | Check the same two fields inside Default action prompts for the command, its bare name and an invented command. |

A hidden label may be stale. A change between the two samples, a disagreement with the field flags or a key code under a blank label deserves investigation before trusting that source. No reading is used to assign, remove or display a key.

### Other comparisons

The [stock action prompt][action-format] names an action set, while the [physical key formatter][physical-format] takes a button name. The [client's two panel formats][client-format] suggest different directions of lookup. A glyph displaying its own input letter proves only that rendering works.

[CS2's binder][cs2-binder] takes a command directly. [Deadlock's Hero Testing layout][standalone] uses standalone binders, but none of the 116 distinct explicit binder names in the 475 audited Deadlock layouts used a plus-prefixed command. Whether Deadlock accepts that syntax is an open question. The game [walks Settings binders][binder-walk] for the key map and critical bindings. To avoid adding rows to those collections, the diagnostic creates disabled binders only in a separate invisible container under a verified window root. It skips that test if isolation fails.

The [HUD][hud-root] has its own [popup manager][hud-popup]. Its [outer window][hud-base] can enclose another window root. The [dashboard][dashboard] has a [separate popup manager][dashboard-popup]. J38 follows the Settings ancestry, keeping the temporary binder outside the popup stack. It verifies that the host still belongs to the same window before testing the two commands as binding names. It never executes them.

The [script](../src/control_check.js) waits for visible Settings, samples twice half a second apart and removes the temporary controls. Each control has a unique ID in Settings. A missing panel no longer prevents other results from being reported. `stable` means both samples matched. Changed lines are marked `early` and `late`. An interrupted comparison can report `early` alone. For `scoped`, `inline` and `key`, slash-separated results follow the same order — `Mantle`, `+in_mantle`, `in_mantle`, an invented command and an invented action. The last two check for fallback behavior.

| Reading | What to compare |
| --- | --- |
| `layout`, `stock` | Check whether the test panel was found and what the existing multi-key prompt returned. The prompt remains available independently. |
| `row`, `scoped`, `inline` | Compare the existing pair against a Default action prompt and the corresponding inline prompt. A new result also seen for an invented name is ambiguous. |
| `window`, `roots` | The host can be the outer HUD window (`hud-base`), the inner HUD (`hud` or `hud-markers`) or the dashboard. The count covers window roots on the Settings path. |
| `slots` | Count the primary and secondary glyph panels found in each binder. A dash means no binder was created. Zero means it had no recognizable fields. Two fields can still be empty. |
| `binder` | After a disabled Mantle binder reproduces both distinct native keys, compare the [two command names][command-names]. The order is stage, reference, `+in_mantle`, `+jump`. Only `checked` means both command binders were created. `partial` means one failed. `no-owner`, `moved`, `reference-error` and `uncalibrated` identify a skipped or inconclusive comparison. |
| `letters`, `key`, `raw` | B and V check literal rendering. The raw formatter also starts with those controls. `echo` and `action` indicate a supplied name or a further action panel. Neither proves a command lookup. |
| `found`, `checked-i,l` | The first count covers physical controls found by ID. The two flags say whether the I and L glyphs matched their requested letters. Both can be 1 even when neither key is assigned to Jump. |
| `physical`, `vars`, `fields`, `errors` | Count recognizable glyphs out of 43 supported inputs, access to dialog variables, nonempty field values and read errors. Only visible, unmodified key labels matching the requested button qualify. |
| `exact`, `action` | For each field, separate exact `+in_mantle` values from the action name `Mantle`. Compare I and L against the native pair and the other keys. No arbitrary commands or label text are printed. |
| `guide`, `tutorial`, `hints`, `methods` | Check the [historical Jump variable][historic-jump] on the original owner and its label only when loaded. The guide and tutorial also report rendered keys. Generic hint text can contain an [unrelated letter I][hint-icon]. Method names are inspected without invoking undocumented functions. |

A missing panel, unsupported key, error or empty reading gives no evidence that a key is free. A repeatable I/L result distinct from controls would justify checking that the same source follows a changed assignment before importing anything. The experiment leaves the input mode, live rows and editor alone.

## Earlier file check

The [J35 Windows test](history.md#windows-test-after-pr-35) used a [dashboard layout][dashboard] script include and a packaged marker to compare dashboard and Settings access.

| Result | Interpretation |
| --- | --- |
| `dashboard`, `dashboard-late`, `settings` | The script checks the dashboard twice, six seconds apart. A preloaded `settings-hidden` layout gets a second sample on first visible open within five minutes. A missing scope or `unknown` leaves that context unverified. |
| `exists` | [Panorama's existence check][exists] receives fixed, relative paths and stock resource references. Compare the packaged `marker` with the unshipped `missing` control. If the pair differs from 1 and 0, raw path checks are inconclusive. Even a positive result supplies no contents or proof of ownership. |
| `readers=0` or `hints` | No matching callable reader was tested, or another method name was visible. Names alone establish no return type. Unknown signatures are never invoked. |
| `calibrated` | A KeyValues method returned the exact test value and distinguished the missing file. Only then does the diagnostic inspect `slot` (local filename), `user` (cfg filename) and `bare` (plain filename) separately. Defaults, the cloud history copy and both LST files are existence checks only. |
| `entries-N/mantle-M` | A bindings object contained N string entries, M matching the entire command after trimming and case folding. A count cannot identify a particular key or the current account. `missing`, `error`, `shape` and `oversize` remain unknown. |
| `nonempty-N/mantle-M` | A separate key-to-command method returned N nonempty strings among 43 supported names. Errors and invalid return types are counted separately. Partial results cannot prove that a key is free. |

The [diagnostic](../src/file_check.js) makes no UI edits, registers no input hooks, reads no console output and sends no commands. It logs fixed labels and counts only. If a reader yields matching entries, the next check is whether it tracks controlled assignment changes without mixing accounts or mistaking a fallback file for the active profile.

## Can the game tell Settings when the profile is ready?

This investigation started at the point where the engine makes a player's profile available. Both the [input service][engine-event] and [Citadel client UI][ui-event] name a handler for it. If the notification included the assignment table, Settings could use it even when the regular keybind map omitted those keys.

| Candidate | What the pinned files show | What that gives the mod |
| --- | --- | --- |
| [Profile storage event][profile] | The only declared member is the split-screen slot. | A possible time to read. The slot cannot distinguish different bindings for the same player. |
| [Binding change event][change] | The event has an empty declaration. | A possible reason to refresh. It supplies neither the changed key nor its assignment. |
| [Input processing][process] and [user commands][buttons] | The client event has timing and loop state. User commands carry button states. [Jump and Mantle][masks] have separate action bits. | The action alone cannot tell I from L. Watching for gameplay input would also miss unused keys. |
| [Instructor hints][instructor] | The server or map supplies a binding name to the hint system. | The declaration has no field returning the resolved keys to Settings. |

Whether Panorama can subscribe to those native events or access a lookup inside the handlers remains unknown. A notification would help only in combination with a reader. [Reopening Settings already triggered a new lookup in #29](history.md#windows-test-after-pr-29).

## Can a VPK load the table indirectly?

- **Configuration inheritance.** [User settings][paths] use `USRLOCAL`, which the [engine associates with the Steam profile][steam-path]. The [Panorama config alias][named] points to `panorama/config`. The nine tracked default VCFG files and [moddefaults.txt][defaults] contain no `#base`, `#include`, `USRLOCAL`, `user_keys` or `+in_mantle` reference. Valve's [older KeyValues code][kv] illustrates relative includes and merging. It cannot establish how Deadlock resolves this profile. Even a successful include would need a consumer that exposes the resulting key/value pairs to Panorama. Replacing [defaults][key-default] could change the player's configuration and was excluded.
- **Key name resources.** The [engine's English keybindings resource][english] contains a description of moving forward. [Panorama][panorama-cfg] and [Citadel][citadel-cfg] reference four keybind CFG resources under `{resources}`. Their contents are absent from this tracked snapshot. [Another Panorama project][ui-keys] uses similar files for UI shortcuts. A matching filename gives no evidence of access to a particular player's assignments.
- **Steam Input.** Valve's [digital action origins][steam-input] can supply multiple origins for a controller and a manifest action. Deadlock has [separate keyboard and gamepad components][components]. No example here maps an arbitrary keyboard console command to Steam Input origins.
- **Settings Share.** The [Share code label][share] exists. [Client symbols][iterator] refer to the keybind map iterator and [the preview][preview] uses the map. The [player's map omitted I and L](history.md#windows-test-after-pr-12). The public [reticle decoder][reticle] helped verify the export envelope. The keybind-only sample above also omitted both keys.

## What previous experiments ruled out

| Route | Evidence and limit |
| --- | --- |
| Native controls and conflict checks | The [stock keyboard component][keyboard] declares two glyphs. Windows showed Space/J in the row and prompts. [J produced a Jump conflict in Move right, while I and L did not](history.md#windows-test-after-pr-33). [Toggle Crouch could take precedence over L](history.md#eight-observations). A missing warning cannot establish that a key is free. |
| Text and action formatting | [Indexed labels](history.md#windows-test-after-pr-31), [panel variables](history.md#windows-test-after-pr-32) and legacy hints yielded no reliable additional keys. Across the audited layouts and English resources, none of 195 `citadel_binding` references used a plus-prefixed command. The eight `citadel_key` references supplied literal keys. Other arguments may work at runtime. |
| Direct readers | The [supplied VCFG structure](history.md#windows-test-after-pr-13) puts commands in `config.bindings`. The [file and reverse lookup tests](history.md#windows-test-after-pr-32) found no usable reader in Settings. A table translating Mantle to `+in_mantle` identifies the command but carries no player-specific keys. |
| Console and client Lua | [Queue callbacks lacked text](history.md#windows-test-after-pr-15), and [dispatch returned a boolean](history.md#windows-test-after-pr-17). The [#8 build with a console layout override](history.md#windows-test-after-pr-8) failed to launch. The cause remains unknown. [Lua registration was never confirmed](history.md#windows-test-after-pr-32). The #33 check removed both Lua overrides. None of these routes is required by the offline comparison below. |
| Other mods | [QOLLOCK][qol] reads rendered action glyphs. [Chat wheel][wheel] reads labels the game fills. [DL Radio][radio] and [DeadlockUtils][utils] register known shortcuts and respond to presses. [Panorama registration][register] requires a key name. [Browser storage][storage] can remember mod-owned data after a save. None of those examples recovers an unseen player's command table before input. |
| Launch-time generation | [Deadlock Mod Manager's portrait builder][manager] can provide data through generated assets. In a local simulation, changing only a synthetic profile gave identical file-existence answers in an unchanged VPK. External generation supplied the missing information, and stale files reproduced the previous profile's keys. This requires a writer outside the VPK. |

## What worked offline

Earlier experiments parsed 903 distinct pairs from 43 supported key names in synthetic data. Compiling the known bindings into disposable VPKs displayed them in a simulated Settings session. Reusing a package after switching profiles kept the old labels. This confirmed the need for a fresh source on each visit.

The #33 comparison used decompiled scripts, an empty session cache, native Space/J prompts and no console delivery. The test harness supplied the saved table. The Windows tests found no such reader in Settings.

| Input | Observation |
| --- | --- |
| No reader | Both shipped variants showed only Space/J. |
| Mock table with I/L, or scancodes 12 and 15 | The experimental row and editors showed I/L before typing. |
| Different mock table with B/V on reopen | The same experimental script refreshed to B/V. |
| Fresh cleared profile, compound command or a conflicting native owner | The experiment imported no extra keys. |
| Last imported keys explicitly cleared or reassigned on reopen | #33 kept stale labels. The file refresh guard requires a nonempty result. This case was observed only in simulation. |

A disposable prototype accepted an empty result only after two consistent reads from the same source explicitly accounted for every previously imported key. It cleared those labels on explicit removal or reassignment and retained them on missing, partial, malformed or changing data. The prototype disabled lookup commands and listeners. Both layouts and the stylesheet matched #33 after decompilation. The change remains experimental. The actual file format after clearing a key and the active profile's identity still need verification. An empty file alone must never authorize an unbind.

## Reproduce the checks

From the repository root, run the focused [simulations](../tests/binding_check.test.js) and the full suite with the [build prerequisites](build.md). The simulations use synthetic values and never launch the game.

```sh
node --test tests/discovery*.test.js
node --test tests/profile_check.test.js
node --test tests/lookup_check.test.js
node --test tests/token_check.test.js
node --test tests/hud_check.test.js
node --test tests/engine_check.test.js
node --test --test-name-pattern="profile research" tests/binding_check.test.js
node --test tests/*.test.js
```

For the [offline source audit](../tools/audit_binding_sources.py), use an unpacked [GameTracking snapshot][revision] with original line endings. Supply the directory containing `game`, `Protobufs` and `DumpSource2`. The audit checks a combined digest of the 625 selected files before searching them. It needs no player files.

```sh
python3 tools/audit_binding_sources.py /path/to/GameTracking-Deadlock
python3 tools/audit_binding_sources.py --startup /path/to/GameTracking-Deadlock
python3 tools/audit_binding_sources.py --map /path/to/GameTracking-Deadlock
```

The first inventory includes 475 layouts, 57 client event definitions, 54 protocol schemas, six Panorama scripts, 14 English resources, ten defaults and nine supporting files. The second checks the paths and contents of the 63 configuration and script files independently. The map check verifies 963 Panorama texts plus the client string list, English Citadel labels and convars. The inventories overlap. A search miss describes this snapshot only.

## What would justify automatic import?

Find a read-only interface or a native control whose value changes with the **engine** assignment while the two native keys stay fixed. With one unchanged VPK and no prior cache, distinguish I/L, B/V and a cleared profile before hover, typing or saving. Repeat after reopening Settings. Verify that a missing read cannot erase a manual edit, mix accounts or authorize an unbind. Only then test the same behavior on other actions and across restarts.

[personal]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L36329-L36331
[save]: https://forums.playdeadlock.com/threads/cannot-connect-to-deadlock-servers-or-steam.21570/
[remote]: https://forums.playdeadlock.com/threads/in-game-character-not-detecting-any-mouse-movement.62986/
[local]: https://forums.playdeadlock.com/threads/if-run-unbindall-in-console-the-mouse-cant-control-camera.155649/
[steam-read]: https://partner.steamgames.com/doc/api/ISteamRemoteStorage#FileRead
[lighting]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/cfg/user_keys_default.vcfg#L23-L25
[dashboard]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/base_dashboard.xml
[exists]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/panorama_strings.txt#L3261
[revision]: https://github.com/SteamTracking/GameTracking-Deadlock/tree/f01138fa6ce761352d3e3cc76661d6b9731602ad
[engine-event]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/engine2_strings.txt#L3248
[ui-event]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L19334
[profile]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/schemas/client/EventProfileStorageAvailable_t.h#L1-L5
[change]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/resource/game.gameevents#L623-L624
[process]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/schemas/client/EventClientProcessGameInput_t.h#L1-L7
[buttons]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/Protobufs/usercmd.proto#L4-L21
[masks]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/schemas/client/InputBitMask_t.h#L7-L37
[instructor]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/resource/core.gameevents#L588-L606
[paths]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/gameinfo.gi#L73-L78
[steam-path]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/engine2_strings.txt#L7160-L7164
[named]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/panorama/panorama_config.txt#L3-L10
[defaults]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/cfg/moddefaults.txt#L1-L4
[kv]: https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/tier1/KeyValues.cpp#L2046-L2152
[key-default]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/cfg/user_keys_default.vcfg#L1-L14
[english]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/resource/keybindings_english.txt#L1-L8
[panorama-cfg]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/panorama_strings.txt#L5453-L5455
[citadel-cfg]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L38068
[ui-keys]: https://github.com/momentum-mod/panorama/blob/a202fe1ff83083b9be4f599996aad2e4ca5d03cc/default_keybinds.cfg#L1-L17
[steam-input]: https://partner.steamgames.com/doc/api/ISteamInput#GetDigitalActionOrigins
[components]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_binding.xml#L11-L14
[keyboard]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_binding.xml#L8-L18
[share]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings_share.xml#L32-L42
[iterator]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L2886-L2887
[preview]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings_share_preview.xml#L23-L26
[reticle]: https://github.com/deadlock-api/deadlock-api/blob/ac4ed357cb99c5efacb77c0f114c5cfe7bd8a1bf/crates/crosshair/src/code.rs#L1-L15
[qol]: https://github.com/civo7/QOLLOCK/blob/6f986ab97f7b06da59655a58c9893a9f9d96193e/panorama/scripts/manifests/ql_keyboard/manifest.js#L30-L55
[qol-pressed]: https://github.com/civo7/QOLLOCK/blob/6f986ab97f7b06da59655a58c9893a9f9d96193e/panorama/scripts/manifests/ql_keyboard/diagnostics.js#L31-L38
[hideout-host]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L354-L356
[tutorial-keys]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L5278-L5288
[activation]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_ui_binding.css#L103-L141
[wheel]: https://github.com/GPSolo/qollock-chatwheel/blob/b086c61a1732e5923fabbc427151b790391bfe1f/docs/EVIDENCE.md#L357-L379
[radio]: https://github.com/Iselinnn/deadlock/blob/2a52b10f6973a24e0106945db959640f43d31126/mod/src/panorama/scripts/efir.js#L1374-L1427
[utils]: https://github.com/Oluizk/DeadlockUtils/blob/be1da0c189102e7c52073ee6abbbd58a9776e171/mod/src/90-principal.js#L34-L53
[register]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/panorama_strings.txt#L3231-L3233
[storage]: https://github.com/civo7/QOLLOCK/blob/6f986ab97f7b06da59655a58c9893a9f9d96193e/docs/core/storage_bridge.md#L1-L18
[manager]: https://github.com/deadlock-mod-manager/deadlock-mod-manager/blob/c4957c38f42ba5afdf9e85d94f1dafbca4c2d584/apps/desktop/src-tauri/src/squads/overlay/build.rs#L116-L151
[action-format]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L5338
[physical-format]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L2727-L2731
[client-format]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L17120-L17122
[cs2-binder]: https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/panorama/layout/settings/settings_kbmouse.xml#L99-L115
[standalone]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud_hero_testing.xml#L426-L455
[binder-walk]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L2879-L2888
[command-names]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L2437-L2441
[historic-jump]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/5f7648ea4549252e9fe1e3e47c7d00aa574e5e54/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L2547
[hint-icon]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud_hints.xml#L10-L13
[hud-root]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L53
[hud-popup]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L375
[hud-base]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/base_hud.xml#L6-L7
[dashboard-popup]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/dashboard.xml#L218
[field-layout]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml#L23-L43
[glyph-layout]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_glyph.xml#L8-L31
[field-flags]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/settings_keybinder.css#L429-L456
[unbound-icon]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_ui_keyboard_glyph.css#L118-L128
[output-layout]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/panorama/layout/console.xml#L15-L18
[engine-layout]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/panorama/layout/engineconsole.xml#L3-L5
[find-command]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/commands.txt#L2554-L2556
[assignment-lines]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/engine2_strings.txt#L7679-L7680
[bare-example]: https://github.com/SteamTracking/GameTracking-CS2/blob/f9124d9694e54e9e4d62f04e65c6b2f8353debd2/game/csgo/pak01_dir/resource/csgo_english.txt#L31496-L31515
[post]: https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/bin/win64/panoramauiclient_strings.txt#L1167

## Distribution review

This GitHub experiment is for a private test session. It is unfinished and has no GameBanana release or approval. OpenAI Codex implemented the diagnostic, simulations and development notes with AI assistance. The maintainer specified the player workflow, appearance constraints, comparison cases and testing decisions. This record alone cannot establish eligibility for public distribution.

- [Deadlock rules](https://gamebanana.com/games/rules/20948) R-DL.824 and .825 cover unfair advantage and permission to reuse work. Keep a single VPK, one ordinary action per physical input and no gameplay automation, hidden competitive information, process manipulation or external dependency. Remove development diagnostics before release. [Steam Subscriber Agreement §4](https://store.steampowered.com/subscriber_agreement/) separately restricts cheats, tampering, unauthorized UI control and automation. Neither hosting nor private testing establishes Valve authorization.
- R-DL.847 restricts AI-generated content in the mod and on its submission page, including generated UI. The narrow exception is assisted programming under the [site AI policy](https://gamebanana.com/wikis/2175#H1_13). Audit the provenance of the entire existing UI and code before release. The new observer adds no visible design. A human must understand, review and meaningfully contribute to the finished work. Prompting, accepting output or packaging alone is insufficient. Do not repurpose AI-generated notes as listing copy or use generated media.
- Disclose actual involvement by category and degree through the AI Usage module. Identify and link the tools and providers used, including [OpenAI Codex](https://openai.com/codex/). Respect third-party licensing, permissions and credits, including Valve's native resources and any incorporated code. The programming exceptions for model training data do not waive attribution or human responsibility.
- Follow the [site rules](https://gamebanana.com/rules), [Mods submission requirements](https://gamebanana.com/wikis/2058) and R-DL.839. Submit finished work in the right category with a descriptive human-written page, accurate authorship, complete credits, at least two different genuine in-game screenshots and an intact, unprotected download containing only necessary files. Recheck the rules at release.
