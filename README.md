# yasiinetells website

The Wheel: every film on one wheel that never ends, in the brand's Signal and Paper themes. It lives at <https://yasiinetells.github.io>. Every push to `main` tests, builds and publishes it.

## Edit it

```bash
npm start
```

Open <http://localhost:4322/admin/>. **Save** changes the files on this computer. To put them online, commit and push. Or edit at <https://yasiinetells.github.io/admin/>, which signs in with a GitHub key and publishes by itself. After editing online, run `git pull` here first.

| Menu | What it changes |
|---|---|
| Look | Signal, Paper or the visitor's device setting, the theme button, movement |
| Films | Order, titles, texts, video links, posted or not, hidden, new films |
| Links | YouTube, TikTok, Instagram, Facebook and others |
| Words | Name, the line under the whole wheel, the description |

A film that isn't posted says "Coming soon". To leave those out, set **Show on the website** to **Only posted films**. The website then has no trace of them, but their clips and titles are still in the GitHub repository, which is public.

To cut a clip for a new film (here 5 seconds, starting at second 6):

```bash
ffmpeg -ss 6 -t 5 -i film.mp4 -an -vf "scale=480:-2,fps=24" -c:v libx264 -crf 27 -pix_fmt yuv420p -movflags +faststart clip.mp4
```

## Files

`site.config.json` has all settings. `src/core.mjs` checks them and makes the page, `src/site.js` turns the wheel, `src/site.css` has the two themes, `src/admin` is the editor and `build.mjs` builds `dist`. Run the tests with `npm test`. Fonts are under the SIL Open Font License, in `assets/fonts`.
