const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

async function hashPassword(value) {
    const salt = randomBytes(16).toString('hex');
    const key = await derive(value, salt, 32, options);
    return { salt, password: 'scrypt-v1$' + key.toString('hex') };
}

async function verifyPassword(value, { salt, password }) {
    if (typeof salt !== 'string' || typeof password !== 'string') return false;
    if (/^scrypt-v1\$[0-9a-f]{64}$/.test(password)) {
        const key = await derive(value, salt, 32, options);
        return timingSafeEqual(key, Buffer.from(password.split('$')[1], 'hex'));
    }

    // Read-only compatibility with accounts created by the original course project.
    if (!/^[0-9a-f]{32}$/.test(password)) return false;
    const legacy = createHash('md5').update(salt + value).digest();
    return timingSafeEqual(legacy, Buffer.from(password, 'hex'));
}

module.exports = { hashPassword, verifyPassword };
