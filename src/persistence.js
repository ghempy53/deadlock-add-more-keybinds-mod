// F7 only. The engine prints matches between queued markers. Do not read
// the reply, treat dispatch as success or copy any console text into the UI.
function jumpCheckpoint(phase) {
    var tag = "echo AMK51_" + phase;
    try {
        $.DispatchEvent("CitadelConCommand", tag + "_BEGIN");
        $.DispatchEvent("CitadelConCommand", "key_findbinding +in_mantle");
        $.DispatchEvent("CitadelConCommand", tag + "_END");
    } catch (_) {
        $.Msg("[Jump] J51 incomplete=" + phase);
    }
}
