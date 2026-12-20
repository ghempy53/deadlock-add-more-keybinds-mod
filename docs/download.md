# Download and rollback

[**Download add-more-keybinds-jump-slot-memory.vpk from main**](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-slot-memory.vpk)

**J52 is a private [two-launch test](slot-memory.md).** Open Settings without editing your keys. A hidden browser may load the [GitHub Pages test page](https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-j52.html) if both local checks fail. GitHub receives the page request. Only generated numbers are used in the test. Opening the page in your regular browser cannot perform the game test.

The root VPK is 512,741 bytes. Its SHA-256 is `069d9fa19cb96baee1f6d8372f8e3a0bae4991b34ddd80499345331c0f3a401d`.

## Install one copy

Follow the [manual install](../README.md#install-on-windows) from main. Keep the previous file outside the game folders for rollback. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), remove the manual copy first, then use **Mods Library → Add Local Mod**, enable the VPK and choose **Launch modded**.

The Keybind Map uses the stock layout again. Replacements for `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may interfere with the HUD or editor.

## Roll back

Close Deadlock and replace J52 with your last working copy or [archived J51](../archive/add-more-keybinds-jump-persistence.vpk?raw=true). [Archived J50](../archive/add-more-keybinds-jump-map-controls.vpk?raw=true) restores the previous map test. [Archived J49](../archive/add-more-keybinds-jump-map.vpk?raw=true) restores the first map experiment. [Archived J48](../archive/add-more-keybinds-jump-guarded.vpk?raw=true) keeps the guarded editor without overriding the map. The [archived standard editor](../archive/add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. Switching packages leaves saved assignments in place. See [changing or clearing a key](usage.md#change-or-remove-a-key).
