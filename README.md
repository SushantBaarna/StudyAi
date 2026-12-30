# SnapSolve

**iPhone app** · [Windows setup and standalone iOS builds](mobile/README.md)

## Web version

SnapSolve is a private mobile web app for solving photographed questions with Google Gemini. It uses a persistent camera view, parallel requests and a running answer list. It can also import several photos at once.

## Use it on a phone

1. Open the private site in Safari or Chrome while signed in to the owner's account. Add it to the Home Screen from the browser menu for standalone use.
2. Tap **Connect Gemini**, select a Gemini model, and enter your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) if the server does not have `GEMINI_API_KEY` configured. If you have a **Google AI Pro** subscription, you can claim its included monthly Google Cloud credits in AI Studio and use them with your API key. Check Google's API pricing and usage limits.
3. Allow camera access and tap the shutter for each photo. Aim for a sharp, well-lit question with all options in view. Every shot is sent automatically. Keep this screen open while answers arrive. The gallery also accepts multiple images.
4. Read results in capture order. Tap a question heading for the explanation and available web sources. The compact key appears after three answered multiple-choice questions. Tap a letter there to jump to that question. Use the expand control on a phone for longer code, or **Copy all** for a single list.
5. Use Settings to change the Gemini model or search mode. **Auto** searches when needed. **Always** asks Gemini to use Google Search. **Off** skips web search for the fastest response. Web search can add latency and fees.

When a key is missing, the app starts with interactive samples. Sample answers are included with the app. They do not use API credits. A real camera capture or import clears the examples. If camera access fails, use the system camera or import a photo.

## Privacy and limits

- A temporary key is held in page memory, validated by the private backend with the selected Gemini model endpoint, then sent with photo requests to that backend. It is dropped on disconnect or reload. Only Google Gemini receives the image and its key. The optional server key is never sent to the browser.
- Photos are re-encoded to JPEG on the device, up to 1800 pixels on the longest edge. The app does not keep a server-side photo or answer database. Completed photos are released. Failed photos remain available in the open page for retry. Refreshing the page clears the session. Model and search preferences are saved on the device.
- Google's own data handling rules apply. The app can ask Gemini to use Google Search, which can send relevant terms to search services. Avoid sensitive images.
- The queue allows four simultaneous requests. More captures wait in memory without blocking the shutter. A sleeping phone or a backgrounded browser can suspend camera or network activity. Clearing a session stops local work but cannot undo upstream usage. Verify important results.
- Use a private HTTPS origin for camera access. Do not publish a server with your API keys without appropriate access controls.

## Local development

Use Node.js 22.13+ and run `npm start`. The default address is `http://127.0.0.1:3000`. The local wrapper is for the developer's own computer and does not authenticate requests. No dependencies are needed to run the app. The private hosted Worker requires a signed-in Sites user.

Optional local secrets go in an untracked `.env` file (`GEMINI_API_KEY=...`), listed in `.env.example`. Use only the host's secret management for hosted keys. Keep the site owner-only.

`npm test` runs the provider and queue tests using in-memory responses. For a DOM interaction test, run `npm ci` and `npm run test:ui`. The tests never use paid services or a physical camera. `npm run build` emits a self-contained Worker in `dist/server/index.js` and copies the Sites hosting manifest.

The interface uses Manrope. Its license is in `public/manrope-license.txt`.
