// Clear the new pack indicator when the collector opens the inventory.
function setNewInventoryIcon() {
    localStorage.setItem("newinventory",0)
    setup()
}

// Celebrate a successful pack opening.
// https://www.kirilv.com/canvas-confetti/
function startConfetti() {
    const duration = 2 * 1000,
    animationEnd = Date.now() + duration,
    defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 1054};

    function randomInRange(min, max) {
    return Math.random() * (max - min) + min;
    }
    const interval = setInterval(function() {
    const timeLeft = animationEnd - Date.now();

    if (timeLeft <= 0) {
        return clearInterval(interval);
    }

    const particleCount = 50 * (timeLeft / duration);

    // Start the falling particles slightly above the center.
    confetti(
        Object.assign({}, defaults, {
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
        })
    );
    confetti(
        Object.assign({}, defaults, {
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
        })
    );
    }, 250);
}

// Fetch unopened packs for the current collector.
async function getInventory() {
    let inventory;
    let userId = localStorage.getItem("userId")
    let inventorydiv = document.getElementById("inventory")
    if(userId == null) {
        window.location.replace("../home/index.html")
        return
    }
    document.getElementById("alert").classList.add("d-none")
    try {
        const response = await fetch("/inventory?id=" + userId);
        if (response.ok) {
            inventory = await response.json();
        } else {
            showError("Inventory unavailable. Check your database connection and sign in again.");
            return;
        }
    } catch (error) {
        document.getElementById("alert").classList.remove("d-none")
        document.getElementById("alert-msg").textContent = error.message;
        return;
    }
    if(inventory.length == 0) {
        document.getElementById("inventory-text").innerHTML = "Your inventory is empty"
    }
    for(let i in inventory) {
        const packHTML = `
            <div class="col">
            <div class="card mt-3 border-0 text-white p-3 rounded-4 mx-auto" style="max-width: 35rem; background-color: #212121;">
                <div class="row g-0 ms-2 align-items-center">
                <div class="col-md-4">
                    <img src="${inventory[i].path}" class="img-fluid rounded-4" alt="...">
                </div>
                <div class="col-md-8 ps-3">
                    <div class="card-body d-flex flex-column h-100">
                    <h2 class="fw-bold">${inventory[i].title}</h2>
                    <h5 class="mt-4">${inventory[i].description}</h5>
                    <div class="d-flex d-none mt-3" id="expire-div-${inventory[i].packId}">
                        <h6 class="fw-light ">Expiration date: </h6>
                        <h6 class="ms-2 fw-light " id="expire-${inventory[i].packId}"></h6>
                    </div>
                    <div class="mt-3 d-flex justify-content-end">
                        <button type="button" class="btn btn-outline-warning px-4" onclick="openPack('${inventory[i].packId}')" >Open (${inventory[i].quantity})</button>
                    </div>
                    </div>
                </div>
                </div>
            </div>
            </div>`
        inventorydiv.innerHTML += packHTML
        if (inventory[i].expire) {
            date = new Date(inventory[i].expire).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
            document.getElementById("expire-" + inventory[i].packId).innerHTML = date
            document.getElementById("expire-div-" + inventory[i].packId).classList.remove("d-none")
        }
    }
}

// Show a spinner while the pack opens. Once all cards are available,
// display each portrait, name and description in a carousel.
async function openPack(packId) {
    document.getElementById("spinner").classList.remove("d-none");
    document.getElementById("overlay").classList.remove("d-none")
    let userId = localStorage.getItem("userId")
    let heroes
    carousel = document.getElementById("carousel-div")
    carousel.innerHTML = ""
    let active
    document.getElementById("alert").classList.add("d-none")
    options = {
        method: "PUT",
        headers: {
            "Content-type": "application/json"
        },
        body: JSON.stringify({userId:userId,packId:packId})
    }
    try {
        const response = await fetch("/open",options);
        if (response.ok) {
            heroes = await response.json();
        } else {
            const details = await response.json();
            showError(details.error || "Could not open this pack.");
            return;
        }
    } catch (error) {
        showError("Could not reach the server.");
        return;
    } finally {
        document.getElementById("spinner").classList.add("d-none");
        document.getElementById("overlay").classList.add("d-none");
    }
    for(let i = 0; i < heroes.length; i++) {
        if(i == 0) {
            active  = "active"
        } else {
            active = ""
        }
        let description =  heroes[i].description
        if(description == "") {
            description  = ""
        }
        carouselHTML = `
                <div class="carousel-item ${active}">
                    <img src="${heroes[i].thumbnail.path}.${heroes[i].thumbnail.extension}" class="img-fluid rounded-4 d-block w-100 mb-4" alt="...">
                    <h1 class="fw-bold" >${heroes[i].name}</h1>
                    <h5 class="mt-3" style="text-align: justify;">${description}</h5>
                    </div>`
        carousel.innerHTML += carouselHTML
    }
    var myModal = document.getElementById('exampleModal');
    var modal = bootstrap.Modal.getOrCreateInstance(myModal)
    modal.show()
    startConfetti()
}
