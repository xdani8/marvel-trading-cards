// Validate the pack before sending it to /admin/create. Limited-time offers
// also require a future expiration date.
function createPack() {
  document.getElementById("alert").classList.add("d-none")
  document.getElementById("title").classList.remove("is-invalid");
  document.getElementById("description").classList.remove("is-invalid");
  document.getElementById("hero-amount").classList.remove("is-invalid");
  document.getElementById("price").classList.remove("is-invalid");
  document.getElementById("date").classList.remove("is-invalid");

  title = document.getElementById("title").value
  description = document.getElementById("description").value
  heroAmount = document.getElementById("hero-amount").value
  price = document.getElementById("price").value
  check = document.getElementById("check").checked
  date = document.getElementById("date").value

  if(localStorage.getItem("userId") == null) {
    window.location.replace("../home/index.html")
    return
  }

  userId = localStorage.getItem("userId")

  err = 0
  if (title == "") {
    document.getElementById("title").classList.add("is-invalid")
    err = 1
  }

  if (description == "") {
    document.getElementById("description").classList.add("is-invalid")
    err = 1
  }

  if (heroAmount == "") {
    document.getElementById("hero-amount").classList.add("is-invalid")
    err = 1
  }

  if (!parseInt(price)) {
    document.getElementById("price").classList.add("is-invalid")
    err = 1
  }

  body = {
    userId: userId,
    title: title,
    description: description,
    heroAmount: heroAmount,
    price: price
  }

  if (check) {
    inputDate = new Date(date)
    dateNow = new Date()

    // Check that the offer has a valid future expiration date.
    if (inputDate < dateNow || date == "") {
      document.getElementById("date").classList.add("is-invalid")
      err = 1
    } else {
      body.expireDate = date
    }
  }

  if (err) {
    return;
  }
  let options = {
    method: "POST",
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  }
  fetch("/admin/create", options)
    .then(response => {
      response.json().then(data => {
        if(response.ok)  {
          window.location.replace("../shop/shop.html")
        } else {
          document.getElementById("alert-msg").innerHTML = data.error
          document.getElementById("alert").classList.remove("d-none")
        }
      })
    });
}

// Check admin permissions on page load and redirect other users to the home page.
function adminLogin() {
  if(localStorage.getItem("userId") == null) {
    window.location.replace("../home/index.html")
    return
  }

  userId = localStorage.getItem("userId")
  let options = {
    method: "POST",
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({userId:userId})
  }
  fetch("/admin/login", options)
    .then(response => {
        if(!response.ok)  {
          window.location.replace("../home/index.html")
        }
  });

}

// Enable the date field only for limited-time packs.
document.getElementById("check").addEventListener("change", function () {
  if (this.checked) {
    document.getElementById("date").removeAttribute("disabled")
    document.getElementById("date-div").style.opacity = 1
  } else {
    document.getElementById("date").setAttribute("disabled", true)
    document.getElementById("date-div").style.opacity =  .6
  }
});
