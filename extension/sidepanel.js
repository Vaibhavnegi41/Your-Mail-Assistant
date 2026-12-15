const APP_URL = 'https://your-mail-assistant.vercel.app';
const APP_URLS = [
  'https://your-mail-assistant.vercel.app',
  'http://localhost:3000'
];

// DOM refs
const authScreen       = document.getElementById('auth-screen');
const loadingScreen    = document.getElementById('loading-screen');
const loadingTextEl    = document.getElementById('loading-text');
const cancelLoadingBtn = document.getElementById('cancel-loading-btn');
const appFrame         = document.getElementById('app-frame');
const signInBtn        = document.getElementById('sign-in-btn');
const authError        = document.getElementById('auth-error');

let currentToken = null;
let currentUserInfo = null;

function showLoading(text = 'Loading...') {
  loadingScreen.style.display = 'flex';
  authScreen.style.display    = 'none';
  appFrame.style.display      = 'none';
  if (loadingTextEl) loadingTextEl.innerHTML = text;
  if (cancelLoadingBtn) cancelLoadingBtn.style.display = 'none';
}

function showAuthScreen(errorMsg = '') {
  loadingScreen.style.display = 'none';
  authScreen.style.display    = 'flex';
  appFrame.style.display      = 'none';
  signInBtn.disabled          = false;
  if (errorMsg) {
    authError.textContent     = errorMsg;
    authError.style.display   = 'block';
  } else {
    authError.style.display   = 'none';
  }
}

function showApp() {
  loadingScreen.style.display = 'none';
  authScreen.style.display    = 'none';
  appFrame.style.display      = 'block';
  appFrame.style.marginTop    = '0';
  appFrame.style.height       = '100%';
}

function loadApp() {
  const targetUrl = APP_URL.replace(/\/+$/, '');
  if (!appFrame.src || appFrame.src === 'about:blank' || !appFrame.src.startsWith(targetUrl)) {
    appFrame.src = targetUrl;
  }
  return targetUrl;
}

function injectTokenIntoFrame(token, userInfo) {
  if (!appFrame.contentWindow || !token) return;
  appFrame.contentWindow.postMessage(
    { type: 'EXTENSION_AUTH_TOKEN', token, userInfo },
    '*'
  );
}
async function tryRestoreSession() {
  showLoading('Restoring session...');
  try {
    const response = await Promise.race([
      new Promise((resolve) =>
        chrome.runtime.sendMessage({ type: 'GET_USER_INFO' }, resolve)
      ),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
    ]);

    if (response?.success && response.token && response.userInfo) {
      currentToken = response.token;
      currentUserInfo = response.userInfo;
      showApp();
      loadApp();
      appFrame.onload = () => injectTokenIntoFrame(currentToken, currentUserInfo);
      injectTokenIntoFrame(currentToken, currentUserInfo);
      return true;
    }
  } catch {
    // Session restore timeout or no active session
  }

  showAuthScreen();
  return false;
}

let signinTimer = null;

async function handleSignIn() {
  signInBtn.disabled = true;
  authError.style.display = 'none';
  showLoading('Connecting to Google...');

  if (cancelLoadingBtn) {
    cancelLoadingBtn.style.display = 'inline-block';
    cancelLoadingBtn.onclick = () => {
      clearTimeout(signinTimer);
      showAuthScreen('Sign-in cancelled.');
    };
  }

  signinTimer = setTimeout(() => {
    if (loadingTextEl) {
      loadingTextEl.innerHTML = `
        <span style="font-weight:600; color:#e2e8f0;">Waiting for Google...</span>
        <div style="font-size:11px; color:#94a3b8; margin-top:8px; line-height:1.5;">
          A Google popup window was opened.<br>
          Press <b>Alt + Tab</b> or check your taskbar to select your account and approve!
        </div>
      `;
    }
  }, 2500);

  let response = null;
  try {
    response = await new Promise((resolve) =>
      chrome.runtime.sendMessage({ type: 'GET_AUTH_TOKEN', interactive: true }, resolve)
    );
  } catch (err) {
    console.error('[Auth] sendMessage failed:', err);
  } finally {
    clearTimeout(signinTimer);
  }

  if (!response?.success) {
    const msg = response?.error || 'Sign-in failed. Please try again.';
    console.error('[Auth] Sign-in failed:', msg);
    showAuthScreen(msg);
    return;
  }

  currentToken = response.token;
  currentUserInfo = response.userInfo;
  showApp();

  loadApp();
  appFrame.onload = () => injectTokenIntoFrame(currentToken, currentUserInfo);
  injectTokenIntoFrame(currentToken, currentUserInfo);
}

async function handleSignOut() {
  showLoading('Signing out...');
  currentToken = null;
  currentUserInfo = null;
  await new Promise((resolve) =>
    chrome.runtime.sendMessage({ type: 'SIGN_OUT' }, resolve)
  );
  appFrame.src = 'about:blank';
  showAuthScreen();
}

window.addEventListener('message', async (event) => {
  const isOurApp = APP_URLS.some(u => {
    const clean = u.replace(/\/+$/, '');
    return event.origin === clean || event.origin.startsWith(clean);
  });
  if (!isOurApp && !event.origin.startsWith('http://localhost') && !event.origin.endsWith('.vercel.app')) return;

  if (event.data?.type === 'FRONTEND_READY') {
    if (currentToken && currentUserInfo) {
      injectTokenIntoFrame(currentToken, currentUserInfo);
    } else {
      const session = await chrome.storage.session.get(['auth_token', 'user_info']);
      if (session.auth_token) {
        currentToken = session.auth_token;
        currentUserInfo = session.user_info;
        injectTokenIntoFrame(currentToken, currentUserInfo);
      }
    }
    return;
  }
  if (event.data?.type === 'SIGN_OUT') {
    await handleSignOut();
    return;
  }

  if (event.data?.type === 'REQUEST_AUTH_TOKEN_REFRESH') {
    const response = await new Promise((resolve) =>
      chrome.runtime.sendMessage({ type: 'REFRESH_TOKEN' }, resolve)
    );

    if (response?.success) {
      currentToken = response.token;
      currentUserInfo = response.userInfo;
      injectTokenIntoFrame(currentToken, currentUserInfo);
    } else {
      showAuthScreen('Your session expired. Please sign in again.');
    }
  }
});

signInBtn.addEventListener('click', handleSignIn);
tryRestoreSession();
