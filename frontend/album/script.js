// Use the dominant color of each portrait as the card background.
// https://lokeshdhakar.com/projects/color-thief/
function setColor() {
    const colorThief = new ColorThief();
    const images = document.querySelectorAll(".card-img-top");
    images.forEach(img => {
        img.crossOrigin = "Anonymous";
        let colors;
        if (img.complete) {
            colors = colorThief.getColor(img);
            img.closest(".card").style.backgroundColor = `rgb(${colors[0]},${colors[1]},${colors[2]})`;
        } else {
            img.addEventListener('load', function () {
                colors = colorThief.getColor(img);
                img.closest(".card").style.backgroundColor = `rgb(${colors[0]},${colors[1]},${colors[2]})`;
            });
        }
    });
}

var page // Current album page, starting at zero.

// Request up to 16 cards for the current collector and album page.
async function getAlbum() {
    let userId = localStorage.getItem("userId")
    if (userId == null) {
        return window.location.replace("../home/index.html")
    }
    url = window.location.search;
    page = new URLSearchParams(url).get("page");
    if (page == undefined) {
        page = 0;
    }
    let album
    try {
        const response = await fetch("/album?userId=" + userId + "&page=" + page, { method: "GET" });
        if (response.ok) {
            album = await response.json()
        } else {
            showError("Album unavailable. Check your database connection and sign in again.");
            return;
        }
    } catch (error) {
        return;
    }
    document.getElementById("heroesquantity").innerHTML = album.total + "/1564"

    for (let i = 0; i < album.results; i++) {
        fetchCharacters({ id: album.album[i].heroId })
            .then(response => {
                if (response.ok) {
                    response.json()
                        .then(response => {
                            const cardHTML = `<div class="col text-center">
                                            <div class="card text-white mt-5 mx-auto rounded-4 mw-100" style="width: 17rem;" id="${response.data.results[0].id}" onclick="showModal(${response.data.results[0].id},${album.album[i].quantity})" data-bs-toggle="modal" data-bs-target="#heroDetails">
                                                <img src="${response.data.results[0].thumbnail.path}/detail.${response.data.results[0].thumbnail.extension}" class="card-img-top rounded-top-4 p-2" alt="">
                                                <div class="card-body">
                                                <h5 class="card-title">${response.data.results[0].name}</h5>
                                            </div>
                                            </div>
                                            </div>`;
                            document.getElementById("album-div").innerHTML += cardHTML;
                            setColor();
                        });
                }
            });
    }
    // Show Previous after the first page. Fewer than 16 cards means there is no next page.
    if (page >= 1) {
        document.getElementById("btn-previous-page").classList.remove("d-none");
    } else {
        document.getElementById("btn-previous-page").classList.add("d-none");
    }

    if (album.results < 16) {
        document.getElementById("btn-next-page").classList.add("d-none");
    }
}

// Show the selected card and let the collector sell up to all but one copy.
function showModal(id, quantity) {
    document.getElementById("sell-btn").classList.add("d-none")
    document.getElementById("modal-title").innerHTML = document.getElementById(id).childNodes[3].childNodes[1].innerHTML;
    document.getElementById("modal-background").style.backgroundColor = document.getElementById(id).style.backgroundColor;
    desc = document.getElementById("modal-desc");
    img = document.getElementById("modal-img");
    details = document.getElementById("modal-details");
    select = document.getElementById("sell");
    sellValue = document.getElementById("sell-value");

    select.innerHTML = "";
    defaultValue = document.createElement("option");
    defaultValue.innerHTML = "Select how many copies to sell";
    defaultValue.value = 0;
    defaultValue.setAttribute("selected", true);
    select.appendChild(defaultValue);
    document.getElementById("modal-desc").innerHTML = "";
    document.getElementById("modal-img").src = "";
    document.getElementById("modal-details").innerHTML = "";
    fetchCharacters({ id: id })
        .then(response => {
            if (response.ok) {
                response.json()
                    .then(response => {
                        const hero = response.data.results[0];
                        desc.textContent = hero.description || "No description is available for this character.";
                        img.src = hero.thumbnail.path + "." + hero.thumbnail.extension;
                        img.alt = hero.name;
                        details.textContent = describeAppearances(hero);
                    });
            } else {
                desc.textContent = marvelUnavailable;
            }
        });

    if(quantity > 1) {
        for (let i = 1; i < quantity; i++) {
            let option = document.createElement("option");
            option.value = i;
            option.innerHTML = i;
            select.appendChild(option);
        }
        document.getElementById("sell").classList.remove("d-none")
        // Preview the number of gems earned from the sale.
        select.addEventListener("change", function () {
        sellValue.innerHTML = select.value;
        if (select.value > 0) {
            document.getElementById("sell-btn").classList.remove("d-none")
            // Bind the selected hero and quantity to the Sell button.
            document.getElementById("sell-btn").onclick = function () { sell(id, select.value) }
        }
    });
    } else {
        document.getElementById("sell").classList.add("d-none")
    }

}

// Load the adjacent album page.
function nextPage() {
    page++;
    window.location.replace("album.html?page=" + page);
}

function previousPage() {
    page--;
    window.location.replace("album.html?page=" + page);
}

// Sell duplicates and refresh the displayed balance after a successful sale.
async function sell(id, quantity) {
    document.getElementById("alert").classList.add("d-none")
    let userId = localStorage.getItem("userId")
    const options = {
        method: "PUT",
        headers: {
            "Content-type": "application/json"
        },
        body: JSON.stringify({ userId: userId, heroId: id, quantity: quantity })
    }
    response = await fetch("/sell", options);
    if (response.ok) {
        response = await response.json();
        localStorage.setItem("user-credits",response.credits)
        window.location.reload()
    } else {
        response = await response.json()
        document.getElementById("alert-msg").innerHTML = response.error
        document.getElementById("alert").classList.remove("d-none")
        return;
    }

}
