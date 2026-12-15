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
- Both editors check duplicates in the draft. Rejected input and keys outside the supported set use the selected field's existing warning label. The draft retains the prior key and Confirm stays blocked across field changes. The text entry can retry immediately. Losing focus alone never counts as a rejection.
- Confirm sends only changed extra keys through `CitadelConCommand` and dismisses the temporary native draft through the same event as Cancel. Mixed edits require reopening the dialog.

## Standard package checks

The mod only loads its script in the two settings layouts. Two noninteractive Mantle prompts sit outside the row. One is collapsed. The second requests multiple keys and can lay out at zero opacity. The first eligible hover logs one `[Jump] Keys` line comparing their keyboard labels. A tilde marks hidden labels, a question mark indicates unsupported input and a dash means empty. This check sends no commands and adds no console or input listeners.

Both named glyphs must match the native pair before any extra keys count. Conflicting extra lists are never combined. In the [PR #13 Windows test](history.md#windows-test-after-pr-13), both prompts supplied only the native pair, leaving the editor dependent on keys confirmed in this session. The [Keybind Map](history.md#windows-test-after-pr-12) also missed the console bindings. Tests that supply additional glyphs simulate how the editor would handle them.

Only confirming a changed extra binding sends a command to the game. The script compares the observed keys again before saving and stops if they changed. It cannot check changes that the game never exposes to Settings.

[Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles four resources into a single VPK. The build checks an independent list of allowed paths, the script includes, the structure of both decompiled layouts, the JavaScript and the expected CSS selectors. The [launch regression](history.md#windows-test-after-pr-8) shows why package checks also need a Windows launch test.

## Automatic lookup experiment

`python3 tools/build.py --binding-check` builds **add-more-keybinds-jump-check.vpk** separately. Only its Settings JavaScript changes. The stock Settings layout starts hidden. The check waits for `SettingsPopupVisible` or a Jump hover, then asks for `key_findbinding +in_mantle` between unique echo markers. It tries the Panorama `JSConsoleOutput` event and existing console panels reachable from Settings, in addition to the two unhandled events tried in PR #7. It never loads a script in the console, opens F7 or reads console history.

Each read has a 400 ms response window. Only two matching, complete replies can seed the existing extra fields. Opening an editor mid-query prevents changes to the draft. Removing a discovered binding requires a fresh check on Confirm. The package cannot verify whether a key belongs to another command that the Jump query does not list.

The [PR #14 test](history.md#windows-test-after-pr-14) saw four queue callbacks. The follow-up checks plain strings and the queue's own string data fields named `text` or `message`, without calling getters. It accepts console color codes at line boundaries and requires the same argument position and field throughout each reply. Callback counts never populate a slot.

The one-line `[Jump] Lookup` report includes the result, reachable panels, listener and callback counts, and candidate API names. It summarizes queue delivery without printing console text.

| Field | Meaning |
| --- | --- |
| `queueArgs` | Up to four argument type combinations. `none` means a callback passed no arguments. A dash means no callback. |
| `queueText` | Number of nonempty strings examined within the size limit, including metadata. |
| `queueHits` | Lines containing the current start marker, command or end marker, in that order. |
| `queueParsed` | Accepted start markers, binding rows and end markers, summed across reads. |

A `no-reply` result means the script recognized no complete reply. It says nothing about whether the keys work. Tests simulate delivery, which still needs a Windows check.

For a private test, use only the check package in place of the usual Jump VPK. Open Movement with F7 closed and look at Jump before editing. After two seconds, the previously verified setup should show Space, J, I and L. If it still shows just Space and J, the single lookup line is enough to identify the next lead. Leave the bindings unchanged.

## After a game update

Compare both layouts and the Jump action against the new client. Update `REV`, the hashes in `LAYOUTS` and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
