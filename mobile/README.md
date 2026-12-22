# SnapSolve for iPhone

The iOS app is built with React Native and Expo SDK 58. It uses the native camera, iOS photo picker, Keychain and local storage. It contacts Google Gemini directly over HTTPS, independent of the hosted site. AI answers need internet access.

## Try it from Windows

1. Install [Expo Go on your iPhone](https://apps.apple.com/app/expo-go/id982107779). Sign in to Expo Go or [create a free Expo account](https://expo.dev/signup). This project targets the SDK 58 release and iOS 16.4 or newer.
2. On the PC, install [Node.js 24 LTS](https://nodejs.org/en/download) with npm. [Download StudyAi](https://github.com/SushantBaarna/StudyAi/archive/refs/heads/main.zip) and choose **Extract All**. Keep the full folder together, since the app shares files in `src` and `public` with the web version.
3. Connect both devices to the same trusted Wi-Fi. Double-click **Start iPhone.cmd** at the root of the extracted folder. It installs dependencies on first use and checks your Expo CLI account. If prompted, sign in through your PC browser with the **same Expo account** as on the phone. Check the username shown in the terminal before scanning. The first run takes longer. If Windows asks about network access, choose only your trusted private network.
4. Scan the QR code with the iPhone Camera and tap the Expo Go banner. Allow Local Network access when requested. Keep the PC window open while testing. Close it with Ctrl+C when finished.
5. Tap **Connect Gemini**, choose a model, and paste your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). The key is verified against the selected model when saved. Allow camera access. Tap the shutter once per photo, or choose multiple photos from the library. There is no send button.

You can also run the following from the repository root in PowerShell if you prefer to skip the launcher.

```powershell
cd mobile
npm.cmd ci
npx.cmd expo login
npx.cmd expo whoami
npm.cmd start -- --lan --no-dev --minify --clear
```

### If Expo Go says you need to be signed in

The “iOS Bundled” message only confirms the app code was prepared. Expo Go checks sign-in separately.

1. Stop the running launcher with Ctrl+C. Open Expo Go on your iPhone and sign in.
2. In Windows File Explorer, open the extracted `mobile` folder, type `cmd` in the address bar and press Enter.
3. Run `npx expo login` and complete the browser sign-in. Run `npx expo whoami` to verify the username. If a different account is active, run `npx expo logout` and repeat the login with the correct account.
4. Restart **Start iPhone.cmd** and scan the fresh QR code. No reinstall or Apple Developer membership is needed for Expo Go.

If the QR code does not connect, check that the PC and phone can reach each other on the private network. Guest Wi-Fi can isolate devices. If the App Store has moved on from SDK 58, Expo Go may require an SDK upgrade. The Windows launcher uses Expo Go as a host. It does not install a separately signed app.

## Use the camera

- A photo starts processing immediately. The shutter becomes available after the hardware finishes capturing. Four AI requests can run at once and further photos queue in capture order. Keep the app in the foreground while requests are active. iOS can suspend work when locked or when switching apps.
- A short topic and a question number identify each answer. Two or more choices also appear in a horizontal answer key. Tap a heading to see the explanation. Copy an individual solution or select **Copy all**. Use the expand icon to read code with more space.
- The gear opens model and search settings. **Off** (default) gives the fastest response and works on the free Gemini API tier. **Auto** lets Gemini decide when to search (requires billing or claimed AI Pro credits in AI Studio). **Always** asks Gemini to search. Retry a failed shot with the current settings.
- Keys are user-supplied, kept in the iOS Keychain on this device, and sent only to the selected provider. Use your own trusted build, a restricted key with usage limits, and a trusted network. Never put keys in source, commits, chat, or the QR code. API access and search may cost money. Use **Remove key** in Settings to forget a key. Keychain items may survive an uninstall.
- Captures are resized to a maximum edge of 1800 pixels. Successful shots are removed from the app cache. Failed shots are kept temporarily for retry. Clearing the list cancels pending work, clears saved history, and removes temporary copies where possible. It does not delete originals from Photos or reverse billed requests. Saved history contains the last 100 completed photo results and source links. It contains no photos or API keys. Provider retention policies apply.

## Install a separately signed app without a Mac

A standalone iOS build needs Apple signing. For TestFlight from Windows, use your own [Apple Developer Program membership](https://developer.apple.com/programs/) and [Expo account](https://expo.dev/signup). Enrollment and cloud build usage may incur charges. No signing identity, developer credentials, or Expo project ID are included.

1. Clone this repository with Git for Windows. In the `mobile` directory run the commands below, linking the project to your Expo account when prompted. Use a unique bundle ID you control in `app.json` if the default is taken. The repository root must be present when uploading to EAS.
2. Register the same bundle ID with Apple. Create the corresponding app in App Store Connect and select that app when submitting. Follow Expo's [iOS build guide](https://docs.expo.dev/build/setup/) and [iOS submission guide](https://docs.expo.dev/submit/ios/).
3. After processing, add your account to an internal TestFlight group, make the build available to that group, and install it using [TestFlight](https://apps.apple.com/app/testflight/id899247664). TestFlight builds expire after 90 days. The signed app runs without the PC. It has its own storage, so enter your key again.

```powershell
cd mobile
npm.cmd ci
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init
npx.cmd eas-cli@latest build --platform ios --profile production
npx.cmd eas-cli@latest submit --platform ios --latest
```

The `preview` profile is available for [internal distribution](https://docs.expo.dev/build/internal-distribution/). It requires a registered device and an Apple Developer membership. If you only have an iPhone and no development setup, the hosted web app can be added directly in Safari through **Share → Add to Home Screen**.

## Development checks

From `mobile`, run `npm ci`, `npm test`, `npm run typecheck`, `npx expo-doctor` and `npm run bundle`. The tests simulate camera inputs and provider responses. `npx expo prebuild --platform ios --no-install` generates the native Xcode project. The JavaScript export by itself is not a signed iOS installer.
