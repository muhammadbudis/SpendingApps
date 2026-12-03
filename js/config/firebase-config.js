// Public Firebase web config for Google sign-in and cloud sync.
// Protect user data with Firebase Authentication and Firestore Rules; never put service-account keys here.
export const firebaseConfig = {
  apiKey: 'AIzaSyC-O2zHlUr-o-1KhcIMNEelIlO0kZnGoO0',
  authDomain: 'spending-tracker-eee48.firebaseapp.com',
  projectId: 'spending-tracker-eee48',
  storageBucket: 'spending-tracker-eee48.firebasestorage.app',
  messagingSenderId: '377319733628',
  appId: '1:377319733628:web:da85da1942f8e601ef4cf9',
};

// Push notifications when the app is closed (optional, see SETUP-PUSH.md).
// Firebase console → Project settings → Cloud Messaging → Web Push certificates → Key pair.
export const vapidKey = '';

// Example:
// export const firebaseConfig = {
//   apiKey: 'AIza...',
//   authDomain: 'catatan-belanja-xxxx.firebaseapp.com',
//   projectId: 'catatan-belanja-xxxx',
//   storageBucket: 'catatan-belanja-xxxx.appspot.com',
//   messagingSenderId: '1234567890',
//   appId: '1:1234567890:web:abcdef',
// };
