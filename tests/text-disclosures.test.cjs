const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "..", "text-disclosures.js"), "utf8");

class Element {
  constructor(disclosure, interactive = false) {
    this.disclosure = disclosure;
    this.interactive = interactive;
  }
  closest(selector) {
    return selector.startsWith(".founder-disclosure")
      ? this.disclosure
      : (this.interactive ? this : null);
  }
}

function setup(selection = "") {
  let click;
  const document = { addEventListener: (type, handler) => { if (type === "click") click = handler; } };
  const window = { getSelection: () => ({ toString: () => selection }) };
  vm.runInNewContext(script, { document, window, Element });
  return (target) => click({ target });
}

test("clicking expanded text closes the disclosure", () => {
  const click = setup();
  const disclosure = { open: true };
  click(new Element(disclosure));
  assert.equal(disclosure.open, false);
});

test("interactive controls, selected text, and unrelated clicks do not close disclosures", () => {
  const disclosure = { open: true };
  setup()(new Element(disclosure, true));
  setup("selected text")(new Element(disclosure));
  setup()(new Element(null));
  setup()({});
  assert.equal(disclosure.open, true);
});
