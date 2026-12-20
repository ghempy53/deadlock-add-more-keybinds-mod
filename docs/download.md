# Download

[**Download add-more-keybinds-jump-guarded.vpk**](../add-more-keybinds-jump-guarded.vpk?raw=true)

This J48 test build uses the layouts from Deadlock client 6913. It checks for known conflicts again before saving. It checks whether the game exposes existing console assignments for **Jump / mantle** and can preview them in slots 3 and 4. Automatic detection still needs in-game verification. A blank slot can have a working key.

## Install the test build

1. Close Deadlock and move the previous Jump VPK outside the loaded folder.
2. Install only the file above using your usual method. For a manual install, keep the numbered filename you already use in `game\citadel\addons`.
3. Start Deadlock and follow the [Hideout check](binding-research.md#one-windows-check) before editing any keys.

A second mod replacing `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may prevent the test from working. To roll back, close the game and replace the test file with the [standard editor](../archive/add-more-keybinds-jump.vpk?raw=true). [Older experiments](../archive/README.md) remain available for comparison.
