import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeMigrationUri, makeOtpAuthKey, type OtpData } from "../src";

/** An account of the data set, see data/generateOtpData.mjs. */
type TestAccount = {
    /** The `otpauth-migration://` URI containing only this account. */
    uri: string;
    expected: OtpData;
    /** The expected `otpauth://` URI, including the period. */
    keyUri: string;
    /** The TOTP time interval in seconds, if other than the default. Not part of the migration URI. */
    period?: number;
    /** The time of the TOTP code in seconds. */
    time?: number;
    /** The expected one-time password. Missing for MD5, as the RFCs don't define codes for it. */
    code?: string;
};

const { accounts, batches } = JSON.parse(
    readFileSync(join(__dirname, "data", "otpData.json"), "utf8"),
) as { accounts: TestAccount[]; batches: string[] };

const fromBase32 = (value: string) => {
    let bits = "";
    for (const character of value) {
        bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
            .indexOf(character)
            .toString(2)
            .padStart(5, "0");
    }
    const bytes = bits.match(/.{8}/g) ?? [];
    return Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2)));
};

/** Generates a one-time password from an `otpauth://` URI the way an authenticator app does (RFC 4226 and 6238). */
const generateCode = (keyUri: string, time = 0) => {
    const { host, searchParams } = new URL(keyUri);
    const digits = Number(searchParams.get("digits"));
    const period = Number(searchParams.get("period") ?? 30);
    const counter =
        host === "totp"
            ? BigInt(Math.floor(time / period))
            : BigInt(searchParams.get("counter") ?? "");

    const message = Buffer.alloc(8);
    message.writeBigUInt64BE(counter);
    const hash = createHmac(
        searchParams.get("algorithm") ?? "",
        fromBase32(searchParams.get("secret") ?? ""),
    )
        .update(message)
        .digest();
    const code =
        (hash.readUInt32BE(hash.readUInt8(hash.length - 1) & 15) & 0x7fffffff) %
        10 ** digits;
    return String(code).padStart(digits, "0");
};

test("The data set covers the algorithms, digit counts, types and time intervals", () => {
    const values = (get: (account: TestAccount) => unknown) =>
        new Set(accounts.map(get));

    expect(accounts).toHaveLength(500);
    expect(values((a) => a.expected.algorithm)).toEqual(
        new Set(["SHA1", "SHA256", "SHA512", "MD5"]),
    );
    expect(values((a) => a.expected.digits)).toEqual(new Set([6, 8]));
    expect(values((a) => a.expected.type)).toEqual(new Set(["totp", "hotp"]));
    expect(values((a) => a.period)).toEqual(
        new Set([undefined, 10, 15, 30, 45, 60, 90, 120, 300, 3600]),
    );
});

describe.each(
    accounts.map((account, index) => ({
        ...account,
        title: `${index + 1}: ${account.expected.type} ${account.expected.algorithm}, ${account.expected.digits} digits, period ${account.period ?? "default"}`,
    })),
)("Account $title", ({ uri, expected, keyUri, period, time, code }) => {
    test("decodes and generates the correct URI and code", async () => {
        const decoded = await decodeMigrationUri(uri);
        expect(decoded).toStrictEqual([expected]);

        const [account] = decoded as [OtpData];
        const generatedUri = makeOtpAuthKey(
            period === undefined ? account : { ...account, period },
        );
        expect(generatedUri).toBe(keyUri);
        if (expected.algorithm !== "MD5") {
            expect(generateCode(generatedUri, time)).toBe(code);
        }
    });
});

test("Decode exports of several accounts in order", async () => {
    const decoded = await Promise.all(batches.map(decodeMigrationUri));
    expect(decoded.every((batch) => batch.length === 10)).toBe(true);
    expect(decoded.flat()).toStrictEqual(accounts.map((a) => a.expected));
});
