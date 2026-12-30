# Jump with four keys

## J67 Windows check

1. In **Settings → Keybinds → Movement**, find **Jump / mantle**. Start with **Space, J, H, empty**. Stop if the order differs.
2. Click **J** on the row. In **Bind Hotkey**, click **H** in slot 3 and wait for the cursor to blink.
3. Click the empty fourth slot, then **J** in slot 2. Leave the keyboard alone. Watch for “Unsupported key” as focus moves. The warning should stay absent and **Confirm** should remain available.
4. Click **Cancel**. Stop at any unexpected result without saving.

## J66 Windows check

[Paused on Windows](history.md#j66-on-windows) when a warning stayed visible. Resume the visual comparison after the J67 check.

With **Space, J, H, empty**, open Jump through **J**. Watch the cursor for a blink, then click **H** in slot 3 and the empty slot 4 in turn. The cursor should stay centered in the selected field. H should fade like J when selected and regain its normal color when focus moves. Click **Cancel** without typing.

## J65 Windows check

[Passed on Windows](history.md#j65-on-windows). Y stayed native with an empty console command after restarting. Replacing Y with J stopped Y from jumping.

## J64 Windows check

[Completed on Windows](history.md#j64-on-windows). Removing restored Y stopped it from jumping and kept H in slot 3 after restart.

## J63 Windows check

With **Space, J, Y, H** visible, open **Y** from the row and click its trash button. Look for a readable warning naming Y while H stays in field 4. **Cancel** without saving. Stop if the starting keys differ or the draft behaves unexpectedly.

## J62 Windows check

Start with **Space, J, Y, H** on Jump. Open through **Space**, click **Y** in slot 3 once and press the middle mouse button without scrolling. Check for a clearly visible red icon, the existing conflicts and a disabled Confirm button. Click **Cancel** and stop. If the starting order differs or the button is missed, stop without saving.

## J61 Windows check

[Wheel up in slot 3](history.md#j61-on-windows) showed the expected icon and a conflict with Move Hideout camera in. The icon was faint under the cursor.

[Middle mouse](history.md#j61-on-windows) also showed a faint icon and three conflicts after selecting Y twice. With just one click on Y after opening through Space, middle mouse left Y unchanged.

One click on Y followed by H produced two red H labels and disabled Confirm. Cancel restored the normal view.

Mouse 4 in slot 3 showed a faint icon and a Dash conflict. Confirm turned gray. Cancel restored the normal view. All tested side buttons registered.

Editing slot 2 first and then slot 3 produced **Space, Y, J, H** with no red keys and a green Confirm button. Cancel restored the normal view.

The reverse preview also worked, with a faint red J in slot 3. Neither preview established that a saved swap would survive a restart.

## J60 Windows check

[On J60](history.md#j60-on-windows), the whole popup flashed briefly when the player opened through J and clicked H a second time, before any wheel input. This was the last dedicated flicker check.

## J59 Windows check

[Reset and outside-click cancellation passed](history.md#j59-on-windows). The player opened the popup through J and reported that the whole popup may have flickered when they clicked H a second time. Scrolling down then showed the wheel-down icon and a **Move Hideout Camera Out** conflict. Cancel restored the normal view.

## J58 Windows check

[Clearing Y left H in slot 4 until Cancel](history.md#j58-on-windows). In a separate check, Reset cleared both extra fields and turned gray. Clicking it again closed the popup. Whether anything was saved is unknown.

## J57 Windows check

The [J57 color check passed on Windows](history.md#j57-on-windows). Opening Jump through Space showed a green Space keycap behind the cursor. J, Y and H were gray. The player clicked **Cancel** without editing.

## Open the editor

Open **Settings → Keybinds → Movement** and hover over **Jump / mantle**. The first two keys use Deadlock’s regular settings. The extra keys use console bindings shared across heroes. J67 uses the same browser storage as J54 through J66 to remember newly confirmed extra labels on this device. This requires the local account and [access to GitHub Pages](confirmed-slots.md#storage-and-privacy).

Earlier console assignments without a saved slot order won’t appear automatically. **A blank field can still have a working console binding.** In the [Windows test](history.md#j51-on-windows), all six Jump keys worked after relaunch, even though the row showed only Space and J. Leave working keys as they are.

| Keys shown | What to expect |
| --- | --- |
| One | Deadlock’s original **+** adds a second key. |
| Two | **+** opens **Bind Hotkey** with field 3 selected. |
| Three | **+** opens **Bind Hotkey** with field 4 selected. |
| Four | Hovering shows the row's Reset button in place of **+**. Click a key to open the dialog. |

Across **Settings → Keybinds**, assigned keys are gray at rest. Only the key under the pointer shows a dark inset with a gray label or icon. Moving onto **OR** or the row label restores the gray keycaps.

Only Jump has four slots. You can click **Confirm** without making changes to close the dialog and keep your bindings. The row hides Reset while it shows fewer than four keys. Click an original key to access Deadlock’s Reset inside Bind Hotkey.

## Remembered keys

Both dialogs use the same remembered order. Restore alone sends no commands. Confirm can unbind a removed extra even after a restart.

## Detected keys in the test build

The [J48 Windows test](history.md#windows-test-after-pr-48) showed no detected keys. In simulations, detected assignments appeared in the same gray keycaps. If only **Bind Hotkey** can read them, they can first appear on the row after you click **Cancel**. Reopen the editor to see them. This keeps the fields stable while you edit.

Detected keys are a preview. You can select a field, try edits and cancel. Confirm is disabled for extra-slot edits while a detected key is present, because a saved copy could be out of date. The manual editing steps below apply to slots you fill yourself.

## Set extra keys

1. Click **+** and wait for the green outline in **Bind Hotkey**.
2. Press a key you have independently verified is unused. Its label should appear in the selected field.
3. Choose **Confirm** to apply the change or **Cancel** to discard it.

The **+** opens a four-field editor that accepts letters, digits, Space and Backspace. The first two fields are read-only here. Clicking one stops keyboard capture and preserves the draft. To save a change to slot 1 or 2, open Jump through an original key. Empty extra fields stay blank when you move between them.

Select a filled field to edit it. The selected key or mouse icon fades behind the centered blinking cursor. Moving to another field restores the previous key. Press a new key to replace it. **Backspace** assigns Backspace. Use the trash button to clear the field.

If any of the four fields share a key, the duplicates turn red and **Confirm** stays disabled. The selected red key fades while the warning stays visible. Replace or clear the duplicate. **Cancel** discards the draft.

When another action conflicts, its name appears below the red key if available. A key used only for a Shop, spectator or replay shortcut can also be used for Jump. For example, Backspace can still search for items while the Shop is open. A separate gameplay binding on the same key can still conflict.

If the editor receives a key it can't use, **Unsupported key** appears under that field. **Confirm** stays disabled until you replace or clear every rejected selection. The **+** editor only sees typed characters. Keys that produce no text may give no feedback there.

In this editor, **Reset** clears the visible extra fields for review. **Cancel** or a click on the dimmed background discards the draft. **Confirm** requests removal of the displayed extras and leaves the first two keys alone. The editor skips removal for known conflicts.

Click either original key to open Deadlock’s binding dialog. With the original pair unchanged, click an extra field once and press a key, mouse button 3–5 or scroll the wheel one step. If you already changed an original key in this popup, the extra fields accept keyboard input only to preserve that edit.

While the game is using an original field to capture an extra key, some edits to the original pair can only be previewed. If Confirm remains gray after resolving a conflict, cancel and reopen through the original key.

**Editing extra keys may overwrite or remove existing console bindings.** Enter a custom Jump key only if you intend to replace its entire command. Removing it later can erase a newer hidden command. Reordering the two extra keys sends no gameplay commands. Native bindings can take priority and assignments can vary by hero.

## Change or remove a key

Open Jump, select an extra field and press a replacement key, or click its trash icon. **Confirm** requests the replacement first. It then requests an unbind for the old key unless a conflict or safety check prevents it. When you edit an original key at the same time, the mod waits for the original pair to update first. Moving a tracked extra into an original slot also requests removal of its old console command after the new native pair appears. Opening Settings does not clean up old hidden bindings. If one extra remains, it moves into field 3. Disabling the VPK leaves saved console bindings in place.

If a command batch stops partway through, cancel and check the listed keys in game before trying again. The last interrupted batch is a session reminder only. A silent engine refusal may go undetected. A key without a label may still work after restarting. Avoid replacing a key whose console command has changed since the label appeared.

## Test without saving

If you already have two original keys, open Jump through the second one. Without typing, click slots **3 → 1 → 4 → 2**. Only the selected slot should show the cursor. Click **Cancel** and check that both original keys are unchanged.

## Verify that the editor works

Replace the previous VPK and launch Deadlock with only one copy of the mod enabled. Check that the main menu loads before opening Settings. After a restart, [previously assigned keys](history.md) may still work even when slots 3 and 4 look empty. You can check them without changing any bindings.

If a binding seems to have disappeared, leave the keys untouched and follow the [read-only check](persistence-files.md).
