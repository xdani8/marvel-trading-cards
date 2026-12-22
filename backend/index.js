const path = require('node:path');
const { createServer } = require('node:http');
const express = require('express');
const { ObjectId } = require('mongodb');
const swaggerUi = require('swagger-ui-express');
const swaggerDocument = require('./swagger-output.json');
const { ConfigError, loadConfig, connectDatabase } = require('./config');
const { getCharacters, getCharacter, MarvelError } = require('./marvel');
const { hashPassword, verifyPassword } = require('./passwords');

const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
app.use('/frontend', express.static(path.join(__dirname, '../frontend')));
app.get('/', (req, res) => {
    // #swagger.ignore = true
    res.redirect('/frontend/home/index.html');
});

app.get('/marvel/characters', async (req, res, next) => {
    /* #swagger.tags = ['Marvel']
       #swagger.summary = 'Browse or search the original Marvel character catalog'
       #swagger.responses[200] = { description: 'Matching characters' }
       #swagger.responses[400] = { description: 'Invalid search filters' }
       #swagger.responses[502] = { description: 'The Marvel service is unavailable' }
       #swagger.responses[503] = { description: 'Marvel API keys are not configured' }
    */
    try {
        res.json(await getCharacters({
            nameStartsWith: req.query.nameStartsWith,
            offset: req.query.offset,
            limit: req.query.limit
        }));
    } catch (error) {
        next(error);
    }
});

app.get('/marvel/characters/:id', async (req, res, next) => {
    /* #swagger.tags = ['Marvel']
       #swagger.summary = 'Get details for a character'
       #swagger.responses[200] = { description: 'Character details' }
       #swagger.responses[400] = { description: 'Invalid character ID' }
       #swagger.responses[404] = { description: 'Character not found' }
       #swagger.responses[502] = { description: 'The Marvel service is unavailable' }
       #swagger.responses[503] = { description: 'Marvel API keys are not configured' }
    */
    try {
        res.json(await getCharacters({ id: req.params.id }));
    } catch (error) {
        next(error);
    }
});

// All database routes share one MongoDB connection pool.
// Static pages and the API reference remain available without a database.
function withDatabase(handler) {
    return (req, res, next) => {
        if (!app.locals.db) {
            return res.status(503).json({ error: 'Database unavailable. Check your local MongoDB configuration.' });
        }
        handler(req, res, app.locals.db).catch(next);
    };
}

app.post("/login", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Log in and retrieve the account summary'

    /*  #swagger.tags = ['Login/Register']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/login"
                    }
                }
            }
        }
    */

    // Validate the credentials before querying the database.

    if (typeof req.body.username !== "string" || req.body.username.length < 4) {
        res.status(400).json({ error: "Username must be at least 4 characters long" });
        return;
    }
    let username = req.body.username;

    let regexPass = /^(?=.*[A-Z])(?=.*\d).{8,}$/; // Require eight characters, one uppercase letter and one digit.
    if (typeof req.body.password !== "string" || !regexPass.test(req.body.password)) {
        res.status(400).json({ error: "Use at least 8 characters, including an uppercase letter and a number." });
        return;
    }

    let password = req.body.password;

    // Look up the account by username.
    const user = await db.collection("users").findOne({ username: username });

    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    if (!await verifyPassword(password, user)) {
        res.status(404).json({ error: "Invalid password" });
        return;
    }

    // Return only profile fields and counters needed by the interface.
    const userData = await db.collection("users").aggregate([
        { $match: { username: username } },
        { $project: { cartQuantity: { $sum: "$cart.quantity" }, inventoryQuantity: { $sum: "$inventory.quantity" }, cardQuantity: { $size: "$album" }, username: 1, cart: 1, credits: 1, favhero: 1 } }
    ]).limit(1).toArray();

    // Check admin membership separately from the user profile.
    const isAdmin = await db.collection("admins").findOne({ userId: userData[0]._id });

    const response = {
        ...userData[0]
    };

    // Only include the flag for administrators.
    if (isAdmin) {
        response.isAdmin = true;
    }

    res.json(response);
}));

app.post("/register", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Create an account with an empty album'

     /* #swagger.tags = ['Login/Register']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/register"
                    }
                }
            }
        }
    */

    // Validate the required registration fields.

    if (typeof req.body.username !== "string" || req.body.username.length < 4) {
        res.status(400).json({ error: "Username must be at least 4 characters long" });
        return;
    }
    let username = req.body.username;

    let regexPass = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
    if (typeof req.body.password !== "string" || !regexPass.test(req.body.password)) {
        res.status(400).json({ error: "Use at least 8 characters, including an uppercase letter and a number." });
        return;
    }
    let password = req.body.password;

    let regexEmail = /^[^@]+@[^@]+\.[^@]+$/;
    if (typeof req.body.email !== "string" || !regexEmail.test(req.body.email)) {
        res.status(400).json({ error: "Invalid email address" });
        return;
    }
    let email = req.body.email;

    if (req.body.favhero == undefined || isNaN(parseInt(req.body.favhero))) {
        res.status(400).json({ error: "Invalid favorite hero" });
        return;
    }
    let favhero = parseInt(req.body.favhero);

    const newUser = {
        username: username,
        ...await hashPassword(password),
        email: email,
        favhero: favhero,
        cart: [],
        inventory: [],
        album: [],
        credits: 0
    };

    try {
        await db.collection("users").insertOne(newUser); // Create the account.

        const user = await db.collection("users").aggregate([
            { $match: { username: username } },
            { $project: { cartQuantity: { $sum: "$cart.quantity" }, inventoryQuantity: { $sum: "$inventory.quantity" }, cardQuantity: { $size: "$album" }, username: 1, cart: 1, credits: 1 } }
        ]).limit(1).toArray();

        res.status(200).json(user[0]);
    } catch (err) {
        if (err.code !== 11000) throw err;
        res.status(409).json({ error: "User with this username already exists" });
    }
}));

app.get("/shop", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'List available packs, gem bundles and current offers'
    // #swagger.parameters['id'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Shop']

    if (req.query.id == undefined) {
        res.status(403).json({ error: "Log in to access the shop" });
        return;
    }

    let userId;

    // Convert the supplied ID to a MongoDB ObjectId.
    try {
        userId = ObjectId.createFromHexString(req.query.id);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });

    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // Include permanent packs and offers that have not expired.
    const packs = await db.collection("packs").find({
        $or: [
            { expire: { $exists: false } },
            { expire: { $gt: new Date() } }
        ]
    }).toArray();

    res.json(packs);
}));

app.post("/shop", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Buy a card pack or add a gem bundle to the cart'

    /*  #swagger.tags = ['Shop']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/shop"
                    }
                }
            }
        }
    */

    if (req.body.userId == undefined) {
        res.status(403).json({ error: "Log in to access the shop" });
        return;
    }
    if (req.body.packId == undefined) {
        res.status(400).json({ error: "Pack ID is required" });
        return;
    }

    let packId;
    let userId;

    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }
    try {
        packId = ObjectId.createFromHexString(req.body.packId);
    } catch (err) {
        res.status(400).json({ error: "Invalid pack ID" });
        return;
    }

    const pack = await db.collection("packs").findOne({ _id: packId });
    if (!pack) {
        res.status(404).json({ error: "Pack not found" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // Standard and limited-time packs go directly into the inventory and cost gems.
    // Gem bundles go into the cart until the user completes the simulated checkout.
    if (pack.type == 0 || pack.type == 1) {
        if (user.credits >= pack.price) {
            const inventoryItem = user.inventory.find(item => item.packId.equals(packId));
            if (inventoryItem) {
                // Add one more pack to this inventory entry.
                await db.collection("users").updateOne(
                    { _id: userId, "inventory.packId": packId },
                    { $inc: { "inventory.$.quantity": 1 } }
                );
            } else {
                // Create an inventory entry for the first pack of this type.
                await db.collection("users").updateOne(
                    { _id: userId },
                    { $push: { inventory: { packId: packId, quantity: 1 } } }
                );
            }

            // Deduct the price of one pack from the gem balance.
            await db.collection("users").updateOne(
                { _id: userId },
                { $inc: { credits: -pack.price } }
            );

            res.json({ message: "Inventory updated successfully", code: 0, credits: user.credits - pack.price });
            return;
        } else {
            res.status(400).json({ error: "Not enough gems" });
            return;
        }
    } else {
        const cartItem = user.cart.find(item => item.packId.equals(packId));
        if (cartItem) {
            // Increase the quantity of this bundle in the cart.
            await db.collection("users").updateOne(
                { _id: userId, "cart.packId": packId },
                { $inc: { "cart.$.quantity": 1 } }
            );
        } else {
            // Add the first bundle of this type to the cart.
            await db.collection("users").updateOne(
                { _id: userId },
                { $push: { cart: { packId: packId, quantity: 1 } } }
            );
        }
    }
    res.json({ message: "Cart updated successfully", code: 1 });
}));

app.get("/cart", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'List the gem bundles in the cart'
    // #swagger.parameters['id'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Cart']

    let userId;

    try {
        userId = ObjectId.createFromHexString(req.query.id);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // Expand each cart entry, join it to the pack catalog and return the fields
    // the cart needs to display the item and calculate its price.

    const cartDetails = await db.collection("users").aggregate([
        { $match: { _id: userId } },
        { $unwind: "$cart" },
        {
            $lookup: {
                from: "packs",
                localField: "cart.packId",
                foreignField: "_id",
                as: "packDetails"
            }
        },
        { $unwind: "$packDetails" },
        {
            $project: {
                _id: 0,
                id: "$cart.packId",
                quantity: "$cart.quantity",
                title: "$packDetails.title",
                description: "$packDetails.description",
                price: "$packDetails.price",
                path: "$packDetails.path",
                gems: "$packDetails.gems"
            }
        }
    ]).toArray();

    res.json(cartDetails);
}));

// The cart holds gem bundles. Use /cart/decrease to reduce a quantity.
app.put("/cart/increase", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Add one more bundle to a cart entry'

    /*  #swagger.tags = ['Cart']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/cart"
                    }
                }
            }
        }
    */

    let userId;
    let packId;

    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    try {
        packId = ObjectId.createFromHexString(req.body.packId);
    } catch (err) {
        res.status(400).json({ error: "Invalid pack ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    const cartItem = user.cart.find(item => item.packId.equals(packId));
    if (!cartItem) {
        res.status(404).json({ error: "Pack not found in cart" });
        return;
    }

    // Add one bundle to this cart entry.
    await db.collection("users").updateOne(
        { _id: userId, "cart.packId": packId },
        { $inc: { "cart.$.quantity": 1 } }
    );

    res.json({ message: "Cart updated" });
}));

app.put("/cart/decrease", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Reduce the quantity of a gem bundle by one'

    /*  #swagger.tags = ['Cart']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/cart"
                    }
                }
            }
        }
    */

    let userId;
    let packId;

    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    try {
        packId = ObjectId.createFromHexString(req.body.packId);
    } catch (err) {
        res.status(400).json({ error: "Invalid pack ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    const cartItem = user.cart.find(item => item.packId.equals(packId));
    if (!cartItem) {
        res.status(404).json({ error: "Pack not found in cart" });
        return;
    }

    // Remove one bundle from this cart entry.
    await db.collection("users").updateOne(
        { _id: userId, "cart.packId": packId },
        { $inc: { "cart.$.quantity": -1 } }
    );

    // Remove the entry when its quantity reaches zero.
    const updatedUser = await db.collection("users").findOne({ _id: userId });
    const updatedCartItem = updatedUser.cart.find(item => item.packId.equals(packId));
    if (updatedCartItem.quantity == 0) {
        await db.collection("users").updateOne(
            { _id: userId },
            { $pull: { cart: { packId: packId } } }
        );
    }

    res.json({ message: "Cart updated" });
}));

// Remove the entire cart entry regardless of its quantity.
app.delete("/cart/delete", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Remove a gem bundle from the cart'

    /*  #swagger.tags = ['Cart']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/cart"
                    }
                }
            }
        }
    */

    let userId;
    let packId;

    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    try {
        packId = ObjectId.createFromHexString(req.body.packId);
    } catch (err) {
        res.status(400).json({ error: "Invalid pack ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    const cartItem = user.cart.find(item => item.packId.equals(packId));
    if (!cartItem) {
        res.status(404).json({ error: "Pack not found in cart" });
        return;
    }

    // Match the selected pack by ID.
    await db.collection("users").updateOne(
        { _id: userId },
        { $pull: { cart: { packId: packId } } }
    );

    res.json({ message: "Cart updated" });
}));

// Simulate a gem purchase.
app.post("/buy", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Simulate checkout and credit the purchased gems'

    /*  #swagger.tags = ['Packs']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/buy"
                    }
                }
            }
        }
    */

    let userId;

    try {
        userId = ObjectId.createFromHexString(req.body.id);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    // Billing details stay in the browser. The server only needs the user ID.
    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // Read gem values from the pack catalog and quantities from the cart.
    const cartDetails = await db.collection("users").aggregate([
        { $match: { _id: userId } },
        { $unwind: "$cart" },
        {
            $lookup: {
                from: "packs",
                localField: "cart.packId",
                foreignField: "_id",
                as: "packDetails"
            }
        },
        { $unwind: "$packDetails" },
        {
            $project: {
                _id: 0,
                packId: "$cart.packId",
                quantity: "$cart.quantity",
                gems: "$packDetails.gems"
            }
        }
    ]).toArray();

    // Each bundle contributes its gem value times the number of copies.
    let totalGems = 0;
    cartDetails.forEach(item => {
        totalGems += item.gems * item.quantity;
    });

    // Credit the purchased gems to the account.
    await db.collection("users").updateOne(
        { _id: userId },
        { $inc: { credits: totalGems } }
    );

    // Read the new balance for the response.
    const updatedUser = await db.collection("users").findOne({ _id: userId });

    // Clear the cart after checkout.
    await db.collection("users").updateOne(
        { _id: userId },
        { $set: { cart: [] } }
    );

    res.json({ message: "Gem balance updated", credits: updatedUser.credits });
}));

app.get("/inventory", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'List unopened packs'
    // #swagger.parameters['id'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Packs']

    let userId;

    try {
        userId = ObjectId.createFromHexString(req.query.id);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    // Find expired packs by joining inventory entries to the pack catalog.
    const expiredPacks = await db.collection("users").aggregate([
        { $match: { _id: userId } },
        { $unwind: "$inventory" },
        {
            $lookup: {
                from: "packs",
                localField: "inventory.packId",
                foreignField: "_id",
                as: "packDetails"
            }
        },
        { $unwind: "$packDetails" },
        { $match: { "packDetails.expire": { $lt: new Date() } } },
        { $project: { "inventory.packId": 1 } }
    ]).toArray();

    // Collect the expired pack IDs.
    const expiredPackIds = expiredPacks.map(p => p.inventory.packId);
    // Remove expired inventory entries in one update.
    if (expiredPackIds.length > 0) {
        await db.collection("users").updateOne(
            { _id: userId },
            { $pull: { inventory: { packId: { $in: expiredPackIds } } } }
        );
    }

    // Fetch the remaining packs and their display details.
    const userInventory = await db.collection("users").aggregate([
        { $match: { _id: userId } },
        { $unwind: "$inventory" },
        {
            $lookup: {
                from: "packs",
                localField: "inventory.packId",
                foreignField: "_id",
                as: "packDetails"
            }
        },
        { $unwind: "$packDetails" },
        {
            $match: {
                $or: [
                    { "packDetails.expire": { $exists: false } },
                    { "packDetails.expire": { $gt: new Date() } }
                ]
            }
        },
        {
            $project: {
                _id: 0,
                packId: "$inventory.packId",
                quantity: "$inventory.quantity",
                title: "$packDetails.title",
                description: "$packDetails.description",
                path: "$packDetails.path",
                expire: "$packDetails.expire"
            }
        }
    ]).toArray();

    res.json(userInventory);
}));

app.put("/open", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Open a pack and add the cards to the album'
    // #swagger.responses[502] = { description: 'Marvel character data is unavailable' }

    /*  #swagger.tags = ['Packs']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/open"
                    }
                }
            }
        }
    */

    if (req.body.userId == undefined) {
        res.status(403).json({ error: "Log in to open a pack" });
        return;
    }
    if (req.body.packId == undefined) {
        res.status(400).json({ error: "Pack ID is required" });
        return;
    }

    let packId;
    let userId;

    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }
    try {
        packId = ObjectId.createFromHexString(req.body.packId);
    } catch (err) {
        res.status(400).json({ error: "Invalid pack ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    // Check that the requested pack is in this inventory.
    const inventoryItem = user.inventory.find(item => item.packId.equals(packId));
    const pack = await db.collection("packs").findOne({ _id: packId });
    if (!pack || !inventoryItem || inventoryItem.quantity < 1) {
        return res.status(404).json({ error: "Pack not found in inventory" });
    }
    const heroAmount = pack.heroAmount ?? pack.heroamount;
    if (!Number.isInteger(heroAmount) || heroAmount < 1 || heroAmount > 10) {
        return res.status(400).json({ error: "Invalid pack size" });
    }

    // Wait for every character before consuming the pack or updating the album.
    const result = [];
    for (let i = 0; i < heroAmount; i++) {
        const offset = Math.floor(Math.random() * 1564);
        const { data } = await getCharacters({ limit: 1, offset });
        if (!data.results.length) throw new MarvelError(502, "Marvel returned an empty pack item");
        result.push(data.results[0]);
    }

    if (inventoryItem.quantity > 1) {
        // Keep the entry while other unopened packs remain.
        await db.collection("users").updateOne(
            { _id: userId, "inventory.packId": packId },
            { $inc: { "inventory.$.quantity": -1 } }
        );
    } else {
        // Remove the entry after opening the last pack.
        await db.collection("users").updateOne(
            { _id: userId },
            { $pull: { inventory: { packId: packId } } }
        );
    }

    for (const { id: heroId, name: heroName } of result) {
        let albumItem = user.album.find(item => item.heroId == heroId);
        if (albumItem) {
            // Count another copy of a card already in the album.
            await db.collection("users").updateOne(
                { _id: userId, "album.heroId": heroId },
                { $inc: { "album.$.quantity": 1 } }
            );
        } else {
            // Track new cards locally in case the same pack contains duplicates.
            user.album.push({ heroId, heroName, quantity: 1 });
            await db.collection("users").updateOne(
                { _id: userId },
                { $push: { album: { heroId: heroId, heroName: heroName, quantity: 1 } } }
            );
        }
    }

    res.json(result);
}));

// Search the album for cards the user can offer in a trade.
app.get("/heroes", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Search owned cards by character name'
    // #swagger.parameters['heroName'] = { in: 'query', required: true, type: 'string' }
    // #swagger.parameters['userId'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Album']

    let userId;
    let heroName = req.query.heroName;

    if (heroName == undefined || heroName == "") {
        res.status(400).json({ err: "Hero name is missing or invalid" });
        return;
    }
    try {
        userId = ObjectId.createFromHexString(req.query.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    let heroes;
    // Match character names in the album without regard to case.
    try {
        heroes = await db.collection("users").aggregate([
            { $match: { _id: userId } },
            { $unwind: "$album" },
            { $match: { "album.heroName": { $regex: heroName, $options: "i" } } },
            {
                $project: {
                    _id: 0,
                    heroId: "$album.heroId",
                    heroName: "$album.heroName",
                    quantity: "$album.quantity"
                }
            }
        ]).toArray();
    } catch (err) {
        res.status(400).json({ error: "Invalid regular expression" });
        return;
    }

    if (!heroes.length) {
        res.status(404).json({ err: "This hero is not in your album" });
        return;
    }

    res.json(heroes);
}));

app.post("/trade/new", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Offer duplicates of one or two characters for a missing card'

    /*  #swagger.tags = ['Trades']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/tradeNew"
                    }
                }
            }
        }
    */

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    // A trade offers one or two character types for a single requested card.
    if (!Array.isArray(req.body.trades) || req.body.trades.length < 1 || req.body.trades.length > 2
        || req.body.trades.some(item => !Number.isSafeInteger(Number(item?.quantity)) || Number(item.quantity) < 1
            || !Number.isSafeInteger(Number(item.id)) || Number(item.id) < 1)
        || !Number.isSafeInteger(Number(req.body.request)) || Number(req.body.request) < 1) {
        return res.status(400).json({ error: "Invalid trade offer" });
    }
    const firstHero = req.body.trades[0];
    const requestHero = Number(req.body.request);

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // The requested card must be missing from the album.
    let existingHero = user.album.find(item => item.heroId == requestHero);
    if (existingHero) {
        res.status(400).json({ error: "You already have the requested hero in your album" });
        return;
    }

    // Normalize the offered card ID and quantity.
    firstHero.id = parseInt(firstHero.id);
    firstHero.quantity = parseInt(firstHero.quantity);

    // A card cannot appear on both sides of the trade.
    if (firstHero.id == requestHero) {
        res.status(400).json({ error: "Offer a different card from the one you request" });
        return;
    }

    // Only duplicates can be offered.
    let firstHeroItem = user.album.find(item => item.heroId == firstHero.id);
    if (!firstHeroItem || firstHeroItem.quantity < firstHero.quantity || firstHeroItem.quantity < 2) {
        res.status(400).json({ error: "You need a duplicate of this card to trade it" });
        return;
    }

    let secondHero = req.body.trades[1];
    let secondHeroItem;

    // Apply the same checks to the optional second card.
    if (secondHero != undefined) {
        // Normalize the second card before comparing IDs.
        secondHero.id = parseInt(secondHero.id);
        secondHero.quantity = parseInt(secondHero.quantity);

        if (firstHero.id == secondHero.id) {
            res.status(400).json({ error: "Heroes must be different" });
            return;
        }
        if (secondHero.id == requestHero) {
            res.status(400).json({ error: "Offer a different card from the one you request" });
            return;
        }
        secondHeroItem = user.album.find(item => item.heroId == secondHero.id);
        if (!secondHeroItem || secondHeroItem.quantity < secondHero.quantity || secondHeroItem.quantity < 2) {
            res.status(400).json({ error: "You need a duplicate of this card to trade it" });
            return;
        }
    }

    // Reserve the offered cards while keeping one copy of each in the album.
    if (firstHeroItem.quantity - firstHero.quantity > 0) {
        if (secondHero != undefined) {
            if (secondHeroItem.quantity - secondHero.quantity > 0) {
                await db.collection("users").updateOne(
                    { _id: userId, "album.heroId": firstHero.id },
                    { $inc: { "album.$.quantity": -firstHero.quantity } }
                );
                await db.collection("users").updateOne(
                    { _id: userId, "album.heroId": secondHero.id },
                    { $inc: { "album.$.quantity": -secondHero.quantity } }
                );
            } else {
                res.status(400).json({ error: "You must keep at least one copy of the hero" });
                return;
            }
        } else {
            await db.collection("users").updateOne(
                { _id: userId, "album.heroId": firstHero.id },
                { $inc: { "album.$.quantity": -firstHero.quantity } }
            );
        }
    } else {
        res.status(400).json({ error: "You must keep at least one copy of the hero" });
        return;
    }

    // Store the offer with the requested character ID.
    const trade = {
        userId: userId,
        trades: req.body.trades.map(trade => ({
            id: parseInt(trade.id),
            quantity: parseInt(trade.quantity)
        })),
        request: requestHero
    };

    await db.collection("trades").insertOne(trade);

    res.json("Trade created");
}));

app.get("/usertrades", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'List your open trade offers'
    // #swagger.parameters['id'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Trades']

    let userId
    try {
        userId = ObjectId.createFromHexString(req.query.id);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    // List the collector’s own offers, newest first.
    let trades = await db.collection("trades").find({ userId: userId }).sort({ "_id": -1 }).toArray();
    if (!trades.length) {
        res.status(404).json({ error: "No trades found for this user" });
        return;
    }

    res.json(trades);
}));

app.delete("/trade/delete", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Cancel an offer and return the reserved cards'
    // #swagger.parameters['userId'] = { in: 'query', required: true, type: 'string' }
    // #swagger.parameters['tradeId'] = { in: 'query', required: true, type: 'string' }

    /*  #swagger.tags = ['Trades'] */

    let userId;
    let tradeId;
    try {
        userId = ObjectId.createFromHexString(req.query.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }
    try {
        tradeId = ObjectId.createFromHexString(req.query.tradeId);
    } catch (err) {
        res.status(400).json({ error: "Invalid trade ID" });
        return;
    }

    let trade = await db.collection("trades").findOne({ _id: tradeId, userId: userId });
    if (!trade) {
        res.status(404).json({ error: "Trade not present" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // Return the reserved cards to the collector who canceled the offer.
    for (let i in trade.trades) {
        let tradeItem = trade.trades[i];
        let albumItem = user.album.find(item => item.heroId == tradeItem.id);
        if (albumItem) {
            // Restore the reserved quantity.
            await db.collection("users").updateOne(
                { _id: userId, "album.heroId": tradeItem.id },
                { $inc: { "album.$.quantity": tradeItem.quantity } }
            );
        }
    }

    // Remove the canceled offer.
    await db.collection("trades").deleteOne({ _id: tradeId, userId: userId });

    res.json({ message: "Trade deleted" });
}));

// List compatible offers from other collectors.
app.get("/trades", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'List compatible trades or view a specific offer'
    // #swagger.parameters['userId'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Trades']

    let userId;
    let tradeId;
    try {
        userId = ObjectId.createFromHexString(req.query.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // The trade detail page supplies a trade ID to retrieve a single offer.
    if (req.query.tradeId != undefined) {
        try {
            tradeId = ObjectId.createFromHexString(req.query.tradeId);
        } catch (err) {
            res.status(400).json({ error: "Invalid trade ID" });
            return;
        }
        let trade = await db.collection("trades").findOne({ _id: tradeId });
        if (!trade) {
            res.status(404).json({ error: "Trade not found" });
            return;
        }

        if (trade.userId.equals(user._id)) {
            res.status(400).json({ error: "Use /usertrades to get user trades" });
            return;
        }
        res.json(trade);
        return;
    }

    // Exclude offers created by the current user.
    let trades = await db.collection("trades").find({ userId: { $ne: userId } }).toArray();

    // Keep offers for which the user owns the requested card.
    trades = trades.filter(trade => {
        let requestHero = user.album.find(item => item.heroId == trade.request);
        return requestHero && requestHero.quantity >= 1;
    });

    // Only show offers where every incoming card is new to this album.
    trades = trades.filter(trade => {
        return !trade.trades.some(tradeItem => user.album.some(albumItem => albumItem.heroId == tradeItem.id));
    });

    if (!trades.length) {
        res.status(404).json({ error: "No trades found" });
        return;
    }

    res.json(trades);
}));

app.put("/trade/accept", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Accept a trade with another collector'
    // #swagger.responses[502] = { description: 'Marvel character data is unavailable' }

    /*  #swagger.tags = ['Trades']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/tradeAccept"
                    }
                }
            }
        }
    */

    let userId;
    let tradeId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    try {
        tradeId = ObjectId.createFromHexString(req.body.tradeId);
    } catch (err) {
        res.status(400).json({ error: "Invalid trade ID" });
        return;
    }
    let trade = await db.collection("trades").findOne({ _id: tradeId });
    if (!trade) {
        res.status(404).json({ error: "Trade not found" });
        return;
    }

    // A collector cannot accept their own offer.
    if (trade.userId.equals(user._id)) {
        res.status(400).json({ error: "Cannot trade with yourself" });
        return;
    }

    // Look up the collector who posted the offer.
    let tradeUser = await db.collection("users").findOne({ _id: trade.userId });
    if (!tradeUser) {
        res.status(404).json({ error: "Trade user not found" });
        return;
    }

    // Reject the trade if any offered card is already in the album.
    const hasDuplicateCards = trade.trades.some(tradeItem =>
        user.album.some(albumItem => albumItem.heroId == tradeItem.id)
    );
    if (hasDuplicateCards) {
        res.status(400).json({ error: "You already have one or more heroes in the trade" });
        return;
    }

    // Verify that the collector can supply the requested card.
    let requestHero = user.album.find(item => item.heroId == trade.request);
    if (!requestHero || requestHero.quantity < 1) {
        res.status(400).json({ error: "You don't have the requested hero" });
        return;
    }

    // Resolve all missing character names before the first database write.
    // If Marvel is unavailable, both albums and the offer must stay unchanged.
    const tradeUserAlbum = tradeUser.album.find(item => item.heroId == trade.request);
    const requested = tradeUserAlbum ? null : await getCharacter(trade.request);
    const offered = await Promise.all(trade.trades.map(item => getCharacter(item.id)));

    // Transfer one copy of the requested card.
    await db.collection("users").updateOne(
        { _id: userId, "album.heroId": trade.request },
        { $inc: { "album.$.quantity": -1 } }
    );

    // Remove the entry when the last copy leaves the album.
    if (requestHero.quantity - 1 == 0) {
        await db.collection("users").updateOne(
            { _id: userId },
            { $pull: { album: { heroId: trade.request } } }
        );
    }

    if (tradeUserAlbum) {
        // Increment an existing entry in the other album.
        await db.collection("users").updateOne(
            { _id: trade.userId, "album.heroId": trade.request },
            { $inc: { "album.$.quantity": 1 } }
        );
    } else {
        // Create an entry for the newly acquired character.
        await db.collection("users").updateOne(
            { _id: trade.userId },
            { $push: { album: { heroId: trade.request, heroName: requested.name, quantity: 1 } } }
        );
    }

    // The earlier checks ensure that all incoming cards are new to this album.
    const cards = trade.trades.map((item, index) => ({
        heroId: item.id,
        heroName: offered[index].name,
        quantity: item.quantity
    }));
    await db.collection("users").updateOne(
        { _id: userId },
        { $push: { album: { $each: cards } } }
    );

    // Close the completed offer.
    await db.collection("trades").deleteOne({ _id: tradeId });

    res.json({ message: "Trade completed" });
}));

app.get("/album", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Get one page of the album'
    // #swagger.parameters['userId'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Album']

    let userId;
    let page;
    try {
        userId = ObjectId.createFromHexString(req.query.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // The first page uses index zero when the URL has no page parameter.
    if (req.query.page == undefined || req.query.page == "") {
        page = 0;
    } else {
        page = parseInt(req.query.page);
        if (isNaN(page)) {
            page = 0;
        }
    }

    // Each page starts 16 cards after the previous one.
    let startIndex = page * 16;

    // Show the newest cards first and count distinct characters.
    let album = user.album;
    album.reverse()
    let totalItems = album.length;

    // Return at most 16 cards starting at the requested offset.
    let slicedAlbum = album.slice(startIndex, startIndex + 16)

    res.json({ album: slicedAlbum, results: slicedAlbum.length, total: totalItems });

}));

app.put("/sell", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Sell duplicate cards for gems'

    /*  #swagger.tags = ['Album']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/sell"
                    }
                }
            }
        }
    */

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    if (req.body.heroId == undefined) {
        res.status(400).json({ error: "Hero ID is required" });
        return;
    }
    if (req.body.quantity == undefined) {
        res.status(400).json({ error: "Quantity is required" });
        return;
    }

    // Require at least one card per sale.
    if (isNaN(parseInt(req.body.quantity)) || parseInt(req.body.quantity) <= 0) {
        res.status(400).json({ error: "Quantity must be a positive integer" });
        return;
    }
    let quantity = parseInt(req.body.quantity);
    let heroId = parseInt(req.body.heroId);

    const user = await db.collection("users").findOne({ _id: userId });
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }

    // The collector must keep at least one copy.
    let albumItem = user.album.find(item => item.heroId === heroId);
    if (!albumItem || albumItem.quantity < quantity || albumItem.quantity - quantity < 1) {
        res.status(400).json({ error: "You must keep at least one copy of the hero" });
        return;
    }

    // Remove the sold copies from the album.
    await db.collection("users").updateOne(
        { _id: userId, "album.heroId": heroId },
        { $inc: { "album.$.quantity": -quantity } }
    );

    // Each duplicate is worth one gem.
    await db.collection("users").updateOne(
        { _id: userId },
        { $inc: { credits: quantity } }
    );

    const updatedUser = await db.collection("users").findOne({ _id: userId });

    res.json({ message: "Hero sold successfully", credits: updatedUser.credits });
}));

app.get("/profile", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Get profile details'
    // #swagger.parameters['userId'] = { in: 'query', required: true, type: 'string' }

    // #swagger.tags = ['Profile']

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.query.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    // Project only the fields displayed on the profile page.
    const user = await db.collection("users").findOne(
        { _id: userId },
        { projection: { username: 1, favhero: 1, email: 1 } }
    );
    if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    res.json(user);
}));

app.put("/profile", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Update the profile'
    // #swagger.responses[502] = { description: 'Marvel character data is unavailable' }

    /*  #swagger.tags = ['Profile']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/profileUpdate"
                    }
                }
            }
        }
    */

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const updateFields = {};

    if (typeof req.body.username === "string" && req.body.username.length > 3) {
        // The new username must be unique across other accounts.
        let existingUser = await db.collection("users").findOne({ username: req.body.username });
        if (existingUser && existingUser._id.toString() !== userId.toString()) {
            res.status(400).json({ error: "Username already exists" });
            return;
        }
        updateFields.username = req.body.username;
    }

    // Verify the character with Marvel before saving its ID.
    if (req.body.favhero != undefined) {
        const hero = await getCharacter(req.body.favhero);
        updateFields.favhero = hero.id;
    }

    if (req.body.email != undefined) {
        let regexEmail = /^[^@]+@[^@]+\.[^@]+$/;
        if (typeof req.body.email !== "string" || !regexEmail.test(req.body.email)) {
            res.status(400).json({ error: "Invalid email address" });
            return;
        }
        updateFields.email = req.body.email;
    }

    if (req.body.password != undefined) {
        let regexPass = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
        if (typeof req.body.password !== "string" || !regexPass.test(req.body.password)) {
            res.status(400).json({ error: "Use at least 8 characters, including an uppercase letter and a number." });
            return;
        }

        Object.assign(updateFields, await hashPassword(req.body.password));
    }

    const result = await db.collection("users").updateOne(
        { _id: userId },
        { $set: updateFields }
    );

    if (result.matchedCount == 0) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    res.json({ message: "Profile updated successfully" });
}));

app.delete("/profile", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Delete the account and its open offers'

    /*  #swagger.tags = ['Profile']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/profileDelete"
                    }
                }
            }
        }
    */

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    // Remove all open offers created by the user.
    await db.collection("trades").deleteMany({ userId: userId });

    // Delete the account.
    const userResult = await db.collection("users").deleteOne({ _id: userId });

    if (userResult.deletedCount == 0) {
        res.status(404).json({ error: "User not found" });
        return;
    }
    res.json({ message: "User and associated trades deleted successfully" });
}));

app.post("/admin/create", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Create a standard or limited-time pack'

    /*  #swagger.tags = ['Admin']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/adminCreate"
                    }
                }
            }
        }
    */

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    // Only users listed in the admins collection can create packs.
    const user = await db.collection("admins").findOne({ userId: userId });
    if (!user) {
        res.status(403).json({ error: "Only admins can create packs" });
        return;
    }

    // Validate the required pack details.
    if (req.body.title == undefined) {
        res.status(400).json({ error: "Pack title missing" });
        return;
    }
    let title = req.body.title;

    if (req.body.description == undefined) {
        res.status(400).json({ error: "Pack description missing" });
        return;
    }
    let description = req.body.description;

    if (!Number.isInteger(Number(req.body.heroAmount)) || req.body.heroAmount < 1 || req.body.heroAmount > 10) {
        res.status(400).json({ error: "A pack must contain between 1 and 10 cards" });
        return;
    }
    let heroAmount = parseInt(req.body.heroAmount);

    if (!Number.isInteger(Number(req.body.price)) || req.body.price < 1) {
        res.status(400).json({ error: "A valid pack price is required" });
        return;
    }
    let price = parseInt(req.body.price);

    let type = 1; // Standard packs have no expiration date.
    let path = "../common/common.jpg";

    let packFields = {
        title: title,
        description: description,
        heroAmount: heroAmount,
        price: price,
        path: path,
        type: type
    };

    // A valid future expiration date turns this into a limited-time offer
    // and selects the artwork for special packs.
    if (req.body.expireDate != undefined) {
        let reqDate = new Date(req.body.expireDate);
        let dateNow = new Date();
        if (Number.isNaN(reqDate.getTime()) || reqDate < dateNow) {
            res.status(400).json({ error: "Invalid pack expiration date" });
            return;
        } else {
            packFields.type = 0;
            packFields.path = "../common/legendary.jpg";
            packFields.expire = reqDate;
        }
    }

    try {
        // Save the pack to the catalog.
        await db.collection("packs").insertOne(packFields);
        res.status(201).json({ message: "Pack created successfully"});
    } catch (err) {
        res.status(500).json({ error: "Failed to create pack" });
    }
}));

app.post("/admin/login", withDatabase(async (req, res, db) => {
    // #swagger.summary = 'Check administrator privileges'

    /*  #swagger.tags = ['Admin']
        #swagger.requestBody = {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        $ref: "#/components/schemas/adminLogin"
                    }
                }
            }
        }
    */

    let userId;
    try {
        userId = ObjectId.createFromHexString(req.body.userId);
    } catch (err) {
        res.status(400).json({ error: "Invalid user ID" });
        return;
    }

    const user = await db.collection("admins").findOne({ userId: userId });
    if (!user) {
        res.status(403).json({ error: "You are not an admin" });
        return;
    }

    res.json({message: "You have admin privileges"});
}));

// Keep connection details and signed URLs out of error responses.
app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof MarvelError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
    if (error.code === 11000) return res.status(409).json({ error: 'Username already exists' });
    return res.status(500).json({ error: 'Internal server error' });
});

async function start() {
    const { port, uri } = loadConfig();
    const checkOnly = process.argv.includes('--check');
    let client;
    if (uri) {
        try {
            const connection = await connectDatabase(uri);
            client = connection.client;
            app.locals.db = connection.db;
            console.log('Connected to MongoDB (AFSE).');
        } catch {
            console.error('Could not connect to MongoDB. Check MONGODB_URI and restart the server.');
            if (checkOnly) {
                process.exitCode = 1;
                return;
            }
        }
    } else {
        console.log('MONGODB_URI is not set. Database operations are disabled.');
    }

    const server = createServer(app);
    if (checkOnly) {
        try {
            const { checkStartup } = require('./check-startup');
            const { pages, scripts } = await checkStartup(server, Boolean(app.locals.db));
            console.log('In-memory HTTP checks passed for ' + pages + ' pages, ' + scripts + ' scripts, Swagger UI and API routes.');
            console.log('Check complete. No port was opened.');
        } catch (error) {
            console.error('HTTP startup check failed (' + (error.code || 'request error') + '). Run npm test for details.');
            process.exitCode = 1;
        } finally {
            await client?.close();
        }
        return;
    }

    const host = '127.0.0.1';
    const address = host + ':' + port;
    server.once('error', async error => {
        if (error.code === 'EADDRINUSE') {
            console.error('Port ' + port + ' is already in use. Set a different PORT in backend/.env.');
        } else if (['EACCES', 'EPERM'].includes(error.code)) {
            console.error('Permission denied while listening on ' + address + ' (' + error.code + ').');
        } else {
            console.error('Could not start the server on ' + address + ' (' + error.code + ').');
        }
        await client?.close();
        process.exitCode = 1;
    });
    server.listen(port, host, () => {
        console.log('AFSE    http://' + address + '/');
        console.log('Swagger http://' + address + '/api-docs/');
    });
    const close = () => server.close(() => client?.close());
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
}

if (require.main === module) {
    start().catch(error => {
        console.error(error instanceof ConfigError ? error.message : 'Startup failed. Run npm start -- --check to verify the app.');
        process.exitCode = 1;
    });
}

module.exports = app;
