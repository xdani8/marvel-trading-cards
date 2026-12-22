const swaggerAutogen = require('swagger-autogen')({ openapi: '3.0.0' });

// Replace these example IDs with IDs returned by your local database.
const userId = '000000000000000000000001';
const packId = '000000000000000000000002';
const tradeId = '000000000000000000000003';
const username = 'demo_afse';
const email = 'demo@example.com';
const password = { $ref: '#/components/schemas/Password' };
const passwordSchema = {
    type: 'string',
    format: 'password',
    minLength: 8,
    description: 'Use at least eight characters with one uppercase letter and one digit. Use a test password only.'
};

const doc = {
    info: {
        title: 'AFSE · Superhero Trading Card Album',
        version: '1.0.0',
        description: 'Web and Mobile Programming course project. Use sample data and IDs from your local database. ' +
            'The Marvel Comics API has been retired. Operations that require character data may fail.'
    },
    servers: [{ url: '/' }],
    components: {
        '@schemas': { Password: passwordSchema },
        schemas: {
            login: { $username: username, $password: password },
            register: { $username: username, $favhero: 1009368, $email: email, $password: password },
            shop: { $userId: userId, $packId: packId },
            cart: { $userId: userId, $packId: packId },
            buy: { $id: userId },
            open: { $userId: userId, $packId: packId },
            tradeNew: {
                $userId: userId,
                $request: 1009368,
                $trades: [{ $id: 1009351, $quantity: 1 }]
            },
            tradeAccept: { $userId: userId, $tradeId: tradeId },
            sell: { $userId: userId, $heroId: 1009368, $quantity: 1 },
            profileUpdate: { $userId: userId, username, favhero: 1009368, email, password },
            profileDelete: { $userId: userId },
            adminCreate: {
                $userId: userId,
                $title: 'Special pack',
                $description: 'Get 9 random heroes',
                $heroAmount: 9,
                $price: 2,
                expireDate: '2030-12-31'
            },
            adminLogin: { $userId: userId }
        }
    }
};

swaggerAutogen('./swagger-output.json', ['./index.js'], doc).then(result => {
    if (!result.success) process.exitCode = 1;
});
