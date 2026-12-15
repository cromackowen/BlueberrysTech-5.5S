'use strict';
// Accounts, links, messages, AI and the in-site browser. Uses $, el, toast from app.js.
(() => {
let db, fs, user, username, chats = [], current, stops = [], stopMessages;
const names = new Map();
const isOwner = () => user?.uid === window.OWNER_UID;
const fail = e => toast(e.message || 'Something went wrong');
const need = () => { if (!username) throw new Error('Sign in and pick a username first'); };
const httpsUrl = text => {
  const u = new URL(/^https?:/i.test(text) ? text : 'https://' + text);
  if (u.protocol !== 'https:') throw new Error('Only https:// addresses are allowed');
  return u.href;
};

/* Sign-in */
async function init() {
  if (!window.FIREBASE_CONFIG.apiKey) return $('account').textContent = 'Firebase not set up';
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  const [app, auth, store] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(base + n + '.js')));
  const project = app.initializeApp(window.FIREBASE_CONFIG);
  const a = auth.getAuth(project);
  fs = store; db = fs.getFirestore(project);
  $('account').disabled = false;
  $('account').onclick = () => (user ? auth.signOut(a) : auth.signInWithPopup(a, new auth.GoogleAuthProvider())).catch(fail);
  auth.onAuthStateChanged(a, u => signedIn(u).catch(fail));
}

async function signedIn(u) {
  stops.forEach(s => s()); stopMessages?.();
  stops = []; chats = []; current = username = null; user = u; names.clear();
  ['mylinks', 'shared', 'chats', 'messageslist'].forEach(id => $(id).replaceChildren());
  $('chatname').textContent = 'Choose a chat';
  $('account').textContent = u ? 'Sign out' : 'Sign in with Google';
  $('ownerbox').hidden = !isOwner();
  $('namebox').hidden = true;
  if (!u) return;
  const profile = await fs.getDoc(fs.doc(db, 'profiles', u.uid));
  if (!profile.exists()) { $('namebox').hidden = false; location.hash = 'messages'; return; }
  start(profile.data().username);
}

function start(name) {
  username = name;
  $('account').textContent = `Sign out (${name})`;
  watchLinks(['users', user.uid, 'links'], 'mylinks', () => true);
  watchLinks(['shared'], 'shared', isOwner);
  stops.push(fs.onSnapshot(fs.query(fs.collection(db, 'chats'), fs.where('members', 'array-contains', user.uid)), snap => {
    chats = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    drawChats().catch(fail);
  }, fail));
}

$('claim').onclick = async () => {
  const name = $('uname').value.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name)) return toast('Use 3–20 letters, numbers or _');
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, 'usernames', name), { uid: user.uid });
  batch.set(fs.doc(db, 'profiles', user.uid), { username: name });
  try { await batch.commit(); $('namebox').hidden = true; start(name); }
  catch { toast('Could not claim it. The name may be taken.'); }
};

/* Links: private to you, or shared by the owner */
function watchLinks(path, listId, canDelete) {
  stops.push(fs.onSnapshot(fs.collection(db, ...path), snap => {
    $(listId).replaceChildren(...snap.docs.map(d => {
      const { title, url } = d.data(), li = el('li');
      let safe; try { safe = httpsUrl(url); } catch { safe = '#links'; }
      li.append(el('a', title, { href: safe, target: '_blank', rel: 'noopener noreferrer' }));
      if (canDelete()) li.append(el('button', 'Delete', { onclick: () => fs.deleteDoc(d.ref).catch(fail) }));
      return li;
    }));
  }, fail));
}
async function addLink(title, url, shared = false) {
  need();
  if (!title?.trim()) throw new Error('Give the link a title');
  const path = shared ? ['shared'] : ['users', user.uid, 'links'];
  await fs.addDoc(fs.collection(db, ...path), { title: title.trim().slice(0, 80), url: httpsUrl(url) });
}
const saveLink = shared => addLink($('ltitle').value, $('lurl').value.trim(), shared)
  .then(() => { $('ltitle').value = $('lurl').value = ''; toast('Link added'); }).catch(fail);
$('addmine').onclick = () => saveLink(false);
$('addshared').onclick = () => saveLink(true); // the rules also block non-owners

/* Messages */
async function nameOf(uid) {
  if (!names.has(uid)) names.set(uid, (await fs.getDoc(fs.doc(db, 'profiles', uid))).data()?.username ?? 'unknown');
  return names.get(uid);
}
async function uidOf(name) {
  const snap = await fs.getDoc(fs.doc(db, 'usernames', name.trim().toLowerCase().replace(/^@/, '') || '-'));
  if (!snap.exists()) throw new Error('No user called ' + name);
  return snap.data().uid;
}
const nameTag = (uid, name) => el('b', name, { className: uid === window.OWNER_UID ? 'owner' : '' });

async function drawChats() {
  const buttons = await Promise.all(chats.map(async c => {
    const other = c.members.find(m => m !== user.uid);
    const label = c.group ? c.name : other ? await nameOf(other) : 'Empty chat';
    const b = el('button', '', { onclick: () => openChat(c.id, label) });
    b.append(c.group ? el('span', label) : nameTag(other, label));
    return b;
  }));
  $('chats').replaceChildren(...buttons);
}
function openChat(id, label) {
  stopMessages?.(); current = id; $('chatname').textContent = label;
  const q = fs.query(fs.collection(db, 'chats', id, 'messages'), fs.orderBy('at', 'desc'), fs.limit(100));
  let latest = 0;
  stopMessages = fs.onSnapshot(q, async snap => {
    const run = ++latest;
    const rows = await Promise.all(snap.docs.reverse().map(async d => {
      const m = d.data(), p = el('p');
      p.append(nameTag(m.from, await nameOf(m.from)), el('span', ' ' + m.text));
      return p;
    }));
    if (run !== latest || current !== id) return;
    $('messageslist').replaceChildren(...rows);
    $('messageslist').scrollTop = 1e9;
  }, fail);
}
const post = (id, text) => fs.addDoc(fs.collection(db, 'chats', id, 'messages'), { from: user.uid, text, at: fs.serverTimestamp() });
async function directChat(name) {
  need();
  const other = await uidOf(name);
  if (other === user.uid) throw new Error('That is you');
  const members = [user.uid, other].sort(), id = members.join('_');
  // If the chat already exists the create is refused, which is fine
  if (!chats.some(c => c.id === id)) await fs.setDoc(fs.doc(db, 'chats', id), { members, group: false, name: '' }).catch(() => {});
  return id;
}
$('newchat').onclick = async () => {
  try {
    need();
    const list = $('to').value.split(',').map(s => s.trim()).filter(Boolean);
    if (!list.length) return toast('Enter a username');
    if (list.length === 1) openChat(await directChat(list[0]), list[0]);
    else {
      const members = [...new Set([user.uid, ...await Promise.all(list.map(uidOf))])];
      const name = $('gname').value.trim().slice(0, 40) || 'Group';
      const ref = await fs.addDoc(fs.collection(db, 'chats'), { members, group: true, name });
      openChat(ref.id, name);
    }
    $('to').value = $('gname').value = '';
  } catch (e) { fail(e); }
};
$('send').onclick = async () => {
  const text = $('msg').value.trim();
  if (!current || !text) return toast('Choose a chat and type a message');
  try { $('msg').value = ''; await post(current, text); }
  catch (e) { $('msg').value = text; fail(e); }
};
$('leave').onclick = async () => {
  const chat = chats.find(c => c.id === current);
  if (!chat?.group || !confirm('Leave this group?')) return toast('Only group chats can be left');
  try {
    stopMessages?.(); current = null;
    await fs.updateDoc(fs.doc(db, 'chats', chat.id), { members: fs.arrayRemove(user.uid) });
    $('messageslist').replaceChildren(); $('chatname').textContent = 'Choose a chat';
  } catch (e) { fail(e); }
};

/* AI: your own key, and every action needs your approval */
const providers = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions'
};
const keyName = () => 'bb2.key.' + $('provider').value;
const loadKey = () => {
  try { const saved = localStorage.getItem(keyName()); $('key').value = sessionStorage.getItem(keyName()) || saved || ''; $('remember').checked = !!saved; } catch { $('key').value = ''; }
};
$('provider').onchange = loadKey; loadKey();
const tool = (name, description, fields) => ({ type: 'function', function: { name, description, parameters: {
  type: 'object', properties: Object.fromEntries(fields.map(f => [f, { type: 'string' }])), required: fields } } });
const tools = [
  tool('add_bookmark', 'Save a private https link for the signed-in user', ['title', 'url']),
  tool('send_message', 'Send a direct message from the signed-in user to a username', ['username', 'text'])
];
$('ask').onclick = async () => {
  const key = $('key').value.trim(), prompt = $('prompt').value.trim(), out = $('answer');
  if (!key || !prompt) return out.textContent = 'Add your API key and a prompt.';
  try {
    sessionStorage.setItem(keyName(), key);
    $('remember').checked ? localStorage.setItem(keyName(), key) : localStorage.removeItem(keyName());
  } catch { toast('Key could not be saved'); }
  $('ask').disabled = true; out.textContent = 'Thinking…';
  try {
    const res = await fetch(providers[$('provider').value], {
      method: 'POST', credentials: 'omit',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-20b', tools, messages: [
        { role: 'system', content: 'You help inside a website. Use a tool only when the user asks for that action.' },
        { role: 'user', content: prompt }] })
    });
    if (!res.ok) throw new Error(`AI request failed (status ${res.status}). Check your key and limits.`);
    const reply = (await res.json()).choices[0].message;
    const log = reply.content ? [reply.content] : [];
    for (const call of reply.tool_calls ?? []) {
      try {
        const args = JSON.parse(call.function.arguments), action = call.function.name;
        if (action === 'add_bookmark') {
          if (!confirm(`Save private link?\n${args.title}\n${args.url}`)) { log.push('Cancelled.'); continue; }
          await addLink(args.title, args.url); log.push('Link saved.');
        } else if (action === 'send_message') {
          if (!confirm(`Send to ${args.username}?\n\n${args.text}`)) { log.push('Cancelled.'); continue; }
          await post(await directChat(args.username), String(args.text).slice(0, 1000)); log.push('Message sent.');
        }
      } catch (e) { log.push('Action failed: ' + e.message); }
    }
    out.textContent = log.join('\n') || 'No reply.';
  } catch (e) { out.textContent = e.message; }
  finally { $('ask').disabled = false; }
};

/* In-site browser. Other sites' history is private, so Back/Forward cover the address bar only */
const home = 'https://en.m.wikipedia.org/';
let trail = [home], at = 0;
function show() { $('frame').src = trail[at]; $('address').value = trail[at]; $('external').href = trail[at]; $('back').disabled = !at; $('fwd').disabled = at === trail.length - 1; }
$('bform').onsubmit = e => {
  e.preventDefault();
  const text = $('address').value.trim();
  if (!text) return;
  try {
    const url = /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(text) ? httpsUrl(text) : home + 'w/index.php?search=' + encodeURIComponent(text);
    if (new URL(url).origin === location.origin) return toast('This site cannot be opened inside itself');
    trail = [...trail.slice(0, at + 1), url]; at++; show();
  } catch (err) { fail(err); }
};
$('back').onclick = () => { at--; show(); };
$('fwd').onclick = () => { at++; show(); };
$('reload').onclick = show;
$('home').onclick = () => { $('address').value = home; $('bform').requestSubmit(); };
addEventListener('hashchange', () => { if (location.hash === '#browser' && !$('frame').src) show(); });
if (location.hash === '#browser') show();

init().catch(() => $('account').textContent = 'Firebase failed to load');
})();
