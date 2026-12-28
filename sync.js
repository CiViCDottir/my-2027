// Sync between devices: Google sign-in + Firestore.
// The browser copy (localStorage) stays the working copy; this file mirrors it to your account.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const app = initializeApp({
  apiKey: "AIzaSyAZLxKquD2dbgyZSctiOU8JMSZ7v7zy5g0",
  authDomain: "my-2027-920cb.firebaseapp.com",
  projectId: "my-2027-920cb",
  storageBucket: "my-2027-920cb.firebasestorage.app",
  messagingSenderId: "305290135122",
  appId: "1:305290135122:web:475368d7fa1c77d226c18b"
});
const auth = getAuth(app);
const cloud = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const button = document.querySelector('#syncBtn');
const say = text => document.querySelector('#status').textContent = text;

let items = null;     // your folder in the database
let stop = null;      // stops listening when you sign out
let ready = false;    // true once we have heard from the server
const sending = new Map();

const docId = key => encodeURIComponent(key);
const split = key => { const i = key.indexOf('~'); return [key.slice(0, i), key.slice(i + 1)]; };

// A database entry can hold about 1 MB, so very large pictures are made smaller
async function fit(value) {
  if (!value.url || value.url.length < 900000) return value;
  const picture = new Image();
  picture.src = value.url;
  await picture.decode();
  const canvas = document.createElement('canvas');
  let scale = 0.8, url = value.url;
  while (url.length >= 900000 && scale > 0.2) {
    canvas.width = picture.width * scale;
    canvas.height = picture.height * scale;
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
    url = canvas.toDataURL('image/jpeg', 0.75);
    scale -= 0.15;
  }
  return { ...value, url };
}

// Send every change that has not reached your account yet
function send() {
  if (!ready) return;
  Object.entries(pendingChanges()).forEach(async ([key, time]) => {
    if (sending.get(key) === time) return;
    sending.set(key, time);
    const [name, id] = split(key);
    if (!S[name]) return clearPending(key, time);
    const value = S[name].get(id), target = doc(items, docId(key));
    showState();
    try {
      await setDoc(target, value ? { j: JSON.stringify(await fit(value)), t: time } : { del: true, t: time });
      clearPending(key, time);
    } catch (error) {
      console.error(error);
      say('Sync problem: ' + (error.code || 'could not save'));
    }
    sending.delete(key);
    showState();
  });
}

function showState() {
  if (!items) return;
  if (!ready) say(navigator.onLine ? 'Connecting…' : 'Offline. Will sync later.');
  else if (!navigator.onLine) say('Offline. Will sync later.');
  else say(Object.keys(pendingChanges()).length ? 'Syncing…' : 'Synced');
}

// Bring changes from your account into this browser
function receive(docs, firstTime) {
  const pending = pendingChanges();
  let changed = false;
  docs.forEach(d => {
    const key = decodeURIComponent(d.id), [name, id] = split(key), remote = d.data();
    if (!S[name]) return;
    if (pending[key] > remote.t) return;             // the change made here is newer
    if (pending[key]) clearPending(key, pending[key]);
    const local = S[name].get(id);
    if (remote.del) { if (local) { S[name].delete(id); changed = true; } return; }
    let value = JSON.parse(remote.j);
    // The first time a device joins, combine the day-by-day entries instead of replacing them
    if (firstTime && local && ['ticks', 'daily', 'plan', 'targets'].includes(name)) {
      value = { ...local, ...value };
      if (name === 'ticks') value.done = { ...local.done, ...JSON.parse(remote.j).done };
      if (JSON.stringify(value) !== JSON.stringify(JSON.parse(remote.j))) noteChange(key);
    }
    if (JSON.stringify(local) !== JSON.stringify(value)) { S[name].set(id, value); changed = true; }
  });
  if (!changed) return;
  if (!saveLocal()) toast('Browser storage is full. Some entries may not be kept offline.');
  const targets = S.targets.get('main') || {};
  for (const el of document.querySelector('[data-f=targets]').elements)
    if (el.name && el !== document.activeElement) el.value = targets[el.name] || '';
  render();
}

function start(user) {
  items = collection(cloud, 'users', user.uid, 'items');
  const joined = 'my2027-joined-' + user.uid;
  showState();
  stop = onSnapshot(items, { includeMetadataChanges: true }, snapshot => {
    if (!ready) {
      if (snapshot.metadata.fromCache) return showState();   // wait for the server's answer
      receive(snapshot.docs, !localStorage.getItem(joined));
      // Upload anything that only exists in this browser
      const known = new Set(snapshot.docs.map(d => decodeURIComponent(d.id)));
      NAMES.forEach(n => S[n].forEach((value, id) => { if (!known.has(n + '~' + id)) noteChange(n + '~' + id); }));
      localStorage.setItem(joined, '1');
      ready = true;
    } else {
      receive(snapshot.docChanges().map(change => change.doc), false);
    }
    send();
    showState();
  }, error => {
    console.error(error);
    say(error.code === 'permission-denied' ? 'Sync blocked: check the Firestore rules.' : 'Sync problem: ' + error.code);
  });
}

onAuthStateChanged(auth, user => {
  stop?.();
  stop = items = null;
  ready = false;
  sending.clear();
  button.hidden = false;
  button.textContent = user ? 'Sign out' : 'Sign in to sync';
  button.title = user ? user.email : '';
  if (user) start(user); else say('Saved in this browser');
});

const HELP = {
  'auth/unauthorized-domain': 'Add this website to Authorised domains in Firebase.',
  'auth/operation-not-allowed': 'Turn on Google sign-in in Firebase Authentication.',
  'auth/configuration-not-found': 'Turn on Google sign-in in Firebase Authentication.',
  'auth/popup-blocked': 'Allow pop-ups for this site, then try again.',
  'auth/network-request-failed': 'No connection. Try again when you are online.'
};

button.onclick = async () => {
  try {
    if (auth.currentUser) await signOut(auth);
    else await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error.code)) return;
    console.error(error);
    toast(HELP[error.code] || `Sign-in failed (${error.code})`);
  }
};

addEventListener('my2027-change', send);
addEventListener('online', () => { send(); showState(); });
addEventListener('offline', showState);