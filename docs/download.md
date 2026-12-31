# Download and rollback

After J69 merges, [**download add-more-keybinds-jump-native-editor.vpk from main**](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-native-editor.vpk).

[Check the native popup through **+**](usage.md#j69-windows-check) without saving. Label storage needs access to [one static page](confirmed-slots.md#storage-and-privacy). Install only the VPK.

The root VPK is 546,719 bytes. Its SHA-256 is `ccc54c86791a3c1a4c7e273919ddfd2a76a59940d12fe3e5774ddb7ec5f19741`.

## Install one copy

Follow the [manual install](../README.md#install-on-windows) from main. Keep the previous file outside the game folders for rollback. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), remove the manual copy first, then use **Mods Library → Add Local Mod**, enable the VPK and choose **Launch modded**.

The Keybind Map uses the stock layout again. Replacements for `hud_hideout.vxml_c`, `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` may interfere with the HUD or editor.

## Roll back

Close Deadlock and replace J69 with your last working copy or [archived J68](../archive/add-more-keybinds-jump-input.vpk?raw=true). J68 is 552,074 bytes, SHA-256 `ee268d0e552c9da32cda7c59353b202e4b9c46ac6dd53b55bf39919c791fb05c`. It restores the separate **+** editor where the first two fields are read-only. Rolling back cannot restore removed commands.

[Archived J67](../archive/add-more-keybinds-jump-warning.vpk?raw=true) is 546,181 bytes, SHA-256 `3687ac74699a4ea8f59b2d150aa7ad2ae973478691f0e64775a303790ab7aff2`. A second click may be needed to activate slot 2 while an extra field is listening.

[Archived J66](../archive/add-more-keybinds-jump-native-fields.vpk?raw=true) is 544,281 bytes, SHA-256 `081e6526b225c3362b7783f5d09377122dd2478cfed653442b4a2b0878abcceb`. It can show a stuck warning. The earlier version is [archived J65](../archive/add-more-keybinds-jump-promotion.vpk?raw=true). J65 is 545,066 bytes, SHA-256 `1a2a1bfc9a42cdea0d7b22fbd065b80c715119c2dec04ad700e959296fa61a2d`.

On [archived J60](../archive/add-more-keybinds-jump-capture.vpk?raw=true), the popup flashed briefly when the player clicked H again. [J59](../archive/add-more-keybinds-jump-reset.vpk?raw=true) showed a similar issue.

On [J58](../archive/add-more-keybinds-jump-confirm.vpk?raw=true), clicking the gray Reset a second time closed the extra editor. In [J57](../archive/add-more-keybinds-jump-focus.vpk?raw=true), Confirm can turn gray when you select an original key. In [J56](../archive/add-more-keybinds-jump-idle.vpk?raw=true), the selected Space keycap can appear gray behind the cursor. In [J55](../archive/add-more-keybinds-jump-tint.vpk?raw=true) and [J54](../archive/add-more-keybinds-jump-https.vpk?raw=true), an idle custom key can stay green. J54 through J68 use the same hosted page and saved label format.

[Archived J53](../archive/add-more-keybinds-jump-labels.vpk?raw=true) avoids the hosted page. Its packaged page returned a blank navigation on Windows. [Archived J52](../archive/add-more-keybinds-jump-slot-memory.vpk?raw=true) tests synthetic data and can contact GitHub Pages. Other options include [archived J51](../archive/add-more-keybinds-jump-persistence.vpk?raw=true). [Archived J50](../archive/add-more-keybinds-jump-map-controls.vpk?raw=true) restores the previous map test. [Archived J49](../archive/add-more-keybinds-jump-map.vpk?raw=true) restores the first map experiment. [Archived J48](../archive/add-more-keybinds-jump-guarded.vpk?raw=true) keeps the guarded editor without overriding the map. The [archived standard editor](../archive/add-more-keybinds-jump.vpk?raw=true) omits the Hideout diagnostics and the newer save safeguards. Switching packages leaves saved assignments and browser records in place. See [changing or clearing a key](usage.md#change-or-remove-a-key).
