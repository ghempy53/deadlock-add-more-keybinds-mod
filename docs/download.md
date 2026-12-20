# Download and rollback

[**Download add-more-keybinds-jump-map-controls.vpk from main**](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-map-controls.vpk)

J50 is a private test build for Deadlock client 6913. The [map observer](keybind-map.md#live-experiment) reads generated key controls and tooltip rows for the [Windows check](binding-research.md#one-windows-check). It never changes the editor or your bindings.

J50 keeps the checks for known conflicts. [J48 on Windows](history.md#windows-test-after-pr-48) showed blank extra fields on first open. **Only choose unused keys.** A hidden console binding can still work and a new assignment may overwrite it.

## Install one copy

Follow the [manual install](../README.md#install-on-windows) from main. Keep the previous file outside the game folders for rollback. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), remove the manual copy first, then use **Mods Library → Add Local Mod**, enable the VPK and choose **Launch modded**.

Another mod replacing `popup_keybind_map.vxml_c` can prevent the observer from loading. Replacements for `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may interfere with the HUD or editor.

## Roll back

Close Deadlock and replace J50 with your last working copy. [Archived J49](../archive/add-more-keybinds-jump-map.vpk?raw=true) restores the first map experiment. [Archived J48](../archive/add-more-keybinds-jump-guarded.vpk?raw=true) keeps the guarded editor without overriding the map. The [archived standard editor](../archive/add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. Switching packages leaves saved assignments in place. See [changing or clearing a key](usage.md#change-or-remove-a-key).
