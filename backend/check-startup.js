const { once } = require('node:events');
const { Duplex } = require('node:stream');
const assert = require('node:assert/strict');

// Pass an HTTP/1.1 request through Node's HTTP parser and Express without binding a port.
// The server closes the stream after one response, including streamed static files.
async function request(server, method, url, data) {
    const chunks = [];
    const socket = new Duplex({
        read() {},
        write(chunk, encoding, done) {
            chunks.push(Buffer.from(chunk));
            done();
        }
    });
    const body = data === undefined ? '' : JSON.stringify(data);
    const headers = [method + ' ' + url + ' HTTP/1.1', 'Host: 127.0.0.1', 'Connection: close'];
    if (body) headers.push('Content-Type: application/json', 'Content-Length: ' + Buffer.byteLength(body));

    const timer = setTimeout(() => socket.destroy(new Error('Timed out waiting for ' + url)), 5000);
    try {
        const finished = once(socket, 'finish');
        server.emit('connection', socket);
        socket.push(headers.join('\r\n') + '\r\n\r\n' + body);
        await finished;
        const raw = Buffer.concat(chunks).toString();
        const boundary = raw.indexOf('\r\n\r\n');
        const [statusLine, ...lines] = raw.slice(0, boundary).split('\r\n');
        const responseHeaders = {};
        for (const line of lines) {
            const colon = line.indexOf(':');
            responseHeaders[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim();
        }
        return {
            status: Number(statusLine.split(' ')[1]),
            headers: responseHeaders,
            text: raw.slice(boundary + 4)
        };
    } finally {
        clearTimeout(timer);
        socket.destroy();
    }
}

async function checkStartup(server, hasDatabase) {
    const root = await request(server, 'GET', '/');
    assert.equal(root.status, 302);
    assert.equal(root.headers.location, '/frontend/home/index.html');
    const pages = [
        'home/index', 'login/index', 'shop/shop', 'cart/cart', 'cart/checkout',
        'album/album', 'inventory/inventory', 'trades/trades', 'trades/new_trade',
        'trades/my_trades', 'trades/trades_overview', 'user_details/user', 'admin/admin'
    ];
    const scripts = new Set(['/frontend/common/script.js']);
    for (const page of pages) {
        const path = '/frontend/' + page + '.html';
        const response = await request(server, 'GET', path);
        assert.equal(response.status, 200, path);
        assert.match(response.text, /<html lang="en">/, path);
        scripts.add('/frontend/' + page.split('/')[0] + '/script.js');
    }
    for (const path of scripts) {
        const response = await request(server, 'GET', path);
        assert.equal(response.status, 200, path);
        assert.match(response.headers['content-type'], /javascript/, path);
    }
    assert.match((await request(server, 'GET', '/api-docs/')).text, /swagger-ui/);
    assert.match((await request(server, 'GET', '/api-docs/swagger-ui-init.js')).text, /AFSE/);

    // Invalid inputs exercise both API route groups without contacting Marvel or writing data.
    assert.equal((await request(server, 'GET', '/marvel/characters?limit=0')).status, 400);
    assert.equal((await request(server, 'GET', '/profile?userId=invalid')).status, hasDatabase ? 400 : 503);
    return { pages: pages.length, scripts: scripts.size };
}

module.exports = { request, checkStartup };
