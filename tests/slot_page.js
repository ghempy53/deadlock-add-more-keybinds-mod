// A fresh VM models one top-level browser document. Only the supplied
// localStorage survives a restart. Panorama and network delivery are external.
const {readFileSync} = require("node:fs");
const {runInNewContext} = require("node:vm");
const {webcrypto} = require("node:crypto");
const url = "https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-v1.html";
const local = "file:///panorama/amk-v1.html";
const html = readFileSync(__dirname + "/../src/amk-v1.html", "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function storage() {
    const records = new Map(), calls = [];
    return {records, calls,
        getItem(name) {
            calls.push(["get", name]);
            return records.get(name) ?? null;
        },
        setItem(name, value) {
            calls.push(["set", name, value]);
            records.set(name, value);
        }
    };
}

function page(disk, {initial = url, embedded = false, opener = null, denied = false, locks, crypto = webcrypto} = {}) {
    const document = {title: html.match(/<title>([^<]+)<\/title>/)[1]};
    let listener;
    const location = new URL(initial);
    const window = {
        location, opener, crypto, localStorage: disk, navigator: {locks},
        history: {replaceState(state, title, path) { location.href = new URL(path, location).href; }},
        addEventListener(name, fn) { if (name === "hashchange") listener = fn; }
    };
    if (denied) Object.defineProperty(window, "localStorage", {get() { throw Error("private"); }});
    window.self = window;
    window.top = embedded ? {} : window;
    runInNewContext(script, {window, document});
    return {document, window, send(fullURL) {
        if (!fullURL.startsWith(url + "#") && !fullURL.startsWith(initial.split("#", 1)[0] + "#")) throw Error("expected fixed page URL with a fragment");
        location.href = fullURL;
        const result = listener?.({newURL: location.href});
        return result ? result.then(() => document.title) : document.title;
    }};
}

module.exports = {page, storage, url, local, html, script};
