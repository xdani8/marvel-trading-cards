// Remember when the visitor dismisses the login banner.
function hideLoginBanner() {
    banner = document.getElementById("loginBanner");
    banner.classList.add("fade-out");
    banner.addEventListener('transitionend', () => {
        banner.classList.add("d-none");
    });
    localStorage.setItem("bannerHidden",1);
}

function checkLoginBanner() {
    if(localStorage.getItem("bannerHidden")) {
        document.getElementById("loginBanner").classList.add("d-none");
    }
}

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

const numberOfCardPerPage = 16; // Maximum number of cards per page.
var page; // Current catalog page.
const maxPages = Math.floor(1564/numberOfCardPerPage); // Last page index in the original Marvel catalog.

// Convert the zero-based page number into an offset for the Marvel catalog.
function showAllCards() {
    url = window.location.search;
    page = new URLSearchParams(url).get("page");
    if (page == undefined) {
        page = 0;
    }
    document.getElementById("alert").classList.add("d-none")
    offset = page * numberOfCardPerPage;

    if(page <= maxPages) {
        fetchCharacters({ offset, limit: numberOfCardPerPage })
            .then(response => {
                if (response.ok) {
                    response.json()
                        .then(response => {
                            addCard(response);
                        });
                } else {
                    document.getElementById("alert").classList.remove("d-none")
                    document.getElementById("alert-msg").textContent = marvelUnavailable;
                    document.getElementById("button").classList.add("d-none");
                }
            });
    }

    // Hide navigation buttons when there is no page in that direction.
    if (page >= 1) {
        document.getElementById("btn-previous-page").classList.remove("d-none");
    } else {
        document.getElementById("btn-previous-page").classList.add("d-none");
    }

    if(page == maxPages) {
        document.getElementById("btn-next-page").classList.add("d-none");
    }
}

// Start a new row after every four cards in the desktop grid.
function addCard(response) {
    const container = document.getElementById("container");
    const button = document.getElementById("button");
    let newRow;
    for (let i = 0; i < response.data.results.length; i++) {
        if (i % 4 == 0) {
            newRow = document.createElement('div');
            newRow.className = 'row row-cols-2 row-cols-lg-4';
            container.insertBefore(newRow, button);
        }

        const cardHTML = `
        <div class="col text-center">
            <div class="card text-white mt-5 mx-auto rounded-4 mw-100" style="width: 17rem;" id="${response.data.results[i].id}" onclick="showModal(${response.data.results[i].id})" data-bs-toggle="modal" data-bs-target="#heroDetails">
            <img src="${response.data.results[i].thumbnail.path}/detail.${response.data.results[i].thumbnail.extension}" class="card-img-top rounded-top-4 p-2" alt="">
            <div class="card-body">
                <h5 class="card-title">${response.data.results[i].name}</h5>
            </div>
            </div>
        </div>`;
        newRow.innerHTML += cardHTML;
    }
    setColor();
}

// Load the adjacent catalog page.
function nextPage() {
    page++;
    window.location.replace("index.html?page=" + page);
}

function previousPage() {
    page--;
    window.location.replace("index.html?page=" + page);
}

// Show the portrait, description and appearance counts for the selected character.
function showModal(id) {
    document.getElementById("modal-title").innerHTML = document.getElementById(id).childNodes[3].childNodes[1].innerHTML;
    document.getElementById("modal-background").style.backgroundColor = document.getElementById(id).style.backgroundColor;
    desc = document.getElementById("modal-desc");
    img = document.getElementById("modal-img");
    details = document.getElementById("modal-details");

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
}
