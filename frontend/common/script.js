// Build the navigation bar on every page. Restore the username, gem balance,
// cart count and unopened pack indicator from local storage.
function setup() {
    const navBarHTML = `<nav class="navbar navbar-expand-lg" style="background: linear-gradient(90deg, rgba(198,47,47,1) 45%, rgba(81,140,202,1) 100%)">
    <div class="container-fluid">
        <a class="navbar-brand" href="#"></a>
        <a class="navbar-brand m-0 p-0" href="../home/index.html">
            <img src ="../common/marvel_logo.png" alt="Marvel home" width="100" class="d-inline-block align-text-top">
        </a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNavDropdown" aria-controls="navbarNavDropdown" aria-expanded="false" aria-label="Toggle navigation">
        <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="navbarNavDropdown">
        <ul class="navbar-nav mx-4 fw-bold">
            <li class="nav-item">
            <a class="nav-link btn fw-bold left-menu" href="../home/index.html">Home</a>
            </li>
            <li class="nav-item d-none" id="album-tab">
            <a class="nav-link btn fw-bold ms-4  left-menu  mx-auto" href="../album/album.html">Album</a>
            </li>
            <li class="nav-item d-none" id="shop-tab">
            <a class="nav-link btn ms-4 left-menu" href="../shop/shop.html">Shop</a>
            </li>
            <li class="nav-item d-none" id="trades-tab">
            <a class="nav-link btn ms-4 left-menu" href="../trades/trades.html">Trades</a>
            </li>
            <li class="nav-item position-relative d-none" id="inventory-tab">
            <a class="nav-link btn ms-4 left-menu" href="../inventory/inventory.html">Inventory</a>
            <span class="position-absolute d-none translate-middle  border border-light rounded-circle" id="newinventory" style="padding:0.3rem; top:1rem; left:94%; background-color: rgba(81,140,202,1)"></span>
            </li>
        </ul>
        <ul class="navbar-nav fw-bold ms-auto">
            <li class="nav-item" id="login">
            <a class="nav-link btn right-menu" href="../login/index.html">Log in or register</a>
            </li>
            <li class="nav-item position-relative mx-auto d-none" id="cart">
               <a href="../cart/cart.html" class="bi bi-bag align-middle py-1 px-2 me-2 right-menu" style=" font-size: 1.5rem; color: black"></a>
               <span class="position-absolute translate-middle px-2  m-0 bg-danger rounded-pill"  id="packcounter" style="top:0.5rem; left:1.9rem; font-size:12px"></span>
            </li>
            <li class="nav-item d-none" id="user-welcome">
                <a class="nav-link btn right-menu" href="#" role="button" data-bs-toggle="dropdown" aria-expanded="false" id="user-welcome-value">Welcome, </a>
                <div class="dropdown">
                    <ul class="dropdown-menu dropdown-menu-end py-3 profile-menu">
                        <li>
                            <a class="text-white dropdown-item fw-medium px-4 profile-item" href="../shop/shop.html">
                                <span>Gems:</span>
                                <span class="ms-1 "  id="user-credits"></span>
                            </a>
                        </li>
                        <li><a class="text-white dropdown-item fw-medium px-4 mt-1 profile-item" href="../user_details/user.html">Profile</a></li>
                        <li><a class="text-white dropdown-item fw-medium px-4 mt-1 profile-item" onclick="logout()" href="../home/index.html">Log out</a></li>
                    </ul>
                </div>
            </li>
        </ul>
        </div>
    </div>
    </nav>
    <style>
        .right-menu:active {
            background-color: rgba(81,140,202,1) !important;
            border-radius: 5px
        }
        .left-menu:active {
            background-color: #aa0505 !important;
            border-radius: 5px
        }
        .profile-menu {

            background-color: rgba(0,0,0,0.7);
        }
        .profile-item:hover {
            background-color: rgba(0,0,0,0.3);
        }
        .profile-item:active {
            background-color: rgba(81,140,202,1) !important;
            border-radius: 0;
        }
    </style>`
    document.getElementById("navbar-container").innerHTML = navBarHTML;
    let amount = localStorage.getItem("packcounter")
    let username = localStorage.getItem("username")
    let id =  localStorage.getItem("userId")
    if(amount != null && amount > 0) {
        document.getElementById("newinventory").classList.remove("d-none");
        document.getElementById("packcounter").innerHTML = amount
    } else {
        localStorage.setItem("packcounter",0)
    }
    if(localStorage.getItem("newinventory") == null) {
        localStorage.setItem("newinventory",0);
    } else if(localStorage.getItem("newinventory") == 1) {
        document.getElementById("newinventory").classList.remove("d-none");
    } else if(localStorage.getItem("newinventory") == 0) {
        document.getElementById("newinventory").classList.add("d-none");
    }
    if(id != null) {
        document.getElementById("user-credits").innerHTML = localStorage.getItem("user-credits")
        document.getElementById("login").classList.add("d-none");
        document.getElementById("user-welcome-value").textContent += username
        document.getElementById("user-welcome").classList.remove("d-none");
        document.getElementById("album-tab").classList.remove("d-none");
        document.getElementById("shop-tab").classList.remove("d-none");
        document.getElementById("trades-tab").classList.remove("d-none");
        document.getElementById("inventory-tab").classList.remove("d-none");
        document.getElementById("cart").classList.remove("d-none");
    }
}

// Clear the local account state on logout.
function logout() {
    localStorage.clear()
}
const marvelUnavailable = "The Marvel Comics API has been retired. Character search, card details, pack opening and trades are limited.";

function showError(message) {
    document.getElementById("alert-msg").textContent = message;
    document.getElementById("alert").classList.remove("d-none");
}

// Only the backend signs requests to Marvel.
async function fetchCharacters({ id, ...filters } = {}) {
    const path = id === undefined ? "" : "/" + encodeURIComponent(id);
    const query = new URLSearchParams(filters).toString();
    const url = "/marvel/characters" + path + (query ? "?" + query : "");
    const response = await fetch(url);
    if (!response.ok) showError(marvelUnavailable);
    return response;
}

// Registration and profile editing share the same character search.
async function getHero() {
    const input = document.getElementById("favoriteHero");
    const dropdown = document.getElementById("dropdown");
    const query = input.value.trim();
    input.removeAttribute("heroId");
    dropdown.replaceChildren();
    dropdown.classList.add("d-none");
    if (query.length < 3) return;

    try {
        const response = await fetchCharacters({ nameStartsWith: query, limit: 10 });
        if (!response.ok) return;
        const { data } = await response.json();
        if (input.value.trim() !== query) return;
        if (!data.results.length) {
            const item = document.createElement("li");
            item.className = "dropdown-item disabled";
            item.textContent = "No matching heroes found.";
            dropdown.append(item);
        }
        for (const hero of data.results) {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.className = "dropdown-item";
            button.textContent = hero.name;
            button.addEventListener("click", () => {
                input.setAttribute("heroId", hero.id);
                input.value = hero.name;
                dropdown.classList.add("d-none");
            });
            item.append(button);
            dropdown.append(item);
        }
        dropdown.classList.remove("d-none");
    } catch {
        showError("Could not reach the server.");
    }
}

// Both the catalog and the album display the same appearance counts.
function describeAppearances(hero) {
    const count = (value, one, many) => value + " " + (value === 1 ? one : many);
    const comics = count(hero.comics.available, "comic", "comics");
    const stories = count(hero.stories.available, "story", "stories");
    const events = count(hero.events.available, "event", "events");
    return "Appears in " + comics + ", " + hero.series.available + " series, " + stories + " and " + events + ".";
}
