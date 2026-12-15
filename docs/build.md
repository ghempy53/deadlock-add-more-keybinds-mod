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
- Selecting an extra field locks the original pair and disables native Confirm before capture. A matching Confirm button sends only changed extra keys through `CitadelConCommand` and dismisses the temporary native draft through the same event as Cancel. Mixed edits require reopening the dialog. The Node tests simulate the game events. Verify capture, dismissal and the original keys in Deadlock after each change.

## Startup and package checks

The mod only loads its script in the two settings layouts. Opening Settings or hovering over Jump leaves the engine console and input registrations alone. A collapsed `CitadelBinding` for Mantle sits outside the row. The script checks its keyboard glyphs when Settings loads, on hover and when opening the editor. Both named glyphs must match the native pair before any additional keys can be displayed. With only two glyphs the editor relies on keys confirmed during the current session. The [Windows history](history.md#windows-test-after-pr-9) explains the limit of this check.

Only confirming a changed extra binding sends a command to the game. The script compares the observed keys again before saving and stops if they changed. It cannot check changes that the game never exposes to Settings.

[Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles four resources into a single VPK. The build checks an independent list of allowed paths, the script includes, the structure of both decompiled layouts, the JavaScript and the expected CSS selectors. The [launch regression](history.md#windows-test-after-pr-8) shows why package checks also need a Windows launch test.

## After a game update

Compare both layouts and the Jump action against the new client. Update `REV`, the hashes in `LAYOUTS` and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
