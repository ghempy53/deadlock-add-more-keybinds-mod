# Building the Jump prototype

Use Python 3.11 or newer, Node.js 20 or newer and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, set `MODLOCK` to its absolute path, or use `.tools/modlock` on macOS or Linux.

Run both commands from the repository root.

```sh
node --test tests/*.test.js
python3 tools/build.py
```

The build downloads the pinned [settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410), [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml) and [console layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/panorama/layout/console.xml) if missing from `build/reference/`. It verifies their SHA-256 hashes and writes `add-more-keybinds-jump.vpk` to the repository root.

## How it works

- The [stock row](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml) hides its add control when both original keys are assigned. The extra plus shares the second key's container, after any assigned extra keys. It appears on hover while an extra slot is free.
- Clicking **+** or an assigned extra key opens `src/row-editor.xml` directly inside Settings. The editor sits outside the scrolling settings body so it cannot stretch the row. It uses the same field template as the native dialog. The script checks keyboard focus before showing a cursor, reads letters, digits and Space from a text entry and requests mouse buttons 3–5 on that entry alone.
- `src/editor.xml` adds two fields to Bind Hotkey. The script reuses whichever native field is already listening or requests the [game's capture event](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml#L20-L76). It watches both native keys for a changed value. A lost cursor alone cannot copy a stale key. The display uses the game's [keycap structure](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_glyph.xml) and stylesheet with explicit text or mouse icons.
- Selecting an extra field locks the original pair and disables native Confirm before capture. A matching Confirm button sends only changed extra keys through `CitadelConCommand` and dismisses the temporary native draft through the same event as Cancel. Mixed edits require reopening the dialog. The Node tests simulate the game events. Verify capture, dismissal and the original keys in Deadlock after each change.

## Automatic lookup

Settings sends a request to the console layout when it loads and when the pointer returns to Jump after five seconds. The console script temporarily listens for output on its own panels, then acknowledges the request. Only then does Settings issue the read-only `key_findbinding +in_mantle` query between unique markers.

The reply contains up to four distinct supported key names from direct Player 0 Jump bindings. Settings excludes the two native keys and displays up to two extras. It ignores stale replies and protects open drafts. The console script removes its temporary handlers after the end marker or one second. It never reads console history or player files.

Cross-panel event delivery still needs a Windows test. If no reply arrives, the mod retains known session labels. The tests simulate both scripts in separate contexts and replay the I and L output observed in F7.

## Package checks

[Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles six resources into a single VPK. The build verifies the file list, compares the three decompiled layouts and two scripts with their inputs, and checks the CSS selectors.

## After a game update

Compare all three layouts and the Jump action against the new client. Update `REV`, the hashes in `LAYOUTS` and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
