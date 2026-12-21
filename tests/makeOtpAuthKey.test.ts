import { makeOtpAuthKey, type OtpData } from "../src";

// The example of the Key URI format with every parameter
const account: OtpData = {
    type: "totp",
    name: "ACME Co:john.doe@email.com",
    issuer: "ACME Co",
    secret: "HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ",
    secretBase64: "PcbKpIJKbSiHZ7IzHiC0MWbLhdk=",
    algorithm: "SHA1",
    digits: 6,
};

test("Generate a TOTP URI", () => {
    expect(makeOtpAuthKey(account)).toBe(
        "otpauth://totp/ACME%20Co:john.doe%40email.com?secret=HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ&issuer=ACME%20Co&algorithm=SHA1&digits=6",
    );
});

test("Generate an HOTP URI with the counter", () => {
    const uri = new URL(
        makeOtpAuthKey({
            ...account,
            type: "hotp",
            algorithm: "SHA256",
            digits: 8,
            counter: "42",
        }),
    );
    expect(uri.host).toBe("hotp");
    expect(Object.fromEntries(uri.searchParams)).toStrictEqual({
        secret: account.secret,
        issuer: "ACME Co",
        algorithm: "SHA256",
        digits: "8",
        counter: "42",
    });
});

test("Use the issuer prefix of the name when the issuer differs", () => {
    const uri = new URL(makeOtpAuthKey({ ...account, issuer: "Other" }));
    expect(uri.searchParams.get("issuer")).toBe("ACME Co");
});

test("Encode special characters and leave out an empty issuer", () => {
    const uri = new URL(
        makeOtpAuthKey({ ...account, name: "a&b?c#d", issuer: "" }),
    );
    expect(decodeURIComponent(uri.pathname)).toBe("/a&b?c#d");
    expect(uri.searchParams.has("issuer")).toBe(false);
    expect(uri.searchParams.get("secret")).toBe(account.secret);
});
