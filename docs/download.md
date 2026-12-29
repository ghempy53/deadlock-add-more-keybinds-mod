# Download and rollback

After J64 merges, [**download add-more-keybinds-jump-removal.vpk from main**](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-removal.vpk).

[Test confirmed removal](usage.md#j64-windows-check) only with a disposable extra. Label storage needs access to [one static page](confirmed-slots.md#storage-and-privacy). Install only the VPK.

The root VPK is 543,904 bytes. Its SHA-256 is `76fa1cf694339f499378c94304714bd7bfb9d6e01efa5a15f1e8d2c759328afd`.

## Install one copy

Follow the [manual install](../README.md#install-on-windows) from main. Keep the previous file outside the game folders for rollback. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), remove the manual copy first, then use **Mods Library → Add Local Mod**, enable the VPK and choose **Launch modded**.

The Keybind Map uses the stock layout again. Replacements for `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may interfere with the HUD or editor.

## Roll back

Close Deadlock and replace J64 with your last working copy or [archived J63](../archive/add-more-keybinds-jump-edits.vpk?raw=true). J63 is 544,341 bytes, SHA-256 `2d3cee50fba07c4cd1847fdfcd591fe083fa436355304e7dec28723a9b19c6a5`. Rolling back cannot restore removed commands.

On [archived J60](../archive/add-more-keybinds-jump-capture.vpk?raw=true), the popup flashed briefly when the player clicked H again. [J59](../archive/add-more-keybinds-jump-reset.vpk?raw=true) showed a similar issue.

On [J58](../archive/add-more-keybinds-jump-confirm.vpk?raw=true), clicking the gray Reset a second time closed the extra editor. In [J57](../archive/add-more-keybinds-jump-focus.vpk?raw=true), Confirm can turn gray when you select an original key. In [J56](../archive/add-more-keybinds-jump-idle.vpk?raw=true), the selected Space keycap can appear gray behind the cursor. In [J55](../archive/add-more-keybinds-jump-tint.vpk?raw=true) and [J54](../archive/add-more-keybinds-jump-https.vpk?raw=true), an idle custom key can stay green. J54 through J63 use the same hosted page and saved label format.

[Archived J53](../archive/add-more-keybinds-jump-labels.vpk?raw=true) avoids the hosted page. Its packaged page returned a blank navigation on Windows. [Archived J52](../archive/add-more-keybinds-jump-slot-memory.vpk?raw=true) tests synthetic data and can contact GitHub Pages. Other options include [archived J51](../archive/add-more-keybinds-jump-persistence.vpk?raw=true). [Archived J50](../archive/add-more-keybinds-jump-map-controls.vpk?raw=true) restores the previous map test. [Archived J49](../archive/add-more-keybinds-jump-map.vpk?raw=true) restores the first map experiment. [Archived J48](../archive/add-more-keybinds-jump-guarded.vpk?raw=true) keeps the guarded editor without overriding the map. The [archived standard editor](../archive/add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. Switching packages leaves saved assignments and browser records in place. See [changing or clearing a key](usage.md#change-or-remove-a-key).
