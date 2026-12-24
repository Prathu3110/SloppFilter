// Run: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../extension/label.js'), 'utf8'));
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', `${name}.json`), 'utf8'));

test('AI-labelled Short', () => assert.equal(readLabel(fixture('ai')), 'ai'));
test('AI label in Hindi', () => assert.equal(readLabel(fixture('ai-hindi')), 'ai'));
test('auto-dubbed Short is not AI', () => assert.equal(readLabel(fixture('auto-dubbed')), 'none'));
test('unlabelled Short', () => assert.equal(readLabel(fixture('unlabelled')), 'none'));
test('missing video is unknown, not human', () => assert.equal(readLabel(fixture('missing-video')), 'unknown'));
test('garbage is unknown', () => {
  for (const bad of [null, {}, { engagementPanels: [] }, { engagementPanels: [{}] }]) assert.equal(readLabel(bad), 'unknown');
});
