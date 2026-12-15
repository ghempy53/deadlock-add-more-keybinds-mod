# Jump with four keys

Open **Settings → Keybinds → Movement** and click **Jump / Mantle**. The first two fields work as usual. The two extra fields use console bindings shared across heroes.

## Set extra keys

1. Check the Keybind Map and the F7 console. For L and I, run `bind l` and `bind i` separately. Choose free keys or keys already bound to `+in_mantle`. Assigning a key replaces its previous console command.
2. In the Jump dialog, click the third field and press **L**. Click the fourth field and press **I**. You can substitute other letters, digits or Space. Mouse buttons 3–5 and wheel scrolling depend on client support.
3. Choose **Confirm** to apply changes or **Cancel** to discard them. Check each key in a private match.

A native binding can take priority without a warning. The editor checks visible keys and may miss conflicts. An empty console result alone cannot rule out a native binding.

## Change or remove a key

The extra labels last for the current UI session. A **+** means the editor has no label. A saved binding may still work after restart.

Check the old key in F7 before replacing it or clicking its trash icon and choosing **Confirm**. Both operations remove the old console command, even if it has changed. If the label is gone, use `unbind l` only after checking that L still belongs to Jump. Disabling the VPK leaves saved console bindings in place.

## Verify that the editor works

The [original test](history.md) left L and I assigned. To verify a real change without disturbing I, Space or J, use a private match.

1. Check that `bind l` reports `+in_mantle`. If L has no label, assign it in an empty extra field and confirm. Leave any other labeled key alone.
2. Reopen Jump, click the trash icon for L and confirm. Check that `bind l` is empty and L no longer jumps.
3. Assign L again and confirm. Check that `bind l` reports `+in_mantle` and L jumps. If needed, restore it in F7 with `bind "l" "+in_mantle"`.
