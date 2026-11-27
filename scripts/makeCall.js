// Usage: npm run call -- +919876543210
const cfg = require('../src/config');
const { makeCall } = require(cfg.telephony === 'plivo' ? '../src/plivo' : '../src/exotel');
makeCall(process.argv[2])
  .then(r => console.log(JSON.stringify(r, null, 2)))
  .catch(e => { console.error(e.message); process.exit(1); });
