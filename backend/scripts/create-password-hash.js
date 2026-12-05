const crypto = require('node:crypto');

if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
  console.error('Run this command in an interactive terminal: npm run create-password-hash');
  process.exit(1);
}

process.stdout.write('Admin password (input hidden): ');
process.stdin.setRawMode(true);
process.stdin.resume();
let password = '';

function finish() {
  process.stdin.setRawMode(false);
  process.stdin.pause();
}

process.stdin.on('data', (chunk) => {
  for (const character of chunk.toString('utf8')) {
    if (character === '\u0003') {
      finish();
      process.stdout.write('\nCancelled\n');
      process.exit(1);
    }
    if (character === '\r' || character === '\n') {
      if (password.length < 8) { process.stdout.write('\nUse at least 8 characters: '); password = ''; continue; }
      finish();
      const salt = crypto.randomBytes(16);
      const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
      password = '';
      process.stdout.write(`\nADMIN_PASSWORD_HASH=scrypt$${salt.toString('hex')}$${hash.toString('hex')}\n`);
      process.exit(0);
    }
    if (character === '\u007f' || character === '\b') password = password.slice(0, -1);
    else if (character >= ' ') password += character;
  }
});
