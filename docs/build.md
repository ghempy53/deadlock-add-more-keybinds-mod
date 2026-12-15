# Building the Jump prototype

Use Python 3.11 or newer, Node.js 20 or newer and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, set `MODLOCK` to its absolute path, or use `.tools/modlock` on macOS or Linux.

Run both commands from the repository root.

```sh
node --test tests/jump.test.js tests/sync.test.js
python3 tools/build.py
```

The build downloads the pinned [settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410) and [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml) if missing from `build/reference/`. It verifies their SHA-256 hashes and writes `add-more-keybinds-jump.vpk` to the repository root.

## How it works

- The [stock row](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml) hides its add control when both original keys are assigned. The extra plus shares the second key's container, after any assigned extra keys. It appears on hover while an extra slot is free. The plus contains a [compact native binder](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud_hero_testing.xml#L404-L407) for Mantle. The press records the requested field for up to one second. If the native popup has not appeared 150 ms after release, the script tries the original primary key housing once.
- `src/editor.xml` adds two fields to Bind Hotkey. The script reuses whichever native field is already listening or requests the [game's capture event](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml#L20-L76). It watches both native keys for a changed value. A lost cursor alone cannot copy a stale key. The display uses the game's [keycap structure](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_glyph.xml) and stylesheet with explicit text or mouse icons.
- Selecting an extra field locks the original pair and disables native Confirm before capture. A matching Confirm button sends only changed extra keys through `CitadelConCommand` and dismisses the temporary native draft through the same event as Cancel. Mixed edits require reopening the dialog. The Node tests simulate the game events. Verify capture, dismissal and the original keys in Deadlock after each change.
- On Settings load and on subsequent hovers at least five seconds apart, the script checks for a readable [console panel](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/panorama/layout/console.xml#L9-L18) or console events. If available, it brackets a [key_findbinding](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/commands.txt#L2554-L2558) query with unique markers and waits up to 300 ms. Only direct Player 0 assignments to `+in_mantle` qualify. The first two distinct supported extra keys fill fields 3 and 4, preserving known slot order for the session. No key changes are sent during lookup.
- When the live query is unavailable, the script checks for a KeyValues reader to seed an empty session from the player’s key configuration. The console events, text property and file reader are experimental. The Windows F7 result confirms the output format only. If these interfaces are unavailable, existing session labels remain in place. The script logs a short `[Jump]` diagnostic. Tests in `tests/sync.test.js` simulate each source and missing data. They cannot establish which sources Deadlock exposes to Settings.
- [Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles four resources. The build checks the archive listing, decompiles both layouts and compares their structure, checks the JavaScript and looks for the expected CSS selectors.

## After a game update

Compare both layouts and the Jump action against the new client. Update `REV`, both hashes in `LAYOUTS` and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
