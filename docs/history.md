# Four keys for Jump

[Latest Windows result](#j68-on-windows) · [Current scope and open questions](README.md)

Earlier “next check” notes describe the investigation at that point. The results below cover one setup. Screenshots document what the player saw and may include other mods.

## Original gameplay test

The player tested Jump alone in a private Deadlock match on Windows. They set Space and J in Settings. Console queries showed K was occupied, so they skipped it. Both `bind l` and `bind i` returned empty. The player then ran these commands.

```text
bind "l" "+in_mantle"
bind "i" "+in_mantle"
```

The console reported scancode 15 for L and 12 for I.

## Eight observations

1. Space, J, L and I each triggered Jump independently.
2. Settings displayed only Space and J. All four still worked after closing Settings.
3. All four worked after restarting Deadlock.
4. Clearing J in Settings disabled J. Space, L and I still worked.
5. After restoring J in Settings, `bind space` and `bind j` returned empty. Both `bind l` and `bind i` returned `+in_mantle`.
6. Assigning L to an empty Toggle Crouch slot in Settings produced no conflict warning.
7. After confirmation, L toggled crouch instead of jumping. The console still reported `+in_mantle` for L.
8. Clearing L from Toggle Crouch restored Jump on L automatically.

## Windows test after PR #3

The Jump row had the expected spacing and hover behavior. Clicking an extra plus reached the script, which logged that it could not open Bind Hotkey for either slot. Clicking Space opened the four-field dialog. Clicking the third field moved the green outline there, but pressing L did not display a key. The test used Cancel.

## Windows test after PR #4

Clicking either original key opened the four-field Bind Hotkey dialog. The third field still did not display L. The two new plus buttons started inline editing on the Movement row. The next build removes inline editing and reuses the original plus and the dialog's key capture.

## Windows test after PR #5

With Space and J assigned, the highlighted Jump row showed Reset and no plus. Space opened all four fields. Pressing L in the third field did not produce a visible L. The console showed two checks with native capture inactive. A later attempt reported active capture and then `Captured slot 3`. That message didn't identify the key or establish that it was displayed or saved.

The Windows log reported build 10973, revision 11337474, and server version 6913.

## Windows test after PR #6

Space and J worked, and the hover layout showed one plus between J and Reset. Clicking the plus did nothing. Clicking Space opened the four fields. Selecting field 3 and pressing L showed Space, J, L and a plus in field 4. This confirmed capture and display inside the dialog.

The player ran `key_findbinding +in_mantle`. F7 listed I then L for player 0 while the row still showed only Space and J. Neither `user_keys_default.vcfg` nor `user_keys_dev_default.vcfg` contained those assignments. The [next Windows check](usage.md#verify-that-the-editor-works) is whether the row and dialog detect both existing keys on their own.

## Windows test after PR #7

Reset moved to the right edge of the row. The log recorded eight requests for slot 3. None opened Bind Hotkey. The game printed I and L between the query markers, but the Settings script received neither key. The event list from `dump_panorama_events` contained no action for opening the keybind dialog.

The next build removes the second binder, opens a four-field editor directly inside Settings and listens for the query results inside the console layout. Both changes need a Windows test.

## Windows test after PR #8

Deadlock failed to launch with a fatal V8 error, `v8::ToLocalChecked - Empty MaybeLocal`. Disabling only the PR #8 Jump package restored the main menu on Windows. This build introduced a script in the engine console layout. The error dialog did not identify the failing call.

The launch hotfix removes the console layout override, the script that listened to console output, and the experimental mouse button registrations. It keeps the four-field editor. Extra bindings can still work after a restart even though their labels only last for the current session. The next check is a cold launch to the main menu with the replacement package enabled.

## Windows test after PR #9

Deadlock reached the main menu with the Jump mod enabled. The row kept Reset next to the keys. The add button displayed an ellipsis and opened the editor on field 3. Moving to field 4 exposed a plus in the empty third field. I and L still worked for Jump, but neither appeared in Settings. PR #9 had removed the console reader and only displayed extra keys confirmed during that session.

The next check is whether the Jump row shows all four existing keys immediately after launch, before any edit. The [stock keyboard prompt](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_binding.xml#L9-L17) declares two keys. The simulation also supplies extra keys to test how the mod would handle them. We haven't observed Deadlock supplying those extra keys in a prompt.

## Windows test after PR #10

The Jump row displayed Space, J, a plus and Reset. I and L were still missing from the row after launch. The screenshot doesn't establish which keys the Mantle prompt supplied. Clicking the plus selected field 3. Switching to field 4 left field 3 blank, and the player cancelled without changing a binding.

The player identified Move left as the reference for a free slot and Dash as the reference for a full row. The rectangle behind Jump's plus was darker than the one on Move left. The next check is whether Jump shows the same background as Move left and hides the outer Reset while fewer than four keys are shown.

## Windows test after PR #11

The player approved the outer Jump row. The next comparison was between the editor opened by Jump’s plus and the default Dash dialog. At 2560 × 1440, both had 64-pixel-tall input fields. Jump’s title sat 6 pixels lower and its buttons sat 5 pixels higher. The Jump editor also had a lighter backdrop, straight paper edges, a brighter divider and no settings icon or Reset button.

The next check is to compare the two dialogs again before changing any keys. The four Jump fields need less width per field than the two on Dash. The screenshot showed field 3 selected and did not establish whether both extra keys were captured through the plus.

## Windows test after PR #12

The player approved the inner dialog. Space and J appeared in Settings. The Keybind Map reported no command on either I or L, yet pressing each key made the hero jump. The earlier console query identified both as `+in_mantle`. An empty map entry cannot establish that a key is free.

Opening through **+** and entering L in both extra fields showed two red warnings and disabled Confirm. Opening through J instead left field 3 on L, field 4 blank and flashed red on field 2. The screenshot verifies the duplicate warning on the plus path. It doesn't show the subsequent correction or any save.

The next test is to repeat the second-key route, replace the second L with I, then Cancel. Check that the original pair stays visible throughout and that no old keycap shows under the cursor. Automatic detection and a real save remain separate checks.

## Windows test after PR #13

Opening Jump through J and entering L twice marked fields 3 and 4 as conflicting. Field 2 no longer flashed red. The old keycap disappeared during capture.

The Jump row and both Mantle prompts each reported exactly two keys, Space and J. Neither prompt supplied I or L to the script. The earlier console lookup and gameplay test confirmed both extra keys still triggered Jump.

The supplied `user_keys.vcfg` lists I and L under `config.bindings`, each mapped to `+in_mantle`. It contains no Space or J entry and no slot numbers. Its 95 bytes match the size in the Steam save log. The file alone cannot establish which command wins when a native setting also uses a key, as the Toggle Crouch test showed.

In an offline simulation, the PR #7 reader returned both keys when given that binding structure. On Windows, PR #7 reported that Settings lacked the KeyValues reader. The simulation checks parsing only.

## Windows test after PR #14

The experimental package launched, but Jump still showed only Space and J. Settings found no console panels. The unhandled `AddQueuedConsoleText` listener fired four times. Neither `JSConsoleOutput` nor `PostConsoleText` fired. The lookup ended with `no-reply` because the script never recognized its opening marker.

The count alone cannot identify what the four callbacks carried. The reported methods ending in `LayoutFile` find UI panels. They do not read saved key bindings. The [next experiment](archived-builds.md#automatic-lookup-experiment) checks whether Settings receives readable text.

## Windows test after PR #15

The experimental Jump package on build 10973, revision 11337474, ran three lookups. F7 printed both I and L bound to `+in_mantle` between the correct start and end markers every time. The Settings script received 4, 3 and 4 `AddQueuedConsoleText` notifications. All 11 had zero arguments. Neither other listener received a callback, and Settings found no console panels.

Each lookup reported `no-reply`, `queueArgs=none` and `queueText=0`. The two hover reports showed Space and J in the row and both prompts. The last report was followed by opening slot 3. No Jump script exception appeared.

The console printed identical results even when the notification count changed. Counting notifications cannot identify bindings. Changing the parser cannot extract keys from an empty event. The simulation in `tests/binding_check.test.js` reproduces this split and checks that opening the editor and cancelling sends no binding changes.

## Windows test after PR #16

On build 10973, revision 11337474, F7 again listed I and L bound to `+in_mantle` between the query markers. Settings received four `AddQueuedConsoleText` notifications with no arguments and reported `no-reply`. The Jump row and both prompts showed only Space and J. The transcript ends when the editor opened on slot 3.

## Windows test after PR #17

F7 printed I and L bound to `+in_mantle`. The command returned a boolean to Settings, and the four console notifications carried no arguments. All three rendered hints showed only Space and J. The saved configuration reader was unavailable. The lookup ended with `no-reply` and the Jump row still showed two keys.

The player confirmed that conflict correction and Backspace worked in the extra fields. The log recorded two Backspace corrections in slot 4. Clicking J in the original second field and pressing Backspace showed Backspace as the new key.

## Windows test after PR #19

The experimental package launched on build 10973, revision 11337474. The original J appeared faint green under the cursor. Entering J in slot 3 marked both Js red. Replacing that duplicate with Backspace left slot 3 red. The native second slot accepted Backspace with no conflict. Cancel kept the original J. The player confirmed that **Shop → Search items** used Backspace.

F7 recorded slot 3 receiving J from native field 1. The transcript contains no rejection for Backspace. The previous script reproduced the warning in simulation with the Shop row assigned Backspace. It treated every Settings row as a gameplay assignment and discarded action names.

F7 again printed I and L for Jump. Settings received four empty notifications, no command output and no file reader. Both prompts showed only Space and J.

## Windows test after PR #20

The experimental package launched on build 10973, revision 11337474. Opening Jump through J showed the faint green key under the cursor. Entering J in slot 3 flagged both copies. Backspace cleared the conflict despite its Shop shortcut. W in slot 4 identified Move forward. Cancel preserved Space and J.

F7 recorded J in slot 3 and a native conflict in slot 4. F7 still listed I and L for Jump. Both lookup attempts returned no text to Settings, and the prompts showed only Space and J.

Two visual issues remained. Moving to another slot left J green, and the red key under the blinking cursor stayed at full opacity.

## Windows test after PR #21

J faded under the cursor and returned to gray after switching slots. The conflict, correction and Cancel checks passed. Opening Jump through J and clicking slot 3 left slots 1 and 2 unclickable. Slot 4 still responded.

F7 showed slot 3 receiving J from native field 1. The mod blocked clicks on both original containers while borrowing the native listener. The simulation previously skipped that check. F7 still reported I and L for Jump, while Settings saw only Space and J.

## Windows test after PR #22

Opening Jump through J and clicking slots 3 → 1 → 4 → 2 moved the cursor correctly. Backspace changed only slot 2, Confirm enabled and Cancel preserved Space and J.

Entering J in slot 3 turned that key red, but the original J stayed green. After moving to slot 4 and then slot 2, the focused J faded green. Replacing it with Backspace cleared the conflict. The console recorded an opening through the extra editor and reported no Jump script error. It did not record which keycaps changed color.

## Windows test after PR #23

The player confirmed the conflict, correction and focus checks passed. Both I and L already made the hero jump before the save test. F7 listed both for `+in_mantle` on the first lookup. Settings received four notifications without arguments, reported `no-reply` and showed Space and J in the row and both prompts.

Confirm sent the I and L binding requests, which Deadlock interpreted as scancodes 12 and 15. After reopening Settings in the same session, the row showed all four and each key opened its own slot. The prompts still showed only Space and J. The session cache explains the two extra labels. This test cannot establish first-open detection or persistence of a newly assigned key.

At 2560 × 1440, the idle row showed J in green and I and L as thin letters with no keycap background. Hovering showed narrow borders around the extra letters. Check the next build against this row at rest and on hover.

## Windows test after PR #24

J appeared gray at rest. After Confirm, the player saw four consistently spaced keycaps. F7 measured Space, J, I and L at 111, 52, 49 and 56 pixels. Hovering anywhere on the row turned the custom labels green and left the default Space key unhighlighted. The player wants a green fill on the individual key under the pointer, including Space.

Before editing, F7 listed I and L for `+in_mantle`. The localized and XML probes each rendered Space and J for the native Mantle action. Both returned empty results for the console command and the unassigned control. Direct label assignment left the tokens literal. The lookup reported `no-reply`. Only after Confirm did the session cache and displayed extras contain I and L.

A simulation that echoed script messages through `JSConsoleOutput` reproduced the three callbacks in this log. Their source in the Windows client remains unconfirmed.

## Windows test after PR #25

Space and J highlighted individually. Moving over OR and the Jump label restored the idle keycaps. The player chose the dark inset and gray lettering on Move right in their screenshot as the design target for the next build. Other mods could affect its appearance.

F7 still listed I and L before any edit. With the formatter logs delayed until after the lookup, Settings received zero script callbacks and four queue notifications without text. Only Space and J appeared on first open.

## Windows test after PR #26

Space and J showed the same gray inset on individual hover. Clicking Space, J and **+** opened fields 1, 2 and 3 respectively. After the player entered I and L and confirmed, both extra keys highlighted individually. Moving over **OR** cleared the highlight. Clicking I and L opened fields 3 and 4 respectively, and Cancel left all four gray keycaps in place.

This run verified Jump after a manual save. Automatic discovery of console bindings and the new hover behavior on other rows still need separate verification.

## Windows test after PR #27

Dash highlighted only the pointed key. Clicking its mouse key opened the original two-field dialog on field 2. Move right highlighted D individually and **+** opened the empty second field. Cancel preserved D. In-world Ping also highlighted individually. Quick Ping had no assigned key to test.

Before any edits, Jump showed only Space and J in both the row and the dialog. The supplied `dump_panorama_events` list had no entries for `JSConsoleOutput`, `PostConsoleText`, `AddQueuedConsoleText` or `JSConsoleText`. That list describes documented events. Earlier Windows tests did receive empty queue callbacks.

## Windows test after PR #28

Jump still showed only Space and J. The player confirmed I and L each made the hero jump and both were bound to `+in_mantle`. The log recorded `J28 entry=settings native=space|j` before the first Jump hover. F7 printed I and L between the lookup markers.

Settings received four queue notifications with no arguments. The dispatch returned a boolean. No console text, console panel or saved binding reader was available to the script. The native controls rendered Space and J. Six command formats returned empty results like their unassigned controls, and both percent formats stayed literal. The lookup ended with `no-reply`.

## Windows test after PR #29

Jump still showed only Space and J on two Settings visits. Both started with an empty session cache and reached the lookup before hover. F7 listed I and L as `+in_mantle` between both sets of markers. The engine also reported saving the 95-byte `user_keys.vcfg` and the local `cfg/user_keys_0_slot0.vcfg`.

Settings received four queue notifications on the first visit and three on the second. All seven lacked text. The callback stayed in the Settings context and found no additional console panel. Both lookups ended with `no-reply`. Reopening Settings triggered the expected refresh, so another timing change alone would leave the reader problem unresolved.

## Windows test after PR #30

With the experimental VPK installed, Jump still showed only Space and J on the first Settings visit. The cache was empty. F7 printed I and L as `+in_mantle` between the markers, then reported `Unknown command: amk_jump_read_v30`. The player separately queried `amk_jump_reply_v30` and got another unknown command.

Panorama received four empty queue events. The lookup reported `jsReaders=0 bridge=no-control` and ended with `no-reply`. The available output had no Lua marker. The two missing names establish that Settings had no usable command or variable in that session. The transcript cannot distinguish a missing client VM, a skipped module, an early return or a registration failure.

## Windows test after PR #31

With an empty session cache, the row still showed Space and J. F7 printed I and L for `+in_mantle`. The four queue notifications carried no text. All five native positions produced ambiguous results and all five command positions were empty. Settings reported `jsReaders=0` and `result=no-reply`.

The hidden reply snippet loaded with its marker and both slider children. The text was absent and the slider stayed at zero. The console rejected the status and read names, and the player's separate check of `amk_jump_reply_v31` also returned unknown command. This distinguishes a working control from a registered Lua reader. No startup marker was present in the supplied excerpt, which cannot establish whether a client VM started.

## Windows test after PR #32

On first opening Settings in the experimental build, the Jump row and both Mantle prompts showed Space and J. The session cache was empty. F7 printed I and L assigned to `+in_mantle` with UI keybindings enabled. All four queue notifications carried no text. The reverse reader was unavailable, the file reader count was zero and the lookup finished with `no-reply`. The player separately confirmed that F7 reported the versioned status command as unknown.

## Windows test after PR #33

The [J33 check](archived-builds.md#windows-comparison-in-j33) removed both Lua overrides. Before editing, the Jump row and popup showed Space and J. F7 listed I and L for `+in_mantle`. Four queue callbacks delivered no text. The keyboard prompts and action labels supplied no additional keys.

In the stock Move right editor, entering J in the second field identified Jump / mantle as a conflict. Entering I or L in separate attempts produced no warning. The positive control worked, so the native conflict check missed both console assignments. A silent result cannot establish that a key is free.

Three attempts to pipe `key_findbinding` into `grep` returned the command's usage message. None supplied a filtered result. The [VPK-only investigation](binding-research.md) examines sources independent of console output and records which tests can run offline.

## Follow-up after PR #34

The corrected F7 observation was that neither `bind i ` nor `bind j ` suggested `+in_mantle` before execution. The supplied personal list and Base keybind export both contained Space and J for the matching pair. The extra keys were absent from those samples. The [game file investigation](binding-research.md#where-the-assignments-are-stored) compares the engine save with those settings and describes the next read-only test.

## Windows test after PR #35

The [files build](archived-builds.md#dashboard-and-settings-file-check) reported the same result on the delayed dashboard sample and in visible Settings. Both detected the stock icon and image. Neither detected the packaged script or known VCFG marker. The missing control also returned zero. The initial dashboard sample was absent from the supplied log.

Both contexts reported `globals=yes readers=0 hints=-`. No tested reader exposed the assignments. Since the existence check also missed files known to be in the VPK, its zeroes cannot establish that any player file was missing. The Jump row and both native prompts supplied Space and J with no extras. The [next test](#windows-test-after-pr-36) examined native controls without using file access.

## Windows test after PR #36

Both attempts reached the four-field Jump editor. The row and both existing Mantle prompts reported Space and J with no extras. The player verified in the Hideout that I and L still triggered Jump individually.

Both runs printed `J36 no-controls`. The diagnostic could not find the expected child after loading a layout snippet. It returned before reporting the standalone binder, formatters or physical key checks. That leaves every lookup unresolved. In simulation, applying the snippet directly to its host and loading an empty snippet both reproduce this message. The log cannot distinguish the two.

The J37 diagnostic puts the passive controls in the same layout as the working prompts and records each reading even when the test panel cannot be found.

## Windows test after PR #37

The Hideout log contained five stable readings. The Settings row, existing prompt, scoped action, inline action and sandbox tutorial each reported Space and J. Neither the command forms nor the invented names yielded keys. The physical formatter echoed the B and V controls.

All 43 physical key displays rendered correctly, including I and L. None exposed a tested command or action field. The `checked-i,l=1,1` flags confirm only that the two letters rendered. The guide was missing and no matching methods surfaced.

The standalone binder check stopped at `no-dashboard`. J37 found a window root, but its direct dashboard check failed. The reachable tutorial and hint panels are consistent with the HUD layout. The J38 diagnostic checks which window owns the popup before attempting that comparison.

## Windows test after PR #38

The Hideout reached the outer HUD window through two window roots. Each of the three binders created both fields. The reference reproduced Space and J. Both readings of the command binders yielded `-,-` for `+in_mantle` and `+jump`. All 43 literal keys rendered, including I and L. The diagnostic found no command fields on them. The existing Jump row still reported Space and J.

The J38 script used the same dash for a hidden letter, an empty field and the unbound icon. All three cases reproduced the same J38 log line in simulation. The [J39 diagnostic](binding-research.md#what-j39-measures) reports each separately.

## Windows test after PR #39

With the controls VPK on build 10973, both samples agreed. The visible Mantle reference and the hidden prompt each contained Space and J. The unused Move right secondary showed the unbound icon. Both fields for each of `+in_mantle` and `+jump` reported `empty-main@hidden-field` and the binder had `noKeyBinding`. The active command prompts were empty too. All 43 physical keys rendered with no command metadata.

The reader could see letters behind a hidden parent. The tested command fields contained no I or L labels to recover. This says nothing about whether an engine binding works in gameplay. The [J40 experiment](binding-research.md#what-j40-measures) checks a separate output control in Settings.

## Windows test after PR #40

The console printed two different J40 markers. Both times the script read its own test label, but the detached display had no child labels, no readable text and no callbacks. Both attempts ended at `result=no-marker`. The markers reached F7 even though dispatch returned `false`. The four localization checks returned literal text.

The script stopped before querying any bindings. This result rules out using that detached display for replies in this test. It gives no evidence that I or L changed. The [J41 experiment](binding-research.md#what-j41-measures) runs in the Hideout HUD independently of Settings and console replies.

## Windows test after PR #41

The player pressed Space, J, I and L in order and confirmed four jumps in the Hideout. The [J41 diagnostic](binding-research.md#what-j41-measures) recorded one action activation in the supplied log. It found no usable binding reader. The full prompt showed Space and J. Neither prompt identified which physical key caused a jump, and none of the four literal glyphs reported a press.

The action count cannot tell us which input the HUD saw. The [J42 experiment](binding-research.md#what-j42-measures) instead tests whether a command can be translated to a key before the player moves.

## Windows test after PR #42

The Hideout loaded the private English marker and the stock string on build 10973. All four variable checks passed. The literal key formatter produced B and V. The Mantle formatter produced a native action, and the live reference still showed Space and J.

All 120 command results were empty on both passes, including the default arrow controls. The five HUD variables were empty too. The [J42 formatters](binding-research.md#what-j42-measures) could not identify the console assignments. This observation gives no reason to clear or rebind a key. [J43](binding-research.md#what-j43-measures) checks whether the engine exposes a callable lookup directly.

## Windows test after PR #43

The [Hideout lookup](binding-research.md#what-j43-measures) passed both Panorama controls. It saw `$` and the global object and sampled 81 HUD types before reaching the panel limit. It found zero indexed readers, button-code readers or converters and finished with `result=no-reader`. The row and both prompts still reported Space and J with no extra keys.

The same run logged two successful 95-byte Steam saves to `user_keys.vcfg`, along with local writes to `cfg/user_keys_0_slot0.vcfg` and its `_lastclouded` copy. These writes confirm the filenames. The contents remain unknown to Panorama. [J44](binding-research.md#what-j44-measures) checks for a saved table independently of the input methods.

## Windows test after PR #44

The [profile diagnostic](binding-research.md#what-j44-measures) passed the script and parser checks in the Hideout on build 10973. It found no named reader, Steam storage service or profile cache in the tested scopes. It never read the player file. The result was `no-reader`.

The separate HUD inspection reached 512 panels. One generic image check and 19 repeated layout lookups filled all 20 method slots. In simulation, duplicates hid a later method without affecting the independent reader. [J45](binding-research.md#what-j45-measures) filters these helpers and tests a preview on the actual row and both editor paths.

## Windows test after PR #45

Jump / mantle still showed Space and J. Slots 3 and 4 were blank when the player entered through Space, J and **+**. The row and editor logs agreed with the player. Both the Hideout and Settings reported zero tested readers, stores and caches. The Hideout scan hit its 8,192-panel limit and filtered 311 generic results. It found no binding methods in the sampled panels.

Settings saw no matching HUD reply at its single deadline. The [diagnostic audit](diagnostic-audit.md) explains how a missing reply can have several causes. The [J46 check](binding-research.md#what-j46-measures) separates delivery from lookup and examines the live native popup. The [previous build](../archive/add-more-keybinds-jump-discovery.vpk?raw=true) remains available for comparison.

## Windows test after PR #48

The player installed the guarded build from [PR #48](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/48) and entered the Hideout on client 6913, build 10973, revision 11337474. F7 showed the J48 prefix. The [package digest](../tests/build-digests.json) identifies the repository file. The Windows copy was identified by the report and log, without a separate hash check.

The row showed Space and J. Opening **Bind Hotkey** through Space and then J selected the corresponding native field each time. Slots 3 and 4 stayed blank. **Cancel** left the row unchanged.

Settings received the live HUD reply and both popup results. All five checks ran twice and passed their self-tests. The tested targets exposed zero lookup jobs, file readers, stores or caches and reported no inspection errors. The optional Keybind Map controls were absent from these samples. The [earlier visible map](#windows-test-after-pr-12) missed I and L. Whether a loaded map exposes a distinct programmatic source remains unknown. The 95-byte Steam save and local write messages establish neither the contents nor access from the mod.

This completed the [read-only comparison](binding-research.md#completed-j48-check) introduced in J46. No separate J46 Windows result is recorded. The current evidence rules out a missing reply as the reason for this run's blank fields. It leaves the cause of the earlier J45 timeout unresolved. No key was saved or removed. Stop repeating these scans unless a new source can [distinguish different assignments](binding-research.md#what-would-justify-automatic-import).

## Offline investigation after PR #49

[PR #49](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/49) recorded the J48 result without changing the package. The [map investigation](keybind-map.md) checked the pinned layouts, styles, scripts and native names. In simulation the same four occupied keys represented three different sets of Jump assignments. The editor distinguished them only with a supplied command reader. No equivalent was identified on the client. This adds no Windows observation and calls for no new install.

## J49 on Mac

PRs #50 and #51 updated the review and removed CI. [PR #52](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/52) added the [first map observer](../src/j49/live_map.js) to check the generated controls during a manual opening. Automatic initialization remained a separate question.

[Simulated map panels](../tests/live_map.test.js) can expose exact command fields before hover, during hover or in hidden rows. Swapping commands changes the evidence despite identical occupied keys. Reused panels and captions can produce misleading results, so the observer checks visible commands separately and rejects stale associations. [Editor simulations](../tests/live_editor.test.js) show that map readers cannot populate the editor. These tests cannot establish which controls or methods exist in the live client.

## Windows test after PR #52

**Player observations.** After installing the merged J49 package, the player confirmed Space and J for Jump / mantle and D alone for Move right. Screenshots showed Base Settings with automatic keyboard layout detection. Space listed four commands including Jump, D showed Move right, and I and L each showed “No command bound.”

**Console evidence.** The log identifies J49 on build 10973, revision 11337474, server version 6913. The installed file was not hashed. Two map openings followed Settings samples that had missed the map. On each opening all three baseline checks found 105 stable panels, 38 unique recognized key names, 45 bound flags, four reserved flags and zero exact command clues. Calibration failed before either hover sequence.

| Opening | Recorded hovers in order | Repeat comparison |
| --- | --- | --- |
| First | Space → D → J → I → L → D | D still showed Move right. Its second tooltip also contained a hidden empty caption. |
| Second | Space → D → I → I → L → D | The timing classification changed on repeat visits to I and D. Their displayed results stayed the same. |

All 12 hovers had matching targets and glyphs with two stable readings each. J showed Jump in the first run. I and L had no bound flag before or during hover, an empty caption and zero command rows each time. Both observers stopped at 450 ticks with six reports and zero logged errors each.

**Limit.** [J49's calibration failure](diagnostic-audit.md#j49-coverage-boundary) leaves engine ownership unresolved. Neither run rechecked the [earlier gameplay results](#eight-observations) or the saved profile. Leave I and L protected. No J49 repeat is needed.

## J50 on Mac

The [next observer](keybind-map.md#live-experiment) checks visibility per key and separates tooltip timing from command evidence. It also tests the populated popup, map view and keyboard directly for read-only command lookups. These checks supply no editor data.

## Windows test after PR #53

**Setup.** The merged J50 download matched the local package. F7 identified J50 on build 10973, revision 11337474, server version 6913. The Windows file was not hashed. The Base Settings screenshot confirmed Space and J for Jump / mantle and D alone for Move right.

**Observed.** The live map had 105 stable keys. One panel failed the visible path check, leaving 38 usable names and all three controls located. Space → I → D → L → J → D yielded six matching targets and glyphs, two stable observations per hover and six release samples. Space and J showed Jump. D showed Move right twice with unchanged evidence. I and L showed the empty caption, zero command rows and no bound flag before, during or after hover. The generic hidden label was a modifier combiner. All identities came from legends. Only J passed the tooltip freshness check. The last lines show the map hiding and the observation resetting. Final cleanup was not captured.

**Limits.** Neither named method appeared on the live popup, view or keyboard, including on the matched J sample. None of the three declared XML fields returned the expected value. The numeric probes found no accepted nonzero IDs even for native controls. There is no calibrated numeric comparison or verified free key. Earlier gameplay and saved-profile evidence remains separate.

**Offline replay.** A brief intervening tooltip before each hover except J reproduced the five timing warnings and the failed primary and Move right checks. Removing those intervening tooltips passed all three controls. Both simulations with no supplied host methods yielded the same missing-reader result. The actual pointer path is unknown.

Stop the J50 protocol here. Retire the two tested method names on these hosts for this setup. Further work needs a source that can distinguish console assignments independently of these display labels.

## J50 manual save simulation

A temporary replay used the editor and HUD scripts from the merged VPK at `191973ae44` in the [live editor fixture](../tests/live_editor.test.js). The model started with Space and J, empty extra fields and no command reader. With two fresh letters entered through **+**, Space or J, it sent no commands before Confirm. Confirm sent one `+in_mantle` bind per letter, with no unbind or native save. Both labels returned after reopening Settings in the same session. Filling slots 3 and 4 separately through **+** also sent each request once.

The four additional cases passed alongside 49 packaged replay cases and 13 [guarded save tests](../tests/guarded_save.test.js). Only the real game can establish whether the new bindings work after a restart. The [earlier Windows save](#windows-test-after-pr-23) used I and L, which already worked.

## J50 Windows save in the Hideout

Before the edit, console queries for O and U returned empty results and the player observed no action from either key. The first restart happened before assignment. After the player assigned O to slot 3 and U to slot 4 through the UI, the Base Settings screenshot showed Space, J, O and U in order on Jump / mantle. The player confirmed that both new keys made the hero jump in the Hideout. This establishes a fresh save for that session. After restarting, the player initially reported losing O and U. The [follow-up](#j50-after-restart) traced this to missing labels.

In the J50 save session, both earlier Steam saves reported 95 bytes. Just before the edit the editor saw only Space and J. It opened at slot 3 and Deadlock interpreted the two requests as scancodes 18 and 24 for `+in_mantle`. The next two Steam saves reported 135 bytes with local slot 0 and last-clouded writes. On reopening, the editor reported O and U in its session cache, while both native prompts still showed only Space and J. The player opened slots 3 and 4 again. The capture ends before shutdown.

A synthetic tab-indented VCFG with LF endings, `config.bindings` and an empty `analogbindings` block grew from 95 to 135 bytes when two more one-letter Jump entries were added. That is consistent with the reported sizes. The file contents and the version selected at launch remain unknown. The [vanilla baseline](vanilla-hideout.md#what-still-needs-attention) also captured two saves during startup.

## J50 after restart

Individual F7 lookups and the reverse lookup showed O, U, I and L assigned to `+in_mantle` for player 0. On another fresh launch, Space, J, I, L, O and U each triggered Jump in the Hideout. O and U had survived alongside the original pair and both older console bindings.

The hovered Jump / mantle row in Base Settings showed Space OR J and the usual **+** add control. The O and U labels seen after Confirm were gone.

## J51 on Mac

The [J51 simulations](../tests/persistence.test.js) cover **+** and both original keys. The [diagnostic](binding-research.md#one-windows-check) prints the live bindings in F7 after extra commands, after Settings closes following an edit, and on Hideout entry.

## J51 on Windows

After installing PR #55 on build 10973, revision 11359682, the player entered the Hideout. The J51 query listed I, L, O and U for player 0 with the same `+in_mantle` command and no slot numbers. All six keys still triggered Jump. The player made no new assignments.

The Settings watcher started and the four-field editor attached without a reported Jump error. With the pointer off the row, Base Settings → Keybinds → Movement showed only Space OR J. Neither editor was opened. This confirmed the missing labels independently of the hovered J50 screenshot.

The `SAVE` and `CLOSED` checkpoints require an extra command during Confirm, so neither was expected here. The 135-byte Steam Remote Storage write for `user_keys.vcfg` and local slot 0 writes do not reveal file contents.

## J52 on Mac

The [storage experiment](slot-memory.md) uses two sample numbers when Settings first becomes visible. The [editor simulations](../tests/slot_editor.test.js) check that a previous sample cannot populate either editor or override an existing owner. The [Windows check](#j52-on-windows) tested durability separately.

## J52 on Windows

On build 10973, revision 11359682, the first Settings visit attached the Jump editor. The native storage API was unavailable, and the bundled page reported a blank navigation without a usable reply. The HTTPS page wrote the synthetic pair and read it back as `NEW 3=85566,4=48558`.

**Passed after a full restart.** On build 10973, revision 11359858, native storage remained unavailable and the bundled page again reported a blank navigation. The HTTPS source returned `FOUND 3=85566,4=48558` with no new write reported. The [page](../src/amk-j52.html) returns FOUND only when the prior record exists. Both values survived in order. The Jump row still reported Space and J with no extras, as expected for a synthetic test. Real label restoration, offline availability and isolation between Steam accounts remain unverified.

## J53 on Mac

The local test combined the existing guarded Confirm path with account-scoped storage. Independent review reproduced late reads during mixed saves, interrupted acknowledgements, account transitions and fast dismissal. The corrected build passed the [regressions](../tests/slot_memory.test.js) with the packaged script and page. Offline Chrome restored ordered keyboard and mouse inputs after a restart, then saved a wheel assignment and read back a subsequent clear on a third launch. This used the extracted HTML. [Browser behavior for file URLs can vary](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

## J53 on Windows

After [PR #57](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/57), the Windows client reported build 10973, revision 11359858 and server 6916. The J53 Settings watcher started, the four-field Jump editor attached and the first storage attempt reported `local=BLANK account=READY`. The merged download at `d87e28ca` matched the reviewed package. The installed Windows bytes were not independently checked.

The local file URL produced a blank navigation without a usable page reply. There is no evidence of an empty record, a write or a restore. Settings resolved an account identifier on that visit. Its stability across restarts and isolation between accounts remain unverified.

## J54 on Mac

The [HTTPS test](confirmed-slots.md) uses the J53 page on GitHub Pages, separate from J52. Skip the two unsuccessful bundled routes. The first Windows check was a passive read with the current account.

In a disposable Chrome profile on Mac, the deployed page read an absent record and acknowledged a synthetic keyboard and mouse pair. A second browser launch recovered that order, replaced it with one wheel direction and cleared both slots. A third launch returned the explicit clear. Each launch showed one request to the fixed page URL. The browser test used an invented account code and supplied the fragment changes directly. It cannot establish delivery in Deadlock or separation of real Steam accounts.

## J54 on Windows

After [PR #58](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/58), Windows build 10973, revision 11359858, server 6916 reported the J54 watcher and four-field Jump editor ready. The download from main at `aa059ec0` matched the reviewed package. The installed bytes were not independently checked.

**Cancel and key selection.** The first Settings read returned `https=EMPTY account=READY`. A draft with 9 and 0 in slots 3 and 4 left the row unchanged. Cancel and reopening through **+** showed Space, J and two empty slots. The console queries for 9 and 0 were empty and neither produced a visible action in the Hideout. The Keybind Map still showed Spectate player 9 and Spectate player 10. Neither was assigned to Jump. Y and H had no highlighted assignments on the Base Settings map, console commands or visible Hideout actions. Hero overrides remain unverified.

**First save and restart.** The extra editor opened at slot 3. Deadlock interpreted two `+in_mantle` requests in order, Y (scancode 28) and H (scancode 11). J54 reported EMPTY then SAVED. Reopening Settings showed **Space OR J OR Y OR H** on one line. A full game restart with the same VPK returned `https=FOUND account=READY`. The row showed the same order before editing. Each of the four displayed keys and the four older console keys triggered Jump individually. Account separation remains untested.

**Requested cleanup.** The player checked I, L, O and U individually in F7. Each returned exactly `+in_mantle`. After the player manually unbound just those four keys, none triggered Jump and all four displayed keys still did. The final log showed a successful `user_keys.vcfg` save at 175 bytes before cleanup and 95 bytes afterward, with no further Jump assignment or label save observed. File sizes cannot verify contents. See [J57 on Windows](#j57-on-windows) for the later Hideout check.

**Restored editors.** Clicking each of Space, J, Y and H selected the corresponding field. Both editors showed all four labels in order and Confirm appeared disabled. The warning fit on one line at 2560 × 1440. With Y or H selected, the two original trash buttons appeared disabled and J was gray. With Space selected in the native dialog, only Space had the outline and cursor, but J stayed bright green. The player confirmed the color persisted across pointer movement, clicks and repeated openings.

## J55 on Mac

The [pinned glyph style](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_ui_keyboard_glyph.css#L443-L456) paints custom keys green inside the glyph layout. This is a likely explanation for the idle color despite the [Jump rule](../src/extra_jump.css#L125-L148). J55 sets the background on the main keyboard face in the native Jump dialog, preserves the original flags and releases the color for conflicts and borrowed recorders. The existing popup watcher follows focus and glyph replacements. The save path and storage page are unchanged.

[Simulations](../tests/native_tint.test.js) cover the keycap overrides and immediate duplicate feedback. [Storage tests](../tests/slot_memory.test.js) cover compatibility in both directions and cancelling a reordered pair after restart. The [Windows result](#j55-on-windows) exposed a gap in this model.

## J55 on Windows

After [PR #59](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/59), the player reported installing J55 and launching Deadlock. The single root VPK at `5d711233` and the download from main matched the reviewed 529,906-byte package. The installed bytes were not independently checked. The J55 watcher started, the four-field editor attached and F7 reported `https=FOUND account=READY` on build 10973, revision 11359858, server 6916. The supplied log showed no Jump script exception, new assignment or label save.

**The color check failed.** The screenshot showed Space, J, Y and H in order in both places. The row showed gray J. In the native dialog Space alone had the outline and cursor, but J was bright green. The player reported that J remained green when switching slots. The log confirms the storage read and cannot tell which panel painted J.

## J56 on Mac

The J55 simulation assumed a direct child named `KeyboardKey`. In a [regression test](../tests/native_idle.test.js), adding a wrapper leaves J readable but defeats the direct lookup. The live hierarchy and possible repainting remain unknown.

For letters, digits, Space and Backspace, J56 displays the existing noninteractive `AMKPrimary` or `AMKSecondary` panel in an idle native Jump field. The [scoped style](../src/idle_keys.css) makes only the native glyph transparent while the copy is visible. The original field handles clicks. Focus, conflicts, icons, mouse inputs and chords retain native rendering. Borrowing a recorder releases the idle display before the extra editor updates its own copies. No layouts, assignment commands or stored records changed.

The [restart simulation](../tests/slot_memory.test.js) opens a J54 record through Space in J56, verifies the four labels and cancels without another save. After a brief delay the native popup logs one pair of display states. In J56, `[Jump] J56 popup=active,copy` means the first field has focus and the second requested its copy. It contains no key names and cannot confirm the rendered color.

## J56 on Windows

After [PR #60](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/60), the player reported installing J56 and launching Deadlock. The single root VPK at `bed43ece` and the download from main matched the reviewed 531,280-byte file. The installed bytes were not independently checked. The player saw Space, J, Y and H in order with Reset. Opening through Space cleared the unwanted green J. The faded keycap behind the cursor turned green when selecting J, Y or H but stayed gray on Space.

## J57 on Mac

J56 returned control of the keycap to the native renderer on focus. That exposed the difference between the default gray Space key and a green custom binding. J57 keeps the existing display copy visible for plain Space during capture. The [focused style](../src/focus_key.css) gives it the same green fill and 5% opacity as the other selected keys. Deadlock still handles the cursor and input. Conflicts and icon keys keep the native display.

The [focus tests](../tests/native_idle.test.js) cover opening through Space, switching to J and back, and releasing the copy for conflicts and the extra editor. The [restart test](../tests/slot_memory.test.js) verifies the saved order and cancellation without a write. The diagnostic `[Jump] J57 popup=focus,copy` indicates which displays were requested without logging key names. The [J57 Windows check](usage.md#j57-windows-check) will establish the actual color.

## J57 on Windows

After [PR #61](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/61) merged, the player reported installing the new VPK and launching Deadlock. The single root VPK at `24fc703` and the download from main matched the reviewed 532,326-byte J57 build. The installed bytes were not independently checked. The [focused Space check](usage.md#j57-windows-check) passed. The player opened Jump through Space and saw a green Space keycap with J, Y and H gray, then clicked Cancel without changing any bindings. This confirms the Space color fix.

The player reported that opening through Space or J left Confirm gray on the first two fields. Selecting either extra field made it green. They requested green Confirm across all four fields unless there is a conflict.

After relaunch, I, L, O and U produced no visible hero action in the Hideout. The [earlier cleanup](#j54-on-windows) held for Jump in this session. This cannot establish whether those keys are used in other contexts.

## J58 on Mac

The native dialog contains two Confirm controls. J58 shows the existing green button from the extra editor while the visible keys are unchanged, including when the game disables its save button during capture. Confirm on an unchanged draft closes the dialog without submitting the original pair, sending commands or updating stored labels. Valid edits still use the existing native or guarded save path.

The [Confirm simulations](../tests/confirm.test.js) cover both native entry points, switching to either extra slot, correction after a conflict, a rejection between samples and an older popup receiving a click. The [storage test](../tests/slot_memory.test.js) checks all four restored slots without additional writes. See the [Windows result](#j58-on-windows) for the visible color.

## J58 on Windows

After [PR #62](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/62) merged, the player reported installing the new VPK and launching Deadlock. The single root VPK at `27d2958` and the download from main matched the reviewed 534,306-byte J58 build. The installed bytes were not independently checked. The player confirmed that Confirm stayed green across Space, J, Y and H when switching slots. This passes the color check. In the next check, the player opened Jump through J and clicked Confirm without editing. The popup closed and the row still showed Space, J, Y and H in order. This verifies the visible result.

The player opened Y in slot 3 and pressed H, duplicating slot 4. Slot 3 showed a faint red H, slot 4 showed a solid red H and Confirm turned gray. The player clicked Cancel and reported that the row returned to normal.

On the next attempt, the player resolved the duplicate by entering Y in slot 4. The draft showed Space, J, H and Y. Both red highlights cleared and Confirm turned green immediately. Cancel restored the normal view. This verified correction within the extra editor.

Opening through J and pressing Y in the original second slot marked both Y keycaps red and turned Confirm gray. Space and H were unaffected. The player canceled and reported that the row returned to normal.

Opening through Y and pressing J in slot 3 marked the original J solid red and the new J faint red. Confirm turned gray. Space and H were unaffected. The player clicked Cancel and reported that everything returned to normal. This covers the same pair in both directions.

Opening through H and pressing W in slot 4 showed a faint red W, a warning naming Move forward and a gray Confirm button. Space, J and Y stayed unchanged. The player canceled and reported that the normal view returned. This covers a visible movement binding.

After opening through Y and clicking its trash icon, the player saw an empty slot 3 with H still in slot 4. Space and J were unchanged and Confirm stayed green. Cancel restored the normal view. This covers a draft only.

In the extra editor opened through Y, clicking the circular Reset beside Cancel left Space and J unchanged, emptied slots 3 and 4, kept Confirm green and turned Reset gray. A second click on the gray Reset closed the menu. The player did not report clicking Confirm. The row and saved state after closing are unverified.

## J59 on Mac

The extra editor already ignores activations of a disabled Reset. A pointer click that skips the button could reach the full-screen backdrop, which dismisses the editor. J59 gives the footer a passive click handler. Reset stays disabled until there is an extra key or warning to clear. Cancel and the backdrop still dismiss the editor. The native popup and the Settings row retain their own Reset behavior.

The [regression test](../tests/slot_memory.test.js) models that click path with restored Y and H. The simulated second click closed J58 and left J59 open. Cancel retained both labels without issuing commands or writing to storage. The compiled layouts and stylesheet match J58. See [J59 on Windows](#j59-on-windows) for the result with a real click.

## J59 on Windows

After [PR #63](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/63) merged, the player reported installing the new VPK and launching Deadlock. The single root VPK at `d610956` and the main download matched the reviewed 534,665-byte J59 package. The installed bytes were not independently checked. The player opened Jump through Y and clicked the popup Reset twice. The second click left the popup open with Space and J unchanged, slots 3 and 4 empty, Reset gray and Confirm green. Cancel restored the original view. This passes the repeated Reset check. The exact path of the click inside the game remains unknown.

The player then opened Jump through H and used its trash button. Only slot 4 became empty. Clicking the dimmed background closed the popup and the row again showed Space, J, Y and H in order. The player chose to keep background clicks equivalent to Cancel in the extra editor.

The player opened Jump through J, clicked H in slot 4 and clicked it again while the cursor was blinking. They noticed a brief flash on the second click, possibly across the whole popup. Scrolling down then showed a wheel-down icon and a conflict with **Move Hideout Camera Out**. Space, J and Y were unchanged. Cancel restored the normal view. This checks capture and a known conflict. No wheel assignment was saved.

## J60 on Mac

The [pinned popup styles](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/citadel_popup_keybind.css#L89-L142) animate the outer panel, its background and shadow on opening. J59 changed classes on that outer panel when borrowing a native input field. In a replay of the packaged scripts, the first click released the native listener and each draft clear took 50 ms. On the second click, J59 briefly hid all four key labels and dropped the selected cursor while waiting for capture. J60 kept all four labels visible and the cursor active in the same replay. These changes are possible sources of the flash. The simulation cannot show whether the game replayed the opening animation.

J60 keeps the changing classes and temporary controls inside the native popup’s content panel. It reuses visible key labels and preserves the selection when the player clicks the same extra field again. Moving to a different field still waits for a working listener. A delayed focus retry stops if a newer Jump popup has opened. The game still owns the original bindings and their validation. The extra editor retains background cancellation.

The [popup tests](../tests/popup_capture.test.js) cover both original entry points, a delayed or refused capture, focus loss during a press, changing slots, replacing a popup, the wheel-down conflict, cancellation and confirmation. The [Windows check](usage.md#j60-windows-check) isolates the second click before any wheel input.

## J60 on Windows

[PR #64](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/64) merged at `869dc97`. The main download matched the reviewed J60 package. On build 10973, revision 11359858, the player reported a very brief flash across the whole popup on the second click on H after opening through J. The flash came before any wheel input. This was the final dedicated Windows flicker check.

F7 showed the J60 watcher, editor attachment, an HTTPS record found for a ready account, then `popup=copy,active` and one listening message for slot 4. Replaying the packaged script produced that sequence when the original listener released on the first click and the second click requested native capture. Keeping the listener active produced two listening messages. The log supports the first sequence but cannot establish what the game rendered.

## J61 on Mac

The [native style](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/citadel_popup_keybind.css#L89-L142) applies a 0.25-second opening animation to the popup, its paper and shadow. When the native Jump popup first lends a field to the extra slots, J61 [disables that animation](../src/steady_capture.css) on those three panels before the controls change. Ordinary opening, field highlights, closing transitions and the separate extra editor keep their existing styles. An immediate switch during opening could shorten the reveal.

[Popup tests](../tests/popup_capture.test.js) check when the marker takes effect. [Package tests](../tests/test_build.py) compare the compiled rules and scripts to J60. The cause and visual outcome remain unverified. This is the final flicker adjustment. Continue with [wheel-up capture](usage.md#j61-windows-check) and Cancel.

## J61 on Windows

[PR #65](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/pull/65) merged at `bc041c4`. The main download matched the reviewed J61 package. The player reported installing it and launching Deadlock. The wheel-up preview in slot 3 showed **Move Hideout camera in**. The screenshot shows Space, J and H unchanged, a selected field with a very faint red wheel icon and a disabled Confirm button. This establishes capture and conflict feedback only.

The [selected keycap rule](../src/extra_jump.css) applies 5% opacity to the whole keycap, including the nested mouse icon. The player wants the wheel-up icon at full opacity. Finish the J61 tests before starting a fresh branch from verified main. Preserve the existing keyboard fade and conflict checks.

The slot 3 middle-button preview after selecting Y twice showed a faint red icon. The conflict list included **Alternate cast**, **In-world Ping (Long Hold) Chat Wheel** and **Avoid hero**. Confirm appeared disabled. Space, J and H were unchanged in the popup. In a separate preview opened through Space, the player selected Y once and pressed the middle mouse button. Y stayed unchanged. This reproduces the missed input in slot 3 on that path.

In a local simulation with the original listener released on the first click, one click on Y focused the text entry. Selecting Y twice started native capture. In both cases, pressing H produced duplicate H labels and disabled Confirm. Cancel kept Y and H without a command or native save. This held for both original entry points.

On Windows, the player opened Jump through Space, clicked Y once and pressed H. Slot 3 showed a faint red H, slot 4 a solid red H and Confirm turned gray. Cancel restored the normal view. The same first click that missed middle mouse accepted keyboard input and caught the duplicate.

The player saw a faint Mouse 4 icon in slot 3, a **Dash** conflict and a gray Confirm button. Cancel restored the normal view. The player also reported that all their other side buttons registered. Individual conflict names for those buttons were not reported.

In a J61 simulation, opening through J and pressing Y flagged slots 2 and 3. Selecting slot 3 once and pressing J kept the pending edit in slot 2. The draft showed Space, Y, J, H with no red keys and Confirm enabled. Cancel issued no commands or native saves and kept the stored Y and H labels. The player confirmed the same sequence on Windows. Both Y keys turned red, then the highlights cleared and Confirm turned green with Space, Y, J, H in order. Cancel restored the normal view. No swap was saved.

With slot 3 edited first, a local J61 simulation gave different Confirm states for the same corrected draft. When the original listener released on the first click, Confirm became enabled. When the mod borrowed that listener for extra capture, the original pair was preview-only and Confirm stayed disabled. Both simulations cleared the duplicate highlights, showed Space, Y, J, H and kept the stored extras on Cancel without a command or native save. The player reported that the reverse preview worked except for the faint J in slot 3. They want that captured key as readable as the two originals. No saved swap or gameplay change was verified.

The [extra slot handler](../src/extra_jump.js#L1446) can focus a keyboard field first to protect pending edits to the original pair. Selecting the same slot again can start native mouse and wheel capture. The player wants slots 3 and 4 to accept keyboard, mouse and wheel on the first click, like the original pair. Include this with full-opacity mouse and wheel icons in the next PR. Preserve pending native edits, Cancel and conflict blocking.

## J62 on Mac

In the popup opened through an original key, [one click](../tests/one_click.test.js) on an extra field now requests native capture when the original pair is untouched. When the first listener releases, the editor normally borrows the secondary draft and keeps the primary intact. If the listener stays active, the editor retains the existing two-recorder path. Both paths block the original save action during temporary capture. Pending original edits keep keyboard input, as do the separate **+** and direct extra-key editor.

When the real pair matches again, the editor can return control to the original fields. A fresh, explicitly requested edit of slot 2 can also return control if the primary is intact. The tests cover hidden slot 2 after clearing its draft, stale input before focus loss, native refusal, both J/Y swap directions and Cancel. A temporary value alone cannot authorize a native save. Some mixed changes remain previews. A native rejection without a recognizable glyph can show **Unsupported key**. The editor does not infer the attempted key.

[Feedback rules](../src/capture_feedback.css) keep mouse and wheel icons and conflicting keys at full opacity in slots 3 and 4. The green fade on a waiting keyboard field stays in place. There are no new layout overrides, input registrations, gameplay commands or changes to the storage protocol. [The first Windows check](usage.md#j62-windows-check) tests actual input delivery and visibility. Mac checks cannot establish either.

## What remains open

The [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml#L20-L50) shows two capture slots in [client version 6913](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf).

J54 restored four labels on this profile. Remembered labels alone cannot establish that Jump still owns a key. See the [remaining validation gates](confirmed-slots.md#validation-gates-for-development) before enabling more actions.

## J63 on Mac

J62 merged at `d36b2eb`. J63 keeps direct Jump commands and the same storage page. The player accepted warning about hidden console assignments. Both editors name keys at risk of replacement or removal. The Settings editor disarms capture on clicks in read-only slots 1 and 2. The native popup retains both original entry points.

Simulations cover cancellation, order-only changes, a later known owner, failed dispatch with two attempted keys and account changes. A request can still fail silently. An unseen command may be replaced or cleared, and a restored label may disappear while Jump remains active. The [Windows preview](usage.md#j63-windows-check) needs no save. J61 remains the latest Windows evidence.

## J64 on Mac

J63 merged at `407fbfb`. The player asked for explicit removal after seeing the warning that Y might still jump. That warning alone does not establish what happened in game. J64 keeps direct binds, warns about console bindings in both editors and permits Confirm to unbind dropped restored extras. Trash and Reset stage changes. Known conflicts still block removal. An unseen newer console command can be lost.

Mac simulations covered both original entry points and the extra editor, late conflicts, replacement order and interrupted Reset without replay. The [Windows check](usage.md#j64-windows-check) is pending.

## J64 on Windows

After PR #68, single removal compacted H into slot 3. Reset cleared both extras and both changes persisted after restart. Direct replacement, adding two keys, Cancel, reordering, duplicates and conflict recovery passed. The player corrected the initial middle mouse report. Middle mouse and wheel up registered in slot 3. Mouse 4 in slot 4 showed a clear red Dash conflict, then wheel down showed Move Hideout Camera Out and Y cleared the warning.

Swapping native J with extra Y survived restart as Space, Y, H, J. Removing extra J worked. Replacing native Y with J left Y jumping despite its absence from the row. The console returned `+in_mantle` for Y. After putting Y back into slot 2 and manually running `unbind y`, Y still jumped. After restart its console command was empty and Y still worked. Replacing Y with J now stopped Y from jumping. Final order was Space, J, H, empty.

## J65 on Mac

Based on main `246c635`. J65 waits for the native row before requesting console cleanup for a tracked extra moving into that row. The J64 and J65 simulations compare command order for the same swap. Interrupted commands do not replay on reopen. The extra editors keep native blink timing and position the caret beside a filled key. [Windows verification](usage.md#j65-windows-check) is pending.

## J65 on Windows

After swapping J and Y the player saw Space, Y, H, J. All four worked and the Y console binding was empty before and after restarting. Removing J from slot 4 and replacing native Y with J left Space, J and H working and Y inactive. Slot 4 was empty. The player chose slots 1 and 2 as the visual reference for every key state.

## J66 on Mac

Based on main `7d4a978`. The pinned [native popup](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/citadel_popup_keybind.css#L535-L586) centers the 1.5px green cursor. The key fades separately. J66 removes the extra offset and full-opacity exceptions. The J65 binding logic stays in place. [Rendered comparison](usage.md#j66-windows-check) pending.

## J66 on Windows

After merging PR #70, the player installed J66 and reported that “Unsupported key” appeared when clicking away from slot 3 and stayed visible. The player paused the cursor comparison. The exact native input event is unknown.

## J67 on Mac

Based on main `5aaffb3`. The [navigation tests](../tests/capture_navigation.test.js) reproduce the J66 warning by delivering a left click to the temporary recorder before slot 4 activates. J67 treats that click as navigation and waits for a pending field switch before acting on an unidentified rejection. Tests also cover an interrupted click, genuine rejections, conflicts and Cancel. The [Windows check](usage.md#j67-windows-check) is pending.

## J67 on Windows

The warning no longer stuck when leaving slot 3. From either opening key, clicking J once while slot 4 was listening gave no cursor or Y input. The same happened directly from slot 3. The single-click console trace ended at slot 4 without a slot 2 start. The two-click trace reached slot 2. Returning to Space worked. After entering Y in slot 4, one click on J accepted H and both Hs turned red.

Both extra letters matched the native cursor position, blink speed, color and opacity. Mouse 4 registered immediately, its red icon faded and recovered, the Dash warning stayed readable and Confirm remained disabled. F1 showed “Unsupported key” with no identifying keycap. A valid Y replacement cleared the warning and enabled Confirm. The **+** editor captured Y immediately when opened, matched the visuals and ignored Y after clicking read-only J. The player cancelled the previews.

## J68 on Mac

Based on main `4c757a0`. The [slot 2 simulations](../tests/secondary_return.test.js) reproduce the missed activation when the recorder consumes a click. The exact Windows event order is unknown. J68 puts the slot 2 click target beside the native recorder, keeps the original activation action and handles a missing or late activation. The [rejection tests](../tests/rejected_key.test.js) cover a visible F1, delayed and missing labels, correction, cancellation and clearing. A missing label cannot identify a key. See [J68 on Windows](#j68-on-windows).

## J68 on Windows

Starting with Space, J, H and an empty fourth slot, opening through Space and switching from either extra field to J took one click. Y replaced J while H stayed in slot 3. Opening through J also worked from slot 4. Hovering over J while pressing Mouse 4 kept the Dash conflict on slot 4. F1 appeared as a readable red keycap in slot 3. In slot 4 its warning persisted across a field switch, then cleared on replacement with Y. The player cancelled those previews.

Through **+**, slot 4 started listening, but clicking J left no cursor on J and Y entered neither field. The separate Settings editor could only show the original keys. The player requested one native editor from every entry point.

## J69 on Mac

Based on main `470a1f9`. [Earlier Windows attempts](#windows-test-after-pr-7) logged requests without opening a dialog. J69 keeps the real Jump binder, removes the second Settings editor and passes a one-use slot request to **Bind Hotkey**. [Entry tests](../tests/jump_entry.test.js) model normal, missing and delayed activation, cancellation, a retained listener and the return from **+** to J. They cannot prove that the game delivers the click to its native handler. The [first Windows check](usage.md#j69-windows-check) uses Cancel.
