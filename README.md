# Gamay's Notebook

A personal Notion-style notebook: nested pages, a block editor with `/` commands, to-dos and a To do / Doing / Done board. It works on phones, iPads and laptops.

- **Live site:** https://gamalieltun.github.io/notebook/
- **Where your notes are kept:** in your Google Drive:
  ```
  Notebook/
    notebook.json        all pages and text
    Photos/
      <Page title>/      photos from that page (renamed when the page is)
  ```
  Deleting a photo or a page sends its files to the Drive bin, where you can restore them for 30 days.
- **Offline:** each device also keeps a copy, and changes sync to Drive when you're back online.

## Connect Google Drive (one-time, about 5 minutes)

1. Go to <https://console.cloud.google.com/> and create a project, for example **Notebook**.
2. Go to **APIs & Services → Library**, search for **Google Drive API** and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen** (on newer consoles: **Google Auth Platform → Branding / Audience / Data access**):
   - Choose **External**, set the app name to *Notebook*, and add your email as the support and developer contact.
   - Under **Data access / Scopes**, add `.../auth/drive.file`.
   - Under **Audience / Test users**, add your own Gmail address.
4. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - **Application type:** Web application
   - **Authorized JavaScript origins:** `https://gamalieltun.github.io`
     (add `http://localhost:8000` too if you want to test locally)
   - Leave **Authorized redirect URIs** empty.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) and put it in `config.js`:

   ```js
   window.NB_CLIENT_ID = 'YOUR-ID.apps.googleusercontent.com';
   ```

   You can also paste it into the setup screen the first time you open the site. That only saves it on that device, so editing `config.js` is better.

6. Open the site and click **Sign in with Google**. The notebook creates a **Notebook** folder in your Drive.

## Privacy

- The app uses the `drive.file` scope, so it can only see the files it created itself. Nothing else in your Drive is visible to it.
- The code in this repo is public, but your notes are not: they live in your Drive.
- A Google sign-in lasts about an hour. After that, your first tap reconnects it with a quick popup.

## Local preview

```sh
python3 -m http.server 8000
```
