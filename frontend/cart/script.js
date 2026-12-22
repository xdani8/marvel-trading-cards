async function increaseQuantity(id) {
    let amountElement = document.getElementById("amount-" + id);
    let priceElement = document.getElementById("price-" + id);
    let amountInt = parseInt(amountElement.innerText);
    amountInt++;
    let unitPrice = parseInt(priceElement.getAttribute("single-price"));
    amountElement.innerText = amountInt;
    priceElement.innerText = unitPrice * amountInt;
    let userId = localStorage.getItem("userId");
    options = {
        method: "PUT",
        headers: {
            "Content-type": "application/json"
        },
        body: JSON.stringify({ userId: userId, packId: id })
    };

    const response = await fetch("/cart/increase", options);
    if (!response.ok) {
        window.alert("Could not update your cart. Please try again.")
    }
    let newQuantity = parseInt(localStorage.getItem("packcounter"))
    newQuantity++
    localStorage.setItem("packcounter",newQuantity)
    document.getElementById("packcounter").innerHTML = newQuantity
    let totalAmount = parseInt(document.getElementById("amount").innerHTML)
    totalAmount += unitPrice
    document.getElementById("amount").innerHTML = totalAmount
}

async function decreaseQuantity(id) {
    let amountElement = document.getElementById("amount-" + id);
    let priceElement = document.getElementById("price-" + id);
    let amountInt = parseInt(amountElement.innerText);
    amountInt--;
    let unitPrice = parseInt(priceElement.getAttribute("single-price"));
    amountElement.innerText = amountInt;
    priceElement.innerText = unitPrice * amountInt;
    let userId = localStorage.getItem("userId");
    options = {
        method: "PUT",
        headers: {
            "Content-type": "application/json"
        },
        body: JSON.stringify({ userId: userId, packId: id })
    };

    const response = await fetch("/cart/decrease", options);
    if (!response.ok) {
        window.alert("Could not update your cart. Please try again.")
    }
    let newQuantity = parseInt(localStorage.getItem("packcounter"))
    newQuantity--
    localStorage.setItem("packcounter",newQuantity)
    document.getElementById("packcounter").innerHTML = newQuantity
    if(amountInt == 0) {
        pack = document.getElementById("pack-" + id)
        pack.remove()
        createCart()
    } else {
        let totalAmount = parseInt(document.getElementById("amount").innerHTML)
        totalAmount -= unitPrice
        document.getElementById("amount").innerHTML = totalAmount
    }
    if(newQuantity == 0) {
        document.getElementById("packcounter").classList.add("d-none")
    }

}

async function deletePack(id) {
    let pack = document.getElementById("pack-" + id);
    amount = document.getElementById("amount-" + id).innerText
    amount = parseInt(amount)
    let totalQuantity = document.getElementById("packcounter").innerText
    totalQuantity = parseInt(totalQuantity)
    localStorage.setItem("packcounter",(totalQuantity - amount));
    if(localStorage.getItem("packcounter") > 0 ) {
        document.getElementById("packcounter").innerHTML = totalQuantity - amount
    } else {
        document.getElementById("packcounter").classList.add("d-none")
    }
    let userId = localStorage.getItem("userId")
    options = {
        method: "DELETE",
        headers: {
            "Content-type": "application/json"
        },
        body: JSON.stringify({ userId: userId, packId: id })
    };

    const response = await fetch("/cart/delete", options);
    if (!response.ok) {
        window.alert("Could not update your cart. Please try again.")
    }
    pack.remove()
    createCart()
}

async function createCart() {

    let userId = localStorage.getItem("userId")
    if(userId == null) {
        window.location.replace("../home/index.html")
    }
    let cart
    let currentQuantity = 0
    let totalAmount = 0
    try {
        const response = await fetch("/cart?id=" + userId,{method:"GET"});
        if (response.ok) {
            cart = await response.json();
        }
    } catch (error) {

    }
    document.getElementById("entrypoint").innerHTML = ""
    for(let i in cart) {
        currentQuantity += cart[i].quantity
        packHTML = `<div class="col">
                <div class="card mt-3 border-0 text-white p-3 rounded-4 m-0 mx-auto" id="pack-${cart[i].id}" style="max-width: 35rem; background-color: #212121;">
                <div class="row g-0 ms-2 align-items-center">
                    <div class="col-md-4">
                    <img src="${cart[i].path}" class="img-fluid rounded-4" alt="...">
                    </div>
                    <div class="col-md-8 ps-3">
                    <div class="card-body d-flex flex-column h-100">
                        <i class="bi bi-trash3 ms-auto rounded-2 px-2 py-1" style="font-size: larger;" onclick="deletePack('${cart[i].id}')"></i>
                        <h2 class="fw-bold">${cart[i].title}</h2>
                        <h5 class="mt-3">${cart[i].description}</h5>
                        <div class="mt-auto d-flex justify-content-between pt-3 row ">
                            <div class="col-3 d-flex align-items-center">
                                <button type="button" class="btn btn-outline-light rounded-3 px-3" onclick="decreaseQuantity('${cart[i].id}')">–</button>
                                <h6 class="mx-2  px-3 my-auto" id="amount-${cart[i].id}">${cart[i].quantity}</h6>
                                <button type="button" class="btn btn-outline-light rounded-3 px-3" onclick="increaseQuantity('${cart[i].id}')">+</button>
                            </div>
                        </div>
                        <div class="d-flex">
                            <h5 class="mt-3 fw-medium pb-1" single-price="${cart[i].price}" id="price-${cart[i].id}">${cart[i].quantity*cart[i].price}</h5>
                            <h5 class="mt-3 ms-2 fw-medium pb-1 ">EUR</h5>
                        </div>
                    </div>
                    </div>
                </div>
                </div>
            </div>`
        document.getElementById("entrypoint").innerHTML += packHTML;
        totalAmount += cart[i].price*cart[i].quantity
    }
    localStorage.setItem("packcounter",currentQuantity)
    if(currentQuantity > 0)  {
        document.getElementById("packcounter").innerHTML = currentQuantity
    }
    document.getElementById("amount").innerHTML = totalAmount
}

// This checkout is a simulation. Billing information stays in the browser.
async function buy() {
    const form = document.getElementById("form");
    if (!form.reportValidity()) return;

    try {
        const response = await fetch("/buy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: localStorage.getItem("userId") })
        });
        if (!response.ok) throw new Error();
        const transaction = await response.json();
        localStorage.setItem("packcounter", 0);
        localStorage.setItem("user-credits", transaction.credits);
        window.location.replace("../album/album.html");
    } catch {
        showError("Could not complete the simulated checkout. Check your connection.");
    }
}

async function createItemList() {
    let userId =  localStorage.getItem("userId")
    if(userId == null) {
        window.location.replace("../home/index.html")
    }
    let cart
    try {
        const response = await fetch("/cart?id=" + userId,{method:"GET"});
        if (response.ok) {
            cart = await response.json();
        }
    } catch (error) {

    }
    let list = document.getElementById("list")
    let amount  = 0
    for(let i in cart) {
        let listHTML = `<li class="list-group-item d-flex justify-content-between align-items-center">
                        <div class="d-flex align-items-baseline">
                            <h6 class="my-0">${cart[i].title}</h6>
                            <p class="ms-2 my-0 py-0 px-0 fw-light">${cart[i].quantity}</p>
                        </div>
                        <span>${cart[i].quantity*cart[i].price}</span>
                    </li>`
        list.innerHTML += listHTML
        amount += cart[i].quantity*cart[i].price
    }
    let total = `<li class="list-group-item d-flex justify-content-between align-items-center">
                        <p class="p-0 mb-0">Total EUR</p>
                        <h6 class="fw-bold my-auto ">${amount}</h6>
                    </li>`
    list.innerHTML += total
}
