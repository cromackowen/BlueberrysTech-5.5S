'use strict';
const $ = id => document.getElementById(id);
// Safe element builder: text is always set with textContent
const el = (tag, text = '', props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });

// Storage can be unavailable (private mode or full), so every access is guarded
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem('bb2.' + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('bb2.' + key, JSON.stringify(value)); return true; } catch { return false; } }
};

let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').textContent = '', 2500);
}

async function copy(text) {
  if (!text) return toast('Nothing to copy yet');
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { $('mtext').value = text; $('manual').showModal(); $('mtext').select(); }
}
document.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copy($(b.dataset.copy).value));

/* Navigation */
const pages = { overview: 'Overview', assistant: 'AI Assistant', studio: 'Script Studio', links: 'My Links', messages: 'Messages', browser: 'Browser', bookmarklets: 'Bookmarklets', lab: 'Web Lab', games: 'Games', utilities: 'Utilities', settings: 'Settings' };
for (const [id, name] of Object.entries(pages)) {
  $('nav').append(el('a', name, { href: '#' + id }));
  if (id !== 'overview') $('quick').append(el('a', name, { href: '#' + id }));
}
function menu(open) {
  document.body.classList.toggle('open', open);
  $('menu').setAttribute('aria-expanded', open);
}
function route() {
  const hash = location.hash.slice(1);
  if (hash === 'main') return; // skip link
  const id = Object.hasOwn(pages, hash) ? hash : 'overview';
  document.querySelectorAll('section').forEach(s => s.classList.toggle('on', s.id === id));
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('crumb').textContent = 'Workspace / ' + pages[id];
  menu(false);
  if (id === 'overview') $('status').textContent = `${snippets().length} saved snippets. ${navigator.onLine ? 'Browser reports online.' : 'Browser reports offline.'}`;
}
$('menu').onclick = () => menu(!document.body.classList.contains('open'));
$('shade').onclick = () => menu(false);
addEventListener('keydown', e => e.key === 'Escape' && menu(false));
addEventListener('hashchange', route);

/* Theme */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  $('theme').textContent = t === 'dark' ? 'Light theme' : 'Dark theme';
}
$('theme').onclick = $('theme2').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  if (!store.set('theme', next)) toast('Theme could not be saved');
};
setTheme(store.get('theme', 'dark'));

/* AI prompt composer (no provider connected) */
['Explain this error message', 'Review my JavaScript for bugs', 'Plan a small web project'].forEach(p =>
  $('prompts').append(el('button', p, { onclick: () => { $('prompt').value = p + ':\n\n'; $('prompt').focus(); } })));

/* Script Studio */
function snippets() { const s = store.get('snippets', []); return Array.isArray(s) ? s : []; }
let editing = null;
function edit(s) { editing = s?.id ?? null; $('sname').value = s?.name ?? ''; $('code').value = s?.code ?? ''; }
function renderList() {
  const all = snippets();
  $('list').replaceChildren(...all.map(s => {
    const li = el('li');
    const del = el('button', 'Delete', { onclick: () => {
      if (!confirm(`Delete “${s.name}”?`)) return;
      if (!store.set('snippets', snippets().filter(x => x.id !== s.id))) return toast('Delete failed');
      if (editing === s.id) edit();
      renderList(); toast('Deleted');
    } });
    li.append(el('span', s.name), el('button', 'Load', { onclick: () => { edit(s); $('smsg').textContent = 'Loaded ' + s.name; } }), del);
    return li;
  }));
  if (!all.length) $('list').append(el('li', 'No snippets yet. Name your code above and choose Save.'));
}
$('save').onclick = () => {
  const name = $('sname').value.trim(), code = $('code').value;
  if (!name || !code.trim()) return $('smsg').textContent = 'Add both a name and some code.';
  const id = editing ?? Date.now();
  const ok = store.set('snippets', [{ id, name, code }, ...snippets().filter(s => s.id !== id)]);
  if (ok) editing = id;
  $('smsg').textContent = ok ? 'Saved' : 'Save failed: storage is full or blocked. Copy your code to keep it.';
  renderList();
};
$('new').onclick = () => { edit(); $('smsg').textContent = ''; };

/* Bookmarklets: they only change how the current page looks or list what is on it */
[
  ['Larger text', 'Zooms the page to 125%. Reload to undo.', "javascript:(()=>{document.body.style.zoom='1.25'})()"],
  ['Outline headings', 'Draws a box around each heading.', "javascript:(()=>{document.querySelectorAll('h1,h2,h3').forEach(h=>h.style.outline='3px solid orange')})()"],
  ['Readable spacing', 'Adds more space between lines and letters.', "javascript:(()=>{const s=document.createElement('style');s.textContent='*{line-height:1.8!important;letter-spacing:.03em!important}';document.head.append(s)})()"],
  ['Count words', 'Shows how many words are visible on the page.', "javascript:(()=>{alert((document.body.innerText.match(/\\S+/g)||[]).length+' words')})()"]
].forEach(([name, about, src]) => {
  const card = el('div', '', { className: 'card' });
  card.append(el('h2', name), el('p', about), el('pre', src), el('button', 'Copy code', { onclick: () => copy(src) }));
  $('marks').append(card);
});

/* Web Lab */
$('lform').onsubmit = async e => {
  e.preventDefault();
  const stat = $('lstat'), out = $('out'), button = e.target.querySelector('button');
  out.textContent = '';
  let url;
  try { url = new URL($('url').value.trim()); } catch { return stat.textContent = 'That is not a valid address.'; }
  if (url.protocol !== 'https:' || url.username || url.password) return stat.textContent = 'Use an https:// address with no username or password.';
  const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), 10000), began = performance.now();
  button.disabled = true; stat.textContent = 'Sending…';
  try {
    const res = await fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', signal: abort.signal });
    // Read at most about 20,000 characters so huge responses cannot freeze the tab
    let body = '', cut = false;
    if (res.body) {
      const reader = res.body.getReader(), decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        body += decoder.decode(value, { stream: true });
        if (body.length > 20000) { cut = true; reader.cancel(); break; }
      }
    }
    if (!cut) try { body = JSON.stringify(JSON.parse(body), null, 2); } catch { /* not JSON */ }
    stat.textContent = `Status ${res.status} ${res.statusText} in ${Math.round(performance.now() - began)} ms`;
    out.textContent = body.slice(0, 20000) + (cut || body.length > 20000 ? '\n… shortened' : '') || '(empty response)';
  } catch (err) {
    stat.textContent = `${err.name === 'AbortError' ? 'Timed out after 10 seconds.' : 'Could not read a response. Possible causes: CORS, network, DNS or certificate problems.'} (${Math.round(performance.now() - began)} ms)`;
  } finally { clearTimeout(timeout); button.disabled = false; }
};

/* Noughts and crosses: you are X, the computer is O */
const wins = ['012', '345', '678', '036', '147', '258', '048', '246'];
let board, over, score = { you: 0, computer: 0 };
const cells = [...Array(9)].map((_, i) => el('button', '', { onclick: () => play(i) }));
$('ttt').append(...cells);
const won = m => wins.some(w => [...w].every(i => board[i] === m));
// Returns the square that would complete a line for mark m
const finishing = m => board.findIndex((v, i) => {
  if (v) return false;
  board[i] = m; const result = won(m); board[i] = ''; return result;
});
function draw(message) {
  cells.forEach((c, i) => { c.textContent = board[i]; c.disabled = over || !!board[i]; c.ariaLabel = `Square ${i + 1} ${board[i] || 'empty'}`; });
  $('tmsg').textContent = `${message} You ${score.you}, computer ${score.computer}.`;
}
function play(i) {
  board[i] = 'X';
  if (won('X')) { over = true; score.you++; return draw('You win!'); }
  if (board.every(Boolean)) { over = true; return draw('Draw.'); }
  let move = finishing('O');
  if (move < 0) move = finishing('X');
  if (move < 0) { const free = board.flatMap((v, n) => v ? [] : [n]); move = free[Math.floor(Math.random() * free.length)]; }
  board[move] = 'O';
  if (won('O')) { over = true; score.computer++; return draw('Computer wins.'); }
  over = board.every(Boolean);
  draw(over ? 'Draw.' : 'Your turn.');
}
$('treset').onclick = () => { board = Array(9).fill(''); over = false; draw('Your turn.'); };
$('treset').click();

/* Memory pairs */
let open, moves, found, wait;
function newMemory() {
  clearTimeout(wait); open = []; moves = found = 0;
  const deck = [...'★●▲■♥♣♦✚'.repeat(2)];
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  $('mem').replaceChildren(...deck.map((symbol, n) => {
    const card = el('button', '?', { ariaLabel: `Card ${n + 1}, hidden` });
    card.onclick = () => {
      if (open.length === 2 || card.textContent !== '?') return;
      card.textContent = symbol; card.ariaLabel = `Card ${n + 1}, ${symbol}`; open.push({ card, symbol, n });
      if (open.length < 2) return;
      moves++;
      if (open[0].symbol === open[1].symbol) { found++; open = []; }
      else wait = setTimeout(() => { open.forEach(o => { o.card.textContent = '?'; o.card.ariaLabel = `Card ${o.n + 1}, hidden`; }); open = []; }, 800);
      $('mmsg').textContent = `${found === 8 ? 'All matched!' : ''} Pairs ${found}/8, moves ${moves}.`;
    };
    return card;
  }));
  $('mmsg').textContent = 'Pairs 0/8, moves 0.';
}
$('mreset').onclick = newMemory;
newMemory();

/* Text counter */
function count() {
  const t = $('text').value;
  $('counts').textContent = `${(t.match(/\S+/g) || []).length} words, ${t ? t.split('\n').length : 0} lines, ${[...t].length} characters`;
}
$('text').oninput = count; count();

/* Focus timer: uses the clock, so it stays accurate in background tabs */
let left, end, tick;
const show = () => $('time').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
function stop() { clearInterval(tick); tick = null; $('start').textContent = 'Start'; }
function reset() { stop(); left = $('mins').value * 60; show(); }
$('start').onclick = () => {
  if (tick) return stop();
  if (!left) reset();
  end = Date.now() + left * 1000;
  $('start').textContent = 'Pause';
  tick = setInterval(() => {
    left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); show();
    if (!left) { stop(); toast('Focus session finished'); }
  }, 250);
};
$('rtimer').onclick = $('mins').onchange = reset;
reset();

/* Clear data */
$('clear').onclick = () => {
  if (!confirm('Delete all saved snippets and preferences on this device?')) return;
  try {
    ['snippets', 'theme', 'key.groq', 'key.openrouter'].forEach(k => { localStorage.removeItem('bb2.' + k); sessionStorage.removeItem('bb2.' + k); });
    $('key').value = '';
    edit(); renderList(); setTheme('dark'); $('cmsg').textContent = 'Local data deleted.';
  } catch { $('cmsg').textContent = 'This browser blocked access to storage.'; }
};

renderList();
route();
