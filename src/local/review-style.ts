export const reviewStyle = `
:root {
  color-scheme: light;
  --teal: #006c61; --teal-dark: #0a544c; --navy: #163844;
  --ink: #24343b; --muted: #5b6f74; --paper: #fafbf9; --surface: #ffffff;
  --tint: #eef3f0; --tint-strong: #e7f0ee; --line: #c3d4d1; --line-soft: #dde7e4;
}

* { box-sizing: border-box; }

body {
  margin: 0; color: var(--ink); background: var(--paper);
  font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
}

.masthead {
  display: flex; align-items: baseline; gap: 0.75rem; flex-wrap: wrap;
  padding: 0.85rem 1.25rem; background: var(--navy); color: #f4f8f7; border-bottom: 3px solid var(--teal);
}
.masthead strong { font-size: 1.1rem; letter-spacing: 0.03em; }
.masthead span { margin-left: auto; font-size: 0.9rem; color: #a9c8c3; }

main { max-width: 64rem; margin: 0 auto; padding: 1.75rem 1.25rem 3.5rem; }

h1, h2, h3 { line-height: 1.25; color: var(--navy); }
h1 { font-size: 1.6rem; margin: 0.25rem 0 1.1rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--line-soft); }
h2 { font-size: 1.2rem; margin: 1.7rem 0 0.6rem; }
h3 { font-size: 1.05rem; margin: 1.2rem 0 0.5rem; }
p { margin: 0.55rem 0; }

p[role="status"] {
  margin: 1rem 0; padding: 0.6rem 0.85rem; background: var(--tint-strong);
  border-left: 4px solid var(--teal); border-radius: 0 0.4rem 0.4rem 0;
}

form, section, details { margin: 1rem 0; }

fieldset {
  margin: 1.4rem 0; padding: 1rem 1.1rem; background: var(--surface);
  border: 1px solid var(--line); border-radius: 0.5rem;
}
legend { padding: 0 0.45rem; font-size: 0.95rem; font-weight: 600; color: var(--navy); }

label { display: block; margin: 0.6rem 0; font-size: 0.95rem; color: #33474e; }
input[type="checkbox"] { width: auto; margin-right: 0.45rem; accent-color: var(--teal); }

input, select, button, textarea { font: inherit; max-width: 100%; }
input[type="text"], input[type="number"], select, textarea {
  padding: 0.5rem 0.65rem; color: inherit; background: var(--surface);
  border: 1px solid var(--line); border-radius: 0.4rem;
}
input[type="text"], select, textarea { width: 100%; }
textarea { resize: vertical; }
input:focus, select:focus, textarea:focus { border-color: var(--teal); }

button {
  margin: 0.35rem 0.4rem 0.35rem 0; padding: 0.55rem 1.05rem; font-weight: 600; line-height: 1.3;
  color: var(--navy); background: var(--surface); border: 1px solid var(--teal); border-radius: 0.45rem; cursor: pointer;
}
button:hover { background: var(--tint-strong); }
button[name="op"] { color: #ffffff; background: var(--teal); }
button[name="op"]:hover { background: var(--teal-dark); }
button[name="op"][value="finalize"] { background: var(--navy); }
button[name="op"][value="finalize"]:hover { background: #0f2830; }
form[action="/close"] button, form[action="/revoke"] button {
  color: var(--muted); background: transparent; border-color: var(--line);
}
form[action="/close"] button:hover, form[action="/revoke"] button:hover { background: var(--tint); color: var(--navy); }

a { color: var(--teal); }
a:hover { color: var(--navy); }

small { font-size: 0.8rem; color: var(--muted); }
code {
  padding: 0.1em 0.35em; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85em; background: var(--tint); border-radius: 0.3em;
}
pre {
  margin: 0.8rem 0; padding: 0.8rem 0.9rem; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85rem; background: var(--tint); border: 1px solid var(--line-soft); border-radius: 0.45rem;
  white-space: pre-wrap; overflow-wrap: anywhere;
}

ul { padding-left: 0; list-style: none; }
li { margin: 0.45rem 0; border-left: 2px solid var(--line); padding-left: 1rem; }
main > ul { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr)); }
main > ul > li { background: var(--surface); padding: 1rem; border: 1px solid var(--line-soft); border-radius: 0.4rem; }
main, fieldset, li, form, code, label, select, textarea { min-width: 0; overflow-wrap: anywhere; }
main, label, button, summary { word-break: keep-all; }
code { word-break: break-word; }
form[action="/grant"], form[action="/policy"] { background: var(--surface); padding: 1rem; border: 1px solid var(--line); border-radius: 0.5rem; }
form[action="/grant"] button, form[action="/policy"] button, form[action="/initialize"] button { background: var(--teal); color: #fff; }
form[action="/grant"] button:hover, form[action="/policy"] button:hover { background: var(--teal-dark); }
fieldset[data-issue="true"] { border-left: 4px solid #b46421; }
fieldset[data-issue="true"] > legend { color: #91440b; }
@media (min-width: 50rem) {
  form[action="/grant"] { display: grid; grid-template-columns: 14rem 1fr auto; gap: 1rem; align-items: end; }
  form[action="/grant"] button { margin-bottom: 0.6rem; }
}
li form { margin: 0.5rem 0 0; }

details {
  padding: 0.6rem 0.9rem; background: #f2f6f4;
  border: 1px solid var(--line-soft); border-radius: 0.5rem;
}
summary { font-weight: 600; color: var(--navy); cursor: pointer; }
summary:hover { color: var(--teal); }

a:focus-visible, button:focus-visible, select:focus-visible, summary:focus-visible,
input:focus-visible, textarea:focus-visible { outline: 3px solid var(--teal); outline-offset: 2px; }

::selection { background: #cde5e1; }

@media (max-width: 40rem) {
  main { padding: 1.25rem 1rem 3rem; }
  .masthead { padding: 0.7rem 1rem; }
  h1 { font-size: 1.35rem; }
  fieldset { padding: 0.85rem; }
  pre, code { font-size: 0.8rem; }
}
`;
