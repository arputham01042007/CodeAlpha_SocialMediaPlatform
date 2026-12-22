let token = localStorage.getItem('token') || '';
let currentUser = localStorage.getItem('username') || '';

// ===== INIT =====
if (token) {
  showApp();
}

function showApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app-screen').style.display = 'block';
  loadPosts();
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  token = '';
  currentUser = '';
  document.getElementById('auth-screen').style.display = 'block';
  document.getElementById('app-screen').style.display = 'none';
}

// ===== API HELPER =====
async function api(url, method = 'GET', body = null) {
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + token
    },
    body: body ? JSON.stringify(body) : null
  });
  return res.json();
}

// ===== AUTH =====
async function register() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  if (!username || !password) return alert('Fill all fields');

  const r = await api('/api/register', 'POST', { username, password });
  if (r.error) return alert(r.error);
  alert('Registered successfully! Now login.');
}

async function login() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  if (!username || !password) return alert('Fill all fields');

  const r = await api('/api/login', 'POST', { username, password });
  if (r.error) return alert(r.error);

  token = r.token;
  currentUser = r.username;
  localStorage.setItem('token', token);
  localStorage.setItem('username', currentUser);
  showApp();
}

// ===== POSTS =====
async function createPost() {
  const content = document.getElementById('post-content').value.trim();
  if (!content) return alert('Write something!');

  await api('/api/posts', 'POST', { content });
  document.getElementById('post-content').value = '';
  loadPosts();
}

async function loadPosts() {
  const posts = await api('/api/posts');
  const feed = document.getElementById('feed');
  feed.innerHTML = '';

  if (!posts || posts.length === 0) {
    feed.innerHTML = '<p style="text-align:center;color:#888;">No posts yet. Be the first to post!</p>';
    return;
  }

  posts.forEach(p => {
    const div = document.createElement('div');
    div.className = 'post';
    div.innerHTML = `
      <div class="post-header">@${p.username}</div>
      <div class="post-content">${p.content}</div>
      <div class="post-actions">
        <button onclick="likePost(${p.id})">❤️ Like (${p.likes})</button>
        <button onclick="toggleComments(${p.id})">💬 Comments (${p.comments})</button>
      </div>
      <div class="comments" id="comments-${p.id}" style="display:none;"></div>
    `;
    feed.appendChild(div);
  });
}

async function likePost(id) {
  await api(`/api/posts/${id}/like`, 'POST');
  loadPosts();
}

// ===== COMMENTS =====
async function toggleComments(postId) {
  const div = document.getElementById('comments-' + postId);
  if (div.style.display === 'block') {
    div.style.display = 'none';
    return;
  }
  div.style.display = 'block';
  await loadComments(postId);
}

async function loadComments(postId) {
  const comments = await api(`/api/posts/${postId}/comments`);
  const div = document.getElementById('comments-' + postId);

  let html = '';
  comments.forEach(c => {
    html += `<div class="comment"><b>@${c.username}:</b> ${c.text}</div>`;
  });

  html += `
    <div class="comment-input">
      <input type="text" id="c-input-${postId}" placeholder="Write a comment...">
      <button onclick="addComment(${postId})">Send</button>
    </div>
  `;

  div.innerHTML = html;
}

async function addComment(postId) {
  const input = document.getElementById(`c-input-${postId}`);
  const text = input.value.trim();
  if (!text) return;

  await api(`/api/posts/${postId}/comment`, 'POST', { text });
  input.value = '';
  await loadComments(postId);
}