# Building the Jump prototype

Use Python 3.11 or newer, Node.js 20 or newer and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, set `MODLOCK` to its absolute path, or use `.tools/modlock` on macOS or Linux.

Run both commands from the repository root.

```sh
node --test tests/*.test.js
python3 tools/build.py
```

The build downloads the pinned [settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410) and [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml) if missing from `build/reference/`. It verifies their SHA-256 hashes and writes `add-more-keybinds-jump.vpk` to the repository root.

## How it works

- The [stock row](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml) hides its add control when both original keys are assigned. The extra plus shares the second key's container, after any assigned extra keys. It appears on hover while an extra slot is free.
- Clicking **+** or an assigned extra key opens `src/row-editor.xml` directly inside Settings. The editor sits outside the scrolling settings body so it cannot stretch the row. It uses the same field template as the native dialog. The script checks keyboard focus before showing a cursor and reads letters, digits and Space from a text entry. The original dialog handles mouse input.
- `src/editor.xml` adds two fields to Bind Hotkey. The script reuses whichever native field is already listening or requests the [game's capture event](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml#L20-L76). It watches both native keys for a changed value. A lost cursor alone cannot copy a stale key. The display uses the game's [keycap structure](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_glyph.xml) and stylesheet with explicit text or mouse icons.
- Selecting an extra field locks the original pair and disables native Confirm before capture. Before recording another key, the script asks the popup to clear only the temporary key it just captured. This uses the popup's own Clear button event. A late or ignored clear switches the next capture to the same keyboard input as **+**. That input accepts letters, digits and Space. Verify that Cancel preserves the original pair on Windows.
- Both editors check duplicates in the draft. Rejected input and keys outside the supported set use the selected field's existing warning label. Unsupported input leaves the prior draft intact and blocks Confirm across field changes. Losing focus alone never counts as a rejection.
- The Jump popup groups each keycap with the game's blinking cursor. The cursor follows the width of a filled key, including a mouse icon or red conflict. An empty field centers the cursor. The hidden text entry uses a one-character placeholder so Backspace clears only the selected draft.
- The native recorder can assign Backspace as a key. The script looks for a newly captured, unmodified Backspace label after capture stops. In an original field it invokes the game's Clear action and waits for a stable vacancy before restarting capture. If the remaining key moves into slot 1, capture resumes in slot 2. Unrecognized glyphs, rejected input and a changed neighboring key prevent this automatic clear.
- In an extra field, Backspace clears only the extra draft and restarts capture. If the game signals a conflict before its keycap changes, the recorder waits several frames for the new key. If no key arrives, the warning and Backspace still work without showing a stale keycap.
- Confirm sends only changed extra keys through `CitadelConCommand` and dismisses the temporary native draft through the same event as Cancel. Mixed edits require reopening the dialog.

## Standard package checks

The mod only loads its script in the two settings layouts. Two noninteractive Mantle prompts sit outside the row. One is collapsed. The second requests multiple keys and can lay out at zero opacity. The first eligible hover logs one `[Jump] Keys` line comparing their keyboard labels. A tilde marks hidden labels, a question mark indicates unsupported input and a dash means empty. This check sends no commands and adds no console or input listeners.

Both named glyphs must match the native pair before any extra keys count. Conflicting extra lists are never combined. In the [PR #13 Windows test](history.md#windows-test-after-pr-13), both prompts supplied only the native pair, leaving the editor dependent on keys confirmed in this session. The [Keybind Map](history.md#windows-test-after-pr-12) also missed the console bindings. Tests that supply additional glyphs simulate how the editor would handle them.

Only confirming a changed extra binding sends a command to the game. The script compares the observed keys again before saving and stops if they changed. It cannot check changes that the game never exposes to Settings.

[Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles four resources into a single VPK. The build checks an independent list of allowed paths, the script includes, the structure of both decompiled layouts, the JavaScript and the expected CSS selectors. The [launch regression](history.md#windows-test-after-pr-8) shows why package checks also need a Windows launch test.

## Automatic lookup experiment

`python3 tools/build.py --binding-check` builds **add-more-keybinds-jump-check.vpk** separately. Only its Settings JavaScript changes. The stock Settings layout starts hidden. The check waits for `SettingsPopupVisible` or a Jump hover, then asks for `key_findbinding +in_mantle` between unique echo markers. It tries the Panorama `JSConsoleOutput` event and existing console panels reachable from Settings, in addition to the two unhandled events tried in PR #7. It never loads a script in the console, opens F7 or reads console history.

Each read has a 400 ms response window. Only two matching, complete replies can seed the existing extra fields. Opening an editor mid-query prevents changes to the draft. Removing a discovered binding requires a fresh check on Confirm. The package cannot verify whether a key belongs to another command that the Jump query does not list.

The [Windows test after PR #16](history.md#windows-test-after-pr-16) printed two Jump assignments in F7. All four queue notifications arrived without arguments. The experimental build now checks several independent sources during the same short window.

- Look for existing output panels in the current and parent layouts. Check fresh event arguments, the queue callback receiver's own message fields and the return value of the exact query separately. A returned string must contain only complete player 0 Jump assignments. Each event recipient must see a complete frame on one channel.
- Render the game's [Jump tutorial](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L5278) and Mantle hints in temporary invisible labels outside the row. Compare the current action with the first-key and default-action controls. Try three speculative raw-command formats with matching unassigned controls. Single-key text results, hidden or partial glyphs, unresolved tokens and translated sentences cannot fill either slot. The labels are removed after each sample or cancellation.
- If Settings exposes a KeyValues reader, check only the two player key file names and their binding tables. The player-supplied file used `config.bindings`. PR #7 found no such reader on Windows.
- Print the current `citadel_use_ui_keybindings` value to F7 by querying its name once. The experiment never changes this setting.

All complete sources must agree, and the same source must return the same supported keys twice. A native conflict, changed pair or open editor prevents automatic population. File and hint data can be stale. Removing an automatically detected key requires two matching live command replies from a common source on Confirm. Without live verification the edit stays open and no commands change bindings.

### Reading a J17 log

Hover Jump once with F7 closed, wait two seconds and open F7. The game prints the engine assignments between unique `AMK_` markers. No console input or saved change is required. In the [Windows test after PR #17](history.md#windows-test-after-pr-17), the player saw both assignments in F7 and neither reached Settings. Successful reader tests are simulations.

| Log line | Evidence |
| --- | --- |
| `[Jump] J17 start` and `hover` | Discovery or removal check, original pair and number of known extras on hover |
| `[Jump] Lookup` | Listener and callback counts, argument and receiver types, text counts and recognized frame boundaries |
| `[Jump] J17 targets` and `api` | Reachable console panel scopes and candidate method names on Settings, the binder, keyboard and game APIs. Discovery never calls unknown methods. |
| `[Jump] J17 pass` | Command return type, localized and rendered hint results, unassigned controls, available binding tables and each complete reply |
| `[Jump] J17 done` | `found-2` means both fields populated. `no-reply` means no reader supplied a complete answer. `disagreement` and `changed` discard uncertain results. |
| `[Jump] Conflict` and `[Jump] Draft` | Focus, availability of the keycap and Backspace clearing the selected extra slot |
| `[Jump] Backspace requested` and `[Jump] Requested capture` | Original slot sent to Clear and the vacancy selected for recapture |

Only the experimental package runs the lookup. The two builds share the same editing behavior, popup layouts and stylesheet. Keep raw logs and player identifiers out of commits.

## After a game update

Compare both layouts and the Jump action against the new client. Update `REV`, the hashes in `LAYOUTS` and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
