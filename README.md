# Blueberry's Tech 2.0

A static browser-tool hub. No build step, keys or paid services.

## Deploy to GitHub Pages
1. Create a repository and upload `index.html`, `styles.css`, `app.js` and this file to its root.
2. Open Settings > Pages. Under "Build and deployment", choose "Deploy from a branch".
3. Pick `main` and `/ (root)`, then Save. Your site address appears on that page after a few minutes.

## Firebase setup
1. At console.firebase.google.com create a project on the free Spark plan and add a Web app.
2. Copy its config values into `firebase-config.js`.
3. Authentication > Sign-in method: enable Google. Under Settings > Authorized domains add `YOURNAME.github.io`.
4. Create a Firestore database in production mode.
5. Sign in once on your site, copy your UID from Authentication > Users, and replace `PASTE_OWNER_UID` in both `firebase-config.js` and `firestore.rules`.
6. Paste `firestore.rules` into Firestore > Rules and Publish. Upload all files to GitHub again.

## AI
Create a Groq or OpenRouter key and type it into the AI page. Never put it in a repository file.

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
- [ ] Two accounts: claim names, send a direct message and a group message
- [ ] A non-owner cannot see the other account's private links or add shared links
- [ ] Owner name shows dark blue
- [ ] AI: ask it to save a link and send a message; cancel one
- [ ] Browser: Wikipedia loads and search works
