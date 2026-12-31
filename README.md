# Add More Keybinds for Deadlock

Open **Settings → Keybinds → Movement** to assign up to **four keys to Jump / mantle**. Other actions keep their usual slots. Across Keybinds, a dark inset highlights the key under your pointer.

**Editing extra keys may overwrite or remove existing console bindings.** A blank slot can hide an active command. Re-enter a console Jump key here only if you intend to replace its entire binding.

## Install on Windows

**J68 is a Windows test build.** In the popup opened from Space or J, one click should return to slot 2 while an extra field is listening. Rejected keys such as F1 get a red keycap when the game supplies a label. [Check this without saving](docs/usage.md#j68-windows-check).

J68 keeps earlier saved labels. It protects known conflicting assignments, but a newer console command the game does not expose can be erased.

**Internet and privacy.** When the game identifies the local account, Settings loads a static page from GitHub Pages. GitHub receives a normal page request. Confirmed labels and a derived account code stay in the game browser on this computer. If the page is unavailable, labels may disappear after restarting. [Storage and privacy limits](docs/confirmed-slots.md#storage-and-privacy)

1. Close Deadlock and move any previous Jump VPK outside the game folders.
2. After J68 merges, download [`add-more-keybinds-jump-input.vpk` from main](https://github.com/ghempy53/deadlock-add-more-keybinds-mod/raw/main/add-more-keybinds-jump-input.vpk).
3. Copy it into `game\citadel\addons` under the previous Jump filename or a free numbered name such as `pak91_dir.vpk`. Keep only one copy.

To uninstall, close the game and move that VPK out of the folder. Saved bindings remain active and browser data may remain.

[Use or clear extra keys](docs/usage.md) · [Compatibility and rollback](docs/download.md) · [Development notes](docs/README.md)
