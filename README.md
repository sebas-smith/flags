# Flags

A small site for learning every flag of the world, both ways round: see a flag and type the country, see a
country and pick its flag. 197 countries: the 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan.

Live at https://sebas-smith.github.io/flags/ (GitHub Pages, straight from `main`). It installs to a phone's
home screen and works offline.

## How it teaches

Decided from research on 21 Dec 2026 (memory studies, what flag learners do, and the scheduler benchmarks):

- **Reviews are timed by FSRS-6** (`vendor/ts-fsrs.js`, default weights), aiming for 9 in 10 remembered. A flag
  that is new or was missed comes back once the same day, ten minutes on, then goes out to days and weeks.
- **Two cards a country, each on its own schedule.** Flag to name comes first. Name to flag starts once the
  first has stuck, and a country's two cards never come up on the same day.
- **Flag to name is typed**, with small slips let through but never one that lands on another country
  (Niger and Nigeria). **Name to flag** is "picture it, then pick" from six flags, the look-alikes first.
- **Every answer shows the right flag and says what was said instead.** A wrong answer is named in words
  in the strip ("Incorrect · you said Germany"). The flags it gets confused with are on the back of the card
  (see below), with the one that was said first and marked. Only look-alikes already met are shown, and the
  next card is never one of them: otherwise the answer screen gives away questions still to come (Seb noticed
  this on day one). They were a row above Next, which took room whenever it appeared; behind the tap the
  screen is the same every time (Seb, 21 Dec 2026). Flags and names only; the notes on how a set differs are
  in All flags, for looking up.
- **The answer screen is the flag, the name straight under it, then one card to glance at**, which fills the
  room that is left: a map of where the country is, with the capital and region in a row beneath. Nothing on
  it is asked (map and capital cards may come later; Seb, 21 Dec 2026: flags only for now).
- **A tap on the card turns it over** to say what the colours and symbols stand for and where the design came
  from (`tools/why/*.json`); a tap turns it back. It turns in its own space, so the flag never moves, shrinks
  or gets covered. There is no button or hint for it, on purpose (Seb: as clean as possible). On a keyboard,
  i turns it. The texts were written from memory, then all checked against Wikipedia (70 of 197 corrected;
  `tools/apply-why-fixes.mjs` puts a checker's corrections in). What is on the flag is not described.
- **Famous footballer (a setting, off unless switched on; kept on the device, not synced).** The card shows a
  football card of the country's player first (photo, our own rating, position, flag, name); taps go on to the
  map, then the explanation, then back to the player (Seb, 23 Dec 2026). A second setting picks the **current
  player or the legend**; where a country has only one, that one is shown, and the five with nobody (Vatican
  City, Marshall Islands, Micronesia, Nauru, Palau) show the map as usual. `tools/footballers.json` has the
  players (researched by region; the small nations' are obscure, and the ratings are estimates). The photos are
  free-licence ones from Wikimedia Commons (`node tools/players.mjs`, then `python tools/shrink-players.py`;
  credits in `tools/player-credits.json`, listed in Settings); a player with none gets a plain figure on the
  card. The photos are not in the offline list: the service worker keeps each one the first time it is
  fetched (cache `players-v1`; rename it in `sw.js` if photos are replaced), and the page fetches the chosen
  set in the background when the setting is on. The card is our own design: real FIFA cards are EA's artwork.
- **On Christmas Day the page dresses up** (25 December by the device's calendar; Seb, 25 Dec 2026: "fun and
  cute and smart"). Pine, berry and gold, lights along the top, snow (never over a question), a candy-cane
  progress bar, a hat on the mark. A flag that was got right wears a Santa hat. The map carries a gift tag with
  "Merry Christmas" in the country's language, and the card's next face has it in its own script, with a line
  on Christmas there for 45 countries (`tools/xmas.json`; the greetings and the lines were written from memory
  and then checked against the web, 12 greetings and 14 lines corrected; Bhutan, the Maldives and the Marshall
  Islands have English because no greeting could be confirmed). Every flag got right that day hangs on a tree,
  shown when the session is done and on Today. Nothing is added to a question, and the lines don't name another
  country (the test checks). `?xmas` on the address shows it on any day (`?test&xmas` to try it safely);
  Settings can switch it off on the day.
- **Nothing on the answer screen names a flag that still has a question to come today** (a review due later,
  the other way round starting today, a ten-minute repeat): not the "Don't confuse with" row, not the strip
  after a wrong pick, and the explanations don't name a look-alike's country. Before, a met flag was shown
  whenever it was a look-alike, which let it be "recalled" without recalling it (Seb, 23 Dec 2026). On the
  first days the row is often empty for this reason.
- **The flag keeps its place and size from question to answer, keyboard up or down.** On a phone a typed question
  runs from the top down (flag, then the answer box with its button beside it) and comes to less than a keyboard
  leaves, with one height for the flag settled from the screen's size (`--tall`, set by `fit` in `app.js`): a flag
  of the usual shape is the full width of the screen. The space it stands in (`--stage`) reaches down to just above
  the keyboard, whose height is remembered from the last time it was up and used from the next question on. The one button says "Don't know" until something is typed. It used to stretch to the
  height the browser reported: the flag changed size with the keyboard, and Chrome on Android sometimes reported
  nothing until the app was restarted, which left the box under the keyboard (Seb, 28 Dec 2026).
- **A hint under the name after an answer**: something to link the flag's look to the country (`tools/hints.json`;
  written from memory, then all checked against the flag images, 47 of 197 rewritten). The pencil opens a box to
  write your own, which takes its place and syncs: a link you make up yourself is remembered better than one you
  are given. Plain words, no box. Never shown in a question, which would turn recalling into being told (Seb, 28 Dec 2026).
- **Paraguay's flag has two sides**, the arms on the front and the treasury's seal on the back. A question shows
  one or the other by chance; once it is answered, and on the flag's card in All flags, the flag can be turned over
  (tap it, or the label in its corner). Not before, or the other side would be there to check against (Seb, 1 Jan
  2027). A flag gets this by having a picture in `flags/back/` and its code in `BACK` in `app.js`.
- **A country's name written on its flag is scrambled in a question**: random letters in the places of the real ones,
  new each time, and the real flag in the answer (Seb, 28 Dec 2026). Nine have it: El Salvador, Nicaragua, Costa Rica,
  the Dominican Republic, Bolivia, Paraguay, and in Arabic letters Afghanistan, Egypt and Brunei. Mottoes that don't name the country stay.
- **Nothing on the answer's card is ever cut off**: when the explanation and the look-alikes don't both fit, the
  look-alikes get a side of their own, and a very long explanation comes down a size (Seb, 28 Dec 2026).
- **"Picture its flag" has one button**, Show the flags. A "Don't know" beside it was easy to hit by accident and marked a
  miss before any flags had been seen (Seb, 28 Dec 2026).
- **Holding a finger on a question's flag does nothing**: the browser's picture menu gave the file's name away (Seb, 28
  Dec 2026).
- **Two fingers zoom a flag** in a question or an answer, to study its emblem; let go and it slides back. The page itself
  doesn't zoom there, which would upset the layout (Seb, 28 Dec 2026).
- **"I knew it" can be undone** until Next is pressed: Undo takes its place and puts the miss back as it was.
- **Map: a region at a time**, with every flag by its country and a line to it. The flags are placed by hand
  (`tools/atlas/<region>.json`), because rows worked out by a program ignored the geography: they follow the shape of
  the land in the same order as the countries, on the side that faces open sea, as near as they can be without covering
  a country (Seb, 28 Dec 2026). Move one there, then run `node tools/atlas.mjs`, which checks every map and writes them
  for the page. Fingers zoom the whole picture, flags included, close
  enough to study an emblem; a tap on a flag or country opens it, and on land outside the region goes there. The
  names can be hidden. It is for studying, so it shows every flag, met or not.
- **The map** is drawn from three sets of outlines, each country from the coarsest that shows it well (Seb, 1 Jan
  2027: "make island outlines accurate", then "do all"). Natural Earth's 1:50m set had Malta and Barbados as six
  points, the Maldives as two atolls and no Tuvalu, so every country up to ten degrees across takes its coast and
  borders from the 1:10m set: the island countries whole, and for a country with neighbours the border line itself
  is swapped, so both sides follow it and still meet (where the two sets cut a border up differently, as with the Scheldt on Belgium's, the bay between Brunei's
  halves on Malaysia's, or an enclave only one of them has, the build pairs them off all the same, and says so if it
  ever can't). That set keeps points on a
  grid of a few hundred metres, which leaves the Vatican as two points and Nauru as nine, so eight of the smallest
  (the Vatican, Monaco, San Marino, Nauru, Tuvalu, the Marshall Islands, Kiribati, the Maldives) have finer
  outlines still, from geoBoundaries and OpenStreetMap: `node tools/outlines.mjs` fetches them into
  `raw/outlines/`. How closely a line is followed goes by the size of the piece and of its country, so nothing is
  finer than the page can show. The lens of a country in one or two pieces closes right in on it (the Vatican used
  to be two dots wide in its own lens); one in many pieces shows at least half a degree, for the islands round the
  main one. Where thinning makes two lines cross that didn't (a coarse shore cutting over a finer inlet next door), the build thins the coarser one again more finely, just there, and says how many. A speck far from the rest of its country doesn't count for how much its map shows. A country's shape is made ready to paint only when it first comes into view. There are
  no rings: a country too small to see is drawn fatter, by as much as brings its biggest piece up to ten pixels (so
  the Vatican is a dot and the Maldives a string of beads; it used to be a dot of one size on top, which sat oddly
  on the Bahamas: Seb, 1 Jan 2027), and has a round lens in the corner with it magnified. For a country of many islands the lens shows all of it when
  that fits and there is enough land to see (the Maldives' chain, all of Cape Verde, the Bahamas), and the main
  island otherwise (Tonga, Tuvalu, Kiribati); a half-degree window on the Maldives' capital was a few specks. The map can always be
  dragged back to where it started, even where that is past the world's edge, so the first touch on a far-north
  or far-south country's map doesn't jump. The borders are the UN-recognised ones: the build moves Northern Cyprus into Cyprus, Somaliland into
  Somalia and Crimea into Ukraine (the source follows who holds the ground); Morocco still includes most of
  Western Sahara. On the answer screen two fingers zoom the map and one drags it anywhere in the world, round and round east
  or west as on Google Maps (Seb, 1 Jan 2027; it used to stop at the date line), and a country's own map is Mercator's, as Google's
  is, scaled so that nothing changes at the country itself (the region maps of the Map page stay flat: their
  flags were placed by hand on that map), and a
  flick carries on and slows to a stop (wheel and drag with a mouse); a
  plain tap still turns the card, and nothing is added to the screen for it. It is painted on a canvas, only the countries in view at a detail to suit the zoom. While it is dragged
  nothing is painted on the page at all: a worker (`map-worker.js`) paints a sheet of land twice the window's size, a frame
  lays that picture down where it belongs, and a new sheet is asked for as the window nears the edge or the zoom
  changes, with a small picture of the whole world under it meanwhile (Seb, 1 Jan 2027: "make it super smooth";
  painting afresh on every frame took up to 217 ms a frame on the Maldives' map zoomed out, and is now the
  fallback where there is no worker). A mouse button let go off the map no longer leaves it dragging; two SVG
  versions before it lagged or hitched as a swipe was let go (the story is in the comment above `miniMap`). In the All flags popup the map is
  fixed, because the popup scrolls (Seb, 21 Dec 2026).
- **On an iPhone** the keyboard covers the page without resizing it (Android resizes it), so the session is
  pinned to the part of the screen that can be seen (`--vvh`, `--vvt`, from `visualViewport`), and on a small
  phone with the keyboard up the question tightens (`html.short`). On a short screen the flag is a little
  smaller so the card's text fits (`html.low`). Checked in WebKit at iPhone 13 mini size with a pretend
  keyboard (`tools/iphone.mjs`), not on a real iPhone.
- **Boxes set into a card** (the map card, a choice, a tile; not the main flag, which sits straight on the card with no box) use `--well`: in dark mode a shade
  lighter than the card, because darker read as a black slab behind the flag (Seb, 21 Dec 2026).
- **Look-alikes are taught together**: twins (Chad and Romania, Indonesia and Monaco) come up in the same lesson.
- **Ten new flags a day** (changeable in Settings), in order of region, starting with Europe. Reviews come
  before new flags, so a backlog holds new ones back.
- Flags are drawn at their true proportions, which is the only thing that separates Indonesia from Monaco.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The page: Today, the session, All flags, Progress, Settings |
| `map-draw.js`, `map-worker.js` | Painting the map's land, and the worker that paints it ahead of the page so that dragging the map never waits |
| `atlas.js`, `data/atlas.js` | The Map page's regions and the frame of each; where the flags go, written by `tools/atlas.mjs` |
| `flags/back/` | The other side of a flag whose two sides differ (Paraguay's) |
| `data/garble.js`, `flags/plain/` | Where the letters stand on flags with the country's name on, and those flags without it. Written by `tools/garble.mjs` |
| `core.js` | The rules: reading a typed answer, which card is next, scheduling, merging two devices |
| `config.js` | The address of the progress database |
| `data/data.js` | The countries in teaching order, and the look-alike groups. Written by the build |
| `data/map.js` | The world's outlines for the locator map. Written by the build from `raw/world-50m.json`, `raw/world-10m.json` and `raw/outlines/`, thinned |
| `tools/outlines.mjs` | Fetches the finer outlines of the eight smallest countries into `raw/outlines/`, with where each is from and its licence |
| `flags/*.svg` | The flag images, from flagcdn.com |
| `sw.js`, `sw-assets.js` | Keeps the site on the device for offline use; an update fetches only the files that changed. The build writes `sw-assets.js` and the `BUILT` line in `sw.js`, which refuses to install with a list from another release (GitHub's servers can hand out a new one with an old one just after a release, and that used to wipe the offline copy) |
| `tools/content.json` | The look-alike groups and archived flag descriptions |
| `tools/why/*.json` | Why each flag looks the way it does, a region to a file |
| `tools/hints.json` | What to remember each flag by, a line each |
| `tools/xmas.json` | Christmas Day: "Merry Christmas" by language, each country's language, and lines on Christmas there. The build writes `data/xmas.js` |
| `tools/footballers.json` | The best-known footballer of each country that has one, with position |
| `tools/players.mjs` | Fetches their photos from Wikimedia Commons into `players/`, and the credits |
| `tools/build.mjs` | Builds `data/data.js`, `data/map.js` and `sw-assets.js` |
| `tools/test.mjs` | Checks the rules in `core.js` |
| `tools/check.mjs` | Checks what is shipped: every script parses, and every file the page loads exists and is in the offline list |
| `tools/icons.mjs` | Draws the app icons |
| `tools/phone.html` | Shows the session in frames the size of a Pixel 10, with and without the keyboard (open it from the local server) |
| `raw/countries.json` | The mledoze/countries dataset (ODbL): names, spellings, regions |

There is no build step for the page itself: it is plain HTML, CSS and JavaScript modules.

## Changing it

**Test mode** (`?test` on the address, or Settings → Test mode): a second, throwaway copy of progress kept
under its own name on the device, never synced, with every flag on offer and no daily limit. Use it to try a
change without touching real progress. "Start the test again" in Settings empties it.

```
node tools/build.mjs     # after changing anything: rewrites data/data.js and sw-assets.js
node tools/test.mjs      # the rules still hold
node tools/check.mjs     # every file the page loads is there and in the offline list
python -m http.server 8765 --bind 127.0.0.1    # then open http://127.0.0.1:8765/
git push                 # GitHub Pages publishes main within a minute or two
```

Always run the build before pushing. `sw-assets.js` carries a version made from every file; phones that have
the site installed only fetch the new files when that version changes.

Collaborators work on a branch and open a pull request. GitHub runs the tests on it and checks that the build was run
(`.github/workflows/test.yml`); it can be merged, by its own author too, once those pass. Only the owner can push
straight to `main` (Seb, 28 Dec 2026).

## Progress and syncing

Progress is kept in the browser (`localStorage`, key `flags-v1`) and, when `config.js` names a database, in a
Firebase Realtime Database read and written straight from the page, the same way as four-guys-one-house.

```
/v1/<sync code>/cards/<f_cc or n_cc>   one card's schedule
/v1/<sync code>/days/<YYYY-MM-DD>      answers that day (for the streak)
/v1/<sync code>/hints/<cc>             a hint written by the learner (x: the text, empty for "back to ours")
/v1/<sync code>/meta                   new flags a day
```

The sync code is 32 random letters and digits made on the first visit. The database's rules let anyone who
knows a code read and write under it and list nothing, so the code is the key. Settings has "Copy this device's
sync link"; opening that link on another device makes it share the same progress. Every record carries when it
last changed and the newer one wins, so answers given offline on two devices merge when they next connect. Hints are joined rather than
replaced: one written on each of two devices are both kept, and a deleted one leaves a mark so that it stays deleted.
Two tabs on one device (or the home-screen app and a tab) merge the same way, through what is saved on the device:
each takes in what the other has saved before saving itself, and starts again if the other joined a sync link or
erased. A device that has just joined a link sends nothing up until it has fetched and merged what is there, and
progress erased offline is deleted from the database at the next sync (review, 1 Jan 2027).
(One limit: a day's answer count is one record, so if both devices answer offline on the same day the count
shown for that day is the later device's. Card schedules and the streak are not affected.)

A home-screen app on an iPhone keeps its own storage, separate from Safari's, so a sync link opened from a
message lands in Safari and not in the app: paste the link into the app's Settings instead. Safari also clears a
site's storage after a week unvisited unless it is on the home screen; the progress is still in the database,
and pasting the sync link brings it back, which is why the link is worth keeping.

## Sources

Flag images: flagcdn.com (Flagpedia); the back of Paraguay's, Wikimedia Commons (public domain). Country data: mledoze/countries, ODbL. Map outlines: Natural Earth
(public domain), from world-atlas 2.0.2; for eight small countries, OpenStreetMap contributors (ODbL) and, by way of
geoBoundaries, Istat, the World Bank, the U.S. Department of State with ESA WorldCover, OCHA (CC BY) and Wikimedia
Commons (public domain): each file in `raw/outlines/` says which. Footballers' photos: Wikimedia Commons, each under the licence listed in Settings (`tools/player-credits.json`). Scheduler: ts-fsrs 5.4.2, MIT.
Fonts: Bricolage Grotesque and Instrument Sans, SIL Open Font License.

## Memory hints

Open **Settings → Memory hints → Browse all hints**, or tap the pencil after an answer.
The active choice is in `x` and other private choices in `saved`. Copy link includes one hint
and the country in the URL fragment. It never includes the progress code.

Run `node tools/preview-hints.cjs` and open the printed address in two browser profiles.
Enable **Show other players’ hints** in both. Save a hint, reopen the country and choose Share.
The second player can now open that country and select it. This demo keeps shared hints in
memory until the server stops. Progress sync is off.

### Optional shared list on a hosted site

Leave `HINT_BOARD` empty for private hints and links only. To enable the list, the site owner
can set it to a separate collection URL ending in `/sharedHints` and rebuild. The client reads
`/<cc>.json` (an object of IDs to strings) and posts one JSON string on confirmation.
Never grant shared access to the progress tree. These example rules for a separate Firebase
test database allow anyone to read and append. Add moderation and rate limits before allowing
public submissions. Removing a personal copy leaves the shared entry intact.

```json
{
  "rules": {
    "sharedHints": {
      "$cc": {
        ".read": "$cc.matches(/^[a-z][a-z]$/)",
        "$id": {
          ".write": "$cc.matches(/^[a-z][a-z]$/) && !data.exists() && newData.exists()",
          ".validate": "newData.isString() && newData.val().length > 0 && newData.val().length <= 140"
        }
      }
    }
  }
}
```

## The database

Firebase project `flags-sync` (Belgium), owned by the bot Google account that also owns four-guys-one-house's:
https://console.firebase.google.com/project/flags-sync/database
Free plan, with Gemini and Analytics switched off. Its rules (Realtime Database > Rules):

```json
{
  "rules": {
    "v1": {
      "$code": {
        ".read": "$code.length === 32",
        ".write": "$code.length === 32",
        "cards": { "$id": { ".validate": "$id.matches(/^[fn]_[a-z][a-z]$/) && newData.hasChildren(['t', 's', 'd'])" } },
        "days": { "$day": { ".validate": "$day.matches(/^[0-9-]+$/) && newData.hasChildren(['t', 'n'])" } },
        "hints": { "$cc": { ".validate": "$cc.matches(/^[a-z][a-z]$/) && newData.hasChildren(['t'])" } },
        "meta": { ".validate": "newData.hasChildren(['t'])" },
        "$other": { ".validate": false }
      }
    }
  }
}
```

Nothing above a code can be read, so codes can't be listed. Checked on 21 Dec 2026 with curl: the root, `/v1`
and a short code are refused; a 32-character code reads and writes; a bad card id or an unknown key is refused.
