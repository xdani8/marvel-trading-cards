// Extend the login form with fields for email, favorite hero and password confirmation.
function createRegisterElements() {
  const form = document.querySelector('form');

  // Place the new fields before the username.
  const firstField = document.getElementById('username-container');

  // Build the email field and its validation message.
  let emailDiv = document.createElement('div');
  emailDiv.classList.add('mt-4');

  let emailLabel = document.createElement('label');
  emailLabel.setAttribute('for', 'email');
  emailLabel.classList.add('form-label');
  emailLabel.innerHTML = 'Email';

  let emailInput = document.createElement('input');
  emailInput.type = 'email';
  emailInput.classList.add('form-control');
  emailInput.id = 'email';
  emailInput.setAttribute("data-bs-theme", "dark");
  emailInput.setAttribute("required", true);

  let emailFeedback = document.createElement('div');
  emailFeedback.classList.add('invalid-feedback');
  emailFeedback.innerHTML = 'Invalid email address';

  emailDiv.appendChild(emailLabel);
  emailDiv.appendChild(emailInput);
  emailDiv.appendChild(emailFeedback);

  // Insert the email field into the form.
  form.insertBefore(emailDiv, firstField);

  // Create the favorite hero search field.
  const heroDiv = document.createElement('div');
  heroDiv.classList.add('mt-4');

  const heroLabel = document.createElement('label');
  heroLabel.setAttribute('for', 'favoriteHero');
  heroLabel.classList.add('form-label');
  heroLabel.innerHTML = 'Favorite hero';

  let heroInput = document.createElement("input");
  heroInput.classList.add("form-control");
  heroInput.id = "favoriteHero";
  heroInput.setAttribute("data-bs-theme", "dark");
  heroInput.setAttribute("oninput", "getHero()");
  heroInput.type = "text";
  heroInput.setAttribute("data-bs-toggle", "dropdown");
  heroInput.setAttribute("required", true);

  let heroFeedback = document.createElement('div');
  heroFeedback.classList.add('invalid-feedback');
  heroFeedback.innerHTML = 'Please select a valid hero';

  heroDiv.appendChild(heroLabel);
  heroDiv.appendChild(heroInput);
  heroDiv.appendChild(heroFeedback);

  let dropdown = document.createElement("ul");
  dropdown.classList.add("dropdown-menu");
  dropdown.classList.add("d-none");
  dropdown.id = "dropdown";
  dropdown.setAttribute("data-bs-theme", "dark");
  heroDiv.appendChild(dropdown);

  // Place the search results next to the hero field.
  form.insertBefore(heroDiv, firstField);

  // Insert the confirmation field immediately after the password.
  const passwordField = document.getElementById('password').parentNode;

  // Create the password confirmation field.
  const repeatPasswordDiv = document.createElement('div');
  repeatPasswordDiv.classList.add('mt-4');

  const repeatPasswordLabel = document.createElement('label');
  repeatPasswordLabel.setAttribute('for', 'repeatPassword');
  repeatPasswordLabel.classList.add('form-label');
  repeatPasswordLabel.innerHTML = 'Confirm password';

  const repeatPasswordInput = document.createElement('input');
  repeatPasswordInput.type = 'password';
  repeatPasswordInput.classList.add('form-control');
  repeatPasswordInput.id = 'repeatPassword';
  repeatPasswordInput.setAttribute("data-bs-theme", "dark");
  repeatPasswordInput.setAttribute("required", true);

  let repeatPasswordFeedback = document.createElement('div');
  repeatPasswordFeedback.classList.add('invalid-feedback');
  repeatPasswordFeedback.innerHTML = 'Passwords do not match';

  repeatPasswordDiv.appendChild(repeatPasswordLabel);
  repeatPasswordDiv.appendChild(repeatPasswordInput);
  repeatPasswordDiv.appendChild(repeatPasswordFeedback);

  passwordField.parentNode.insertBefore(repeatPasswordDiv, passwordField.nextSibling);

  // Switch the form action from login to registration.
  document.getElementById('register').classList.add("d-none");
  document.getElementById("btn-login").innerHTML = "Register now";
  document.getElementById("btn-login").onclick = function() { register() };
}

// Validate the email, password confirmation and selected character ID.
// After registration, cache the new account details and open the empty album.
function register() {
  let username = document.getElementById("username")
  let email = document.getElementById("email")
  let favhero = document.getElementById("favoriteHero")
  let password = document.getElementById("password")
  let repeatPassword = document.getElementById("repeatPassword")

  let err = 0
  document.getElementById("alert").classList.add("d-none")
  email.classList.remove("is-invalid")
  favhero.classList.remove("is-invalid")
  username.classList.remove("is-invalid")
  password.classList.remove("is-invalid")
  repeatPassword.classList.remove("is-invalid")

  let regexEmail = /^[^@]+@[^@]+\.[^@]+$/;
  if (!regexEmail.test(email.value)) {
    email.classList.add("is-invalid")
    err = 1
  }
  if(favhero.getAttribute("heroId") == undefined || isNaN(parseInt(favhero.getAttribute("heroId")))) {
    favhero.classList.add("is-invalid")
    err = 1
  }
  if(username.value == undefined || username.value.length < 4) {
    username.classList.add("is-invalid")
    err = 1
  }
  let regexPass = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
  if (!regexPass.test(password.value)) {
    password.classList.add("is-invalid")
    err = 1
  }
  if(password.value != repeatPassword.value) {
    repeatPassword.classList.add("is-invalid")
    err = 1
  }

  if(err) {
    return
  }

  let options = {
    method: "POST",
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: username.value,
      password: password.value,
      favhero:favhero.getAttribute("heroId"),
      email:email.value
    })
  }

  fetch("/register", options)
    .then(response => {
        if (response.ok) {
          response.json()
            .then(response => {
              localStorage.setItem("userId",response._id);
              localStorage.setItem("username",response.username);
              localStorage.setItem("user-credits",response.credits)
              localStorage.setItem("bannerHidden",1)
              document.getElementById("album-tab").classList.remove("d-none")
              window.location.replace("../album/album.html");
            });
        } else {
          document.getElementById("alert-msg").textContent = response.status === 503
            ? "Database unavailable. Check your local MongoDB configuration."
            : "Unable to register. Check your details or choose a different username."
          document.getElementById("alert").classList.remove("d-none")
        }
  });
}

// After login, restore the cart count, gem balance, inventory indicator
// and admin controls before opening the album.
async function login() {
  document.getElementById("alert").classList.add("d-none")
  document.getElementById("username").classList.remove("is-invalid");
  document.getElementById("password").classList.remove("is-invalid");
  username = document.getElementById("username").value;
  password = document.getElementById("password").value;
  let err = 0
  if(username == "" || username.length < 4) {
    document.getElementById("username").classList.add("is-invalid");
    err = 1
  }
  if(password == "") {
    document.getElementById("password").classList.add("is-invalid");
    err = 1
  }

  if(err) {
    return
  }

  regexPass = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
  if(!regexPass.test(password)) {
    document.getElementById("password").classList.add("is-invalid");
    return;
  }

  options = {
    method: "POST",
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: username,
      password: password
    })
  }

   await fetch("/login", options)
    .then(response => {
        if (response.ok) {
          response.json()
            .then(response => {
              localStorage.setItem("userId",response._id);
              localStorage.setItem("username",response.username);
              localStorage.setItem("user-credits",response.credits)
              if(response.cartQuantity > 0) {
                localStorage.setItem("cart",JSON.stringify(response.cart))
                localStorage.setItem("packcounter",response.cartQuantity);
              }
              if(response.inventoryQuantity > 0) {
                localStorage.setItem("newinventory",1)
              }
              if(response.isAdmin) {
                localStorage.setItem("isAdmin",true)
              }
              localStorage.setItem("bannerHidden",1)
              document.getElementById("album-tab").classList.remove("d-none")
              window.location.replace("../album/album.html");
            });
        } else {
          document.getElementById("alert-msg").textContent = response.status === 503
            ? "Database unavailable. Check your local MongoDB configuration."
            : "Incorrect username or password."
          document.getElementById("alert").classList.remove("d-none")
        }
  });
}
