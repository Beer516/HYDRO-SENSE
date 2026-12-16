// HYDRO SENSE - Admin Authentication

const loginHTML = `
<div id="login-screen" style="
  position:fixed; inset:0; z-index:9999;
  background:#07111f; display:flex;
  align-items:center; justify-content:center;
  font-family:Arial,sans-serif; padding:20px;">

  <div style="
    width:100%; max-width:380px;
    background:#102438; padding:32px;
    border-radius:18px; border:1px solid #24445d;">

    <h2 style="color:#48d5df;text-align:center">
      HYDRO SENSE
    </h2>

    <p style="color:#9bb5c9;text-align:center">
      ADMIN LOGIN
    </p>

    <form id="login-form">
      <label style="color:white">Email</label>
      <input id="login-email" type="email" required
        autocomplete="username"
        style="width:100%;padding:13px;margin:10px 0 18px;
        box-sizing:border-box;border-radius:8px;border:0;">

      <label style="color:white">Password</label>
      <input id="login-password" type="password" required
        autocomplete="current-password"
        style="width:100%;padding:13px;margin:10px 0 18px;
        box-sizing:border-box;border-radius:8px;border:0;">

      <button id="login-button" type="submit"
        style="width:100%;padding:14px;background:#36c8d4;
        border:0;border-radius:8px;font-weight:bold;cursor:pointer">
        SIGN IN
      </button>

      <p id="login-message"
        style="color:#ff8585;text-align:center"></p>
    </form>
  </div>
</div>`;

document.body.insertAdjacentHTML('afterbegin', loginHTML);

const loginForm = document.getElementById('login-form');
const loginMessage = document.getElementById('login-message');
const loginButton = document.getElementById('login-button');

async function checkAdminSession() {
  const { data, error } =
    await window.supabaseClient.auth.getSession();

  if (error) {
    loginMessage.textContent = error.message;
    return;
  }

  if (data.session) {
    document.getElementById('login-screen').remove();
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  loginButton.disabled = true;
  loginButton.textContent = 'SIGNING IN...';
  loginMessage.textContent = '';

  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  const { data, error } =
    await window.supabaseClient.auth.signInWithPassword({
      email,
      password
    });

  if (error) {
    loginMessage.textContent = 'Login failed: ' + error.message;
    loginButton.disabled = false;
    loginButton.textContent = 'SIGN IN';
    return;
  }

  document.getElementById('login-screen').remove();
  location.reload();
});

checkAdminSession();