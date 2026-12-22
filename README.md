# SnapSolve

**iPhone app** · [Windows setup and standalone iOS builds](mobile/README.md)

## Web version

SnapSolve is a private mobile web app for solving photographed questions with OpenAI or Gemini. It uses a persistent camera view, parallel requests and a running answer list. It can also import several photos at once.

## Use it on a phone

1. Open the private site in Safari or Chrome while signed in to the owner's account. Add it to the Home Screen from the browser menu for standalone use.
2. Tap **Connect AI**. Choose OpenAI or Gemini and select a model. Enter a provider API key in the app if the server does not have one configured. A ChatGPT or Gemini consumer subscription alone does not provide API access. Check the provider's API charges and usage limits.
3. Allow camera access and tap the shutter for each photo. Aim for a sharp, well-lit question with all options in view. Every shot is sent automatically. Keep this screen open while answers arrive. The gallery also accepts multiple images.
4. Read results in capture order. Tap a question heading for the explanation and available web sources. The compact key appears after three answered multiple-choice questions. Tap a letter there to jump to that question. Use the expand control on a phone for longer code, or **Copy all** for a single list.
5. Use Settings to change provider, model or search mode. Auto requests search when needed. The always option requires the search tool on OpenAI and asks Gemini to use Google Search. Providers can decline to search. Off skips the web tool. Web search can add latency and fees.

When a key is missing, the app starts with interactive samples. Sample answers are included with the app. They do not use API credits. A real camera capture or import clears the examples. If camera access fails, use the system camera or import a photo.

## Privacy and limits

- A temporary key is held in page memory, validated by the private backend with the selected model endpoint, then sent with photo requests to that backend. It is dropped on disconnect or reload. Only the chosen provider receives the image and its key. The optional server keys are never sent to the browser.
- Photos are re-encoded to JPEG on the device, up to 1800 pixels on the longest edge. The app does not keep a server-side photo or answer database. Completed photos are released. Failed photos remain available in the open page for retry. Refreshing the page clears the session. Model and search preferences are saved on the device.
- The provider's own data handling rules apply. OpenAI requests set store to false. The app can ask a provider to use web search, which can send relevant terms to search services. Avoid sensitive images.
- The queue allows four simultaneous requests. More captures wait in memory without blocking the shutter. A sleeping phone or a backgrounded browser can suspend camera or network activity. Clearing a session stops local work but cannot undo upstream usage. Verify important results.
- Use a private HTTPS origin for camera access. Do not publish a server with your API keys without appropriate access controls.

## Local development

Use Node.js 22.13+ and run `npm start`. The default address is `http://127.0.0.1:3000`. The local wrapper is for the developer's own computer and does not authenticate requests. No dependencies are needed to run the app. The private hosted Worker requires a signed-in Sites user.

Optional local secrets go in an untracked `.env` file. The names are listed in `.env.example`. The app accepts either or both providers. Use only the host's secret management for hosted keys. Keep the site owner-only.

`npm test` runs the provider and queue tests using in-memory responses. For a DOM interaction test, run `npm ci` and `npm run test:ui`. The tests never use paid services or a physical camera. `npm run build` emits a self-contained Worker in `dist/server/index.js` and copies the Sites hosting manifest.

The interface uses Manrope. Its license is in `public/manrope-license.txt`.
