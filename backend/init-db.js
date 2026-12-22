const { ConfigError, loadConfig, connectDatabase } = require('./config');

// Sample packs for local use. This script creates no accounts or Marvel character records.
const packs = [
    {
        title: 'Standard pack', type: 1, heroAmount: 5, price: 1,
        description: 'Get 5 random heroes', path: '../common/common.jpg'
    },
    {
        title: 'Small recharge', type: 2, gems: 5, price: 3,
        description: 'Add 5 gems to your account', path: '../common/blue_stone.webp'
    },
    {
        title: 'Medium recharge', type: 2, gems: 10, price: 5,
        description: 'Add 10 gems to your account', path: '../common/red_stone.webp'
    }
];

async function initDatabase(db) {
    await db.collection('users').createIndex({ username: 1 }, { unique: true });
    for (const pack of packs) {
        await db.collection('packs').updateOne(
            { title: pack.title, type: pack.type },
            { $setOnInsert: pack },
            { upsert: true }
        );
    }
}

async function main() {
    const { uri } = loadConfig();
    if (!uri) {
        console.error('Set MONGODB_URI in backend/.env before initializing AFSE.');
        process.exitCode = 1;
        return;
    }
    const { db, client } = await connectDatabase(uri);
    try {
        await initDatabase(db);
        console.log('The username index and sample packs are ready in AFSE.');
    } finally {
        await client.close();
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error(error instanceof ConfigError ? error.message :
            'Could not initialize AFSE. Check your connection, database permissions and duplicate usernames.');
        process.exitCode = 1;
    });
}

module.exports = { initDatabase };
