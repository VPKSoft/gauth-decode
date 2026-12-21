import { decodeMigrationUri } from "../src";

test("Decode otpauth-migration URI", async () => {
    const data = await decodeMigrationUri(
        "otpauth-migration://offline?data=Ch8KBdFBKZJTEgpUZXN0IFRva2VuGgQyRkFTIAEoATACEAEYASAAKIji6ej7%2F%2F%2F%2F%2FwE%3D",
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
