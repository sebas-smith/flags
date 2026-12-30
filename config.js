// Where progress is kept so the phone and the computer share it: a Firebase Realtime Database, read and written
// straight from the page (the same way as four-guys-one-house). Empty means no syncing: progress then stays on
// the one device. The database is the bot Google account's Firebase project "flags-sync" (Belgium):
// https://console.firebase.google.com/project/flags-sync/database
export const DB = "https://flags-sync-default-rtdb.europe-west1.firebasedatabase.app";
// Set to a separate Firebase collection URL after enabling the shared hint rules in README.
export const HINT_BOARD = "";
