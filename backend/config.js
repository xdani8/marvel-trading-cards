const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { MongoClient } = require('mongodb');

// Only these messages are safe to display. Never print file contents or connection errors.
class ConfigError extends Error {}

function loadEnvFile(file) {
    if (typeof process.loadEnvFile === 'function') {
        process.loadEnvFile(file);
        return;
    }

    // Node 18 lacks loadEnvFile. AFSE settings are single-line values, never shell commands.
    const settings = {};
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = /^\s*(?:export\s+)?(MONGODB_URI|PORT|MARVEL_PUBLIC_KEY|MARVEL_PRIVATE_KEY)\s*=\s*(.*)$/.exec(line);
        if (!match) continue;
        const [, key, raw] = match;
        const value = raw.trim();
        if (/^["'`]/.test(value)) {
            const quoted = /^(["'`])(.*?)\1\s*(?:#.*)?$/.exec(value);
            if (!quoted) throw new ConfigError('Check the quotes around ' + key + ' in backend/.env.');
            settings[key] = quoted[2];
        } else {
            settings[key] = value.split('#', 1)[0].trim();
        }
    }
    for (const [key, value] of Object.entries(settings)) {
        process.env[key] ??= value;
    }
}

function loadConfig(file = join(__dirname, '.env')) {
    try {
        loadEnvFile(file);
    } catch (error) {
        if (error instanceof ConfigError) throw error;
        if (error.code !== 'ENOENT') throw new ConfigError('Cannot read backend/.env. Check the file and its permissions.');
    }

    const port = Number(process.env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new ConfigError('PORT must be an integer between 1 and 65535.');
    }
    return { port, uri: process.env.MONGODB_URI?.trim() };
}

async function connectDatabase(uri) {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    try {
        await client.connect();
        const db = client.db('AFSE');
        await db.command({ ping: 1 });
        return { db, client };
    } catch (error) {
        await client.close();
        throw error;
    }
}

module.exports = { ConfigError, loadConfig, connectDatabase };
