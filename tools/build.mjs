// Writes index.json, the list ExoStore reads.
//   node tools/build.mjs           after adding or changing a pack
//   node tools/build.mjs --check   fails when index.json is out of date
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KINDS, fileNameOf, readPack } from "./formats.mjs";

const root = new URL("..", import.meta.url);
const file = (path) => new URL(path, root);

/** `previous` is the index until now: an unchanged pack keeps its date. */
export function buildIndex(previous, today = new Date().toISOString().slice(0, 10)) {
  const apps = {}, addons = [];
  const names = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(file(`${e.name}/app.json`)));
  for (const { name: app } of names) {
    apps[app] = JSON.parse(readFileSync(file(`${app}/app.json`), "utf8"));
    const folders = readdirSync(file(app), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    const strange = folders.find((f) => !KINDS.includes(f) || !apps[app][f]);
    if (strange) throw new Error(`${app}/${strange}: this kind is not in ${app}/app.json`);
    for (const kind of KINDS.filter((k) => folders.includes(k))) {
      for (const f of readdirSync(file(`${app}/${kind}`)).sort()) {
        const path = `${app}/${kind}/${f}`;
        if (!f.endsWith(".json")) throw new Error(`${path}: a pack is a .json file`);
        const id = f.slice(0, -5);
        const bytes = readFileSync(file(path));
        let pack;
        try {
          pack = readPack(app, kind, id, bytes.toString("utf8"));
        } catch (e) {
          throw new Error(`${path}: ${e.message}`, { cause: e });
        }
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const before = previous?.addons?.find((a) => a.app === app && a.kind === kind && a.id === id);
        addons.push({
          app,
          kind,
          id,
          name: pack.name,
          description: pack.description ?? "",
          updated: pack.updated ?? (before?.sha256 === sha256 ? before.updated : today),
          bytes: bytes.length,
          sha256,
          fileName: fileNameOf(app, kind, id),
          preview: pack.preview,
        });
      }
    }
  }
  // As it reads back from the file, without the fields that are undefined.
  return JSON.parse(JSON.stringify({ format: "exosynk-addon-index", version: 1, apps, addons }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = file("index.json");
  const old = existsSync(path) ? readFileSync(path, "utf8") : "null";
  try {
    const text = JSON.stringify(buildIndex(JSON.parse(old)), null, 1) + "\n";
    if (process.argv.includes("--check")) {
      if (text !== old) throw new Error("index.json is out of date. Run: node tools/build.mjs");
      console.log("index.json is up to date");
    } else {
      writeFileSync(path, text);
      console.log(`index.json: ${JSON.parse(text).addons.length} packs, ${text.length} bytes`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
