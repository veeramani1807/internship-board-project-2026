const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

function adminEnvPath() {
  return process.env.ADMIN_ENV_PATH || path.join(__dirname, '..', '.env');
}

function validCredentials(username, passwordHash) {
  return typeof username === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(username)
    && typeof passwordHash === 'string'
    && /^scrypt\$[a-f0-9]{32,128}\$[a-f0-9]{128}$/i.test(passwordHash);
}

function configuredInEnvironment() {
  return validCredentials(process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD_HASH);
}

function configuredInFile(filename = adminEnvPath()) {
  if (!fs.existsSync(filename)) return false;
  const fileConfig = dotenv.parse(fs.readFileSync(filename));
  return validCredentials(fileConfig.ADMIN_USERNAME, fileConfig.ADMIN_PASSWORD_HASH);
}

function credentialsConfigured() {
  return configuredInEnvironment() || configuredInFile();
}

module.exports = { adminEnvPath, credentialsConfigured };
