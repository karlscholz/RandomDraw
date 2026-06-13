# Random Draw

A static, browser-only random draw app for GitHub Pages, hosted on https://karlscholz.github.io/RandomDraw/.

## What it does

- Save an item library in the visitor's browser localStorage.
- Select items for the current draw pool.
- Draw one random selected item.
- Automatically remove the drawn item from the current pool.
- Keep a visible draw history for the current page session.
- Re-select any item at any time, even after it was drawn.
- Hide/show the library panel.
- Switch between System, Light, and Dark theme.
- Export and import the item library as JSON.

## Privacy model

The app has no backend. The repository only contains the app code.
The actual names/items entered by a visitor are saved in that visitor's browser only.

The selected pool and draw history are intentionally not saved.

## Local preview

Open `index.html` directly in a browser, or run:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## GitHub Pages deployment

Create a GitHub repository, push these files, then enable GitHub Pages from the repository settings.

For a user/organization site, the repository name should usually be:

```text
YOUR-GITHUB-USERNAME.github.io
```

For a normal project site, use any repository name and GitHub Pages will publish it under:

```text
https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPOSITORY-NAME/
```
