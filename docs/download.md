# Download and rollback

[**Download add-more-keybinds-jump-guarded.vpk from main**](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-guarded.vpk)

The J48 test build uses Deadlock client 6913 layouts. It checks known conflicts again before saving. [On Windows](history.md#windows-test-after-pr-48), both extra fields were blank on first open. **Only choose unused keys.** A hidden console binding can still work and a new assignment may overwrite it.

## Install one copy

Follow the [manual install](../README.md#install-on-windows) from main. Keep the previous file outside the game folders for rollback. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), remove the manual copy first, then use **Mods Library → Add Local Mod**, enable the VPK and choose **Launch modded**.

Another mod replacing `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may interfere with the HUD or editor.

## Roll back

Close Deadlock and replace the J48 package with your last working copy. The [archived standard editor](../archive/add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. Switching packages leaves saved assignments in place. See [changing or clearing a key](usage.md#change-or-remove-a-key).
