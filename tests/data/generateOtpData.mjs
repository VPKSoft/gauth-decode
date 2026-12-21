// Generates otpData.json, the data set of tests/otpData.test.ts: npm run generate-test-data
// The output is always the same, as the random values come from a fixed seed. All the accounts are made up.
// This file must not use the package code, so that the expected values are independent of it.
import assert from "node:assert";
import { createHash, createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";

const accountCount = 500;
const accountsPerBatch = 10;

let block = 0;
/** Returns repeatable pseudo-random bytes. */
const randomBytes = (length) => {
    const blocks = [];
    for (let size = 0; size < length; size += 32) {
        blocks.push(
            createHash("sha256").update(`gauth-decode ${block++}`).digest(),
        );
    }
    return Buffer.concat(blocks).subarray(0, length);
};
const randomInt = (max) => randomBytes(4).readUInt32BE() % max;
const pick = (values) => values[randomInt(values.length)];

// Protobuf encoding
const varint = (value) => {
    const bytes = [];
    let rest = BigInt(value);
    do {
        const byte = Number(rest & 127n);
        rest >>= 7n;
        bytes.push(rest > 0n ? byte | 128 : byte);
    } while (rest > 0n);
    return Buffer.from(bytes);
};
/** Encodes a number or a bigint as a varint field, others as a length-delimited field. Leaves out undefined. */
const field = (number, value) => {
    if (value === undefined) {
        return Buffer.alloc(0);
    }
    if (typeof value === "number" || typeof value === "bigint") {
        return Buffer.concat([varint(number << 3), varint(value)]);
    }
    const bytes = Buffer.from(value);
    return Buffer.concat([
        varint((number << 3) | 2),
        varint(bytes.length),
        bytes,
    ]);
};

const toBase32 = (bytes) => {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let result = "";
    let buffer = 0;
    let bits = 0;
    for (const byte of bytes) {
        buffer = (buffer << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            result += alphabet[(buffer >> bits) & 31];
        }
        buffer &= (1 << bits) - 1;
    }
    return bits > 0 ? result + alphabet[(buffer << (5 - bits)) & 31] : result;
};

/** RFC 4226 */
const hotp = (secret, algorithm, digits, counter) => {
    const message = Buffer.alloc(8);
    message.writeBigUInt64BE(BigInt(counter));
    const hash = createHmac(algorithm, secret).update(message).digest();
    const offset = hash[hash.length - 1] & 15;
    const code = (hash.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
    return String(code).padStart(digits, "0");
};

const migrationUri = (accounts, batchSize, batchIndex) => {
    const payload = Buffer.concat([
        ...accounts.map((account) => field(1, account)),
        field(2, 2),
        field(3, batchSize),
        field(4, batchIndex),
        field(5, 123456789),
    ]);
    return `otpauth-migration://offline?data=${encodeURIComponent(payload.toString("base64"))}`;
};

// The payload values and what they mean; undefined is a field missing from the payload
const algorithms = [
    [1, "SHA1"],
    [2, "SHA256"],
    [3, "SHA512"],
    [4, "MD5"],
    [0, "SHA1"],
    [undefined, "SHA1"],
];
const digitCounts = [
    [1, 6],
    [2, 8],
    [0, 6],
    [undefined, 6],
];
const types = [
    [2, "totp"],
    [2, "totp"],
    [2, "totp"],
    [1, "hotp"],
    [0, "totp"],
];
const periods = [undefined, 10, 15, 30, 45, 60, 90, 120, 300, 3600];
const secretLengths = [1, 5, 10, 15, 16, 20, 25, 32, 64, 128];
const issuers = [
    "Example",
    "ACME Co",
    "Ääkköset Oy",
    "例え",
    "R&D = 100%?",
    "a/b#c+d",
    "",
    undefined,
];
const names = [
    "alice@example.com",
    "Bob Smith",
    "käyttäjä@example.com",
    "ユーザー",
    "🔑 key",
    "a&b=c?d#e+f/g%20",
    "",
];
const maxCounter = 2n ** 63n - 1n;
const counters = [undefined, 0n, 1n, 42n, 2n ** 32n, 2n ** 53n + 1n];

const encodedAccounts = [];
const accounts = [];
for (let i = 0; i < accountCount; i++) {
    // Go through every combination of the algorithms, intervals and digit counts; the counts share factors,
    // so advance each one when the previous has gone around
    const [algorithmValue, algorithm] = algorithms[i % algorithms.length];
    const periodRound = Math.floor(i / algorithms.length);
    const period = periods[periodRound % periods.length];
    const digitRound = Math.floor(periodRound / periods.length);
    const [digitsValue, digits] = digitCounts[digitRound % digitCounts.length];
    const [typeValue, type] = pick(types);

    const secret = randomBytes(pick(secretLengths));
    const issuer = pick(issuers);
    const accountName = pick(names);
    // Some names have the issuer or another one as a prefix
    const prefix = pick([undefined, issuer, "Other"]);
    const name =
        prefix === undefined ? accountName : `${prefix}:${accountName}`;
    const counter =
        type === "hotp" ? pick([...counters, maxCounter]) : undefined;

    encodedAccounts.push(
        Buffer.concat([
            field(1, secret),
            field(2, name),
            field(3, issuer),
            field(4, algorithmValue),
            field(5, digitsValue),
            field(6, typeValue),
            field(7, counter),
            // Present in the real exports, but not in the schema of the package
            field(8, randomBytes(10).toString("hex").slice(0, 19)),
        ]),
    );

    const expected = {
        type,
        name,
        issuer: issuer ?? "",
        secret: toBase32(secret),
        secretBase64: secret.toString("base64"),
        algorithm,
        digits,
        ...(counter === undefined ? {} : { counter: String(counter) }),
    };

    const uriIssuer = prefix ?? expected.issuer;
    const label =
        prefix === undefined
            ? encodeURIComponent(name)
            : `${encodeURIComponent(prefix)}:${encodeURIComponent(accountName)}`;
    const keyUri = [
        `otpauth://${type}/${label}?secret=${expected.secret}`,
        uriIssuer === "" ? "" : `&issuer=${encodeURIComponent(uriIssuer)}`,
        `&algorithm=${algorithm}&digits=${digits}`,
        type === "hotp" ? `&counter=${counter ?? 0n}` : "",
        type === "totp" && period !== undefined ? `&period=${period}` : "",
    ].join("");

    const account = {
        uri: migrationUri([encodedAccounts[i]], 1, 0),
        expected,
        keyUri,
    };
    let step = counter ?? 0n;
    if (type === "totp") {
        // From 2001 to 2064, which also covers times after the 32-bit limit in 2038
        account.period = period;
        account.time = 1_000_000_000 + randomInt(2_000_000_000);
        step = Math.floor(account.time / (period ?? 30));
    }
    // The RFCs don't define codes for MD5: its 16-byte hash is too short for the truncation of RFC 4226
    if (algorithm !== "MD5") {
        account.code = hotp(secret, algorithm, digits, step);
    }
    accounts.push(account);
}

// Check the code generation with the test values of RFC 6238, appendix B
const rfcSecret = Buffer.from("1234567890".repeat(7));
assert.equal(hotp(rfcSecret.subarray(0, 20), "SHA1", 8, 1), "94287082");
assert.equal(hotp(rfcSecret.subarray(0, 32), "SHA256", 8, 1), "46119246");
assert.equal(hotp(rfcSecret.subarray(0, 64), "SHA512", 8, 1), "90693936");

const batchSize = Math.ceil(accountCount / accountsPerBatch);
const batches = Array.from({ length: batchSize }, (_, index) =>
    migrationUri(
        encodedAccounts.slice(
            index * accountsPerBatch,
            (index + 1) * accountsPerBatch,
        ),
        batchSize,
        index,
    ),
);

// One entry per line keeps the file compact and the diffs readable
const lines = (values) =>
    values.map((value) => JSON.stringify(value)).join(",\n");
writeFileSync(
    new URL("otpData.json", import.meta.url),
    `{"accounts": [\n${lines(accounts)}\n],\n"batches": [\n${lines(batches)}\n]}\n`,
);
console.log(`Generated ${accounts.length} accounts, ${batchSize} batches.`);
