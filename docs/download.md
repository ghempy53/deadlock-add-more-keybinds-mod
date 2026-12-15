# Download

[**Download the Jump prototype VPK**](../add-more-keybinds-jump.vpk?raw=true)

This build adds two slots to the existing **Jump / Mantle** row and binding dialog in **Settings → Keybinds → Movement**. Other actions keep their original controls. It targets Deadlock client 6913, dated December 11, 2026.

The [four-key experiment](history.md) worked in a Windows private match using console commands. The new dialog still needs an in-game test.

- Follow the [installation steps](../README.md#install), then [test the editor](usage.md#verify-that-the-editor-works).
- Disable other mods that replace either `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c` in `panorama/layout/popups/`. A conflict can hide part of the interface.
- If a game update changes either layout, disable this package until both layouts have been checked.
