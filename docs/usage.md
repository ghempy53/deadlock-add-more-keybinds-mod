# Jump with four keys

## J69 Windows check

1. In **Settings → Keybinds → Movement**, find **Jump / mantle**. Start with **Space, J, H, empty**. Stop if the saved keys differ.
2. Hover over the Jump row and click **+** once. Wait for **Bind Hotkey** and a blinking cursor in slot 4. If either is missing, stop and cancel any open dialog.
3. Without typing in slot 4, click **J** in slot 2 once. Wait two seconds, then press **Y**.
4. Expect the cursor to move to slot 2 and Y to replace J. H should stay in slot 3 and slot 4 should stay empty. Click **Cancel** without saving and stop.

## J68 Windows check

[Completed on J68](history.md#j68-on-windows). The native popup accepted a single click back to J. The separate **+** editor kept J read-only.

## J67 Windows check

[The stuck warning cleared](history.md#j67-on-windows). Returning to J while an extra field was listening took a second click. F1 blocked Confirm but lacked a visible keycap.

## J66 Windows check

[Completed on J67](history.md#j67-on-windows). Both extra fields matched the original cursor position, blink, color and fade.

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

Open **Settings → Keybinds → Movement** and hover over **Jump / mantle**. The first two keys use Deadlock’s regular settings. The extra keys use console bindings shared across heroes. J69 uses the same browser storage as J54 through J68 to remember newly confirmed extra labels on this device. This requires the local account and [access to GitHub Pages](confirmed-slots.md#storage-and-privacy).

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

All entry points use the same remembered order. Restore alone sends no commands. Confirm can unbind a removed extra even after a restart.

## Detected keys in the test build

The [J48 Windows test](history.md#windows-test-after-pr-48) showed no detected keys. In simulations, detected assignments appeared in the same gray keycaps. If only **Bind Hotkey** can read them, they can first appear on the row after you click **Cancel**. Reopen the editor to see them. This keeps the fields stable while you edit.

Detected keys are a preview. You can select a field, try edits and cancel. Confirm is disabled for extra-slot edits while a detected key is present, because a saved copy could be out of date. The manual editing steps below apply to slots you fill yourself.

## Set extra keys

1. Click **+** and wait for the blinking cursor in the first empty extra slot in **Bind Hotkey**.
2. Press a key you have independently verified is unused. Its label should appear in the selected field.
3. Choose **Confirm** to apply the change or **Cancel** to discard it.

Clicking a filled key on the row opens the same dialog with that key selected. You can move between all four fields. Empty fields stay blank when you move away.

Select a filled field to edit it. The selected key or mouse icon fades behind the centered blinking cursor. Moving to another field restores the previous key. Press a new key to replace it. **Backspace** assigns Backspace. Use the trash button to clear the field.

If any of the four fields share a key, the duplicates turn red and **Confirm** stays disabled. The selected red key fades while the warning stays visible. Replace or clear the duplicate. **Cancel** discards the draft.

When another action conflicts, its name appears below the red key if available. A key used only for a Shop, spectator or replay shortcut can also be used for Jump. For example, Backspace can still search for items while the Shop is open. A separate gameplay binding on the same key can still conflict.

If the editor receives a key it can't use, **Unsupported key** appears under that field. A red keycap shows the rejected key when the editor can identify it. If the game supplies no usable name, the previous field value stays visible. **Confirm** stays disabled until you replace or clear every rejected selection.

While recording an extra key, **Reset** clears the extra fields for review. **Cancel** discards the draft. **Confirm** requests removal of the displayed extras and leaves the first two keys alone. The editor skips removal for known conflicts.

With the original pair unchanged, select an extra field and press a letter, digit, Space, Backspace or mouse button 3–5, or scroll the wheel one step. If you already changed an original key in this popup, the extra fields accept keyboard input only to preserve that edit.

If you want to change slot 1, open its key on the row and edit it first. After recording an extra key, some changes to the original keys can only be previewed. If **Confirm** stays disabled after you resolve a conflict, cancel and reopen through the original key.

**Editing extra keys may overwrite or remove existing console bindings.** Enter a custom Jump key only if you intend to replace its entire command. Removing it later can erase a newer hidden command. Reordering the two extra keys sends no gameplay commands. Native bindings can take priority and assignments can vary by hero.

## Change or remove a key

Open Jump, select an extra field and press a replacement key, or click its trash icon. **Confirm** requests the replacement first. It then requests an unbind for the old key unless a conflict or safety check prevents it. When you edit an original key at the same time, the mod waits for the original pair to update first. Moving a tracked extra into an original slot also requests removal of its old console command after the new native pair appears. Opening Settings does not clean up old hidden bindings. If one extra remains, it moves into field 3. Disabling the VPK leaves saved console bindings in place.

If a command batch stops partway through, cancel and check the listed keys in game before trying again. The last interrupted batch is a session reminder only. A silent engine refusal may go undetected. A key without a label may still work after restarting. Avoid replacing a key whose console command has changed since the label appeared.

## Test without saving

If you already have two original keys, open Jump through the second one. Without typing, click slots **3 → 1 → 4 → 2**. Only the selected slot should show the cursor. Click **Cancel** and check that both original keys are unchanged.

## Verify that the editor works

Replace the previous VPK and launch Deadlock with only one copy of the mod enabled. Check that the main menu loads before opening Settings. After a restart, [previously assigned keys](history.md) may still work even when slots 3 and 4 look empty. You can check them without changing any bindings.

If a binding seems to have disappeared, leave the keys untouched and follow the [read-only check](persistence-files.md).
