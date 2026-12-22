// Buy a pack with gems or add a gem bundle to the cart.
// Update the corresponding counter in the navigation bar.
function buy(id) {
    document.getElementById("alert").classList.add("d-none");
    const options = {
        method: "POST",
        headers: {
            "Content-type": "application/json"
        },
        body: JSON.stringify({ userId: localStorage.getItem("userId"), packId: id })
    };

    fetch("/shop", options)
        .then(response => {
            if (response.ok) {
                return response.json();
            } else {
                return response.json().then(errorResponse => {
                    throw new Error(errorResponse.error);
                });
            }
        })
        .then(response => {
            if (response.code) {
                let packcounter = localStorage.getItem("packcounter");
                packcounter++;
                localStorage.setItem("packcounter", packcounter);
                document.getElementById("packcounter").innerHTML = packcounter;
            } else {
                localStorage.setItem("newinventory", 1);
                document.getElementById("newinventory").classList.remove("d-none");
                localStorage.setItem("user-credits", response.credits);
                document.getElementById("user-credits").innerText = response.credits;
            }
        })
        .catch(error => {
            document.getElementById("alert-msg").innerHTML = error.message;
            document.getElementById("alert").classList.remove("d-none");
        });
}

// Load the shop and show pack creation controls for admins.
// Pack types are 0 for limited-time offers, 1 for standard packs and 2 for gem bundles.
async function createShop() {
    let shop;
    let userId = localStorage.getItem("userId");
    if (userId == null) {
        window.location.replace("../home/index.html")
        return;
    }

    if(localStorage.getItem("isAdmin")) {
        document.getElementById("admin-div").classList.remove("d-none")
    }

    const options = {
        method: "GET",
    };
    document.getElementById("alert").classList.add("d-none")
    try {
        const response = await fetch("/shop?id=" + userId, options);
        if (response.ok) {
            shop = await response.json();
        } else {
            document.getElementById("alert").classList.remove("d-none")
            document.getElementById("alert-msg").innerHTML = "Could not load the shop."
            return
        }
    } catch (error) {
        document.getElementById("alert").classList.remove("d-none")
        document.getElementById("alert-msg").innerHTML = error
        return;
    }

    for (let i in shop) {

        let packHTML

        if(shop[i].type == 2) {
            packHTML = `<div class="col">
                            <div class="card mt-5 border-0 text-white p-3 rounded-4 m-0 mx-auto" id="pack-${shop[i]._id}" style="max-width: 35rem; background-color: #212121;">
                            <div class="row g-0 ms-2 align-items-center">
                                <div class="col-md-4">
                                <img src="${shop[i].path}" class="img-fluid rounded-4" alt="${shop[i].description}">
                                </div>
                                <div class="col-md-8 ps-3">
                                <div class="card-body d-flex flex-column h-100">
                                    <h2 class="fw-bold ">${shop[i].title}</h2>
                                    <h5 class="mt-4">${shop[i].description}</h5>
                                    <div class="d-flex mt-2 ">
                                        <h6 class="" id="price-${shop[i]._id}">${shop[i].price}</h6>
                                        <h6 class="ms-1">EUR</h6>
                                    </div>
                                    <div class="d-flex d-none" id="expire-div-${shop[i]._id}">
                                        <h6 class="mt-1 fw-light ">Expiration date: </h6>
                                        <h6 class="mt-1 ms-2 fw-light " id="expire-${shop[i]._id}"></h6>
                                    </div>
                                    <div class="mt-3 d-flex justify-content-end">
                                        <button type="button"  onclick="buy('${shop[i]._id}')" class="btn btn-outline-danger px-4">Add to cart</button>
                                    </div>
                                </div>
                                </div>
                            </div>
                            </div>
                        </div>`;
        } else {
            packHTML = `<div class="col">
                            <div class="card mt-5 border-0 text-white p-3 rounded-4 m-0 mx-auto" id="pack-${shop[i]._id}" style="max-width: 35rem; background-color: #212121;">
                            <div class="row g-0 ms-2 align-items-center">
                                <div class="col-md-4">
                                <img src="${shop[i].path}" class="img-fluid rounded-4" alt="${shop[i].description}">
                                </div>
                                <div class="col-md-8 ps-3">
                                <div class="card-body d-flex flex-column h-100">
                                    <h2 class="fw-bold ">${shop[i].title}</h2>
                                    <h5 class="mt-4">${shop[i].description}</h5>
                                    <div class="d-flex mt-2 ">
                                        <h6 class="" id="price-${shop[i]._id}">${shop[i].price}</h6>
                                        <h6 class="ms-1">Gems</h6>
                                    </div>
                                    <div class="d-flex d-none" id="expire-div-${shop[i]._id}">
                                        <h6 class="mt-1 fw-light ">Expiration date: </h6>
                                        <h6 class="mt-1 ms-2 fw-light " id="expire-${shop[i]._id}"></h6>
                                    </div>
                                    <div class="mt-3 d-flex justify-content-end">
                                        <button type="button"  onclick="buy('${shop[i]._id}')" class="btn btn-outline-danger px-4">Buy</button>
                                    </div>
                                </div>
                                </div>
                            </div>
                            </div>
                        </div>`;
        }

        switch (shop[i].type) {
            case 0:
                document.getElementById("special-div").classList.remove("d-none")
                document.getElementById("special").innerHTML += packHTML;
                break;
            case 1:
                document.getElementById("standard-div").classList.remove("d-none")
                document.getElementById("standard").innerHTML += packHTML;
                break;
            case 2:
                document.getElementById("gems-div").classList.remove("d-none")
                document.getElementById("gems").innerHTML += packHTML;
                break;
        }

        if (shop[i].expire) {
            date = new Date(shop[i].expire).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
            document.getElementById("expire-" + shop[i]._id).innerHTML = date
            document.getElementById("expire-div-" + shop[i]._id).classList.remove("d-none")
        }
    }
}
