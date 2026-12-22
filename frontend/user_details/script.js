// Enable profile fields, switch to the Save button and enable character search.
function editProfile() {
  const inputs = document.querySelectorAll('input[disabled][readonly]');
  inputs.forEach(input => {
    input.removeAttribute('disabled');
    input.removeAttribute('readonly');
  });
  document.getElementById("edit").classList.add("d-none");
  document.getElementById("save").classList.remove("d-none");
  document.getElementById("favoriteHero").setAttribute("oninput", "getHero()");
}

// Validate the edited fields, build a partial profile update and return the form to read-only mode.
async function saveChanges() {
  document.getElementById("alert").classList.add("d-none")
  document.getElementById("password").classList.remove("is-invalid");
  document.getElementById("email").classList.remove("is-invalid");
  const inputs = document.querySelectorAll('input');
  inputs.forEach(input => {
    input.setAttribute('disabled', true);
    input.setAttribute('readonly', true);
  });
  let userId = localStorage.getItem("userId");
  document.getElementById("favoriteHero").removeAttribute("oninput");
  document.getElementById("edit").classList.remove("d-none");
  document.getElementById("save").classList.add("d-none");
  let username = document.getElementById("username").value;
  let favHero = document.getElementById("favoriteHero").getAttribute("heroId");
  let email = document.getElementById("email").value;
  let password = document.getElementById("password").value;

  let body = {userId:userId};

  if (username != "") {
    body.username = username;
  }
  if (email != "") {
    let regexEmail = /^[^@]+@[^@]+\.[^@]+$/;
    if (!regexEmail.test(email)) {
      document.getElementById("email").classList.add("is-invalid");
      return;
    }
    body.email = email;
  }
  if (password != "") {
    let regexPass = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
    if (!regexPass.test(password)) {
      document.getElementById("password").classList.add("is-invalid");
      return;
    }
    body.password = password;
  }
  if (favHero != null) {
    body.favhero = favHero;
  }

  const options = {
    method: "PUT",
    headers: {
      "Content-type": "application/json"
    },
    body: JSON.stringify(body)
  };

  let response = await fetch(`/profile`, options)
  if(response.ok) {
    response = await response.json()
    window.location.reload()
  } else {
    response = await response.json()
    document.getElementById("alert-msg").innerHTML = response.error
    document.getElementById("alert").classList.remove("d-none")
  }
}

// Clear the local profile and return home after the server deletes the account.
async function deleteAccount() {
  document.getElementById("alert").classList.add("d-none")
  let userId = localStorage.getItem("userId")
  const options = {
    method: "DELETE",
    headers: {
      "Content-type": "application/json"
    },
    body: JSON.stringify({userId:userId})
  };
  let response = await fetch(`/profile`, options)
  if(response.ok) {
    localStorage.clear()
    window.location.replace("../home/index.html")
  } else {
    response = await response.json()
    document.getElementById("alert-msg").innerHTML = response.error
    document.getElementById("alert").classList.remove("d-none")
  }
}

// Load the account details, then fetch the favorite character’s portrait.
async function getProfileDetails() {
  let userId = localStorage.getItem("userId")
  if (userId == null) {
    window.location.replace("../home/index.html")
  }
  username = document.getElementById("username")
  usernameTitle = document.getElementById("username-title")
  favHero = document.getElementById("favoriteHero")
  email = document.getElementById("email")
  password = document.getElementById("password")
  favHeroImg = document.getElementById("favHero-img")

  userResponse = await fetch("/profile?userId=" + userId, { method: "GET" })
  if (userResponse.ok) {
    userResponse = await userResponse.json()
    usernameTitle.textContent = userResponse.username
    username.value = userResponse.username
    email.value = userResponse.email
    fetchCharacters({ id: userResponse.favhero })
      .then(response => {
        if (response.ok) {
          return response.json();
        } else {
          favHero.value = "ID " + userResponse.favhero
        }
      })
      .then(response => {
        if (!response) return;
        favHero.value = response.data.results[0].name
        favHeroImg.src = response.data.results[0].thumbnail.path + "/detail." + response.data.results[0].thumbnail.extension

      })
  } else {
    userResponse = await userResponse.json()
    document.getElementById("alert-msg").innerHTML = userResponse.error
    document.getElementById("alert").classList.remove("d-none")
  }
}
