# Spotmig

Spotmig copies a Spotify library from one account, the source, to another one, the destination. Everything happens in
your browser, with no server in between. The source account is only read, never changed. Spotmig is free, works in
English and in Spanish, and is not affiliated with Spotify.

- To use it: [What is migrated](#what-is-migrated) · [What is not migrated](#what-is-not-migrated) ·
  [Set it up](#set-it-up) · [Install it](#install-it) · [Your first real run](#your-first-real-run) ·
  [While it runs](#while-it-runs) · [When something goes wrong](#when-something-goes-wrong) ·
  [When you have finished](#when-you-have-finished) · [Privacy](#privacy)
- To publish or change it: [Publish your own copy](#publish-your-own-copy) · [Development](#development)

Words in italics are on the page of Spotmig. Words in bold are names of things, or are on the pages of Spotify, GitHub or
the browser.

## What is migrated

The review step lists everything that was found, and you choose what to migrate:

- **Your own playlists**, with every entry in its exact order, repeated ones included. Podcast episodes inside them are
  copied too, and so are the name, the description and whether the playlist is public. A collaborative playlist stays
  collaborative, but you have to invite the others again.
- **Liked Songs**. You choose between a fast way, which keeps the order roughly, and an exact one, which saves one song at
  a time and takes much longer.
- **Albums**, **Artists**, **Podcasts**, **Episodes** and **Audiobooks** that you saved or follow.
- **Followed playlists**, which belong to somebody else. The destination account follows the same playlists, so nothing
  in them is copied.

## What is not migrated

- **Playlist folders**: Spotify does not let apps see them. The playlists inside them are copied.
- **Custom covers** of playlists. Spotify makes a cover from the songs.
- **Listening history**, and so the recommendations that come from it.
- **Listening progress** of podcasts and audiobooks.
- **Local files**: they are on a device, not on Spotify. In a playlist they are skipped, and the others keep their order.
- Songs and episodes that are no longer available on Spotify.
- The dates on which you added things. In the destination account, everything has the date of the migration.

Before it starts, the review lists the entries that will be skipped, and why. Nothing is ever deleted from either account.

## Set it up

You need:

- two Spotify accounts: the one to copy from and the one to copy to;
- **Spotify Premium** in the account that creates the app of step 2. It can be one of the two, or another one;
- a browser. The setup is easier on a computer, and a phone can do all of it with a published copy.

**1. Open Spotmig.** There are two ways:

- A published copy, at an address such as `https://<user>.github.io/Spotmig/`. Use your own
  ([how to publish it](#publish-your-own-copy)), or one from a person you trust, because whoever publishes a copy decides
  what its code does.
- On your computer, without publishing anything. Install [Git](https://git-scm.com/) and
  [Node.js](https://nodejs.org/) 22.18 or later, run these commands, and then open `http://127.0.0.1:5173/`. Keep the
  terminal open while you use the page.

  ```sh
  git clone https://github.com/Ryback2501/Spotmig.git
  cd Spotmig
  npm ci
  npm run dev
  ```

**2. Create your own Spotify app.** Spotify lets this page work only through an app of your own. It is an entry in a
list, not something to install, and it costs nothing more.

1. In Spotmig, press _Open the dashboard_. Spotify's developer dashboard opens at
   `https://developer.spotify.com/dashboard`. Log in there, and accept the terms if it asks.
2. Press **Create app**. Write any **App name** and **App description**, such as "My migration".
3. In Spotmig, press _Copy the Redirect URI_. In Spotify's form, paste it as a **Redirect URI** and add it. It must be
   the same to the last character, also the `/` at the end.
4. If the form asks which APIs you will use, choose **Web API**. Accept the terms and press **Save**.

**3. Let both accounts use the app.** In your app on the dashboard, open **User Management**. Add each account with a name
and the email of that Spotify account, and press **Add user**. The account that owns the app is always allowed, so you can
leave it out. Spotify allows up to five others.

**4. Give Spotmig the Client ID.** In your app on the dashboard, **Basic Information** shows the **Client ID**: 32 digits
and small letters. Copy it, paste it in Spotmig under _Client ID of your Spotify app_, and press _Continue_. Spotmig never
needs the **Client secret**: do not give it to anybody.

**5. Connect both accounts.** Press _Connect the source account_. Spotify's page opens and asks for permission to read.
Look at which account it shows before you accept, because it offers the one that used this browser last.
If it is the wrong one, choose **Not you?** there and log in with the other. Then press
_Connect the destination account_ and do the same with the other account. Spotmig shows the name and the id of each one:
check that they are not the wrong way round.

Now both accounts are connected, and nothing has been copied yet.

## Install it

Installing is optional: Spotmig does the same in a browser tab. A phone needs a published copy, because it cannot open
the address of your computer. Install it before you start a migration.

- **Android**, in Chrome: press _Install_ at the top of the page. If it is not there, tap **More** (⋮), **Install and
  create shortcut** and **Install**.
- **iPhone and iPad**, in Safari: tap **Share**, which may be inside the page's menu, then **Add to Home Screen**. Leave
  **Open as Web App** on and tap **Add**. The installed app keeps its own data, so it does not see the Client ID, the
  sign-ins or a job from the browser.
- **Computer**, in Chrome or Edge: press _Install_ at the top of the page. If it is not there, it is in Chrome's menu,
  under **Cast, save, and share** and **Install page as app…**.
- **Mac**, in Safari: in the menu bar, choose **File** and **Add to Dock**. It keeps its own data too.

## Your first real run

Do it with one small playlist, and look at the result in both accounts before you copy the rest. Choose one of your own
with about 5 to 20 entries.

Before you start:

- [ ] In the source account, write down how many entries the playlist has, and which are the first and the last one.
- [ ] In the destination account, check that there is no playlist with the same name, so you will know which is the copy.
- [ ] In Spotmig, [set it up](#set-it-up) until both accounts are connected.

In Spotmig:

- [ ] Press _Take the snapshot_. It reads the whole library of the source account, and copies nothing.
- [ ] Press _Continue to the review_.
- [ ] Under _Try a small one first_, press _Choose only this playlist_ if it names the one you want. If not, leave only
      your playlist checked in the list.
- [ ] Open the playlist from its row, and compare its first and last entries with what you wrote down.
- [ ] Read the total: it counts only your playlist, and says how many entries will be skipped.
- [ ] Press _Start the migration_, and keep the page open until the result appears.
- [ ] The result says _Checked: every copied entry matches_. If it says something else, read
      [When something goes wrong](#when-something-goes-wrong).

In Spotify, with the destination account:

- [ ] The new playlist is in the library, with the same name and description.
- [ ] It has as many entries as you wrote down, less the skipped ones.
- [ ] The first, the last and a few in the middle are in the same order as in the source account.
- [ ] Nothing else in the library has changed.

In Spotify, with the source account:

- [ ] The playlist is the same as before, and nothing else has changed.

If all of it is right, press _Migrate the rest_ and choose what else to copy. If it is not, delete the copy in the
destination account with Spotify itself, and press _Start again with a new snapshot_ in Spotmig and
confirm it, to forget the job.

## While it runs

- **Do not change anything in either account until the migration ends.** Do not add, delete or reorder anything, also not
  from another device. Listening is fine.
- Keep the page open and the screen on. Phones stop an app that is in the background: the migration waits, and goes on
  when you come back.
- You can press _Pause_ at any time, and _Resume_ later.
- If you reload or close the page, the job is still there when you open it again in the same browser. After closing the
  tab, you have to sign in to both accounts again.
- Use one tab only.

## When something goes wrong

The page always says what happened. Nothing that was copied is lost, and going on never copies it twice.

| What you see                                     | What to do                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spotify's page says INVALID_CLIENT               | Check that the Client ID is right, and that the app on the dashboard has the Redirect URI of the setup step, to the last character.                                                                                                                               |
| Spotify does not let your app use an account     | Add the account under **User Management**, with the email it has on Spotify, and try again.                                                                                                                                                                       |
| Both are the same account                        | Connect one of them again, and choose the other account on Spotify's page.                                                                                                                                                                                        |
| Spotify has limited the requests                 | Nothing: it waits and goes on by itself. If the page says _Paused: the rate limit goes on._, wait a few minutes and press _Resume_.                                                                                                                               |
| The quota of requests is used up                 | Wait and press _Resume_. Spotmig says from when, if Spotify tells it. It can take long, and Spotify does not publish how long.                                                                                                                                    |
| There is no connection to Spotify                | Check your connection, then press _Resume_. A blocker of ads or trackers can also be the cause.                                                                                                                                                                   |
| An account has to sign in again                  | Press the button to sign in, use the same account as before, and go on.                                                                                                                                                                                           |
| A playlist kept changing while it was being read | Stop changing it, and take a new snapshot.                                                                                                                                                                                                                        |
| Some items failed                                | Press _Retry the failed items_ before you start another migration. Some are not available in the country of the destination account, and will fail again.                                                                                                         |
| A copied song is another regional version        | Nothing. It is the same song, as Spotify has it in the country of the destination account.                                                                                                                                                                        |
| Spotify responded with an error                  | Press _Resume_. If it says the same again, wait a while and try once more.                                                                                                                                                                                        |
| _Something went wrong_                           | Reload the page: the job is still there, and _Resume_ goes on with it. If the detail says `waiting-for-choice`, somebody changed the copy of a playlist during the migration. All the rest was copied, but this job cannot end: press _Discard_ after the reload. |
| The browser cannot keep data                     | Do not use a private window, and check that the disk is not full and that the browser lets the page keep data.                                                                                                                                                    |
| It is open in another tab                        | Go on in that tab, or close it.                                                                                                                                                                                                                                   |
| A newer version of Spotmig saved the job         | Close every tab of Spotmig, and open it again.                                                                                                                                                                                                                    |

A new job does not know what an earlier one copied. If you _Discard_ a job, or press _Start again with a new snapshot_,
copying the same playlist makes a second copy of it.

## When you have finished

1. Press _Download the report_ if you want to keep the list of what was not migrated.
2. Press _Open the apps page of Spotify_, or go to `https://www.spotify.com/account/apps/`. Log in with one account and
   press **Remove Access** next to your app. Then do the same with the other account.
3. You can also delete your app on Spotify's developer dashboard, if you will not use Spotmig again.
4. To delete what Spotmig keeps in the browser, delete the data of its site in the browser's settings. Uninstalling the
   app may not delete it.

## Privacy

Nothing is sent anywhere except to Spotify. Spotmig has no server, no statistics and no other services. In a published
copy, the browser also blocks any request of the page to another address. The requests go from your browser to Spotify,
and covers come from Spotify's image servers. The page itself is downloaded from where it is published, so GitHub sees
that visit, as with any of its pages, but nothing of your library.

All the rest stays in your browser:

| What                                                                           | Where                                                             | Until when                             |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------- | -------------------------------------- |
| The sign-ins (Spotify's tokens) of both accounts                               | `sessionStorage`: `spotmig:tokens:SOURCE` and `:DESTINATION`      | You close the tab                      |
| A sign-in under way, and the Client ID it used                                 | `sessionStorage`: `spotmig:sign-in`, `spotmig:sign-ins-client-id` | You close the tab                      |
| The job: your library, what was copied, and the names and ids of both accounts | `IndexedDB`: `spotmig`                                            | You press _Discard_ or start a new one |
| The Client ID                                                                  | `localStorage`: `spotmig:client-id`                               | You delete the data of the site        |
| The language                                                                   | `localStorage`: `spotmig:language`                                | You delete the data of the site        |
| The files of the app, to open without a connection                             | Cache: `spotmig:app:` and a version                               | A newer version takes its place        |

Spotmig never sees your passwords: you write them on Spotify's own page. The tokens are never written in the job, or in
the files you download. Those files have the names of what is in your library, so think before you share one.

**All the sites under one `<user>.github.io` share their data.** For the browser, `https://<user>.github.io/Spotmig/`
and every other project published by the same user are one site, an "origin". So another page there could read what
Spotmig keeps: your library, the Client ID and, for example when it is opened in the same tab, the sign-ins. It is not a fault that Spotmig can
fix. Use a copy only if you trust everything that its owner publishes. If you publish your own, look at what else you
have there, and do step 2 and step 4 of [When you have finished](#when-you-have-finished) at the end.

## Publish your own copy

GitHub Pages publishes it for free from a public repository. The address is `https://<user>.github.io/Spotmig/`.

### From a fork

1. On this repository's page, press **Fork**. Keep the name `Spotmig` and **Copy the `main` branch only**, and press
   **Create fork**. If you choose another name, change `id` in `public/manifest.webmanifest` to it: it is the name of the
   folder in the address.
2. In your fork, open **Actions**, and turn workflows on. GitHub keeps them off in a new fork.
3. Open **Settings**, and in **Pages**, under **Build and deployment**, choose **GitHub Actions** as the **Source**.
4. Open **Settings**, **Secrets and variables**, **Actions**, and the **Variables** tab. Press **New repository
   variable**, write `PAGES_DEPLOY_ENABLED` as the name and `true` as the value, and press **Add variable**.
5. Publish it. A commit to `main` starts that, so add any new file there: press **Add file** and **Create new file**,
   write a name such as `my-copy.txt`, and commit it to `main`. A new file never gets in the way of later updates.
6. In **Actions**, the run called **Release** builds the app and publishes it. When its job **Deploy (prod, gated)** ends,
   it shows the address.
7. Open that address, and add the Redirect URI it shows to your Spotify app, as the next part says.

If **Release** ends and nothing was published, check steps 3 and 4. Then open **Releases** on the page of your fork,
delete the release that was made, and add another new file as in step 5. Without that, **Release** fails, because that
version already has a release.

To update your copy later, press **Sync fork** and **Update branch** on the page of your fork. When this repository has a
new version, that starts **Release** again. Each version is published once: a commit with the same version as before makes
**Release** fail, and the published copy stays as it was.

### Register the published address

Spotify accepts only the addresses that your app lists. On the
[dashboard](https://developer.spotify.com/dashboard), open your app, and in **Basic Information** press **Edit**. Add
`https://<user>.github.io/Spotmig/` under **Redirect URIs**, exactly as the setup step shows it, and press **Save**. An
app can have several, so the address of your computer can stay.

### From this repository

Only its owner can do this. Steps 3 and 4 of the fork are needed once, before the first version, because **Release** runs
only when a version is published. Here `PAGES_DEPLOY_ENABLED` already exists with the value `false`: edit it. The secret
`GH_PAT`, in the **Secrets** tab, holds a token that may write contents and workflows, and lets the checks move `main`.

1. On a branch such as `chore/release-1.0.0`, raise the version in `package.json` and `package-lock.json`, with
   `npm version --no-git-tag-version 1.0.0`. It must be higher than the last one under **Releases**.
2. Open a pull request to `dev`. It merges by itself when the checks pass.
3. Open a pull request from `dev` to `main`. When its checks pass, `main` moves to the same commit, and the pull request
   closes as merged. Do not press the merge button.
4. That starts **Release** in **Actions**. It adds the tag, makes the release with a zip of the app, and publishes it.

## Not verified yet

The automatic tests use a pretend Spotify, in Chromium and in WebKit, the engine of Safari. Nobody has tried the
following yet. Each line says how to check it.

| Not verified                                                                             | How to check it                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A whole first migration between real accounts                                            | Follow [Your first real run](#your-first-real-run) to the end. The copy is public or private like the original, as far as Spotify shows it.                                                                                                               |
| The source account is only read                                                          | While you connect the source account, look at Spotify's page: it asks only for reading, and lets you choose another account. Then open the browser's developer tools at **Network** and take a snapshot: the requests to `api.spotify.com` are all `GET`. |
| Refusing the permission                                                                  | Press _Connect the source account_, and **Cancel** on Spotify's page. Spotmig says that the permission was not given, and lets you try again.                                                                                                             |
| An account that is missing from **User Management**                                      | Connect an account that is not in the list and does not own the app. Spotmig says that it has to be added there.                                                                                                                                          |
| A sign-in that lasts longer than an hour                                                 | Connect both accounts, wait an hour with the page open, and take a snapshot. It works without signing in again.                                                                                                                                           |
| The counts of the review                                                                 | Open the review, and compare the number of playlists, liked songs and albums with the ones in Spotify.                                                                                                                                                    |
| Covers from Spotify                                                                      | Open the review. The playlists show the same covers as in Spotify.                                                                                                                                                                                        |
| Podcasts, saved episodes and audiobooks                                                  | Migrate them, in a later run if you like, and compare the libraries of both accounts in Spotify.                                                                                                                                                          |
| A reload in the middle of a batch                                                        | Reload the page while a playlist with more than 100 entries is being copied, and press _Resume_. In Spotify there is one copy, with every entry once.                                                                                                     |
| How soon Spotify lists a new playlist                                                    | Turn the network off just after you start a migration, turn it on again and go on. The destination account has one playlist with that name, and no empty second one.                                                                                      |
| Spotify's real limits                                                                    | Migrate a library with thousands of items. If Spotify limits the requests, the page says so, waits and goes on.                                                                                                                                           |
| Installing on a computer, on Android and on an iPhone or iPad                            | [Install it](#install-it) from a published copy. It opens in a window of its own, also without a connection.                                                                                                                                              |
| Signing in from the installed app on Android and on an iPhone or iPad, and on a computer | In the installed app, connect both accounts. After Spotify's page you are back in the app, not in the browser, and it shows the account.                                                                                                                  |
| A phone that suspends the app                                                            | During a migration, use another app for some minutes and come back. The migration goes on, or offers _Resume_, and nothing is copied twice.                                                                                                               |
| The screen of a phone during a job                                                       | Do not touch the phone during a migration: the screen stays on. Press _Pause_: it turns off after its usual time.                                                                                                                                         |
| Long lists under a finger                                                                | In the review, open a playlist with thousands of entries and scroll fast. The rows appear without long gaps.                                                                                                                                              |
| Firefox                                                                                  | Open the demo in Firefox and go from the first step to the result.                                                                                                                                                                                        |
| Publishing from a fork                                                                   | Follow [From a fork](#from-a-fork) to the end, and sign in at the address that it shows.                                                                                                                                                                  |

## Development

Requires Node 22.18 or later, the first 22.x version that runs TypeScript files directly.

| Task             | Command                                                       |
| ---------------- | ------------------------------------------------------------- |
| Install          | `npm ci`                                                      |
| Dev server       | `npm run dev`, then open `http://127.0.0.1:5173/`             |
| Lint and types   | `npm run lint`                                                |
| Unit tests       | `npm run test:unit`                                           |
| End-to-end tests | `npm run test:e2e` (Playwright, against the production build) |
| Production build | `npm run build`, output in `dist/`                            |
| Try the build    | `npm run preview:pages`, after a build                        |
| Simulator        | `npm run sim -- <command>`                                    |

The dev server runs on `127.0.0.1` rather than `localhost`, because Spotify only accepts loopback IP
addresses as plain-HTTP redirect URIs.

`npm run preview:pages` serves the production build at `http://127.0.0.1:4173/Spotmig/`, in a folder of its own as on
GitHub Pages. Signing in there needs that address as a second Redirect URI in your Spotify app.

The unit tests, in `tests/`, need no browser. No test needs an account or sends anything to Spotify: a fake Spotify
responds instead, and the browsers of the end-to-end tests cannot reach the internet.

### The end-to-end tests

The end-to-end tests, in `e2e/`, run in two browser engines of Playwright: Chromium, and WebKit, the engine of every
iPhone browser. Install both once with `npx playwright install chromium webkit`, and on a Linux without their libraries
with `npx playwright install --with-deps chromium webkit`, which asks for the administrator's password. The tests build
the app, serve it on port 4173, which must be free, and use the dev server on port 5173, which they start if it is not
running. To run them in one engine only, use `npm run test:e2e -- --project=webkit`.

`e2e/every-step.spec.ts` opens every step in both languages, 320, 390, 768 and 1440 px wide. It fails when something
needs horizontal scrolling, when a control is cut off, covered, without a name, hard to read or out of reach of the
keyboard, and when a touch target on a phone is smaller than 44 × 44 px. It saves a picture of each step at each width in
`test-results/pictures/`, to look at the design by eye. The next run replaces them.

WebKit cannot do these checks, so only Chromium runs them. Their tests have the tag `@chromium-only`:

- what the browser itself says about the manifest and about installing the app
- a fast scroll through a long list on a slow processor
- text of twice the size, set in the browser
- with my accounts, opening a job without a connection, and saving nothing from Spotify for offline use
- refusing to save a page of another build for offline use
- an update that waits while another tab finishes a sign-in

### The production build

The production build opens without a connection once it has been opened. Its service worker, in `src/sw`, saves only the
app's own files, in a cache named `spotmig:app:` and the id of the build, and deletes only its other caches that start
with `spotmig:`. It does not touch any other request, so nothing from Spotify and no address of a sign-in is saved.
`npm run build` gives it the list of files with the hash of each one, and it refuses a file with other contents. Files
that are missing, because another project under the same address deleted them, are saved again when the page opens.
The dev server has no service worker. While the browser is offline, the page says so, and a saved job can be seen but
not continued.

The build's page has a Content Security Policy, from `scripts/content-security-policy.ts`, so the browser lets it talk
only to Spotify. Requests go only to `api.spotify.com` and `accounts.spotify.com`. Images come only from the app, from
Spotify's image servers or from inside their own address, as the demo's covers do. Scripts and styles come only from the
app's own files, and plugins, forms and another base address are blocked. Code that needs anything else must change
that file. The dev server does not use the policy. GitHub Pages sends no rules of its own, so the policy is in the page,
and other sites can still show the page in a frame.

The app looks for a new build when it opens, and when it is shown again after more than an hour. A message then offers
to update, and the update reloads every open tab once. While a job runs in any tab, the update waits. A new build is
also used once every tab of the app is closed.

The build can be installed as an app: `public/` holds its manifest and icons. Where the browser offers installing, an
Install button appears in the header. On iPhone and iPad, instructions take its place. The `id` in the manifest is the
name of the project's folder, so a copy published under another name must change it.

### The page

The setup step explains how to create your own Spotify app and takes its Client ID. The Redirect URI it shows is always the
folder of the page, so `index.html`, `?` and `#` never change it. On `localhost` the page only links to the same page on
`127.0.0.1`. The Client ID is kept in `localStorage`, under `spotmig:client-id`. The Client Secret is never needed.

The connect step opens Spotify's own page for each account, with PKCE. The source account is asked only for permission to
read. The tokens are kept in `sessionStorage`, under `spotmig:tokens:SOURCE` and `spotmig:tokens:DESTINATION`, so a reload
keeps both sign-ins and closing the tab forgets them. The Client ID they use stays next to them, so changing it in
another tab does not touch them. A different Client ID forgets them too. Without a complete answer in
30 seconds, a request counts as a network error.

The job is kept in the IndexedDB database `spotmig`. When the page is loaded again, the job opens where it was: a
snapshot or a migration under way is paused and waits for _Resume_, and a finished one shows its result. _Discard_
forgets the job and keeps both sign-ins. What was already copied stays in the destination account. The Client ID
cannot be changed while there is a job. The page says so when a newer version of the app saved the job, which is then
left as it is, and when the browser cannot keep data.

When a sign-in fails, the page explains why and offers to try again. It never shows the text of an error that comes in
its address.

The page is in Spanish when that is the browser's preferred language, and in English otherwise. The language
chosen in its header is kept in `localStorage`, under `spotmig:language`. Every text is in both `src/i18n/english.ts`
and `src/i18n/spanish.ts`, and `npm run lint` fails when the Spanish one lacks a text.

With real accounts, a request with no answer is given up after 30 seconds, without counting the time that a phone keeps
the app stopped, and the migration then checks what was copied.

In the review, each playlist and category opens to show its entries. A list with thousands of rows keeps at most
100 of them in the page, and all its rows have the same height, so a long title is cut short with "…". The demo's
covers are drawings inside their own addresses, so showing them asks no server.

A job runs in one tab only. A second tab of the demo says that it is open elsewhere, and can be used once the first
is closed. The screen stays on while the snapshot or the migration runs.

When the snapshot starts, the app asks the browser to keep its data. If the browser refuses or cannot be asked, a
warning says that it may delete an unfinished job. It stays until it is closed, also after a reload, and then does not
come back for that job.

### Demo mode

`http://127.0.0.1:5173/?demo` opens the page in demo mode, with two demo accounts on a fake Spotify held in memory
that takes 600 ms to respond. It needs no account and sends nothing to Spotify. It keeps its job in its own IndexedDB
database, `spotmig:demo`, with what was copied to the destination account, so the demo also goes on after a reload.
Its accounts are then connected again by themselves. Discarding the job empties the destination account.

`?demo&problem=<name>` makes something go wrong:

| `problem=`            | What happens                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `same-account`        | Signs the same account in on both sides.                                                                                                                                                         |
| `changing`            | Changes the playlist "Focus" ("Everything" in the large library) every time it is read.                                                                                                          |
| `unavailable`         | Spotify refuses to read the podcasts.                                                                                                                                                            |
| `rate-limit`          | Limits the requests for 30 seconds, and then the migration goes on by itself.                                                                                                                    |
| `rate-limit-repeated` | Repeats a limit of 2 seconds until the engine gives up.                                                                                                                                          |
| `quota`               | Exhausts the quota for 60 seconds.                                                                                                                                                               |
| `quota-unknown`       | Exhausts the quota, and does not say for how long.                                                                                                                                               |
| `connection`          | Loses the connection.                                                                                                                                                                            |
| `forbidden`           | Refuses the destination account.                                                                                                                                                                 |
| `sign-in`             | Cancels the sign-in of the destination account. Signing in again ends it.                                                                                                                        |
| `suspended`           | Behaves like a phone that stops the app in the background: the add is applied, but its answer never comes. Leaving the page and coming back makes the migration check what was copied and go on. |
| `error`               | Refuses to create the second playlist, with status 400.                                                                                                                                          |
| `regional`            | The first 3 tracks of "Road trip" ("Everything") come back as other regional versions.                                                                                                           |
| `refused-item`        | Spotify refuses the entry at position 58 of "Road trip" ("Everything") until the failed items are retried.                                                                                       |
| `not-available`       | Leaves out two episodes, as if they were not available in the country of the destination account, also when they are retried. The large library has no episodes, so nothing changes there.       |
| `no-locks`            | Behaves like a browser that cannot keep a job in one tab, and warns to use only one.                                                                                                             |
| `no-wake-lock`        | Behaves like a browser that cannot keep the screen on.                                                                                                                                           |
| `no-persistence`      | The browser refuses to keep the data of an unfinished job. The normal demo asks nothing.                                                                                                         |
| `newer-job`           | Shows what the page says about a job that a newer version saved.                                                                                                                                 |
| `no-storage`          | Behaves like a browser that cannot keep data.                                                                                                                                                    |

Those from `rate-limit` to `suspended` start at the second add of the migration. From `quota` to `sign-in`, and with
`rate-limit-repeated` and `error`, the migration stops, and the page says why. Signing in again ends `sign-in`, and
resuming ends the others. `regional`, `refused-item` and
`not-available` do not stop it, and show in the result. A problem that strikes at one moment does not strike the same job
again after a reload.

`?demo&library=large` has another library, with one playlist of 5,000 entries and 3,000 liked songs, and responds in
20 ms. It has its own job, in `spotmig:demo:large`, and can be joined with a problem. An unknown problem or library is
named on the page, and the demo does not start. The review shows the same figures as `npm run sim -- plan` for the same
choices, and the migration the same as `npm run sim -- migrate --progress`.

### The simulator

The simulator runs the migration engine against a fake Spotify held in memory, with simulated time, so
it needs no account. Its commands:

- `snapshot` reads the demo library and lists its playlists and library categories. `--show "<playlist>"` prints every entry of
  one playlist, and `--log-requests` prints each request. `--change-during-read "<playlist>"` changes a
  playlist while it is read, as many times as `--changes <n>` says (once by default).
  `--interrupt-at <n>` stops after the n-th request and continues with a fresh engine, and
  `--interrupt-during-wait` does the same halfway through the first wait. `--resume-after <s>` resumes a
  paused snapshot that many simulated seconds later, and is refused before the time Spotify gave.
  `--unavailable <podcasts|episodes|audiobooks>:<403|404>` makes Spotify refuse one category, and
  `--export <file>` writes the whole snapshot as JSON, replacing the file if it exists.
- `plan` prints what a migration would copy and skip, how many requests it would need, and which playlist
  to try first, without writing anything. `--select <list>` chooses what to migrate: `playlists`,
  `playlists:"<name>"`, `liked`, `albums`, `artists`, `followed`, `podcasts`, `episodes`, `audiobooks`,
  `library` (everything except playlists), `all` (the default) or `none`, separated by commas. A
  playlist name that contains a comma needs its quotes: `--select 'playlists:"Rock, pop"'`.
  `--log-requests`, `--change-during-read`, `--changes` and `--unavailable` work as in `snapshot`.
- `migrate` copies the selected owned playlists into an empty DESTINATION account, in exact order, and prints
  how many entries of each one were copied and skipped. Each copy is then read back and compared with the
  snapshot, and a second line says how many entries match.
  Then it saves the selected library categories, oldest items first, and prints how many items of each one
  were saved, skipped and failed.
  `--select <list>` works as in `plan`, and `--then-select <list>` runs a second job that copies only what
  the first one did not. `--show-destination "<playlist>"` prints the copies with that name,
  and `--show-destination library` counts what each category has in DESTINATION.
  `--log-requests`, `--change-during-read`, `--changes` and `--unavailable` work as in `snapshot`.
  Three options change a copy just before it is read back, to see what the comparison says:
  `--regional "<playlist>":<n>` turns its first tracks into other regional versions,
  `--corrupt-destination "<playlist>":<position>` replaces the entry copied from that position, and
  `--add-to-destination "<playlist>"` adds a track at the end.
  `--liked-order exact` saves Liked Songs one by one, at least 1.1 s apart, so that each one gets its own date
  and they keep their order; `fast`, the default, saves 40 at a time and keeps it only roughly.
  `--not-in-destination <podcasts|episodes|audiobooks>:<n>` leaves the first items of that category unsaved,
  as Spotify does with what is not available in the account's country.
  `--interrupt-at <selector>` stops after that request and continues with a fresh engine, and
  `--edit-destination "<playlist>"` adds a track to that copy meanwhile, as if somebody had edited it.
  A job with an edited copy ends as `State: waiting-for-choice`, with the playlist's name. `--on-edited skip`
  leaves every edited copy as it is, and `--on-edited fresh-copy` makes a new one from the start.
  `--pause-at <selector>` pauses the job as the user would, while that request is on its way, and
  `--then-resume` continues it. `--resume-after <s>` continues a job that paused, as in `snapshot`.
  `--destination-has "<name>"` gives DESTINATION an empty playlist of that name before the job starts.
  `--reject-item "<playlist>":<position>` makes Spotify refuse every add to that playlist which holds the item at
  that position, and `--reject-item <category>:<position>` every save of that category which holds it. The
  categories have the same names as in `--select`, and positions start at 0.
  `--then-retry-failed` tries the failed items of the last job again once it has finished, and prints the lines
  of their playlists and categories again. `--accept-on-retry` makes Spotify accept the refused item by then.
  `--report` prints the final report of each job that ends, and `--report-json <file>` writes it as JSON. After
  a retry a new report is printed, and the file is replaced.
  `--dump-storage` prints the stored records at the interruption, or at the end when there is none, and
  `--discard` discards the job at the interruption and ends the run there. `--seed-newer-job` starts with a job
  that a newer version of the app saved. These three need `--store indexeddb`.
- `interrupt-everywhere` migrates the whole demo library once for each request and mode: it stops at that
  request, either before Spotify applies it or before its response arrives, continues with a fresh engine, and
  compares DESTINATION with an uninterrupted run. It prints every run that differs. `--store indexeddb` works
  here too.
- `resume-older-jobs` resumes the saved job of each version of the stored data with today's code, and compares
  DESTINATION with an uninterrupted run. It prints one line for each version, with the first difference if
  there is one.
- `save-interrupted-job` writes the saved job of today's version again.
  [When the stored data changes](#when-the-stored-data-changes) says when to use it.
- `forbidden` tries the requests the app must never make and prints how each one is refused.
- `refresh-race` asks twice at the same moment for an expired access token, and shows that only one refresh
  is sent.

`snapshot`, `plan` and `migrate` can also be told that a request fails. `<selector>` is the number of the
request in the log, or `create:<n>`, `add:<n>` or `save:<n>` for the n-th playlist creation, add or library
save, `add:"<playlist>":<n>` for the n-th add to that playlist, or `retry:<n>` for the n-th write of the retry:

- `--rate-limit-at <selector>` answers with a rate limit, and `--quota-at <selector>` with an exhausted quota.
  `--retry-after <s>` adds the waiting time Spotify may give.
- `--inject <status|network>:<selector>` answers with that HTTP status, or as if the network were down.
- `--lose-response-at <selector>` lets Spotify apply the request but loses its response, and
  `--fail-before-apply-at <selector>` drops the connection before the request arrives.
  `--suspend-at <selector>` loses the response too, as when a phone freezes the app during the request.
  `--partial-apply-at <selector>:<k>`, for adds only, drops it after the first `k` items were added.
- `--times <n>` repeats a rate limit or an injected error, and `--gap <ms>` changes the time between requests,
  100 ms by default.

`--progress`, in the same three commands, prints a line each time the progress or the state of the job changes.
`--store indexeddb` keeps the job in IndexedDB, as the browser does, instead of in memory (`--store memory`, the
default). The database lives in memory too and disappears when the command ends.

The same three commands have options for the sign-ins and the accounts:

- `--expire-at <selector>[,<selector>…]` makes Spotify refuse the token of those requests, and `--rotate` makes
  every refresh return a new refresh token, so that the old one stops working.
- `--invalid-grant <source|destination>` refuses that account's tokens from its first request after `/me`, so
  that it has to sign in again.
- `--refresh-error <status|network>:<n>` makes the first `n` refreshes fail.
- `--dump-tokens` prints which tokens each account has at the end, never their values.
- `--same-account` signs DESTINATION in with SOURCE's account, in `snapshot`, `plan` and `migrate`.
- `--resume-as <source|destination>:other` makes that account sign in as somebody else when `snapshot`
  or `migrate` continues, and with the right account after the refusal. It needs another option that makes the
  job continue, such as `--interrupt-at` or `--resume-after`.

### When the stored data changes

A new version of the app must finish a job that an older one started. `scripts/sim/saved-jobs` therefore keeps one
file for each version of the stored data (`SCHEMA_VERSION`): the type of every stored record, and the records of a
demo job that stopped halfway through "Road trip", with the writes its DESTINATION had received. When the type of a
stored record changes, `npm run test:unit` fails and names the record. Before the first release,
`save-interrupted-job` may then replace the file of version 1. After it, the files of earlier versions never change:
the change needs a new `SCHEMA_VERSION`, code that upgrades the older records, and a new file from
`save-interrupted-job`. The saved jobs copy the usual demo library, so from then on its content stays the same too:
new demo content goes in another library, as the large one does.

### How the engine works

The progress of a migration counts entries: the job line adds up its steps, and each playlist and library
category is a step. An entry counts as migrated once its write is confirmed, and the skipped ones count when
their step is done. If a later check does not find an entry, it moves from migrated to failed, so the percentage
stays the same. The figures are stored with the job, and a step never shows fewer processed entries than before:
a fresh copy of an edited playlist only counts again when it passes what the first copy had. The percentage is
rounded down, so 100% means that everything was processed; a job with nothing to do is at 100% from the start,
and one that waits for a choice about a playlist already copied in full can be at 100% too. A retry adds the
failed playlists and categories of earlier jobs to its figures. Playlists that kept changing while they were
read are not copied, so they are not counted.

The snapshot has its own progress, in lines that start with `Snapshot:`. It counts the owned playlists and the
library categories that were read.

A request is sent at most 5 times. Reads are sent again after a rate limit, a network error or a `5xx`. A write
is simply sent again only after a rate limit, because in the other cases Spotify may already have applied it;
what the engine does then depends on the write, as described below. When a request cannot go on, the job pauses
and the last line says why, for example `State: paused-connection`.

Creating a playlist: the engine looks for an empty playlist of that name which belongs to DESTINATION, was not
there before the job, and is not already a copy. It uses that one, or creates it again if there is none.

Saving to the library: the same items are sent again, because saving them twice changes nothing.

Adding entries to a playlist: each batch is stored before it is sent. After a network error or a `5xx`, or when
a job continues, the engine first reads how many entries the playlist has, which the log shows as `total 200`.
It then sends the batch again, only the rest of it, or nothing. Any other number, or a part that is not the
start of the batch, means that somebody edited the playlist: it stops with `edited-in-destination`, and nothing
in it is deleted or overwritten.

A batch can also be refused because of one item in it, with a `4xx` other than `401`, `403` and `429`. The engine
then sends its two halves, one after the other, and splits a refused half again, until the refused item is
alone. That item fails as `rejected-by-spotify`, with the status, and all the others are copied in their order.
In a playlist it leaves a gap, which the comparison names instead of calling the later entries different. A
playlist that cannot be created still pauses the job.

A retry saves the failed library items again, and inserts each refused playlist entry at its own place. Before
that, the engine reads how many entries the copy has, and after an uncertain insertion it reads them again. The
same number means that the entry is missing, and one more, with the right item in that place, that it is there.
Anything else means that somebody edited the playlist, so nothing is inserted. Entries that differ, and copies
that were edited, are never retried.

The final report says, for each playlist and category of the job, how many entries were migrated, skipped and
failed, and lists every entry that was not migrated with its position in SOURCE, its name and its reason. It is
made from what the engine stored, so its counts always match the entries it lists. It also has the totals of the
job, and for each copied playlist how many entries match and how many are the same track in another regional
version. The page shows it as the result and downloads it as `spotmig-report-<date>.json`, where positions start
at 0, while on the page they start at 1. There is a report only once the job has ended: a job that is paused or
waits for a choice has none. A playlist that somebody edited carries the choice made, and after a fresh copy the
report says that the edited one is still there. A retry is offered only when it would try something again, also
for items that failed in an earlier job. Two notes are always there, because the engine cannot do either: the
listening progress of podcasts is not transferred, and the app's access has to be removed from both accounts by
hand.

A job can have several runs on the same snapshot. From the result, the page goes back to the review to migrate
the rest: what an earlier run processed says "Done" there and cannot be chosen again, and the totals, the
progress and the result cover only the new run. Once it starts, the failed items of the earlier runs can no longer
be retried in the page, and the review has no way back to the result, so it warns about them first. The button
is there only while something is left to migrate. A new snapshot needs a new job, and the page deletes the stored
one first, also after a warning: the engine then no longer knows what was copied, and would copy it again. Both
accounts stay connected.

A job can stop at any request and continue from the last write that was confirmed. When the user pauses it, the
request on its way finishes first, and so does the check after an uncertain write; then nothing more is sent.

The job is stored in the IndexedDB database `spotmig`, so it is still there after a reload or a closed tab. Every
key starts with `spotmig:`, and every record carries the version of its format as `schemaVersion`. A job that a
newer version of the app saved is refused with `saved-by-newer-version` before any request, and left as it is.
Access and refresh tokens are never stored there. Discarding a job deletes only these records: what was already
copied stays in DESTINATION.

An access token lasts one hour. The engine refreshes it when it expires, or when Spotify refuses it with a
`401`; then it sends the request once more, which does not count toward the 5 times. With `--log-requests`, a
line such as `refresh  200 ms  SOURCE, refresh token 1  200` shows each refresh, never the token itself. When a
token cannot be refreshed, the job pauses with `State: sign-in-needed` and the account's role.

A job copies between two different accounts, and always the same two. When it starts, it asks Spotify who SOURCE
and DESTINATION are (`GET /me`), stops with `Job refused` if they are the same account, and stores both ids and names.
When it continues after an interruption or a pause, it compares them again before it reads anything else, and
stops with `Resume refused` if one of them is somebody else; signing in with the right account continues the
job. Each id is kept with the account's tokens, so `/me` is read once for each sign-in.

### No comments in the code

The code has no comments: names, types and small functions explain it, and any other reasoning goes in
this file. `npm run lint` fails on a comment in any `.ts`, `.js`, `.mjs`, `.cjs`, `.json`, `.css` or
`.html` file and prints where it is. Other file types are not checked, and `.github/workflows/` is
exempt.

## License

[MIT](LICENSE)
