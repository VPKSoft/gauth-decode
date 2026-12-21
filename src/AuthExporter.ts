// Original copyright, MIT (C): krissrex, https://github.com/krissrex/google-authenticator-exporter/blob/master/src/index.js
// The full path selects the npm package instead of the Node.js built-in, and also resolves in ES modules.
import { Buffer } from "buffer/index.js";
import protobuf from "protobufjs";
import { base32 } from "./EdBase32";

const proto = `
// LICENSE: GNU General Public License v3.0 to Beem Development (https://github.com/beemdevelopment)
// From https://github.com/beemdevelopment/Aegis/pull/406/files#diff-410b85c0f939a198f70af5fc855a21ed
// Changes: modified package name; marked the fields optional, so that values set to
// their default (an empty issuer, a zero counter) are kept in the decoded data; updated the enums from
// https://github.com/beemdevelopment/Aegis/blob/master/app/src/main/proto/google_auth.proto

syntax = "proto3";

package googleauth;

message MigrationPayload {
  enum Algorithm {
    ALGORITHM_UNSPECIFIED = 0;
    ALGORITHM_SHA1 = 1;
    ALGORITHM_SHA256 = 2;
    ALGORITHM_SHA512 = 3;
    ALGORITHM_MD5 = 4;
  }

  enum DigitCount {
    DIGIT_COUNT_UNSPECIFIED = 0;
    DIGIT_COUNT_SIX = 1;
    DIGIT_COUNT_EIGHT = 2;
  }

  enum OtpType {
    OTP_TYPE_UNSPECIFIED = 0;
    OTP_TYPE_HOTP = 1;
    OTP_TYPE_TOTP = 2;
  }

  message OtpParameters {
    optional bytes secret = 1;
    optional string name = 2;
    optional string issuer = 3;
    optional Algorithm algorithm = 4;
    optional DigitCount digits = 5;
    optional OtpType type = 6;
    optional int64 counter = 7;
  }

  repeated OtpParameters otp_parameters = 1;
  optional int32 version = 2;
  optional int32 batch_size = 3;
  optional int32 batch_index = 4;
  optional int32 batch_id = 5;
}
`;

/**
 * Google Authenticator uses protobuff to encode the 2fa data.
 *
 * @param {Uint8Array} payload
 */
const decodeProtobuf = async (payload: Uint8Array) => {
    const root = protobuf.parse(proto, { keepCase: true }).root;

    const MigrationPayload = root.lookupType("googleauth.MigrationPayload");

    const message = MigrationPayload.decode(payload);

    return MigrationPayload.toObject(message, {
        longs: String,
        bytes: String,
    });
};

/**
 * Convert a base64 to base32.
 * Most Time based One Time Password (TOTP)
 * password managers use this as the "secret key" when generating a code.
 *
 * An example is: https://totp.danhersam.com/.
 *
 * @returns RFC3548 base32 string without padding, as the Key URI format specifies
 */
const toBase32 = (base64String: string) => {
    try {
        const raw = Buffer.from(base64String, "base64");
        return (base32.encode(raw) ?? "").replace(/=+$/, "");
    } catch {
        return "";
    }
};

/** An account as it is in the protobuf payload, with the enums as numbers. */
type MigrationOtpParameters = {
    secret?: string;
    name?: string;
    issuer?: string;
    algorithm?: number;
    digits?: number;
    type?: number;
    counter?: string;
};

type OtpType = "hotp" | "totp";

type OtpAlgorithm = "SHA1" | "SHA256" | "SHA512" | "MD5";

/**
 * A decoded account. The names and values follow the Key URI format:
 * https://github.com/google/google-authenticator/wiki/Key-Uri-Format
 */
type OtpData = {
    /** The type of the one-time password. */
    type: OtpType;
    /** The account name, optionally prefixed by the issuer: the label of the Key URI format. */
    name: string;
    /** The provider or service the account is associated with. */
    issuer: string;
    /** The secret key in Base32, without padding. */
    secret: string;
    /** The secret key in Base64. Not part of the Key URI format. */
    secretBase64: string;
    /** The hash algorithm. MD5 is not part of the Key URI format, but the export data can contain it. */
    algorithm: OtpAlgorithm;
    /** The length of the one-time password. */
    digits: number;
    /** The HOTP counter. A string, as the value is a 64-bit integer. */
    counter?: string;
    /** The TOTP time interval in seconds. Never set by decoding, as the export data doesn't contain it. */
    period?: number;
};

// The Key URI format defines SHA1 and 6 digits as the defaults, so unspecified values use them.
const algorithms: Record<number, OtpAlgorithm> = {
    0: "SHA1",
    1: "SHA1",
    2: "SHA256",
    3: "SHA512",
    4: "MD5",
};

const digitCounts: Record<number, number> = { 0: 6, 1: 6, 2: 8 };

// The Key URI format has no default type; TOTP is by far the most common one.
const otpTypes: Record<number, OtpType> = { 0: "totp", 1: "hotp", 2: "totp" };

/**
 * Converts an enum number of the payload to its Key URI format value.
 * Fails for unknown numbers, as guessing would lead to wrong one-time passwords.
 */
const mapEnum = <T>(
    values: Record<number, T>,
    value: number | undefined,
    field: string,
): T => {
    const result = values[value ?? 0];
    if (result === undefined) {
        throw new Error(`Unknown ${field} value in the export data: ${value}.`);
    }

    return result;
};

/**
 * The data in the URI from Google Authenticator
 *  is a protobuff payload which is Base64 encoded and then URI encoded.
 * This function decodes those, and then decodes the protobuf data contained inside.
 *
 * @param {String} data the `data` query parameter from the totp migration string that google authenticator outputs.
 */
const decode = async (data: string) => {
    //const buffer = Buffer.from(decodeURIComponent(data), "base64");
    const buffer = Buffer.from(data, "base64");

    const payload = await decodeProtobuf(buffer);

    const typedPayload = payload as {
        otp_parameters: MigrationOtpParameters[];
    };

    return typedPayload.otp_parameters.map((f) => {
        const secretBase64 = f.secret ?? "";
        const result: OtpData = {
            type: mapEnum(otpTypes, f.type, "type"),
            name: f.name ?? "",
            issuer: f.issuer ?? "",
            secret: toBase32(secretBase64),
            secretBase64,
            algorithm: mapEnum(algorithms, f.algorithm, "algorithm"),
            digits: mapEnum(digitCounts, f.digits, "digits"),
        };
        if (f.counter !== undefined) {
            result.counter = f.counter;
        }

        return result;
    });
};

/**
 * Generates a Key URI from the specified {@link OtpData}.
 * @param {OtpData} otpData The decoded OTP data to generate the URI from.
 * @returns An `otpauth://` URI generated from the specified {@link OtpData} otpData.
 */
const makeOtpAuthKey = (otpData: OtpData) => {
    // The issuer prefix of the name and the issuer parameter should be equal, so prefer the prefix if they differ.
    let issuer = otpData.issuer;
    const nameData = otpData.name.split(":");
    const namePrefix = nameData[0];
    if (nameData.length === 2 && namePrefix !== undefined) {
        issuer = namePrefix;
    }

    const label = nameData.map(encodeURIComponent).join(":");
    const parameters = [`secret=${otpData.secret}`];
    if (issuer !== "") {
        parameters.push(`issuer=${encodeURIComponent(issuer)}`);
    }
    parameters.push(
        `algorithm=${otpData.algorithm}`,
        `digits=${otpData.digits}`,
    );
    if (otpData.type === "hotp") {
        // The counter is required for HOTP
        parameters.push(`counter=${otpData.counter ?? "0"}`);
    } else if (otpData.period !== undefined) {
        parameters.push(`period=${otpData.period}`);
    }

    return `otpauth://${otpData.type}/${label}?${parameters.join("&")}`;
};

export type { OtpAlgorithm, OtpData, OtpType };

export { decode, makeOtpAuthKey };
