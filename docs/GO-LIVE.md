# Going live

The apps now depend on the server functions in `/api`. Follow these steps in order. Steps 1 to 4 need the project owner, because they involve secret keys. Never paste a key into a chat, an issue or the code.

## 1. Firebase service account (required)
Orders cannot be placed without this.
1. Firebase console → Project settings → Service accounts → **Generate new private key**. A `.json` file downloads.
2. Vercel → `khetflow-website` → Settings → Environment Variables → add `FIREBASE_SERVICE_ACCOUNT` (Production, Secret). Paste the whole file content as the value.
3. Delete the downloaded file.

## 2. Razorpay test mode (for "Pay now")
Until this is set, buyers see only pay on delivery.
1. Create an account at razorpay.com and stay in **Test Mode**.
2. Account & Settings → API Keys → generate. Add `RAZORPAY_KEY_ID` (starts with `rzp_test_`) and `RAZORPAY_KEY_SECRET` in Vercel.
3. Webhooks → add `https://khetflow.com/api/razorpay-webhook`, event `payment.captured`. Choose a long random secret and add the same value in Vercel as `RAZORPAY_WEBHOOK_SECRET`.

Real payments need Razorpay KYC and live keys. Holding money for farmers also needs Razorpay's approval for a marketplace product such as Route.

## 3. Official mandi prices
Until this is set, prices are labelled "Reference rates".
1. Register at data.gov.in and copy the API key from My Account.
2. Add `DATA_GOV_API_KEY` in Vercel.

## 4. First admin
1. Open the admin portal and note the ID it shows after you log in with a Firebase account.
2. Firestore → collection `admins` → document with that ID → field `name` (string).

## 5. Release
Do this together, at a quiet hour. The new database rules stop the old apps from placing orders, and the new apps need the new functions.

```bash
vercel deploy --prod
```
```bash
firebase hosting:sites:create khetflow-admin --project khetflow-38a6e
```
```bash
npm run build:all
```
```bash
firebase deploy --only firestore:rules,hosting --project khetflow-38a6e
```

New listings must be in whole sacks, so the rules and the apps go live in the same command. Then open the admin portal → System → **Upgrade old data**, and check that every service shows the state you expect.

If the name `khetflow-admin` is taken, choose another one and change it in `.firebaserc` and in `SITES` in `api/_lib/server.js`.

## Free plan limits
| Service | Limit | What happens at the limit |
|---|---|---|
| Groq voice | 100 requests a day for each of two speech models | Voice falls back to the phone's own speech recognition |
| Groq grading | 100 photos a day | KhetFlow's own grader goes on alone, without the second opinion |
| Heap photos | 400 photos a day for each farmer, about 65 sacks | The farmer goes on the next day |
| Firestore Spark | 50,000 reads and 20,000 writes a day | The apps stop until the next day |
| Live trucks | About 13 drivers sharing their place all day use up the free Firestore writes | See the line above |
| Road services | Two free public services, without a promise that they are up | The app says that the road could not be loaded, and tries again |
| Vercel Hobby | For personal, non-commercial use | A real business needs the Pro plan |

## Buses
The Assam gazette of 9 August 2024 lets passenger buses carry goods with a licence from the State Transport Authority (₹1,00,000 a year), with nothing on the roof, goods up to 10% of the registered laden weight, and an E-way bill or a similar paper. Please check with the authority whether this has changed before the first real bus. An admin approves each bus in **People → Buses to check**.

## Demo switch
Admin portal → **System** → *Photo of single pieces*. Leave it off for real selling.

## Testing on your computer
```bash
npm run emulators
```
```bash
npm run dev:api
```
```bash
npm test
```
To open a portal with test data: `VITE_USE_EMULATORS=1 VITE_FIREBASE_PROJECT_ID=demo-khetflow npm run dev:farmer`
