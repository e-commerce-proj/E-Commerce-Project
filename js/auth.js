/* ==========================================================================
   auth.js – registration and login with Supabase Auth (Lab 5, Part B)
   Passwords are handled by Supabase – they are never stored in our tables.
   A customers row is created automatically by a database trigger on sign-up.
   ========================================================================== */

const params = new URLSearchParams(location.search);
const nextPage = safeNextPage(params.get("next"));

// Keep ?next= when switching between login and register
const registerLink = document.getElementById("register-link");
if (registerLink && params.get("next")) {
    registerLink.href = "register.html?next=" + encodeURIComponent(nextPage);
}

/* ---------- Register ---------- */
const registerForm = document.getElementById("register-form");

if (registerForm) {
    registerForm.addEventListener("submit", async e => {
        e.preventDefault();
        showAlert("auth-msg", "");

        const name = document.getElementById("full-name").value.trim();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const password2 = document.getElementById("password2").value;

        // Input validation (security review: "invalid or incomplete form data")
        if (name.length < 2) return showAlert("auth-msg", "Please enter your full name.");
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
            return showAlert("auth-msg", "Password must be at least 8 characters and contain a letter and a number.");
        }
        if (password !== password2) return showAlert("auth-msg", "Passwords do not match.");

        const button = registerForm.querySelector("button");
        button.disabled = true;

        const { data, error } = await supabaseClient.auth.signUp({
            email,
            password,
            options: { data: { name } }      // saved in auth metadata → copied to customers.name
        });

        button.disabled = false;

        if (error) {
            showAlert("auth-msg", "Registration error: " + error.message);
            return;
        }

        if (data.session) {
            // "Confirm email" is turned off → the user is logged in straight away
            location.href = nextPage;
        } else {
            registerForm.reset();
            showAlert("auth-msg", "Account created! Check your email to confirm it, then log in.", "ok");
        }
    });
}

/* ---------- Login ---------- */
const loginForm = document.getElementById("login-form");

if (loginForm) {
    loginForm.addEventListener("submit", async e => {
        e.preventDefault();
        showAlert("auth-msg", "");

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        const button = loginForm.querySelector("button");
        button.disabled = true;

        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

        button.disabled = false;

        if (error) {
            showAlert("auth-msg", error.message);
            return;
        }
        location.href = nextPage;
    });
}

// Already logged in? Skip the form.
getCurrentUser().then(user => {
    if (user) location.href = nextPage;
});
