const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { ConfigError, loadConfig } = require('../config');

// Each test uses its own settings, independent of the developer's backend/.env.
function fixture(t, contents) {
    const dir = mkdtempSync(join(tmpdir(), 'afse-config-'));
    const file = join(dir, '.env');
    const keys = ['PORT', 'MONGODB_URI', 'MARVEL_PUBLIC_KEY', 'MARVEL_PRIVATE_KEY'];
    const saved = new Map(keys.map(key => [key, process.env[key]]));
    t.after(() => {
        for (const [key, value] of saved) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
        rmSync(dir, { recursive: true, force: true });
    });
    for (const key of keys) delete process.env[key];
    if (contents !== undefined) writeFileSync(file, contents);
    return file;
}

test('A missing .env allows startup with the default port and no database', t => {
    const file = fixture(t);
    assert.deepEqual(loadConfig(file), { port: 3000, uri: undefined });
});

test('The settings file supports quotes, comments, blank keys and MongoDB query parameters', t => {
    const uri = 'mongodb://127.0.0.1:27017/AFSE?retryWrites=true&w=majority';
    const file = fixture(t, [
        '# Local configuration', 'PORT = 3123 # Web server', 'MONGODB_URI="' + uri + '"',
        "MARVEL_PUBLIC_KEY='example#value'", 'MARVEL_PRIVATE_KEY=', ''
    ].join('\r\n'));
    assert.deepEqual(loadConfig(file), { port: 3123, uri });
    assert.equal(process.env.MARVEL_PUBLIC_KEY, 'example#value');
    assert.equal(process.env.MARVEL_PRIVATE_KEY, '');
});

test('Shell settings take precedence, including an explicitly disabled database', t => {
    const file = fixture(t, 'PORT=3000\nMONGODB_URI=mongodb://127.0.0.1:27017\n');
    process.env.PORT = '3100';
    process.env.MONGODB_URI = '';
    assert.deepEqual(loadConfig(file), { port: 3100, uri: '' });
});

test('An invalid port reports the expected range without echoing its value', t => {
    const file = fixture(t, 'PORT=invalid-value\n');
    assert.throws(() => loadConfig(file), error =>
        error instanceof ConfigError && error.message === 'PORT must be an integer between 1 and 65535.');
});
