# Jump with four keys

Open **Settings → Keybinds → Movement** and hover over **Jump / mantle**. Assigned keys have **OR** between them. One **+** appears on hover until the row shows four assigned keys. The two extra fields use console bindings shared across heroes.

## Test without saving

1. With Space and J assigned, hover over **Jump / mantle**. Look for one **+** between J and Reset.
2. Click **+**. If it doesn't open **Bind Hotkey**, click **Space** and select field 3. There should be no cursor on the Movement row.
3. Wait for field 3 to turn green. Press **L** once. Check that the first three fields show **Space**, **J** and **L**.
4. Click **Cancel**. If anything failed, open F7 and share just the lines containing `[Jump]`. Include which field turned green and what appeared after pressing L.

## Set extra keys

1. Check the Keybind Map and the F7 console. For L and I, run `bind l` and `bind i` separately. Choose free keys or keys already bound to `+in_mantle`. Assigning a key replaces its previous console command.
2. Click **+** or an existing Jump key. The four fields appear in **Bind Hotkey**. Check that the intended field is highlighted before pressing a key.
3. With Space and J already assigned, select the third field and press **L**. Select the fourth and press **I**. Verify that the first two fields still show Space and J.
4. Choose **Cancel** to discard the edits or **Confirm** to apply them. Check the row, then test the keys in a private match.

For this prototype, edit the original pair and the extra pair in separate visits to the dialog. Once you select an extra field, the original keys and Reset are locked until you close the dialog. Extra fields support single letters, digits, Space, mouse buttons 3–5 and wheel scrolling when the game exposes their labels. If capture fails, cancel and check F7 for `[Jump]` messages.

A native binding can take priority without a warning. The editor checks visible keys and may miss conflicts. An empty console result alone cannot rule out a native binding.

## Change or remove a key

The extra labels last for the current UI session. A **+** means the editor has no label. A saved binding may still work after restart.

Check the old key in F7 before replacing it or clicking its trash icon and choosing **Confirm**. Both operations remove the old console command, even if it has changed. If the label is gone, use `unbind l` only after checking that L still belongs to Jump. Disabling the VPK leaves saved console bindings in place.

## Verify that the editor works

The [original test](history.md) left L and I assigned. To verify a real change without disturbing I, Space or J, use a private match.

1. Check that `bind l` reports `+in_mantle`. If L has no label, assign it in an empty extra field and confirm. Leave any other labeled key alone.
2. Reopen Jump, click the trash icon for L and confirm. Check that `bind l` is empty and L no longer jumps.
3. Assign L again and confirm. Check that `bind l` reports `+in_mantle` and L jumps. If needed, restore it in F7 with `bind "l" "+in_mantle"`.
