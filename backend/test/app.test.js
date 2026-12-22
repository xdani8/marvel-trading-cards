const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createServer } = require('node:http');
const { request: sendRequest, checkStartup } = require('../check-startup');
const { ObjectId } = require('mongodb');
const app = require('../index');
const spec = require('../swagger-output.json');
const { initDatabase } = require('../init-db');

const server = createServer(app);
const request = (method, url, data) => sendRequest(server, method, url, data);

// Tests must never use local Marvel credentials.
beforeEach(() => {
    delete process.env.MARVEL_PUBLIC_KEY;
    delete process.env.MARVEL_PRIVATE_KEY;
});
afterEach(() => { delete app.locals.db; });

function simulateMarvel(t, handler) {
    process.env.MARVEL_PUBLIC_KEY = randomUUID();
    process.env.MARVEL_PRIVATE_KEY = randomUUID();
    return t.mock.method(globalThis, 'fetch', handler);
}

function exampleResponse(id) {
    return Response.json({
        data: { results: [{ id, name: 'Example', thumbnail: { path: 'https://example.com/image', extension: 'png' } }] }
    });
}

test('The frontend and Swagger open without MongoDB or Marvel keys', async () => {
    const home = await request('GET', '/');
    assert.equal(home.status, 302);
    assert.equal(home.headers.location, '/frontend/home/index.html');
    assert.match((await request('GET', home.headers.location)).text, /Marvel trading cards/);
    assert.match((await request('GET', '/api-docs/')).text, /swagger-ui/);
    assert.match((await request('GET', '/api-docs/swagger-ui-init.js')).text, /AFSE/);
    assert.equal((await request('GET', '/shop')).status, 503);
});

test('Only frontend files and API documentation are exposed as static resources', async () => {
    for (const url of ['/backend/.env', '/.env', '/backend/index.js', '/frontend/.env', '/package.json']) {
        assert.equal((await request('GET', url)).status, 404);
    }
    const common = await request('GET', '/frontend/common/script.js');
    assert.equal(common.status, 200);
    assert.doesNotMatch(common.text, /gateway\.marvel|apikey=|MARVEL_\w+_KEY|mongodb:/i);
});

test('OpenAPI operations match the Express routes and request schemas', () => {
    const routes = app._router.stack.filter(layer => layer.route && layer.route.path !== '/')
        .flatMap(({ route }) => Object.keys(route.methods).map(method =>
            method + ' ' + route.path.replace(/:(\w+)/g, '{$1}')));
    const documented = [];
    for (const [url, methods] of Object.entries(spec.paths)) {
        for (const [method, operation] of Object.entries(methods)) {
            documented.push(method + ' ' + url);
            assert.ok(operation.summary);
            if (operation.requestBody) {
                const ref = operation.requestBody.content['application/json'].schema.$ref;
                assert.ok(spec.components.schemas[ref.split('/').pop()]);
            }
        }
    }
    assert.deepEqual(documented.sort(), routes.sort());
});

test('Missing keys prevent all outbound Marvel requests', async t => {
    const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected request'); });
    assert.equal((await request('GET', '/marvel/characters')).status, 503);
    process.env.MARVEL_PUBLIC_KEY = randomUUID();
    assert.equal((await request('GET', '/marvel/characters/5')).status, 503);
    assert.equal(network.mock.callCount(), 0);
});

test('Character search forwards only supported filters and keeps credentials on the server', async t => {
    const network = simulateMarvel(t, async () => exampleResponse(12));
    const response = await request('GET', '/marvel/characters?nameStartsWith=A%26B&limit=5&apikey=ignored');
    assert.equal(response.status, 200);
    const [url] = network.mock.calls[0].arguments;
    assert.equal(url.origin, 'https://gateway.marvel.com');
    assert.equal(url.searchParams.get('nameStartsWith'), 'A&B');
    assert.equal(url.searchParams.get('limit'), '5');
    assert.equal(url.searchParams.get('apikey'), process.env.MARVEL_PUBLIC_KEY);
    assert.ok(url.searchParams.has('ts') && url.searchParams.has('hash'));
    assert.ok(!url.href.includes(process.env.MARVEL_PRIVATE_KEY));
    assert.equal(JSON.parse(response.text).data.results[0].id, 12);
    for (const key of [process.env.MARVEL_PRIVATE_KEY, process.env.MARVEL_PUBLIC_KEY, url.searchParams.get('hash')]) {
        assert.ok(!response.text.includes(key));
    }
    assert.equal((await request('GET', '/marvel/characters?limit=101')).status, 400);
    assert.equal((await request('GET', '/marvel/characters/abc')).status, 400);
    assert.equal(network.mock.callCount(), 1);
});

test('Errors do not expose signed URLs or database driver messages', async t => {
    simulateMarvel(t, async url => { throw new Error(url.href); });
    const marvel = await request('GET', '/marvel/characters/1');
    assert.equal(marvel.status, 502);
    assert.doesNotMatch(marvel.text, /apikey|hash=|gateway\.marvel/);
    app.locals.db = { collection() { throw new Error('Private connection details'); } };
    const db = await request('GET', '/profile?userId=' + new ObjectId());
    assert.equal(db.status, 500);
    assert.doesNotMatch(db.text, /Private connection details/);
});

test('Registration and login use scrypt and never return hashes or salts', async () => {
    let saved;
    const users = {
        async insertOne(user) { saved = { ...user, _id: new ObjectId() }; },
        async findOne() { return saved; },
        aggregate() {
            return { limit() { return this; }, async toArray() { return [{ _id: saved._id, username: saved.username }]; } };
        }
    };
    app.locals.db = { collection: name => name === 'users' ? users : { findOne: async () => null } };
    const account = { username: 'test_user', password: 'A1' + randomUUID(), email: 'test@example.com', favhero: 12 };
    const registered = await request('POST', '/register', account);
    assert.equal(registered.status, 200);
    assert.match(saved.password, /^scrypt-v1\$/);
    assert.notEqual(saved.password, account.password);
    const login = await request('POST', '/login', account);
    assert.equal(login.status, 200);
    assert.doesNotMatch(registered.text + login.text, /password|salt/);
    const denied = await request('POST', '/login', { ...account, password: account.password + 'x' });
    assert.equal(denied.status, 404);
});

test('Database setup adds a unique username index and inserts only missing packs', async () => {
    const inserted = [];
    app.locals.db = {
        collection: name => ({
            async createIndex(fields, options) {
                assert.equal(name, 'users');
                assert.deepEqual(fields, { username: 1 });
                assert.equal(options.unique, true);
            },
            async updateOne(match, action, options) {
                assert.equal(name, 'packs');
                assert.equal(options.upsert, true);
                assert.deepEqual(Object.keys(action), ['$setOnInsert']);
                assert.equal(match.title, action.$setOnInsert.title);
                inserted.push(action.$setOnInsert);
            }
        })
    };
    await initDatabase(app.locals.db);
    assert.ok(inserted.some(pack => pack.heroAmount === 5 && pack.price === 1));
    assert.ok(inserted.some(pack => pack.type === 2 && pack.gems > 0));
});

function collectionFixture() {
    const userId = new ObjectId(), ownerId = new ObjectId(), packId = new ObjectId(), tradeId = new ObjectId();
    const user = { _id: userId, album: [{ heroId: 1, quantity: 2 }], inventory: [{ packId, quantity: 1 }] };
    const owner = { _id: ownerId, album: [] };
    const writes = [];
    app.locals.db = {
        collection: name => ({
            async findOne({ _id }) {
                if (name === 'users') return _id.equals(userId) ? user : owner;
                if (name === 'trades') return { userId: ownerId, request: 1, trades: [{ id: 2, quantity: 1 }] };
                if (name === 'packs') return { _id: packId, heroAmount: 2 };
            },
            async updateOne(filter, change) { writes.push({ name, filter, change }); },
            async deleteOne(filter) { writes.push({ name, filter }); }
        })
    };
    return { userId, tradeId, packId, writes };
}

test('A Marvel failure after the first card leaves the pack intact', async t => {
    const { userId, packId, writes } = collectionFixture();
    let calls = 0;
    simulateMarvel(t, async () => ++calls === 1 ? exampleResponse(1) : new Response('', { status: 503 }));
    const response = await request('PUT', '/open', { userId, packId });
    assert.equal(response.status, 502);
    assert.equal(calls, 2);
    assert.deepEqual(writes, []);
});

test('A missing character leaves both albums and the trade offer unchanged', async t => {
    const { userId, tradeId, writes } = collectionFixture();
    simulateMarvel(t, async url => url.pathname.endsWith('/1') ? exampleResponse(1) : new Response('', { status: 404 }));
    const response = await request('PUT', '/trade/accept', { userId, tradeId });
    assert.equal(response.status, 404);
    assert.deepEqual(writes, []);
});

test('A successful trade transfers the cards and closes the offer', async t => {
    const { userId, tradeId, writes } = collectionFixture();
    simulateMarvel(t, async url => exampleResponse(Number(url.pathname.split('/').pop())));
    const response = await request('PUT', '/trade/accept', { userId, tradeId });
    assert.equal(response.status, 200);
    assert.equal(writes.length, 4);
    assert.equal(writes[1].change.$push.album.heroId, 1);
    assert.equal(writes[2].change.$push.album.$each[0].heroId, 2);
    assert.ok(writes[3].filter._id.equals(tradeId));
});

test('The startup check covers all pages and local scripts without a database', async () => {
    assert.deepEqual(await checkStartup(server, false), { pages: 13, scripts: 10 });
});

test('The server answers real loopback requests when TCP binding is allowed', async t => {
    const listener = createServer(app);
    try {
        listener.listen(0, '127.0.0.1');
        await once(listener, 'listening');
    } catch (error) {
        if (['EPERM', 'EACCES'].includes(error.code)) return t.skip('Local TCP binding denied by the host');
        throw error;
    }
    t.after(() => new Promise(resolve => listener.close(resolve)));
    const origin = 'http://127.0.0.1:' + listener.address().port;
    for (const path of ['/', '/api-docs/', '/frontend/common/script.js']) {
        const response = await fetch(origin + path, { signal: AbortSignal.timeout(5000) });
        assert.equal(response.status, 200);
        assert.ok((await response.text()).length > 0);
    }
});
