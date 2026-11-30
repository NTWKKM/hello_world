// Firebase web config: Firebase console > Project settings > Your apps > Web app.
// These values identify the project and are public by design. Access is controlled by
// firebase/database.rules.json. While apiKey is empty the game stays single-player.
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  databaseURL: '',
  projectId: '',
  appId: '',
};

// Optional: reCAPTCHA Enterprise site key registered under App Check.
export const appCheckKey = '';

// Must be an SDK version published at https://www.gstatic.com/firebasejs/.
export const SDK = '13.4.0';
