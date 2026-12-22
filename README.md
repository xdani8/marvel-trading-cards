# Marvel Trading Cards

A full-stack web app for collecting and trading Marvel cards. Open packs, build a digital album and trade duplicates for the characters you're missing.

**JavaScript · Bootstrap 5 · Node.js · Express · MongoDB · Swagger UI**

[Run locally](#run-locally) · [What works today](#what-works-today) · [OpenAPI specification](backend/swagger-output.json) · [Automated tests](backend/test/)

> [!NOTE]
> The [Marvel Comics API has been retired](https://www.marvel.com/unlimited-sunset). You can still explore the public pages and Swagger UI without API keys, or [try the shop with MongoDB](#try-the-shop-with-mongodb). The screenshots show the original app while the catalog was available.

![A collector offers Iron Man and Human Robot in exchange for Hulk](docs/screenshots/new-trade.png)

| Adding gems to the cart | Reviewing a trade |
| --- | --- |
| ![Two gem bundles in the cart with a simulated total](docs/screenshots/cart.png) | ![One Deadpool card in exchange for two Iron Man cards](docs/screenshots/trade-overview.png) |

[View the album](docs/screenshots/album.png) · [View a character profile](docs/screenshots/character.png)

## How it works

- **Collect cards.** A standard pack costs one gem and contains five random cards. Each character profile shows a description and appearance counts for comics, series, stories and events.
- **Trade duplicates.** Offer duplicates of one or two characters for a missing card, like Iron Man and Human Robot for Hulk in the screenshot above. The server reserves the offered cards while the trade is open and returns them if the owner cancels.
- **Shop for packs.** Collectors can sell duplicate cards for one gem each or buy gem bundles through a simulated checkout. Administrators can create packs and set expiration dates for special offers.
- **Manage an account.** Collectors can choose a favorite character, edit their profile and delete their account.

The Express backend exposes 26 REST operations. MongoDB stores accounts, albums, inventory and trade offers. The [automated tests](backend/test/app.test.js) check that a failed character lookup leaves both collectors' albums unchanged.

## Run locally

Use **Node.js 22 or later** and npm for a new installation. The minimum supported version is Node.js 18.19.0. From the project root, install the locked dependencies and start the server.

```sh
npm ci
npm start
```

Open [Marvel Trading Cards](http://127.0.0.1:3000/) or [Swagger UI](http://127.0.0.1:3000/api-docs/). Express serves both on the same port. Keep the terminal open while using the app and press **Ctrl+C** to stop it. The same commands also work from `backend/` inside this repository.

The public pages and API reference start without a database or Marvel keys. The home page displays a notice about the retired catalog. The browser loads Bootstrap, icons and other UI libraries from CDNs.

### What works today

| Setup | What you can try |
| --- | --- |
| Node.js and installed dependencies | Public pages, Swagger UI, the startup check and automated tests |
| A local MongoDB instance | API registration with a numeric hero ID, login, account details, the shop, simulated payments and inventory |
| Features that depend on Marvel | Browsing characters, searching for a favorite hero, displaying illustrated cards, opening packs and completing trades require data from the retired service. |

The [Marvel developer portal closed on October 29, 2025](https://github.com/fakeheal/marvel-sdk#readme) and stopped issuing keys. The repository preserves the original integration and includes no local copy of the catalog. If a character lookup fails during a pack opening or trade, the server stops before modifying the inventory or either album.

### Try the shop with MongoDB

1. Start a test instance of MongoDB. Stop the app if it is running.
2. Copy [backend/.env.example](backend/.env.example) to `backend/.env`. The example points to `mongodb://127.0.0.1:27017`. Change `MONGODB_URI` in your local copy if needed. Leave both Marvel keys blank.
3. Run `npm run init-db`, then `npm start`. The setup command creates a unique index on `users.username` in the `AFSE` database and inserts one standard pack and two gem bundles if missing. It creates no user accounts.
4. Open **POST /register** in [Swagger UI](http://127.0.0.1:3000/api-docs/) and select **Try it out**. Use a unique username, a fictional email address and a test password with at least eight characters, one uppercase letter and one digit. Keep the sample numeric `favhero` value and select **Execute**. This avoids the character search required by the registration form.
5. [Log in](http://127.0.0.1:3000/frontend/login/index.html) with the new account. In **Shop**, add a gem bundle to the cart and complete the simulated checkout. Buy a standard pack with your gems and find it under **Inventory**.

Use fictional billing details. The checkout sends only the account ID to `POST /buy` and never processes a real payment.

## Project structure

| Location | Responsibility |
| --- | --- |
| [frontend/](frontend/) | HTML, CSS, vanilla JavaScript and Bootstrap 5. The interface uses local storage for account details and counters. |
| [backend/index.js](backend/index.js) | Express routes, static files, API documentation and server startup |
| [backend/config.js](backend/config.js) | Local settings and the MongoDB connection |
| [backend/init-db.js](backend/init-db.js) | Username index and sample shop inventory |
| [backend/marvel.js](backend/marvel.js) | Server-side requests to the legacy character catalog |
| [backend/passwords.js](backend/passwords.js) | Password hashing and verification |
| [backend/swagger.js](backend/swagger.js) | Generator for the [OpenAPI specification](backend/swagger-output.json) with 26 operations |
| [backend/check-startup.js](backend/check-startup.js) | In-memory HTTP checks for pages, scripts, documentation and API routes |
| [backend/test/](backend/test/) | Automated backend and frontend tests |

MongoDB stores data in the `users`, `packs`, `trades` and `admins` collections. Replace placeholder IDs in Swagger with IDs from your test database.

## Configuration

Settings belong in `backend/.env` or the process environment. Use one `NAME=value` per line. Values set in the shell take precedence over the file. Restart the server after changing them.

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Optional MongoDB connection string. Database routes return HTTP 503 when no connection is available. |
| `PORT` | Local port. Defaults to `3000`. |
| `MARVEL_PUBLIC_KEY`, `MARVEL_PRIVATE_KEY` | Legacy integration only. If either value is missing, the backend skips external requests and returns HTTP 503 for character lookups. |

## Checks and troubleshooting

| Command | Expected result |
| --- | --- |
| `npm start -- --check` | Loads the same app and configuration as normal startup, checks 13 pages, 10 scripts, Swagger UI and API routes in memory, then exits without opening a port. If you set `MONGODB_URI`, it also checks the connection. |
| `npm test` | Tests the application with simulated MongoDB and Marvel responses. A separate loopback test checks real HTTP requests when the host permits TCP listeners. |
| `npm run swagger` | Regenerates the OpenAPI file from the route annotations and schemas. Restart the server to reload it. |

If port 3000 is already in use, set a different `PORT` in `backend/.env` and use the URLs printed at startup. A permission error such as `EPERM` means the host blocked the listener. The in-memory check can still run in that environment.

## Scope and credits

Marvel Trading Cards began as **AFSE**, a project for the **Web and Mobile Programming** course at the University of Milan in the 2023–2024 academic year. The MongoDB database retains the original name.

This is a local learning project. The server listens on `127.0.0.1`, and the API relies on client-supplied user IDs without verifying a session on each request. Keep it local and use test data.

Git ignores local environment files. Keep credentials, database exports and the original course submission out of the repository.

This independent student project is unaffiliated with Marvel. Characters, artwork and trademarks belong to their respective owners.
