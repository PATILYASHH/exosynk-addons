# ExoSynk add-ons

Templates, languages, themes and icons for the apps by ExoSynk Labs. People find them in [ExoStore](https://exostore.exosynk.com/exostore/addons), which reads them from here. What is on `main` is in the store about ten minutes later.

| Folder | What it holds |
|---|---|
| [`xpenc/templates`](xpenc/templates) | Ready-made category sets for XPENC |
| [`xpenc/languages`](xpenc/languages) | XPENC in other languages. English, Hindi, German, Japanese and Russian are inside the app |
| [`xpenc/themes`](xpenc/themes) | Colours, drawings and small effects for XPENC |
| [`xpenc/icons`](xpenc/icons) | Logos of banks, shops and apps, by country |

A pack is one JSON file with data, never code. An app never needs one to work.

## Add or correct one

1. Fork this repository and change a file, or add one. The easiest start is a copy of a pack that is already there.
2. Run the check. It needs [Node.js](https://nodejs.org) 22 or newer and installs nothing. It tells you what is wrong in plain words, and writes `index.json`, the list that ExoStore reads.

   ```sh
   node tools/build.mjs
   ```

3. Open a pull request with both files.

No GitHub account? Tell us in [Signal](https://signal.exosynk.com/signal/feedback/new?product=xpenc) what is missing or wrong.

### A template

In XPENC, open **More → Categories → Templates** and use **Share as file** on a set that works for you. Put the file in `xpenc/templates` and give it a short name, such as `freelancer.json`. Add a `description` of one or two sentences. A template holds names, icons and colours, never amounts or transactions.

### A language

`xpenc/languages/<code>.json` has XPENC's English text on the left and the translation on the right:

```json
"{0} left this month": "{0} restants ce mois-ci"
```

- Keep `{0}` and `{1}`; they stand for names and amounts, and may move within the sentence.
- Leave out what you can't translate. XPENC shows it in English.
- `coverage` is how much of the app is translated, in percent. From 50% on, ExoStore offers the language. Below that it asks for help with it.

### A theme

Ten colours for light, ten for dark, and a few drawings. Copy [`summer27.json`](xpenc/themes/summer27.json), change `id`, `name` and the colours, and name the file after the `id`. The check refuses a theme that would be hard to read. A drawing is SVG path data on a 24 × 24 grid.

### A logo

Each logo in `xpenc/icons` has a colour and either a drawing (`path`, SVG path data on a 24 × 24 grid) or up to four letters (`text`). An `id` never changes once it is published, because accounts in XPENC refer to it.

## Another app

`<app>/app.json` says which kinds an app takes and from which version on. The rules for each kind are in [`tools/formats.mjs`](tools/formats.mjs).

## Licence

[MIT](LICENSE). The logos are the exception: they are trademarks and artwork of their owners, shown only to tell accounts and payments apart. ExoSynk is not connected to or endorsed by these brands. Some marks come from [Simple Icons](https://simpleicons.org) (CC0 1.0).
