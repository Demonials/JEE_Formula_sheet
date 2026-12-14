# FORMION — Your JEE Command Centre

FORMION turns the original JEE formula reference into a light, responsive study workspace for desktop and mobile.

## Workspace

- **Overview** — subject shortcuts, revision progress, quick formula recall and a daily checklist.
- **Formula library** — search, filter by subject/class/chapter, copy formulas and bookmark entries.
- **Flashcards** — active-recall practice using the formula bank.
- **Revision tracker** — mark chapters reviewed and filter pending revision.
- **Study planner** — create dated study sessions with a subject and time estimate.
- **Focus room** — built-in focus/break timer and a saved session intention.
- **Quick notes** — keep doubts and tricky concepts in browser storage.
- **Syllabus audit** — compare mapped chapter coverage and open official exam sites.

The interface uses a light, low-clutter palette, responsive navigation, keyboard search (Ctrl/⌘ + K), reduced-motion support, and browser-local persistence. No account or backend is required.

## Run locally

Serve this folder with a local HTTP server:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Important formula-accuracy note

The original database contained **1,184 entries**, including repeated formula expressions within the same subject/class/chapter. The bundled `data.js` and `data.json` have now been deduplicated to **1,054 entries** using normalized expression matching within each subject and class, across chapters.

This is a data-cleanup step—not proof that the database contains every formula, special case, identity, derivation, or exam-relevant relation. The Syllabus Audit is a chapter-level warning system, not a mathematical certification. A true “every formula” claim requires a chapter-by-chapter comparison against the current official JEE Main and JEE Advanced syllabi, expert review of formula conditions and notation, and tests for omitted relations.

Official starting points:
- JEE Main: https://jeemain.nta.nic.in/
- JEE Advanced: https://jeeadv.ac.in/

## Data and privacy

Bookmarks, revision state, planner entries, notes, daily checklist and focus settings are stored in the current browser using localStorage. They are not synced between devices. Clearing browser data can remove them.

## Main files

- `index.html` — app structure and page views
- `style.css` — responsive light design system and animations
- `app.js` — navigation, formula filters, study tools and local persistence
- `data.js` — bundled formula/chapter database
- `data.json` — matching JSON data source


## FORMION 2.0 additions

The local-first upgrade adds a dedicated Focus Studio with configurable, repeatable focus/break rounds, completed-session history, profile setup, activity streaks, XP and badges, formula prioritisation and random recall prompts, browser-generated focus soundscapes, motivational music search links, and selectable visual themes.

### Storage and APK notes

- These additions use browser local storage and remain compatible with a WebView-based APK wrapper.
- Profile details, photo, focus history, XP, pinned formulas and theme choice stay on the current device. This version does not include accounts or cloud synchronisation.
- The soundscapes are generated in the browser with Web Audio. They are optional listening choices, not medical or scientifically guaranteed concentration treatments.
- The motivational playlist links open YouTube Music search results; FORMION does not host copyrighted songs.
- A WebView cannot block other Android apps, system notifications, or replace the Android launcher. Those capabilities are intentionally outside this web-only build.


## Brand, developer and credits

- **Product:** FORMION — Your JEE Command Centre
- **Developer:** Udit Singh Dhakrey
- **Project identity:** Demonials
- **Powered by:** Demonials
- **Source code:** https://github.com/Demonials/JEE_Formula_sheet
- **Developer profile:** https://github.com/Demonials
- **Live website:** https://formion.vercel.app/

The FORMION mark uses three ascending bricks and a small star. The bricks represent small, repeatable study actions building towards a larger milestone. The mark is provided as a scalable SVG at `assets/formion-mark.svg` and is used in the app brand, loading screen and browser favicon.

## Project documentation

### Core experience

FORMION includes a formula library, chapter-filtered flashcards, revision tracker, study planner, focus timer, quick notes, syllabus audit, profile and progress view, focus soundscapes, and five visual themes.

### Local-first behaviour

The application is a static front-end. Profile details, uploaded profile image, notes, planner items, revision state, pinned formulas, focus history, XP and theme preference are stored in browser local storage on the current device. They do not automatically synchronise across browsers or devices. Export the available progress backup from the profile page before clearing browser data.

### Run locally

1. Download or clone this repository.
2. Open a terminal in the project folder.
3. Run `python -m http.server 8000`.
4. Visit `http://localhost:8000`.

### Deployment and APK wrapper

The site can be deployed as a static website (the current project is hosted on Vercel). It can also be loaded inside a WebView-based Android wrapper. A WebView wrapper does not provide native app blocking, system notification control or cross-device account sync by itself.

### Academic accuracy

The formula database and chapter map are study aids. Deduplication does not establish completeness or certify every expression, condition or exception. Compare the relevant exam-year syllabus with official NTA and JEE Advanced publications and independently verify formula conditions.

### Credits and independence

FORMION is an independent Demonials project and is not affiliated with, endorsed by, or an official product of NTA, JEE Main, JEE Advanced or any IIT.


## Email accounts and cloud sync

FORMION supports Firebase Email/Password Authentication (no Google OAuth). The app remains local-first: formulas and study tools work offline, while signed-in user data syncs to Realtime Database when online.

### One-time Firebase setup

1. Create or select a Firebase project and register a Web App.
2. In **Authentication → Sign-in method**, enable **Email/Password**.
3. Create a **Realtime Database** instance.
4. Copy the Web App config into `firebase-config.js` (replace every `PASTE_...` value).
5. In Realtime Database → Rules, publish the contents of `database.rules.json`.
6. In Authentication → Settings → Authorized domains, add `formion.vercel.app`. The HTML-to-APK Builder WebView does not need a made-up `file://` authorized domain for email/password auth.

The web config contains public client identifiers only. Never commit service-account JSON or admin credentials. Database rules restrict each signed-in account to its own `/users/{uid}` record.

### Android wrapper and offline use

The static app and its localStorage workspace remain usable offline after the app assets have been loaded. Authentication, password reset and cloud sync require internet. Local edits are queued by remaining in local storage and are pushed when connectivity returns. The Android wrapper should load the packaged local project files; the Firebase config must be included in the packaged project.