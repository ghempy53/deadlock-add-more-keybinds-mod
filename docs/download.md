# Download and rollback

[**Download add-more-keybinds-jump-https.vpk from main**](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-https.vpk)

**[The first J54 check](confirmed-slots.md#first-windows-check) is read-only.** Keep every binding unchanged. Label storage needs access to [one static page](confirmed-slots.md#storage-and-privacy). Install only the VPK.

The root VPK is 528,163 bytes. Its SHA-256 is `ad3efebf54614432601fb80f36c838b3272753e0196eb92d42b5d326f2b50ee4`.

## Install one copy

Follow the [manual install](../README.md#install-on-windows) from main. Keep the previous file outside the game folders for rollback. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), remove the manual copy first, then use **Mods Library → Add Local Mod**, enable the VPK and choose **Launch modded**.

The Keybind Map uses the stock layout again. Replacements for `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may interfere with the HUD or editor.

## Roll back

Close Deadlock and replace J54 with your last working copy or [archived J53](../archive/add-more-keybinds-jump-labels.vpk?raw=true). J53 avoids the hosted page. Its packaged page returned a blank navigation on Windows. [Archived J52](../archive/add-more-keybinds-jump-slot-memory.vpk?raw=true) tests synthetic data and can contact GitHub Pages. Other options include [archived J51](../archive/add-more-keybinds-jump-persistence.vpk?raw=true). [Archived J50](../archive/add-more-keybinds-jump-map-controls.vpk?raw=true) restores the previous map test. [Archived J49](../archive/add-more-keybinds-jump-map.vpk?raw=true) restores the first map experiment. [Archived J48](../archive/add-more-keybinds-jump-guarded.vpk?raw=true) keeps the guarded editor without overriding the map. The [archived standard editor](../archive/add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. Switching packages leaves saved assignments and browser records in place. See [changing or clearing a key](usage.md#change-or-remove-a-key).
