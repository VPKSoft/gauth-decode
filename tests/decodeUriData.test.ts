import { decodeMigrationUriData } from "../src";

test("Decode otpauth-migration URI", async () => {
    const data = await decodeMigrationUriData(
        "Ch8KBdFBKZJTEgpUZXN0IFRva2VuGgQyRkFTIAEoATACEAEYASAAKIji6ej7/////wE=",
    );
    expect(data).toStrictEqual([
        {
            algorithm: "ALGO_SHA1",
            digits: 1,
            issuer: "2FAS",
            name: "Test Token",
            secret: "0UEpklM=",
            secretBase32: "2FASTEST",
            type: "OTP_TOTP",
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
            algorithm: "ALGO_SHA1",
            counter: "0",
            digits: 1,
            issuer: "",
            name: "Test Token",
            secret: "0UEpklM=",
            secretBase32: "2FASTEST",
            type: "OTP_HOTP",
        },
    ]);
});
