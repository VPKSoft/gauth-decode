import { decodeMigrationUriData } from "../src";

test("Decode otpauth-migration URI", async () => {
    const data = await decodeMigrationUriData(
        "Ch8KBdFBKZJTEgpUZXN0IFRva2VuGgQyRkFTIAEoATACEAEYASAAKIji6ej7/////wE=",
    );
    expect(data).toStrictEqual([
        {
            algorithm: "SHA1",
            digits: 6,
            issuer: "2FAS",
            name: "Test Token",
            secret: "2FASTEST",
            secretBase64: "0UEpklM=",
            type: "totp",
        },
    ]);
});

test("Keep fields explicitly set to their default value", async () => {
    // An HOTP account with an empty issuer and a zero counter
    const data = await decodeMigrationUriData(
        "Ch0KBdFBKZJTEgpUZXN0IFRva2VuGgAgASgBMAE4ABABGAEgAA==",
    );
    expect(data).toStrictEqual([
        {
            algorithm: "SHA1",
            counter: "0",
            digits: 6,
            issuer: "",
            name: "Test Token",
            secret: "2FASTEST",
            secretBase64: "0UEpklM=",
            type: "hotp",
        },
    ]);
});

test.each([
    ["ChAKBdFBKZJTEgFuIAAoADAA", "SHA1", 6, "totp"],
    ["ChAKBdFBKZJTEgFuIAEoATAB", "SHA1", 6, "hotp"],
    ["ChAKBdFBKZJTEgFuIAIoAjAC", "SHA256", 8, "totp"],
    ["ChAKBdFBKZJTEgFuIAMoATAC", "SHA512", 6, "totp"],
    ["ChAKBdFBKZJTEgFuIAQoATAC", "MD5", 6, "totp"],
])(
    "Use the Key URI format values (%s)",
    async (uriData, algorithm, digits, type) => {
        const [account] = await decodeMigrationUriData(uriData);
        expect(account).toMatchObject({ algorithm, digits, type });
    },
);

test.each([
    ["algorithm", "ChAKBdFBKZJTEgFuIAkoATAC"],
    ["digits", "ChAKBdFBKZJTEgFuIAEoCTAC"],
    ["type", "ChAKBdFBKZJTEgFuIAEoATAJ"],
])("Reject an unknown %s", async (field, uriData) => {
    await expect(decodeMigrationUriData(uriData)).rejects.toThrow(
        `Unknown ${field} value`,
    );
});
