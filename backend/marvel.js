const { createHash } = require('node:crypto');

class MarvelError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const unavailable = 'Marvel Comics API unavailable. Character data cannot be loaded.';

function isInteger(value, min, max) {
    return ['string', 'number'].includes(typeof value) && /^\d+$/.test(value)
        && Number(value) >= min && Number(value) <= max;
}

// Keep the legacy Marvel endpoint, query parameters and signing logic on the server.
async function getCharacters({ id, nameStartsWith, limit = 20, offset = 0 } = {}) {
    if (id !== undefined && !isInteger(id, 1, Number.MAX_SAFE_INTEGER)) {
        throw new MarvelError(400, 'Invalid character ID');
    }
    if (!isInteger(limit, 1, 100) || !isInteger(offset, 0, Number.MAX_SAFE_INTEGER)
        || (nameStartsWith !== undefined && (typeof nameStartsWith !== 'string'
            || !nameStartsWith.trim() || nameStartsWith.length > 100))) {
        throw new MarvelError(400, 'Invalid character search parameters');
    }

    const publicKey = process.env.MARVEL_PUBLIC_KEY?.trim();
    const privateKey = process.env.MARVEL_PRIVATE_KEY?.trim();
    if (!publicKey || !privateKey) throw new MarvelError(503, unavailable);

    const url = new URL('https://gateway.marvel.com/v1/public/characters');
    if (id !== undefined) {
        url.pathname += '/' + id;
    } else {
        url.searchParams.set('offset', offset);
        url.searchParams.set('limit', limit);
        if (nameStartsWith) url.searchParams.set('nameStartsWith', nameStartsWith.trim());
    }

    // The original Marvel Comics API requires this timestamped signature.
    const ts = String(Date.now());
    const hash = createHash('md5').update(ts + privateKey + publicKey).digest('hex');
    url.searchParams.set('apikey', publicKey);
    url.searchParams.set('ts', ts);
    url.searchParams.set('hash', hash);

    let data;
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
        if (response.status === 404 && id !== undefined) throw new MarvelError(404, 'Character not found');
        if (!response.ok) throw new MarvelError(502, unavailable);
        data = (await response.json()).data;
        if (!Array.isArray(data?.results)) throw new MarvelError(502, unavailable);
    } catch (error) {
        // Network errors may contain the signed request URL.
        if (error instanceof MarvelError) throw error;
        throw new MarvelError(502, unavailable);
    }

    if (id !== undefined && !data.results.length) throw new MarvelError(404, 'Character not found');
    const results = data.results.map(hero => {
        if (!Number.isSafeInteger(hero?.id) || !hero.name || !hero.thumbnail?.path || !hero.thumbnail.extension) {
            throw new MarvelError(502, unavailable);
        }
        const { id, name, description = '', thumbnail } = hero;
        const result = { id, name, description, thumbnail: { path: thumbnail.path, extension: thumbnail.extension } };
        for (const key of ['comics', 'series', 'stories', 'events']) {
            result[key] = { available: hero[key]?.available ?? 0 };
        }
        return result;
    });
    return { data: { count: results.length, results } };
}

async function getCharacter(id) {
    const { data } = await getCharacters({ id });
    return data.results[0];
}

module.exports = { getCharacters, getCharacter, MarvelError };
