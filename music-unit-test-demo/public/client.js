
// This page makes buttons work and communicates with the server

const loginSection = document.getElementById('loginSection');
const musicSection = document.getElementById('musicSection');
const message = document.getElementById('message');
const fileList = document.getElementById('fileList');

/**
 * Call the server API and return its JSON result.
 * @param {string} url - The API path, e.g. /api/files.
 * @param {RequestInit} [options] - fetch options such as method, headers and body.
 * @returns {Promise<Object>} The parsed JSON response.
 * @throws {Error} With the server's error message if the request failed.
 */
async function request(url, options) {
  const response = await fetch(url, options);
  console.log(`[api] ${options?.method || 'GET'} ${url} -> ${response.status}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Something went wrong.');
  return result;
}

/**
 * Fetch the list of uploaded MP3s and rebuild the on-page list with an audio player for each.
 * @returns {Promise<void>}
 */
async function refreshFiles() {
  const { files } = await request('/api/files');
  fileList.replaceChildren();
  if (files.length === 0) {
    const item = document.createElement('li');
    item.textContent = 'No MP3s uploaded yet.';
    fileList.append(item);
  }
  for (const file of files) {
    const item = document.createElement('li');
    const title = document.createElement('span');
    title.textContent = file.name; // Safe: never insert a filename as HTML.
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'none';
    audio.src = `/api/audio/${encodeURIComponent(file.id)}`;
    item.append(title, audio);
    fileList.append(item);
  }
  console.log(`File list refreshed: ${files.length} file(s).`); // Debugging log
}

/**
 * Show the login form or the music section, depending on whether the user is logged in.
 * @returns {Promise<void>}
 */
async function showCurrentPage() {
  const { loggedIn } = await request('/api/session');
  console.log(`Session check: logged ${loggedIn ? 'in' : 'out'}.`);
  loginSection.hidden = loggedIn;
  musicSection.hidden = !loggedIn;
  if (loggedIn) await refreshFiles();
}

// Login form: send the username and password, then switch to the music view.
document.getElementById('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  message.textContent = '';
  try {
    await request('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: document.getElementById('username').value,
        password: document.getElementById('password').value
      })
    });
    await showCurrentPage();
    message.textContent = 'Logged in successfully.';
    console.log('Login succeeded.');
  } catch (error) {
    message.textContent = error.message;
    console.error('Login failed:', error);
  }
});

// Upload form: send the chosen MP3 to the server, then refresh the file list.
document.getElementById('uploadForm').addEventListener('submit', async event => {
  event.preventDefault();
  message.textContent = '';
  const file = document.getElementById('mp3File').files[0];
  if (!file) return;
  console.log(`Uploading "${file.name}" (${file.size} bytes, ${file.type || 'unknown type'}).`);
  try {
    await request('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-Filename': encodeURIComponent(file.name)
      },
      body: file
    });
    document.getElementById('uploadForm').reset();
    await refreshFiles();
    message.textContent = 'MP3 uploaded successfully.';
    console.log('Upload succeeded.');
  } catch (error) {
    message.textContent = error.message;
    console.error('Upload failed:', error);
  }
});

// Logout button: end the session and return to the login form.
document.getElementById('logoutButton').addEventListener('click', async () => {
  try {
    await request('/api/logout', { method: 'POST' });
    await showCurrentPage();
    message.textContent = 'Logged out.';
    console.log('Logout succeeded.');
  } catch (error) {
    message.textContent = error.message;
    console.error('Logout failed:', error);
  }
});

// On page load, show the right section for the current login state.
showCurrentPage().catch(error => {
  message.textContent = error.message;
  console.error('Page load failed:', error);
});
