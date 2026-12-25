// Genera los valores para el hosting: el hash de la contraseña del admin y el secreto de sesión.
// Uso: npm run clave -- "tu-contraseña"
import { randomBytes, scrypt } from 'node:crypto';

const pw = process.argv[2];
if (!pw || pw.length < 10) {
  console.error('Uso: npm run clave -- "una-contraseña-de-al-menos-10-caracteres"');
  process.exit(1);
}
const N = 16384;
const salt = randomBytes(16);
scrypt(pw, salt, 32, { N, r: 8, p: 1 }, (err, key) => {
  if (err) throw err;
  console.log('\nCopia estos valores en las variables de entorno del hosting:\n');
  console.log(`ADMIN_PASSWORD_HASH=scrypt:${N}:${salt.toString('base64url')}:${key.toString('base64url')}`);
  console.log(`SESSION_SECRET=${randomBytes(32).toString('base64url')}\n`);
});
