// Usage: npm run call -- +919876543210
const { makeCall } = require('../src/exotel');
makeCall(process.argv[2])
  .then(r => console.log(JSON.stringify(r, null, 2)))
  .catch(e => { console.error(e.message); process.exit(1); });
