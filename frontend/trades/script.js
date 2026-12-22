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

// Show the optional second card in the trade form.
function addCard() {
  secondCard = document.getElementById("secondcard");
  secondCard.classList.remove("d-none");
  secondCard.classList.add("fade-in");
  document.getElementById("addcard").classList.add("d-none");
}

// Hide and reset the optional second card.
function removeCard() {
  secondCard = document.getElementById("secondcard");
  inputField = document.getElementById("heroexchange-2");

  secondCard.classList.add("fade-out"); // Start the exit animation.

  setTimeout(() => {
    secondCard.classList.add("d-none"); // Hide the card once the animation ends.
    secondCard.classList.remove("fade-out");

    // Clear the selection so it cannot be submitted with the next offer.
    inputField.value = "";
    inputField.setAttribute("heroid", "");

    document.getElementById("addcard").classList.remove("d-none");
  }, 500);
}

// Search the album by name. Selecting a result loads its portrait and
// limits the quantity selector to spare copies.
async function getHeroFromAlbum(id) {
  let input;
  let dropdown;
  let img;
  let quantity;
  if (id == 1) {
    input = document.getElementById("heroexchange-1");
    dropdown = document.getElementById("dropdown-1");
    img = document.getElementById("img-1");
    quantity = document.getElementById("quantity-1");
  } else {
    input = document.getElementById("heroexchange-2");
    dropdown = document.getElementById("dropdown-2");
    img = document.getElementById("img-2");
    quantity = document.getElementById("quantity-2");
  }
  let userId = localStorage.getItem("userId");
  dropdown.innerHTML = "";
  document.getElementById("alert").classList.add("d-none")
  if (input.value.length > 2) {
    let heroes = [];
    try {
      const response = await fetch("/heroes?userId=" + userId + "&heroName=" + encodeURIComponent(input.value));
      if (response.ok) {
        heroes = await response.json();
      }
    } catch (error) {
      return;
    }
    for (let i in heroes) {
      let listItem = document.createElement("li");
      let item = document.createElement("a");
      item.classList.add("dropdown-item");
      item.value = heroes[i].heroId;
      item.innerHTML = heroes[i].heroName;
      item.href = "#";
      // Use the chosen card to populate the trade form.
      item.addEventListener("click", function (event) {
        input.setAttribute("heroid", heroes[i].heroId);
        input.value = heroes[i].heroName; // Show the selected name.

        // Build the quantity options for this card.
        quantity.innerHTML = ""; // Discard options for the previous card.
        let defaultValue = document.createElement("option")
        defaultValue.innerHTML = "Quantity"
        defaultValue.value = 0
        defaultValue.setAttribute("selected", true)
        quantity.appendChild(defaultValue)
        for (let j = 1; j < heroes[i].quantity; j++) {
          let option = document.createElement("option");
          option.value = j;
          option.innerHTML = j;
          quantity.appendChild(option);
        }

        fetchCharacters({ id: heroes[i].heroId })
          .then(response => {
            if (response.ok) {
              return response.json();
            }
          })
          .then(response => {
            if (!response) return;
            img.src = response.data.results[0].thumbnail.path + "/detail." + response.data.results[0].thumbnail.extension
          })
      });

      listItem.appendChild(item);
      dropdown.appendChild(listItem);
    }
    dropdown.classList.remove("d-none"); // Display matching cards.
  }
}

// Display one row per open offer, with the names and portraits of all cards.
async function getUserTrades() {
  let userId = localStorage.getItem("userId")
  if (userId == null) {
    window.location.replace("../home/index.html")
    return
  }
  let totalTrades

  let hero
  try {
    const response = await fetch("/usertrades?id=" + userId);
    if (response.ok) {
      totalTrades = await response.json();
    } else {
      document.getElementById("no-trades-div").classList.remove("d-none")
    }
  } catch (error) {
    return;
  }
  document.getElementById("alert").classList.add("d-none")
  for (let i in totalTrades) {

    tradeHTML = `<div class="row justify-content-center rounded-4 mx-auto" style="width: 95%; margin-top: 4rem; margin-bottom: 4rem; background-color: rgba(0, 0, 0, 0.7);">
            <div class="row row-cols-1 row-cols-lg-3 justify-content-center align-items-center text-center mt-5 mb-4">`

    for (let j in totalTrades[i].trades) {
      try {
        let response = await fetchCharacters({ id: totalTrades[i].trades[j].id });
        if (response.ok) {
          hero = await response.json();
        } else {
          document.getElementById("alert").classList.remove("d-none")
          document.getElementById("alert-msg").textContent = marvelUnavailable;
          return
        }
      } catch (error) {
        return;
      }
      tradeHTML += `<div class="col-12 col-sm-3 col-md-2 col-lg-3 mb-3 justify-content-center align-items-center">
                    <h4 class="text-white text-start">${hero.data.results[0].name}</h4>
                    <div class="card m-0 p-0 mw-100 border-0 rounded-4" style="width: 18rem;">
                        <img src="${hero.data.results[0].thumbnail.path}/detail.${hero.data.results[0].thumbnail.extension}" class="img-fluid object-fit-cover rounded-4" alt="">
                        <h2 class="text-start text-white rounded-3" style="position: absolute; bottom: 0; left: 0.5rem; padding-left: 1rem; padding-right: 1rem; padding-top: 0.5rem; padding-bottom: 0.5rem; background-color: rgba(0, 0, 0, 0.7); backdrop-filter: blur(5px);">${totalTrades[i].trades[j].quantity}</h2>
                    </div>
                </div>`
    }

    tradeHTML += `<div class="col-12 col-sm-2 col-md-2 col-lg-2 d-flex justify-content-center align-items-center my-3">
                    <i class="bi bi-arrow-left-right" style="font-size: 2.5rem; color: white;"></i>
                </div>`
    try {
      let response = await fetchCharacters({ id: totalTrades[i].request });
      if (response.ok) {
        hero = await response.json();
      } else {
        document.getElementById("alert").classList.remove("d-none")
        document.getElementById("alert-msg").textContent = marvelUnavailable;
        return
      }
    } catch (error) {
      return;
    }
    tradeHTML += `<div class="col-12 col-sm-3 col-md-2 col-lg-3 mb-3 justify-content-center align-items-center">
                    <h4 class="text-white text-start ">${hero.data.results[0].name}</h4>
                    <div class="card m-0 p-0 mw-100 border-0 rounded-4" style="width: 18rem;">
                      <img src="${hero.data.results[0].thumbnail.path}/detail.${hero.data.results[0].thumbnail.extension}" class="img-fluid object-fit-cover rounded-4" alt="">
                    </div>
                  </div>
                  </div>
            <div class="row justify-content"></div>
                <div class="mb-5 text-center ">
                    <button class="fw-bold rounded-2 border-0 btn marvel-btn decline-btn p-2 mx-auto" onclick="deleteTrade('${totalTrades[i]._id}')">DELETE TRADE</button>
                </div>
        </div>`
    document.getElementById("container").innerHTML += tradeHTML
  }
}

// Search the catalog by prefix for the card the collector wants in return.
async function heroRequest() {

  let input = document.getElementById("cardRequest")

  let img = document.getElementById("imgrequest")
  let dropdown = document.getElementById("dropdown-request")
  let heroes = []
  document.getElementById("alert").classList.add("d-none")
  if (input.value.length > 2) {
    try {
      const response = await fetchCharacters({ limit: 20, nameStartsWith: input.value });
      if (response.ok) {
        heroes = await response.json();
      } else {
        document.getElementById("alert").classList.remove("d-none")
        document.getElementById("alert-msg").textContent = marvelUnavailable;
        return
      }
    } catch (error) {
      return;
    }
    // Replace the dropdown contents with the latest search results.
    dropdown.innerHTML = ""
    for (let i in heroes.data.results) {
      let listItem = document.createElement("li");
      let item = document.createElement("a");
      item.classList.add("dropdown-item");
      item.value = heroes.data.results[i].id;
      item.innerHTML = heroes.data.results[i].name;
      item.href = "#";

      // Load the portrait when the collector selects a character.
      item.addEventListener("click", function (event) {
        input.setAttribute("heroid", heroes.data.results[i].id);
        input.value = heroes.data.results[i].name;

        fetchCharacters({ id: heroes.data.results[i].id })
          .then(response => {
            if (response.ok) {
              return response.json();
            }
          })
          .then(response => {
            if (!response) return;
            img.src = response.data.results[0].thumbnail.path + "/detail." + response.data.results[0].thumbnail.extension
          })
      });

      listItem.appendChild(item);
      dropdown.appendChild(listItem);
    }
    dropdown.classList.remove("d-none");
  }
}

// A new offer needs a requested card and at least one duplicate to give away.
// Include the character ID and quantity for each offered card.
function newTrade() {
  let alert = document.getElementById("alert");
  let alertMsg = document.getElementById("alert-msg");
  let firstHero = parseInt(document.getElementById("heroexchange-1").getAttribute("heroId"));
  let firstHeroAmount = parseInt(document.getElementById("quantity-1").value);
  let heroRequest = parseInt(document.getElementById("cardRequest").getAttribute("heroId"));

  alert.classList.add("d-none");

  if (isNaN(firstHero) || isNaN(firstHeroAmount) || isNaN(heroRequest) || firstHeroAmount <= 0) {
    alertMsg.innerHTML = "Choose a card to offer, a quantity and a card to request.";
    alert.classList.remove("d-none");
    return;
  }

  let request = {
    userId: localStorage.getItem("userId"),
    trades: [],
    request: heroRequest
  };

  request.trades.push({ id: firstHero, quantity: firstHeroAmount });

  let secondHero = parseInt(document.getElementById("heroexchange-2").getAttribute("heroId"));
  let secondHeroAmount = parseInt(document.getElementById("quantity-2").value);

  // Include the second character only when a valid quantity is selected.
  if (!isNaN(secondHero) && secondHeroAmount > 0) {
    request.trades.push({ id: secondHero, quantity: secondHeroAmount });
  }

  let options = {
    method: "POST",
    headers: {
      "Content-type": "application/json"
    },
    body: JSON.stringify(request)
  };

  // Open My trades after the offer has been created.
  fetch("/trade/new", options)
    .then(response => {
      if (!response.ok) {
        return response.json();
      } else {
        window.location.replace("my_trades.html")
      }
    })
    .then(response => {
      if (!response) return;
      alertMsg.textContent = response.error
      alert.classList.remove("d-none")
    })
}

// Cancel the selected offer using its ID and the current collector’s ID.
function deleteTrade(id) {
  let myModal = document.getElementById('deleteTrade');
  let modal = bootstrap.Modal.getOrCreateInstance(myModal);
  let confirmButton = document.getElementById('confirmDeleteTrade');
  document.getElementById("alert").classList.add("d-none")
  // Keep the selected trade ID on the confirmation button.
  confirmButton.setAttribute('data-trade-id', id);

  // Wait for confirmation before removing the offer.
  confirmButton.addEventListener('click', function () {
    let tradeId = confirmButton.getAttribute('data-trade-id');
    let userId = localStorage.getItem("userId");
    fetch(`/trade/delete?userId=${userId}&tradeId=${tradeId}`, { method: 'DELETE' })
      .then(response => {
        if (response.ok) {
          // Refresh the list after cancellation.
          window.location.reload();
        } else {
          return response.json().then(data => {
            document.getElementById("alert").classList.remove("d-none")
            document.getElementById("alert-msg").innerHTML = data.error
          });
        }
      })
    // Close the confirmation dialog.
    modal.hide();
  });
  modal.show();
}

// The backend filters out offers the collector cannot accept.
// Fetch character details for each side of the remaining trades.
async function getTrades() {
  let userId = localStorage.getItem("userId");
  if (userId == null) {
    window.location.replace("../home/index.html");
    return;
  }
  let totalTrades;
  let tradesHTML = `<div class="row row-cols-1 row-cols-md-2 row-cols-lg-4 g-4">`;
  document.getElementById("alert").classList.add("d-none")
  try {
    const response = await fetch(`/trades?userId=${userId}`, { method: "GET" });
    if (response.ok) {
      totalTrades = await response.json();
    } else if(response.status == 404) {
      document.getElementById("no-trades").classList.remove("d-none")
    } else {
      document.getElementById("alert").classList.remove("d-none")
      document.getElementById("alert-msg").innerHTML = "Could not load available trades."
      return
    }
  } catch (error) {
    return;
  }

  for (let i in totalTrades) {
    try {
      let response = await fetchCharacters({ id: totalTrades[i].request });
      if (response.ok) {
        hero = await response.json();
      } else {
        document.getElementById("alert").classList.remove("d-none")
        document.getElementById("alert-msg").textContent = marvelUnavailable;
        return
      }
    } catch (error) {
      return;
    }

    cardHTML = `<div class="col text-start">
    <div class="card my-5 mx-auto rounded-4 mw-100 " style="width: 17rem;">
      <a href="trades_overview.html?tradeId=${totalTrades[i]._id}" class="text-decoration-none  text-white">
        <img src="${hero.data.results[0].thumbnail.path}/detail.${hero.data.results[0].thumbnail.extension}" class="card-img-top rounded-top-4 p-2" alt="">
        <div class="card-body pt-1">
          <h5>Give</h5>
          <h4 class="fw-bold">${hero.data.results[0].name}</h4>`;

    for (let j in totalTrades[i].trades) {
      cardHTML += `<h5>Receive</h5>`
      try {
        let response = await fetchCharacters({ id: totalTrades[i].trades[j].id });
        if (response.ok) {
          hero = await response.json();
        } else {
          document.getElementById("alert").classList.remove("d-none")
          document.getElementById("alert-msg").textContent = marvelUnavailable;
          return
        }
      } catch (error) {
        return;
      }
      cardHTML += `<h4 class="fw-bold">${totalTrades[i].trades[j].quantity} ${hero.data.results[0].name}</h4>`
    }

    cardHTML += `</div>
      </div>
      </a>
    </div>`
    tradesHTML += cardHTML
  }

  tradesHTML += `</div>`;
  document.getElementById("trades-div").innerHTML = tradesHTML;
  setColor();
}

// Load the selected offer and show both sides before the collector accepts.
async function tradeOverview() {
  let userId = localStorage.getItem("userId");
  if (userId == null) {
    window.location.replace("../home/index.html");
    return;
  }
  query = window.location.search;
  param = new URLSearchParams(query);
  tradeId = param.get('tradeId');
  if (tradeId == undefined || tradeId == "") {
    window.location.replace("../home/index.html");
    return;
  }
  let trade;

  let hero;
  document.getElementById("alert").classList.add("d-none")
  try {
    const response = await fetch("/trades?userId=" + userId + "&tradeId=" + tradeId);
    if (response.ok) {
      trade = await response.json();
    } else {
      document.getElementById("alert").classList.remove("d-none")
      document.getElementById("alert-msg").innerHTML = "Could not load this trade."
      return
    }
  } catch (error) {
    return;
  }

  try {
    let response = await fetchCharacters({ id: trade.request });
    if (response.ok) {
      hero = await response.json();
    } else {
      document.getElementById("alert").classList.remove("d-none")
      document.getElementById("alert-msg").textContent = marvelUnavailable;
      return
    }
  } catch (error) {
    return;
  }
  tradeHTML = `<div class="row justify-content-center rounded-4 mx-auto" style="width: 95%;">
                  <div class="row row-cols-1 row-cols-lg-3 justify-content-center align-items-center text-center">
                    <div class="col-12 col-sm-3 col-md-2 col-lg-3 justify-content-center align-items-center">
                    <h4 class="text-white text-start ">${hero.data.results[0].name}</h4>
                    <div class="card m-0 p-0 mw-100 border-0 rounded-4" style="width: 18rem;">
                      <img src="${hero.data.results[0].thumbnail.path}/detail.${hero.data.results[0].thumbnail.extension}" class="img-fluid object-fit-cover rounded-4" alt="">
                    </div>
                  </div>
                <div class="col-12 col-sm-2 col-md-2 col-lg-2 d-flex justify-content-center align-items-center my-3">
                  <i class="bi bi-arrow-left-right" style="font-size: 2.5rem; color: white;"></i>
                </div>`;

  for (let i in trade.trades) {
    try {
      let response = await fetchCharacters({ id: trade.trades[i].id });
      if (response.ok) {
        hero = await response.json();
      } else {
        document.getElementById("alert").classList.remove("d-none")
        document.getElementById("alert-msg").textContent = marvelUnavailable;
        return
      }
    } catch (error) {
      return;
    }
    tradeHTML += `<div class="col-12 col-sm-3 col-md-2 col-lg-3  justify-content-center align-items-center">
                  <h4 class="text-white text-start">${hero.data.results[0].name}</h4>
                  <div class="card m-0 p-0 mw-100 border-0 rounded-4" style="width: 18rem;">
                      <img src="${hero.data.results[0].thumbnail.path}/detail.${hero.data.results[0].thumbnail.extension}" class="img-fluid object-fit-cover rounded-4" alt="">
                      <h2 class="text-start text-white rounded-3" style="position: absolute; bottom: 0; left: 0.5rem; padding-left: 1rem; padding-right: 1rem; padding-top: 0.5rem; padding-bottom: 0.5rem; background-color: rgba(0, 0, 0, 0.7); backdrop-filter: blur(5px);">${trade.trades[i].quantity}</h2>
                  </div>
              </div>`;
  }

  tradeHTML += `</div>
            <div class="row justify-content"></div>
                  <div class="my-5 text-center ">
                    <a href="trades.html" class="fw-bold rounded-2 border-0 btn marvel-btn decline-btn p-2 mx-auto me-5">CANCEL</a>
                    <button class="fw-bold rounded-2 border-0 btn marvel-btn trade-btn p-2 mx-auto" onclick="confirmTrade()" >TRADE</button>
                  </div>
              </div>`;
  document.getElementById("trade-div").innerHTML += tradeHTML;
}

// Submit the selected trade and return to the album on success.
async function confirmTrade() {
  let userId = localStorage.getItem("userId")
  let query = window.location.search;
  let param = new URLSearchParams(query);
  let tradeId = param.get('tradeId');
  document.getElementById("alert").classList.add("d-none")
  let options = {
    method: "PUT",
    headers: {
      "Content-type": "application/json"
    },
    body: JSON.stringify({userId:userId,tradeId:tradeId})
  };
  try {
    const response = await fetch("/trade/accept",options);
    if (response.ok) {
      window.location.replace("../album/album.html")
    } else {
      document.getElementById("alert").classList.remove("d-none")
      document.getElementById("alert-msg").innerHTML = "Could not complete the trade."
      return
    }
  } catch (error) {
    return;
  }

}
