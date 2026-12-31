// Reads a pack the way its app does, and refuses what the app would refuse.
// The rules for XPENC come from its lib/core/icon_packs/icon_pack.dart,
// lib/core/theme/theme_pack.dart, lib/core/l10n/language_pack.dart and
// lib/data/category_template_file.dart.

export const MAX_BYTES = 4 * 1024 * 1024;
export const KINDS = ["templates", "languages", "themes", "icons"];

const HEX = /^#[0-9A-Fa-f]{6}$/;
// Path commands and numbers, nothing else.
const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\- \n]+$/;
const isPath = (p) => typeof p === "string" && p.length <= 20000 && PATH.test(p);
const isText = (t, max) => typeof t === "string" && t.trim() !== "" && t.length <= max;
const isObject = (o) => typeof o === "object" && o !== null && !Array.isArray(o);

function need(ok, why) {
  if (!ok) throw new Error(why);
}
/** Unknown names are most often typing mistakes, and the app would ignore them silently. */
function onlyKeys(data, keys) {
  for (const key of Object.keys(data)) need(keys.includes(key), `"${key}" is not part of this format`);
}
function optionalDate(date) {
  need(date === undefined || /^\d{4}-\d\d-\d\d$/.test(date), `"updated" must look like 2027-01-31`);
  return date;
}

const READERS = {
  xpenc: { icons, themes, languages, templates },
};

/**
 * What a pack is called and what its preview needs. Throws an Error that says
 * what is wrong.
 */
export function readPack(app, kind, id, text) {
  const read = READERS[app]?.[kind];
  need(read, `${app} has no ${kind} yet`);
  need(Buffer.byteLength(text) <= MAX_BYTES, "a pack may be 4 MB at most");
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`this is not JSON: ${e.message}`);
  }
  need(isObject(data), "this is not JSON with { … } around it");
  return read(data, id);
}

/** The name a downloaded pack gets. */
export function fileNameOf(app, kind, id) {
  const word = { icons: "icons", themes: "theme", languages: "language", templates: "template" }[kind];
  return `${app}-${word}-${id}.json`;
}

// ── icons ────────────────────────────────────────────────────────────────

const GROUPS = ["bank", "pay", "invest", "shop", "food", "travel", "bills", "fun", "other"];

function icons(d, id) {
  need(d.format === "xpenc-icon-pack" && d.version === 1, `"format" must be "xpenc-icon-pack", with "version" 1`);
  onlyKeys(d, ["format", "version", "id", "name", "nativeName", "flag", "countries", "updated", "minAppVersion", "credits", "groups", "logos"]);
  need(d.id === id, `"id" (${d.id}) and the file name (${id}) must be the same`);
  need(/^[a-z]{2,8}$/.test(id), "an icon pack's id is 2 to 8 small letters");
  need(isText(d.name, 60), `"name" is missing or longer than 60 letters`);
  need(d.nativeName === undefined || isText(d.nativeName, 60), `"nativeName" is longer than 60 letters`);
  need(Array.isArray(d.logos) && d.logos.length > 0 && d.logos.length <= 2000, `"logos" needs 1 to 2000 logos`);
  const seen = new Set();
  for (const l of d.logos) {
    need(isObject(l) && /^[a-z0-9_]{1,24}$/.test(l.id), `a logo's id is small letters, digits and _, 24 at most: ${l?.id}`);
    const say = `logo ${l.id}: `;
    need(!seen.has(l.id), `${say}this id is there twice`);
    seen.add(l.id);
    need(`logo:${id}.${l.id}`.length <= 40, `${say}the id is too long together with the pack's`);
    onlyKeys(l, ["id", "name", "group", "color", "path", "text", "image", "aliases"]);
    need(isText(l.name, 60), `${say}"name" is missing or too long`);
    need(GROUPS.includes(l.group), `${say}"group" must be one of ${GROUPS.join(", ")}`);
    need(HEX.test(l.color), `${say}"color" must look like #1A2B3C`);
    need((l.path === undefined) !== (l.text === undefined), `${say}it needs either "path" or "text"`);
    need(l.path === undefined || isPath(l.path), `${say}"path" is not a drawing of 20000 characters at most`);
    need(l.text === undefined || (isText(l.text, 16) && [...l.text].length <= 4), `${say}"text" is 1 to 4 letters`);
    if (l.image !== undefined) {
      const bytes = typeof l.image === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(l.image) ? Buffer.from(l.image, "base64") : null;
      need(bytes?.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP", `${say}"image" is not a WebP picture`);
    }
    need(l.aliases === undefined || (Array.isArray(l.aliases) && l.aliases.every((a) => isText(a, 40))), `${say}"aliases" is a list of names`);
  }
  const sample = d.logos.slice(0, 8).map(({ name, color, path, text, image }) => ({ name, color, path, text, image }));
  return {
    name: d.name,
    updated: optionalDate(d.updated),
    preview: { count: d.logos.length, nativeName: d.nativeName, flag: d.flag, countries: d.countries ?? [], sample },
  };
}

// ── themes ───────────────────────────────────────────────────────────────

const COLORS = ["bg", "surface", "surfaceHigh", "track", "border", "text", "textMuted", "accent", "primary", "onPrimary"];
const MONEY = ["#16A34A", "#DC2626", "#2563EB", "#A855F7"];

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function palette(p, mode) {
  need(isObject(p), `"${mode}" is missing`);
  for (const c of COLORS) need(HEX.test(p[c]), `${mode}.${c} must look like #1A2B3C`);
  onlyKeys(p, COLORS);
  need((luminance(p.bg) < luminance(p.text)) === (mode === "dark"), "light and dark are swapped, or there is no contrast at all");
  const atLeast = (a, b, min) =>
    need(contrast(p[a] ?? a, p[b]) >= min, `${mode}: too little contrast between ${a} and ${b} (${contrast(p[a] ?? a, p[b]).toFixed(1)}, needs ${min})`);
  for (const back of ["bg", "surface", "surfaceHigh"]) {
    atLeast("text", back, 4.5);
    atLeast("textMuted", back, 3);
  }
  atLeast("onPrimary", "primary", 4.5);
  atLeast("accent", "surfaceHigh", 3);
  atLeast("track", "surfaceHigh", 1.05);
  need(contrast(p.surfaceHigh, p.bg) >= 1.05 || contrast(p.border, p.bg) >= 1.3, `${mode}: cards can't be told from the background`);
  for (const money of MONEY) atLeast(money, "surfaceHigh", 2.5);
}

/** Every colour and drawing inside "effects", whatever the effect is. */
function checkEffects(value, where = "effects") {
  if (!isObject(value) && !Array.isArray(value)) return;
  for (const [key, v] of Object.entries(value)) {
    const at = `${where}.${key}`;
    if (key === "path") need(isPath(v), `${at} is not a drawing`);
    else if (typeof v === "string" && v.startsWith("#")) need(HEX.test(v), `${at} must look like #1A2B3C`);
    else if (typeof v === "string") need(/^[a-zA-Z]{1,20}$/.test(v), `${at} is not a word`);
    else checkEffects(v, at);
  }
}

function themes(d, id) {
  need(d.format === "xpenc-theme" && d.version === 1, `"format" must be "xpenc-theme", with "version" 1`);
  onlyKeys(d, ["format", "version", "id", "name", "description", "base", "updated", "light", "dark", "motifs", "effects"]);
  need(d.id === id, `"id" (${d.id}) and the file name (${id}) must be the same`);
  need(/^[a-z0-9_]{2,19}$/.test(id), "a theme's id is 2 to 19 small letters, digits and _");
  need(isText(d.name, 40), `"name" is missing or longer than 40 letters`);
  need(isText(d.description, 100), `"description" is missing or longer than 100 letters`);
  need(["classic", "noir", "ice"].includes(d.base), `"base" must be classic, noir or ice`);
  palette(d.light, "light");
  palette(d.dark, "dark");
  const motifs = d.motifs ?? [];
  need(Array.isArray(motifs) && motifs.length <= 24, `"motifs" is a list of 24 at most`);
  motifs.forEach((m, i) => {
    const within = (key, min, max) => typeof m[key] === "number" && m[key] >= min && m[key] <= max;
    need(
      isObject(m) && isPath(m.path) && HEX.test(m.color) && (m.darkColor === undefined || HEX.test(m.darkColor)) &&
        within("x", -0.2, 1.2) && within("y", -0.2, 1.2) && within("size", 8, 240) && within("opacity", 0.02, 0.9) &&
        (m.turn === undefined || within("turn", -360, 360)),
      `motif ${i + 1}: something in it is wrong, so XPENC would leave it out`,
    );
  });
  checkEffects(d.effects);
  return {
    name: d.name,
    description: d.description,
    updated: optionalDate(d.updated),
    preview: { base: d.base, light: d.light, dark: d.dark },
  };
}

// ── languages ────────────────────────────────────────────────────────────

const holes = (t) => t.match(/\{\d+\}/g) ?? [];

function languages(d, id) {
  need(d.xpencLanguagePack === 1, `"xpencLanguagePack" must be 1`);
  onlyKeys(d, ["xpencLanguagePack", "code", "englishName", "nativeName", "coverage", "strings"]);
  need(d.code === id, `"code" (${d.code}) and the file name (${id}) must be the same`);
  need(/^[a-z]{2,3}$/.test(id) && id !== "en", "a language's code is 2 or 3 small letters, and English is in the app");
  need(isText(d.englishName, 40) && isText(d.nativeName, 40), `"englishName" and "nativeName" are needed, 40 letters at most`);
  need(Number.isInteger(d.coverage) && d.coverage >= 0 && d.coverage <= 100, `"coverage" is a number from 0 to 100`);
  need(isObject(d.strings), `"strings" is missing`);
  const strings = Object.entries(d.strings);
  need(strings.length > 0 && strings.length <= 20000, `"strings" needs 1 to 20000 texts`);
  for (const [english, own] of strings) {
    need(typeof own === "string" && own !== "", `"${english}" has no translation. Leave the line out instead`);
    const extra = holes(own).find((h) => !holes(english).includes(h));
    need(!extra, `"${english}": the translation has ${extra}, which the English doesn't`);
  }
  return { name: d.englishName, preview: { nativeName: d.nativeName, coverage: d.coverage, count: strings.length } };
}

// ── templates ────────────────────────────────────────────────────────────

function templates(d, id) {
  need(d.format === "xpenc-category-template" && d.version === 1, `"format" must be "xpenc-category-template", with "version" 1`);
  onlyKeys(d, ["format", "version", "name", "description", "income", "expense"]);
  need(/^[a-z0-9-]{2,40}$/.test(id), "a template's file name is small letters, digits and -, 40 at most");
  need(isText(d.name, 60), `"name" is missing or longer than 60 letters`);
  need(isText(d.description, 400), `"description" is missing or longer than 400 letters`);
  let count = 0;
  const list = (cats, top) => {
    need(Array.isArray(cats), "income, expense and children are lists");
    for (const c of cats) {
      count++;
      need(isObject(c) && isText(c.name, 40), `a category's name is 1 to 40 letters: ${c?.name}`);
      onlyKeys(c, ["name", "icon", "color", "children"]);
      need(isText(c.icon, 40), `${c.name}: "icon" is missing`);
      need(HEX.test(c.color), `${c.name}: "color" must look like #1A2B3C`);
      if (c.children !== undefined) {
        need(top, `${c.name}: categories go two levels deep, not more`);
        list(c.children, false);
      }
    }
  };
  list(d.income ?? [], true);
  list(d.expense ?? [], true);
  need(count > 0 && count <= 400, "a template needs 1 to 400 categories");
  const groups = (d.expense ?? []).map(({ name, color, children = [] }) => ({ name, color, count: children.length }));
  return { name: d.name, description: d.description, preview: { count, groups } };
}
