// @promotion
    // A prompt or an uncorroborated row cache cannot authorize a transfer.
    function trackedExtra(opening, key) {
        return opening.keys.indexOf(key) >= 0 &&
            (opening.requests.indexOf(key) >= 0 || opening.restored.indexOf(key) >= 0);
    }

// @endpromotion
    // Only the active editor may finish a save. Keep pending work here,
    // never in panel attributes that might survive a closed Settings view.
    var waitingForNative = false;
    function save(row, opening, draft, owners, original, expected, nativeButton) {
        if (waitingForNative || opening.preview || !row || !row.IsValid()) return false;
        // PopupSettings has no id in the stock layout.
        var settings = row;
        while (settings && settings.paneltype !== "PopupSettings" && settings.id !== "PopupSettings" &&
                !settings.BHasClass("SettingsPopupVisible")) settings = settings.GetParent();
        if (!settings) return false;
        var visibleAtStart = settings.BHasClass("SettingsPopupVisible");
// @plan
        var initial = opening.keys.slice(), plan = jumpPlan(initial, draft);
        var desired = plan.desired, additions = plan.additions, removals = plan.removals;
// @legacyPlan
        var initial = opening.keys.slice(), desired = compact(draft);
// @endplan
        var startCache = root.GetAttributeString(cache, "");
// @memory
        var requests = opening.requests.slice();
// @endmemory
        var pair = expected || original;
// @plan
        var attempted = [];
// @legacyPlan
        var additions = desired.filter(function (k) { return allowed(k) && initial.indexOf(k) < 0; });
        var removals = initial.filter(function (k) { return allowed(k) && desired.indexOf(k) < 0; });
// @endplan
        function valid() {
// @memory
            if (opening.session === "!" || opening.session !== memorySession()) return false;
// @endmemory
            return root.IsValid() && settings.IsValid() && settings.visible && !settings.BHasClass("Hidden") &&
                (!visibleAtStart || settings.BHasClass("SettingsPopupVisible")) &&
                !settings.BHasClass("lookingAtUnitSpecificBinds") && row.IsValid() && row.enabled &&
                root.FindChildTraverse("MantleBinder") === row &&
                row.GetAttributeString("amk48_edit", "") === opening.edit &&
                root.GetAttributeString(cache, "") === startCache;
        }
        function matches(keys, transitioning) {
            function slot(cls, id, index) {
                var bound = row.BHasClass(cls);
                var current = bound ? read(row.FindChildTraverse(id)) : "";
                // Glyphs and bound flags can update on separate frames.
                // An incomplete value is never a positive acknowledgement.
                if (transitioning && (!current || current === original[index])) return true;
                return keys[index] ? current === keys[index] : !bound;
            }
            return slot("hasPrimaryBinding", "keyboardMainGlyph", 0) &&
                slot("hasSecondaryBinding", "keyboardSecondaryGlyph", 1);
        }
        function unchanged() {
            var current = bindings(row);
            if (opening.preview || current.preview) return false;
            if (current.observed === opening.observed && current.keys.join("|") === initial.join("|")) return true;
            refreshRow(current.keys);
            return false;
        }
        function live(keys) {
            return jumpReader.owners(keys, ownerTargets(row), true);
        }
// @persistence
        var dispatched = false;
// @endpersistence
        function issue(key, add) {
            if (!valid() || !matches(pair) || !unchanged()) return false;
            checkSavedOwners([key], owners, row);
            // An indexed service can list the old key but omit a proposed
            // replacement. In that case the reader exists, even if the new
            // key never appears in its response.
            var prior = live(add ? [key].concat(removals) : [key]);
            var before = prior[key];
// @promotion
            // wait() has verified the requested native pair. Only a tracked
            // extra newly moved into that pair may shed its console binding.
            // Leaving the old bind behind makes it resurface on a later edit.
            if (pair.indexOf(key) >= 0 && (add || !expected || original.indexOf(key) >= 0 ||
                !trackedExtra(opening, key))) return !add;
            if (nativeKeys(row).used[key] || before === "other" ||
// @legacyPromotion
            // A removed extra may have become a native key or been reused by
            // another action. Forget that slot without unbinding its new owner.
            if (pair.indexOf(key) >= 0 || nativeKeys(row).used[key] || before === "other" ||
// @endpromotion
                (owners[key] && !owners[key].jump)) return !add;
// @memory
// @removal
            // Only Confirm reaches this path, and only for keys dropped
            // from the displayed Jump pair. A native rejection also vetoes
            // a clear even if the conflicting action has no visible row.
            if (opening.denied[key]) return !add;
            if (!add && before !== "jump") {
                if (before === "absent") return true;
                if (before) return false; // An ambiguous live read is a veto.
                // With no reader the player accepts the risk of a hidden
                // command on a restored key. Never extend this to a prompt
                // or arbitrary cache value with no assignment history.
// @promotion
                if (!trackedExtra(opening, key)) return true;
// @legacyPromotion
                if (opening.requests.indexOf(key) < 0 && opening.restored.indexOf(key) < 0) return true;
// @endpromotion
            }
// @legacyRemoval
            // A remembered label alone can be forgotten, never unbound.
            // Reordering it or saving a different slot grants no authority.
            if (!add && before !== "jump" && requests.indexOf(key) < 0) return true;
// @endremoval
// @endmemory
            // A reader that cannot confirm ownership is different from an
            // engine with no reader. Never clear a key on an ambiguous read.
            if (!add && before && before !== "jump") return false;
            if (add && before === "jump") return true;
            // The dispatch result says nothing about the engine applying a
            // command. Prefer a live reread. Without a reader the session can
            // only track requests that were issued without throwing.
// @plan
            attempted.push(key);
// @endplan
            $.DispatchEvent("CitadelConCommand", add ? 'bind "' + key + '" "+in_mantle"' : 'unbind "' + key + '"');
// @persistence
            dispatched = true;
// @endpersistence
// @memory
            // Only keys still present in the accepted progress below
            // survive. A key skipped because it already worked is excluded.
            if (add) requests.push(key);
// @endmemory
            var after = live([key])[key];
            if (!Object.keys(prior).length && !after) return true;
            return add ? after === "jump" : after === "absent" && before === "jump";
        }
        function apply() {
            // Bind before unbinding. Never retry a partial batch or roll it
            // back blindly. A key's owner may have changed in the meantime.
            var progress = initial.filter(Boolean), complete = false;
            try {
                for (var i = 0; i < additions.length; i++) {
                    if (!issue(additions[i], true)) return false;
                    progress.push(additions[i]);
                }
                for (var j = 0; j < removals.length; j++) {
                    if (!issue(removals[j], false)) return false;
                    progress.splice(progress.indexOf(removals[j]), 1);
                }
                complete = true;
                return true;
            } catch (_) {
                return false;
            } finally {
// @persistence
                // A partial batch also needs an observation. Never retry a write.
                if (dispatched) {
                    jumpCheckpoint("SAVE");
                    try {
                        if (visibleAtStart && settings.IsValid() && root.IsValid() &&
                            root.GetAttributeString("amk51_live", "") === "1") {
                            var batch = String(Number(root.GetAttributeString("amk51_batch", "0")) + 1);
                            settings.SetAttributeString("amk51_batch", batch);
                            root.SetAttributeString("amk51_batch", batch);
                        }
                    } catch (_) { $.Msg("[Jump] J51 incomplete=CLOSED"); }
                }
// @endpersistence
// @plan
                // A failed dispatch may already have changed gameplay. Retain
                // the last affected keys for this account epoch, never commands.
                if (!complete && attempted.length && root.IsValid() && opening.session === memorySession()) {
                    opening.interrupted = true;
                    memorySet("interrupted", [opening.session].concat(attempted).join("|"));
                    if (opening.report) opening.report(interruptedNotice(opening.session));
                }
// @endplan
                if (!complete) uiLog("save=interrupted");
                var values = complete ? desired : compact(progress);
                if (valid() && matches(pair) && (complete || values.join("|") !== initial.join("|"))) {
                    root.SetAttributeString(beforeSave, opening.observed);
                    root.SetAttributeString(cache, values.join("|"));
// @memory
                    root.SetAttributeString(trustedName, values.filter(function (key) {
                        return requests.indexOf(key) >= 0;
                    }).join("|"));
                    if (complete && values.join("|") !== initial.join("|") &&
                            root.GetAttributeString(cache, "") === values.join("|")) {
                        try { memoryConfirm(values.slice()); }
                        catch (_) { uiLog("save=memory-unavailable"); }
                    }
// @endmemory
                    refreshRow(values);
                }
            }
        }
// @memory
        function markWaiting(on) {
            if (row.IsValid() && row.GetAttributeString("amk48_edit", "") === opening.edit)
                row.SetAttributeString("amk53_wait", on ? opening.edit : "");
        }
// @endmemory
        var polls = 0;
        function wait() {
            try {
                if (valid() && unchanged()) {
                    if (matches(expected)) {
                        waitingForNative = false;
// @memory
                        markWaiting(false);
// @endmemory
                        apply();
                        return;
                    }
                    if (matches(expected, true) && ++polls < 21) {
                        $.Schedule(0.05, wait);
                        return;
                    }
                }
                uiLog("save=native-unverified");
            } catch (_) { uiLog("save=interrupted"); }
            waitingForNative = false;
// @memory
            markWaiting(false);
// @endmemory
        }
        try {
            if (!valid() || !matches(original) || !unchanged()) return false;
// @plan
            // Check the entire batch before sending even the first command.
            // A mixed edit may release a native key, so check the desired pair.
            if (opening.interrupted) return false;
            if (!plan.changed && !expected) return true;
            checkSavedOwners(additions, owners, row);
            var used = nativeKeys(row).used;
            if (additions.some(function (key) {
                return pair.indexOf(key) >= 0 || used[key] || (owners[key] && !owners[key].jump);
            })) return false;
// @endplan
            if (!expected) return apply();
            if (!nativeButton || !nativeButton.enabled || expected.indexOf("?") >= 0) return false;
            waitingForNative = true;
// @memory
            markWaiting(true);
// @endmemory
            $.DispatchEvent("CitadelConfirmKeyBind", nativeButton);
            // The popup can already be gone. Only the Settings row can
            // acknowledge the requested pair, including an explicitly cleared slot.
            wait();
        } catch (_) {
            waitingForNative = false;
// @memory
            markWaiting(false);
// @endmemory
            uiLog("save=interrupted");
        }
        // Native confirmation owns dismissal. Never submit or close it twice.
        return false;
    }
