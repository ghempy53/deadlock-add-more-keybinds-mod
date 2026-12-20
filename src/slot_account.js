// One local account, never a persona name, player index, profile card or party
// member. A missing identity disables slot storage. Re-evaluate on every use
// so a popup cannot continue using a previously selected account.
function memoryAccount(settings) {
    var account = "";
    function accept(value) {
        if (typeof value !== "string" && typeof value !== "number") return false;
        var id = String(value);
        if (!/^[1-9][0-9]{0,9}$/.test(id) || Number(id) >= 0xffffffff) return false;
        if (account && account !== id) return false;
        account = id;
        return true;
    }
    try {
        // Settings owns this specific CitadelUserName with accountid="local".
        // Read only its resolved number. The literal XML attribute is no ID.
        // Search only direct children of this Settings instance. Another
        // popup (including one being torn down) can have the same anchor.
        if (!settings || !settings.IsValid() ||
                (settings.paneltype || settings.id) !== "PopupSettings") return "";
        var anchors = settings.Children().filter(function (child) {
            return child.id === "AMKLocalAccount";
        });
        if (anchors.length !== 1) return "";
        var name = anchors[0];
        if (!name.IsValid() || name.paneltype !== "CitadelUserName" ||
                name.GetParent() !== settings) return "";
        var id = name.accountid;
        if (id !== undefined && id !== "local" && !accept(id)) return "";

        // Optional, context-dependent. Only explicit local account fields
        // count. SteamID64 numbers have already lost precision in JS.
        if (typeof Game !== "undefined" && Game && typeof Game.GetLocalPlayerInfo === "function") {
            var info = Game.GetLocalPlayerInfo();
            if (info) {
                if (info.accountid !== undefined && !accept(info.accountid)) return "";
                if (info.account_id !== undefined && !accept(info.account_id)) return "";
                var steam = info.player_steamid;
                if (steam !== undefined) {
                    if (typeof steam !== "string" || !/^[0-9]{17}$/.test(steam)) return "";
                    // Public universe, individual account, desktop instance.
                    if (!accept(String(BigInt(steam) - BigInt("76561197960265728")))) return "";
                }
            }
        }
        if (!settings.IsValid() || !name.IsValid() || name.GetParent() !== settings) return "";
        return account ? namespace("amk.slot-memory.account.v1:" + account) : "";
    } catch (_) { return ""; }

    // Panorama has no browser crypto dependency. SHA-256, first 128 bits,
    // for this one fixed ASCII prefix plus up to ten decimal digits. This
    // pseudonym separates records. The small input space makes it guessable.
    // It provides neither authentication nor confidentiality.
    function namespace(text) {
        var k = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
            0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
            0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
            0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
            0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
        ];
        function rotate(x, n) { return (x >>> n) | (x << (32 - n)); }
        function hex(x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }
        var w = new Array(64).fill(0);
        for (var i = 0; i <= text.length; i++) {
            var byte = i === text.length ? 0x80 : text.charCodeAt(i);
            w[i >> 2] |= byte << (24 - 8 * (i % 4));
        }
        w[15] = text.length * 8;
        var a = 0x6a09e667, b = 0xbb67ae85, c = 0x3c6ef372, d = 0xa54ff53a;
        var e = 0x510e527f, f = 0x9b05688c, g = 0x1f83d9ab, h = 0x5be0cd19;
        for (var t = 0; t < 64; t++) {
            if (t >= 16) {
                var x = w[t - 15], y = w[t - 2];
                var s0 = rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3);
                var s1 = rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10);
                w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
            }
            var sum1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
            var sum0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
            var t1 = h + sum1 + ((e & f) ^ (~e & g)) + k[t] + w[t];
            var t2 = sum0 + ((a & b) ^ (a & c) ^ (b & c));
            h = g; g = f; f = e; e = (d + t1) | 0;
            d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        return hex(a + 0x6a09e667) + hex(b + 0xbb67ae85) + hex(c + 0x3c6ef372) + hex(d + 0xa54ff53a);
    }
}
