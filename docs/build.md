# Building the Jump prototype

Use Python 3.11 or newer, Node.js 20 or newer and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, set `MODLOCK` to its absolute path, or use `.tools/modlock` on macOS or Linux.

Run both commands from the repository root.

```sh
node --test tests/jump.test.js
python3 tools/build.py
```

The build downloads the pinned [settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410) and [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml) if missing from `build/reference/`. It verifies their SHA-256 hashes and writes `add-more-keybinds-jump.vpk` to the repository root.

## How it works

- `src/jump-row.xml` adds two buttons to the [Jump row](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml). Assigned keys come first, then the [hover-only plus buttons](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/popup_settings.css#L2653-L2723) and Reset.
- A click requests the existing Bind Hotkey dialog using [Panorama's Activated event](https://github.com/Predi-i/Deadlock-UI-Mods/blob/f908abd80e4a95e84f95b93f15b20bf5fc8f9fe1/Commend-Everyone-Button/panorama/scripts/auto_commend.js#L157). If neither native control opens the dialog, the selected slot accepts text directly. Only Enter commits an inline edit.
- `src/editor.xml` puts a [TextEntry](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_shop_filters.xml#L57) over each extra field. The cursor follows focus. The script reads letters from the text change event, checks conflicts and stages changes. **Confirm** sends the changed commands through `CitadelConCommand`. **Cancel** discards the draft.
- Labels live on the root panel for the UI session. The script cannot read saved console bindings or verify whether the game accepted a command.
- [Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles four resources. The build checks the archive listing, decompiles both layouts and compares their structure, checks the JavaScript and looks for the expected CSS selectors.

## After a game update

Compare both layouts and the Jump action against the new client. Update `REV`, both hashes in `LAYOUTS` and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
