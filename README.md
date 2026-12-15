# Blueberry's Tech 2.0

A static browser-tool hub. No build step, keys or paid services.

## Deploy to GitHub Pages
1. Create a repository and upload `index.html`, `styles.css`, `app.js` and this file to its root.
2. Open Settings > Pages. Under "Build and deployment", choose "Deploy from a branch".
3. Pick `main` and `/ (root)`, then Save. Your site address appears on that page after a few minutes.

## Adding real AI later
The AI page is local only. Never put an API key in these files. You would need a serverless
function that holds the key in an environment variable (for example `AI_API_KEY`), limits who
can call it and how often, and returns the reply to this site.

## Manual test checklist
- [ ] All 8 navigation items open and highlight
- [ ] Phone: Menu opens; a link, the shade or Escape closes it
- [ ] Theme stays after reload
- [ ] Snippet: save, reload page, load, delete
- [ ] Copy buttons work (or show the manual copy box)
- [ ] Web Lab: a public JSON API works; `http://` is rejected; a site without CORS shows the read error
- [ ] Both games: play, score and restart
- [ ] Timer: start, pause, reset, finish at 1 minute
- [ ] Counter updates as you type
- [ ] Delete data empties snippets
