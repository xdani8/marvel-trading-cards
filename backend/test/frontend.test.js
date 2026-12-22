const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const frontend = join(__dirname, '../../frontend');
const read = file => readFileSync(join(frontend, file), 'utf8');

test('Browser files contain no signed URLs or server configuration keys', () => {
    for (const dir of readdirSync(frontend)) {
        for (const file of readdirSync(join(frontend, dir))) {
            if (!/\.(js|html)$/.test(file)) continue;
            const source = read(join(dir, file));
            assert.doesNotMatch(source, /gateway\.marvel\.com|\bapikey=|[?&]hash=|MARVEL_(PUBLIC|PRIVATE)_KEY|mongodb(\+srv)?:\/\//i);
        }
    }
});

function loadPage(page, fetch) {
    const elements = new Map();
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, { classList: { add() {}, remove() {} } });
            return elements.get(id);
        }
    };
    const storage = new Map([['userId', 'example-id']]);
    const localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
    const context = vm.createContext({ document, localStorage, window: { location: { replace() {} } }, URLSearchParams, fetch });
    vm.runInContext(read(page + '/script.js'), context);
    vm.runInContext(read('common/script.js'), context);
    return context;
}

test('The home page uses a same-origin URL and reports an unavailable catalog', async () => {
    const calls = [];
    const page = loadPage('home', async url => {
        calls.push(url);
        return new Response('', { status: 503 });
    });
    page.showAllCards();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ['/marvel/characters?offset=0&limit=16']);
    assert.match(page.document.getElementById('alert-msg').textContent, /Marvel Comics API/);
});

test('Simulated checkout sends only the user ID', async () => {
    const calls = [];
    const page = loadPage('cart', async (url, options) => {
        calls.push([url, options.method, JSON.parse(options.body)]);
        return Response.json({ credits: 5 });
    });
    page.document.getElementById('form').reportValidity = () => true;
    await page.buy();
    assert.deepEqual(calls, [['/buy', 'POST', { id: 'example-id' }]]);
    assert.equal(page.localStorage.getItem('user-credits'), 5);
});

test('Character appearance counts use English singular and plural forms', () => {
    const page = loadPage('album', async () => { throw new Error('Unexpected request'); });
    const counts = (comics, series, stories, events) => page.describeAppearances({
        comics: { available: comics }, series: { available: series },
        stories: { available: stories }, events: { available: events }
    });
    assert.equal(counts(1, 1, 2, 1), 'Appears in 1 comic, 1 series, 2 stories and 1 event.');
    assert.equal(counts(4, 2, 1, 0), 'Appears in 4 comics, 2 series, 1 story and 0 events.');
});
