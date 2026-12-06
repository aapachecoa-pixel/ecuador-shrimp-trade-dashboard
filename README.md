# Ecuador Shrimp Trade Dashboard

Interactive research dashboard for Ecuador’s frozen shrimp and prawn exports (HS 030617) and a hypothetical Santa Priscila volume expansion. The interface is in English and the bundled workbook covers 2022–2025.

[Open the presentation dashboard](https://aapachecoa-pixel.github.io/ecuador-shrimp-trade-dashboard/#/overview). The QR code in Overview opens this site on phones. Visitors can use the charts, filters, scenario controls and public workbook without signing in.

## Run locally

Use Node.js 22.16 or later. Open a terminal in the folder containing `package.json` and run:

```powershell
npm ci
npm run dev
```

Open [Overview](http://127.0.0.1:5173/#/overview). Once the dependencies are installed, the local dashboard runs offline, including the workbook and typeface.

## Build and preview

```powershell
npm run build
npm run preview
```

Open [the production preview](http://127.0.0.1:4173/#/overview). The build output is in `dist/`; serve this folder over HTTP. The preview uses loopback by default.

### Open from a phone

The QR code on **Overview** points to the app’s network or published address. To serve it from your computer, confirm its current Wi-Fi IPv4 address with `ipconfig`. Set `VITE_DASHBOARD_SHARE_URL` in `.env.local` to that address on port 4174, then rebuild and start the network preview alongside the loopback preview.

```powershell
npm run build
npx vite preview --host <wifi-ipv4-address> --port 4174 --strictPort
```

Keep the preview running and join the same Wi-Fi on the phone before scanning. If the computer’s IP changes, update the URL and use the new address for both the preview and the QR. The network preview starts with the bundled workbook. Keep using the loopback preview for the existing local Google OAuth client.

## Refresh the data

### Publish updates on GitHub

The site is served from the `docs/` folder on the `main` branch. To change the published default workbook or the application, update the corresponding files, then run:

```powershell
npm ci
npm test
npm run build:pages
```

Commit the source changes and the updated `docs/` together and push to `main`. GitHub Pages publishes the new build. You can check its status under **Actions** or **Settings → Pages**. Keep the `docs/.nojekyll` file. Only place data intended for public access in `public/` or `docs/`.

Select **Load another workbook** to use a new `.xlsx` in the current app session. Files are read in the browser. Missing sheets, missing fields and invalid values are reported before the app switches files. The **Download dataset (.xlsx)** button in **Data & Sources** saves the active file under its original name with its original bytes.

To change what loads on startup, replace `public/data/Ecuador_Shrimp_Master_Dataset_2022-2025.xlsx` with the compatible workbook under that same filename, then rebuild for production. The bundled file is the supplied project workbook. No external company financial file is bundled. The trade year and scenario base year are independent. A page reload restores the bundled file and its defaults.

- Trade CSV includes the selected year’s individual export destinations and the selected market’s covered World, Ecuador and ranked supplier import rows. FOB and CIF perspectives have explicit units and denominators.
- Scenario CSV includes the selected base year, affected markets, volume growth, price decline, exposed share, revenue results and break-even result. Percentage fields use the 0–100 scale.

### Live Google Sheets

The [project Google Sheet](https://docs.google.com/spreadsheets/d/1XXvPrawFzFz5C05bwgKpWkL9afRsJiQf0fdJT6d7mJY/edit) is prefilled in the dashboard. Open **Google Sheets**, then select **Connect Google Sheets** and use a Google account with access to the spreadsheet. The GitHub Pages build includes the public OAuth client ID. Edit numbers in Google Sheets using your editor account. Each dashboard session connected to the Sheet picks up the changes live. Visitors using the bundled workbook see an updated default when a new workbook is published.

To move to another host or Google Cloud project, enable the Google Sheets API and configure the OAuth consent screen. Under **Clients**, register a **Web application** and add the dashboard’s origin to **Authorized JavaScript origins**, including the port if applicable and leaving out any path. For GitHub Pages the origin is `https://aapachecoa-pixel.github.io`. For local builds, set `VITE_GOOGLE_CLIENT_ID` in `.env.local` or enter the ID in the dashboard. If the Google Cloud project is in testing mode, add the account as a test user. The browser uses the client ID and read-only access. [Google’s OAuth setup guide](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

The dashboard checks for edits about every five seconds while visible and checks again when you return to its tab. Existing filters stay selected if the new data still covers those choices. For example, editing the 2025 world FOB value in **Annual Trade!C5** changes the total, chart and year-over-year result. The scenario follows the China and U.S. share fields in **Annual Trade** and its own editable inputs. Each tab keeps its original role as documented in **Data & Sources**.

The last valid dataset remains visible if a sheet changes to an invalid structure or the network drops. Reconnect when Google authorization expires. **Download snapshot (.xlsx)** saves the validated values from the dashboard’s eleven tabs. Uploading a compatible local workbook switches the dashboard back to local data.

## Verify

```powershell
npm test
npm run build
# Leave the dev server running in a separate terminal.
npm run test:browser
```

The browser tests use a locally installed Chrome, Chromium or Edge. Set `BROWSER_PATH` to its executable if needed. To test the production preview, use `$env:DASHBOARD_URL = "http://127.0.0.1:4173/"` before the browser command. The test writes [D1 Overview](appendix-d/D1-Overview.png) and [D2 Scenario Lab](appendix-d/D2-Scenario-Lab.png). The Scenario Lab image shows the common 25% downside shock.
