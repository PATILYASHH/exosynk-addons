import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { MAX_BYTES, readPack } from "./formats.mjs";
import { buildIndex } from "./build.mjs";

const root = new URL("..", import.meta.url);
const text = (path) => readFileSync(new URL(path, root), "utf8");
const pack = (path) => JSON.parse(text(path));
const refused = (kind, id, change, why, path = `xpenc/${kind}/${id}.json`) => {
  const data = pack(path);
  change(data);
  assert.throws(() => readPack("xpenc", kind, id, JSON.stringify(data)), why);
};

test("every pack here is one its app accepts, and index.json lists them all", () => {
  const index = JSON.parse(text("index.json"));
  const files = Object.keys(index.apps).flatMap((app) =>
    Object.keys(index.apps[app]).flatMap((kind) =>
      readdirSync(new URL(`${app}/${kind}/`, root)).map((f) => `${app}/${kind}/${f.replace(".json", "")}`),
    ),
  );
  assert.deepEqual(index.addons.map((a) => `${a.app}/${a.kind}/${a.id}`).sort(), files.sort());
  assert.deepEqual(buildIndex(index), index);
});

test("a pack's preview says what is in it", () => {
  const read = (kind, id) => readPack("xpenc", kind, id, text(`xpenc/${kind}/${id}.json`));
  const india = read("icons", "in");
  assert.equal(india.preview.count, pack("xpenc/icons/in.json").logos.length);
  assert.equal(india.preview.sample.length, 8);
  assert.equal(read("themes", "newyear27").preview.dark.bg, "#060A1C");
  assert.equal(read("languages", "bn").preview.nativeName, "বাংলা");
  const student = read("templates", "student");
  assert.equal(student.preview.count, 34);
  assert.match(student.description, /college/);
});

test("the date stays while a file stays the same", () => {
  const index = JSON.parse(text("index.json"));
  const first = index.addons.find((a) => a.kind === "templates");
  const old = { ...index, addons: index.addons.map((a) => (a === first ? { ...a, updated: "2026-01-02" } : a)) };
  const again = (previous) => buildIndex(previous, "2027-05-05").addons.find((a) => a.kind === "templates" && a.id === first.id).updated;
  assert.equal(again(old), "2026-01-02");
  old.addons = old.addons.map((a) => (a.id === first.id && a.kind === "templates" ? { ...a, sha256: "0" } : a));
  assert.equal(again(old), "2027-05-05");
});

test("what an app would refuse, or what isn't only data, is refused here", () => {
  assert.throws(() => readPack("xpenc", "themes", "x", " ".repeat(MAX_BYTES + 1)), /4 MB/);
  assert.throws(() => readPack("xpenc", "themes", "x", "{"), /JSON/);
  assert.throws(() => readPack("planr", "themes", "x", "{}"), /planr/);
  refused("themes", "summer27", (d) => (d.format = "xpenc-icon-pack"), /format/);
  refused("themes", "summer27", (d) => (d.id = "other"), /file name/);
  refused("themes", "summer27", (d) => (d.light.bg = "red;background:url(//x)"), /light\.bg/);
  refused("themes", "summer27", (d) => (d.light.text = d.light.bg), /contrast/);
  refused("themes", "summer27", (d) => (d.motifs[0].path = 'M0 0"onload="alert(1)'), /motif 1/);
  refused("icons", "in", (d) => (d.logos[1].id = d.logos[0].id), /twice/);
  refused("icons", "in", (d) => (d.logos[1].path = "<svg/>"), /hdfc_bank/);
  refused("icons", "in", (d) => (d.logos[0].image = "PHN2Zz4="), /sbi.*WebP/);
  refused("icons", "in", (d) => delete d.logos[0].text, /sbi/);
  refused("languages", "ar", (d) => (d.strings["{0} left"] = "{1}"), /\{1\}/);
  refused("languages", "ar", (d) => (d.strings.Save = 5), /Save/);
  refused("languages", "ar", (d) => (d.code = "en"), /file name|English/);
  refused("templates", "student", (d) => (d.expense[0].children = [{ name: "a", icon: "other", color: "#112233", children: [] }]), /two levels/);
  refused("templates", "student", (d) => (d.expense[0].name = "x".repeat(41)), /40/);
  refused("templates", "student", (d) => (d.expense[0].color = "blue"), /color/);
  refused("templates", "student", (d) => (d.script = "x"), /script/);
});
