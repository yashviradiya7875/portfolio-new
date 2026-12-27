// Creates the login of the admin panel, or replaces a forgotten one.
//   npm run admin:login                  asks for username and password
//   npm run admin:login -- <username>    makes up a strong password and shows it once
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";

const root = path.resolve(process.env.CONTENT_DIR ?? "content");
let user = process.argv[2]?.trim();
let password = "";
if (user) {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const part = () => Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join("");
  password = [part(), part(), part(), part()].join("-");
} else {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  user = (await ask.question("Username: ")).trim();
  password = await ask.question("Password, at least 10 characters: ");
  ask.close();
}
if (!/^[\w.@+-]{3,80}$/.test(user) || password.length < 10) {
  console.error("The username needs 3 or more letters without spaces, the password 10 or more characters.");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(password.normalize("NFKC"), salt, 64, {
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
});
mkdirSync(path.join(root, "private"), { recursive: true });
writeFileSync(
  path.join(root, "private", "account.json"),
  JSON.stringify(
    { user, salt: salt.toString("hex"), hash: hash.toString("hex"), secret: randomBytes(32).toString("hex") },
    null,
    2,
  ),
  { mode: 0o600 },
);
console.log(
  `\nDone. Sign in at /admin with\n  username: ${user}${process.argv[2] ? `\n  password: ${password}\nThis password is not shown again.` : ""}\n`,
);
