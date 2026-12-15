# Download

[**Download the Jump prototype VPK**](../add-more-keybinds-jump.vpk?raw=true)

This build adds two slots to the existing **Jump / Mantle** row and binding dialog in **Settings → Keybinds → Movement**. Other actions keep their original controls. It targets Deadlock client 6913, dated December 11, 2026.

**Upgrading from PR #8**

Disable the previous VPK before launching Deadlock. Replace it with this build and keep only one version enabled. This update removes the console layout override after a reported launch crash. Extra key labels last for the current session. Existing saved bindings are left in place.

The [four-key experiment](history.md) worked in a Windows private match using console commands. The new dialog still needs an in-game test.

- Follow the [installation steps](../README.md#install), then [test the editor](usage.md#verify-that-the-editor-works).
- Other mods may replace `popup_settings.vxml_c` or `citadel_popup_keybind.vxml_c`. A conflict can hide part of the interface.
- If a game update changes either layout, disable this package until both layouts have been checked.
