const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the browser module without requiring a package-wide module type change.
const serviceText = fs.readFileSync(path.join(__dirname, '..', 'poll-service.js'), 'utf8')
  .replace('import { firebaseConfig } from "./firebase-config.js";', 'const firebaseConfig = {};');
const service = import(`data:text/javascript;base64,${Buffer.from(serviceText).toString('base64')}`);

test('poll page links to privacy information before the voting controls', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'priority-polls.html'), 'utf8');
  const notice = html.indexOf('<a href="privacy-policy.html">Privacy Policy</a>');
  assert.ok(notice >= 0);
  assert.ok(notice < html.indexOf('class="poll-controls"'));
  assert.match(html, /Google Firebase/);
  assert.match(html, /anonymous Firebase authentication/);
});

test('combines all sources and calculates percentages', async () => {
  const { fields, calculateResults } = await service;
  const data = Object.fromEntries(fields.map(field => [field, 0]));
  Object.assign(data, {
    option1Website: 2, option1Facebook: 3, option1Instagram: 1,
    option2Website: 1, option2Facebook: 2, option3Instagram: 1
  });
  assert.deepEqual(calculateResults(data), {
    options: [6, 3, 1], total: 10, percentages: [60, 30, 10]
  });
});

test('handles empty polls and rejects invalid stored totals', async () => {
  const { fields, calculateResults, validCounts } = await service;
  const data = Object.fromEntries(fields.map(field => [field, 0]));
  assert.deepEqual(calculateResults(data), {
    options: [0, 0, 0], total: 0, percentages: [0, 0, 0]
  });
  for (const invalid of [-1, 0.5, '2', 1000000001, undefined]) {
    assert.equal(validCounts({ ...data, option1Website: invalid }), false);
    assert.throws(() => calculateResults({ ...data, option1Website: invalid }));
  }
});

test('poll cards show voting and results without administrative controls', async () => {
  const { fields, calculateResults } = await service;
  const counts = Object.fromEntries(fields.map(field => [field, 0]));
  counts.option1Facebook = 3;
  const controls = element('div');
  const choices = { children: ['First', 'Second', 'Third'].map(textContent => ({ textContent })) };
  const card = {
    dataset: { poll: 'week1' },
    querySelector(selector) {
      return selector === '.poll-choices' ? choices : controls;
    }
  };
  const document = {
    createElement: element,
    querySelectorAll: () => [card]
  };
  const script = fs.readFileSync(path.join(__dirname, '..', 'poll-page.js'), 'utf8')
    .replace(/^import .*;\s*/, '');
  await vm.runInNewContext(`(async () => { ${script} })()`, {
    document,
    window: { addEventListener() {} },
    localStorage: { getItem: () => null },
    console,
    calculateResults,
    loadPolls: async () => ({ week1: counts }),
    loadPoll: async () => counts,
    vote: async () => {}
  });

  assert.equal(controls.children.filter(child => child.tagName === 'div').length, 3);
  assert.equal(controls.children.some(child => child.tagName === 'details'), false);
  assert.equal(controls.children[0].children[0].disabled, false);
  assert.equal(controls.children[0].children[2].textContent, '3 votes (100%)');
  assert.equal(controls.children[3].textContent, 'Total combined votes: 3');
});

function element(tagName) {
  return {
    tagName,
    children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    addEventListener() {},
    setAttribute() {}
  };
}
