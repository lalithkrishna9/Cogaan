import crypto from "node:crypto";

const pin = process.argv[2];

if (!pin || !/^\d{4}$|^\d{6}$/.test(pin)) {
  console.error("Usage: node scripts/hash-pin.mjs <4-or-6-digit-pin>");
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString("hex");
const derived = crypto.scryptSync(pin, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");

console.log(`scrypt$${salt}$${derived}`);
