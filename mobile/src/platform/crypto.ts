/** SHA-256 for the privacy ledger. React Native has no Web Crypto `subtle`. */
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync } from 'expo-crypto';
import type { Hasher } from '../../../src/core/ledger.ts';

/** Hashes the UTF-8 bytes of the payload, like crypto.subtle in the web app. */
export const sha256: Hasher = (payload) =>
  digestStringAsync(CryptoDigestAlgorithm.SHA256, payload, { encoding: CryptoEncoding.HEX });
