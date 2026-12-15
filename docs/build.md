# Building the Jump prototype

Use Python 3.11 or newer, Node.js 20 or newer and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put the matching Modlock executable on your PATH, or set `MODLOCK` to its absolute path. The build also accepts `.tools/modlock` on macOS and Linux.

From the repository root run

```sh
node --test tests/jump.test.js
python3 tools/build.py
```

The build downloads one [pinned settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410) into `build/reference/` and checks its SHA-256. Only the first build needs network access. The build writes `add-more-keybinds-jump.vpk` to the repository root.

## How the editor works

- The layout calls Jump `MantleBinder`. The build keeps it intact and adds the extra row immediately after it. The picker sits at the end of the popup so it can cover the settings list without shifting other rows.
- `src/extra_jump.js` generates a small keyboard, captures text only in its input, checks visible native glyphs, and stores two labels on the top-level panel. The cache contains key names only. It never replays binds when the menu opens.
- **Confirm bind** and **Confirm clear** send an allowlisted command via `CitadelConCommand`. A [community mod example](https://github.com/Tangerie/deadlock_mods/blob/5b1cdf2475c92eb81c756901a585172d7b16a9f2/.shared/chat.ts#L85-L89) uses that event for chat. We still need to test whether the game accepts binding changes from this event.
- [Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles the three resources. The build decompiles them again, compares every XML element and attribute, checks the JavaScript and looks for the editor styles.

## Verification after updates

1. Compare the new tracker revision and `game/citadel/steam.inf` against the target game. Review changes to the settings layout, keyboard glyphs and movement actions.
2. Update `REV` and `DIGEST` in `tools/build.py` only after reviewing the upstream XML. Replace the cached reference with the matching file.
3. Run the tests and build twice. Check that the SHA-256 values agree. [Source 2 Viewer CLI](https://s2v.app/ValveResourceFormat/guides/command-line.html) can independently verify the archive with `--vpk_verify` and decompile all three files with `-d -o`.
4. Run the [in-game checks](usage.md#verify-that-the-editor-works) on Windows, including the restart and conflict cases in the [test history](history.md). The Node tests model UI events and cannot confirm client behavior.
