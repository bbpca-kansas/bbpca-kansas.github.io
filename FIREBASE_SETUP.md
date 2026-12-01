# 2027 priority polls: Firebase setup

The poll page is a static GitHub Pages site. Firestore stores the shared counts;
until setup is complete, the page explicitly reports that voting is unavailable.
Firebase may charge for usage beyond its free allowances: review its current
pricing and set budget alerts. This project uses anonymous authentication, so
also review Firebase Authentication's current limits and pricing.

## 1. Create a Firebase project

1. Open the [Firebase console](https://console.firebase.google.com/) and create
   a project for BBPCA. Follow the prompts; Analytics is optional.
2. In **Authentication**, open **Sign-in method** and enable both **Anonymous**
   and **Email/Password**. Keep public email/password sign-up out of the site.
3. Under **Authentication > Settings > Authorized domains**, ensure
   `bbpca-kansas.github.io` is authorized. Add `localhost` only for local testing.
4. In **Authentication > Users**, add an email/password account for each
   trusted volunteer administrator. Record each user's UID from this screen.
   Never commit passwords or service account credentials to this repository.

## 2. Create the database

In **Build > Firestore Database**, create a database in a suitable region. Choose
production mode, not unrestricted test mode. Firestore locations are difficult
to change later. Do not publish the page with open write rules.

## 3. Obtain the web configuration

In **Project settings > General**, register a web app (`</>`), then copy its
`firebaseConfig` values. These identify the project and are public in a web app;
security comes from Authentication and Firestore rules, not hiding these values.
Do not use a service account key or an administrator's password.

## 4. Update the website configuration

In `firebase-config.js`, fill in `apiKey`, `authDomain`, `projectId`, and `appId`
from the web app. Additional Firebase configuration fields may be included if
needed. Save the file. The page loads the Firebase web SDK from Google's CDN
only after these values are supplied.

## 5. Initialize the four poll documents

In Firestore's **Data** tab, create the collection `priorityPolls` and these
four document IDs: `week1`, `week2`, `week3`, `week4`. Create all nine fields
below in **each** document as Firestore **number** values (whole numbers, not
strings); use zero initially or the actual previously recorded counts:

```text
option1Website: 0      option2Website: 0      option3Website: 0
option1Facebook: 0     option2Facebook: 0     option3Facebook: 0
option1Instagram: 0    option2Instagram: 0    option3Instagram: 0
```

The option numbers follow the choices shown on the corresponding week. The
page requires all four documents and all nine fields. Counts must be whole
numbers from 0 through 1,000,000,000. Initialize via the Firebase console, which
uses your project's administrative access; client-side creation is prohibited.

## 6. Publish the security rules

Open `firestore.rules`. Replace `REPLACE_WITH_ADMIN_UID` with an administrator's
Firebase Authentication UID. To allow multiple administrators, add each UID
as another quoted list item, separated by commas. Paste the complete file into
Firestore's **Rules** tab and publish. Keep the repository copy in sync.

Public reads are allowed. Anonymous users can increment exactly one website
counter by one; only the listed email/password administrators can update
other values. No client can create or delete poll documents. These rules are
intentionally stricter than `allow write: if request.auth != null`: that simpler
rule would let every anonymous visitor alter or erase every total. Review the
rules when adding administrators and remove a departing volunteer's UID and
account. Test the rules in the Firebase rules simulator before publishing.

**Important limitations:** localStorage only discourages repeated votes from
the same browser. Clearing it or using another device permits another vote.
Anonymous authentication and these rules do not stop a determined person
from creating accounts or calling Firestore repeatedly. Treat totals as
informal, not verified or unique-person results. For stronger abuse prevention
and verified one-person-one-vote, a separately designed trusted backend and
identity/abuse controls are needed. Do not use the poll for binding decisions.

## 7. Deploy to GitHub Pages

Commit the page, scripts, graphics, configuration, and rules after review.
Push to `main`. The existing **Deploy static site to GitHub Pages** workflow
publishes the site; check the Actions run and open
`https://bbpca-kansas.github.io/priority-polls.html`. Firebase settings and
security rules must be published separately in Firebase: pushing this repository
does not deploy them. For local testing, use a local HTTP server rather than
opening the page as a file, and authorize localhost in Firebase.

Test a vote, reload the page to check the browser limit, and test that a signed-in
administrator can update totals. Confirm that a non-admin cannot update social
counts. Use a separate test Firebase project for experiments so real totals are
not altered.

## 8. Enter Facebook and Instagram results

After each social poll closes, open that week's **Administrative Vote Updates**
and sign in with the administrator account. Enter the **final cumulative**
Facebook and Instagram counts for each corresponding option, not the increase
since the last update. Website counts can also be corrected here if necessary.
Select **Save Changes** and check the public combined totals. The three sources
are added per option, and each percentage uses the sum of all options as its
denominator. Votes from the same person on different platforms are counted
separately. Sign out on shared devices.

Only fields you changed are written. If a changed field was updated by someone
else since it was loaded, the save is refused rather than overwriting it.
Reload the page and re-enter your intended changes. Results are fetched once
when the page opens and refreshed after a vote or save; they are not live.

While a website vote is being sent, the browser records a pending marker so a
reload cannot send another vote accidentally. If a page is closed or a
connection fails before confirmation, the browser may show a pending status
even when the vote was not recorded. Do not clear the marker and retry without
checking with an administrator; clearing browser storage can permit duplicates.
