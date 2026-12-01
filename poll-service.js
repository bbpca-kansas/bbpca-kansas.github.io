import { firebaseConfig } from "./firebase-config.js";

// Each priorityPolls/week1 ... week4 document has nine whole-number fields:
// option1Website, option1Facebook, option1Instagram, and the same for options 2 and 3.
export const fields = [1, 2, 3].flatMap(number =>
  ["Website", "Facebook", "Instagram"].map(source => `option${number}${source}`)
);

export function validCounts(data) {
  return data && fields.every(field => Number.isSafeInteger(data[field]) && data[field] >= 0 && data[field] <= 1000000000);
}

export function calculateResults(data) {
  if (!validCounts(data)) throw new Error("The poll has invalid or missing vote totals.");
  // Combine all three sources before calculating each share of the overall total.
  const options = [1, 2, 3].map(number =>
    ["Website", "Facebook", "Instagram"].reduce((sum, source) => sum + data[`option${number}${source}`], 0)
  );
  const total = options.reduce((sum, value) => sum + value, 0);
  return { options, total, percentages: options.map(value => total ? Math.round(value * 1000 / total) / 10 : 0) };
}

let connection;
export async function connect() {
  if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId || !firebaseConfig.appId) {
    throw new Error("Voting is not configured yet. Please check back later.");
  }
  if (!connection) {
    connection = (async () => {
      const base = "https://www.gstatic.com/firebasejs/10.14.1";
      const [app, firestore, auth] = await Promise.all([
        import(`${base}/firebase-app.js`),
        import(`${base}/firebase-firestore.js`),
        import(`${base}/firebase-auth.js`)
      ]);
      const firebase = app.initializeApp(firebaseConfig);
      return { firestore, auth, db: firestore.getFirestore(firebase), userAuth: auth.getAuth(firebase) };
    })().catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

export async function loadPolls() {
  const { firestore, db } = await connect();
  // One collection request loads all four polls; no live listener is needed.
  const snapshot = await firestore.getDocsFromServer(firestore.collection(db, "priorityPolls"));
  const polls = {};
  for (const id of ["week1", "week2", "week3", "week4"]) {
    const doc = snapshot.docs.find(item => item.id === id);
    if (!doc || !validCounts(doc.data())) throw new Error(`The ${id} poll is missing or has invalid totals.`);
    polls[id] = doc.data();
  }
  return polls;
}

export async function loadPoll(id) {
  const { firestore, db } = await connect();
  const snapshot = await firestore.getDocFromServer(firestore.doc(db, "priorityPolls", id));
  if (!snapshot.exists() || !validCounts(snapshot.data())) throw new Error("The poll is missing or has invalid totals.");
  return snapshot.data();
}

export async function vote(id, option) {
  const { firestore, auth, db, userAuth } = await connect();
  await userAuth.authStateReady();
  if (!userAuth.currentUser) await auth.signInAnonymously(userAuth);
  // Atomic increment keeps simultaneous website votes from overwriting one another.
  await firestore.updateDoc(firestore.doc(db, "priorityPolls", id), {
    [`option${option}Website`]: firestore.increment(1)
  });
}

export async function signIn(email, password) {
  const { auth, userAuth } = await connect();
  await auth.signInWithEmailAndPassword(userAuth, email, password);
}

export async function signOut() {
  const { auth, userAuth } = await connect();
  await auth.signOut(userAuth);
}

export async function watchAuth(callback) {
  const { auth, userAuth } = await connect();
  return auth.onAuthStateChanged(userAuth, user => callback(user && !user.isAnonymous ? user : null));
}

export async function saveCounts(id, original, changes) {
  const { firestore, db } = await connect();
  if (!validCounts(changes)) throw new Error("Enter a whole number between 0 and 1,000,000,000 for every total.");
  const changedFields = fields.filter(field => changes[field] !== original[field]);
  if (!changedFields.length) return false;
  const reference = firestore.doc(db, "priorityPolls", id);
  // Only write edited fields. The transaction refuses stale edits rather than
  // overwriting a vote or another volunteer's changes since the form was loaded.
  await firestore.runTransaction(db, async transaction => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || !validCounts(snapshot.data())) throw new Error("The poll is missing or has invalid totals.");
    const current = snapshot.data();
    if (changedFields.some(field => current[field] !== original[field])) {
      throw new Error("A changed total has been updated elsewhere. Reload the results and try again.");
    }
    const updates = Object.fromEntries(changedFields.map(field => [field, changes[field]]));
    transaction.update(reference, updates);
  });
  return true;
}
