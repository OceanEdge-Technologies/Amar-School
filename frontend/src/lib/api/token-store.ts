/**
 * In-Memory Token Store for Amar School (M7.2 / OCE-79)
 * Tokens and credentials are kept strictly in-memory.
 * Under no circumstances are tokens written to localStorage or sessionStorage.
 */

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;

export type TokenListener = (token: string | null) => void;
const listeners = new Set<TokenListener>();

export const tokenStore = {
  /**
   * Retrieve current access token from memory.
   */
  getAccessToken(): string | null {
    return inMemoryAccessToken;
  },

  /**
   * Set in-memory access token.
   */
  setAccessToken(token: string | null): void {
    inMemoryAccessToken = token;
    listeners.forEach((listener) => {
      try {
        listener(token);
      } catch (err) {
        console.error('Error in token listener:', err);
      }
    });
  },

  /**
   * Retrieve current refresh token from memory (if cookies not used/supported).
   */
  getRefreshToken(): string | null {
    return inMemoryRefreshToken;
  },

  /**
   * Set in-memory refresh token.
   */
  setRefreshToken(token: string | null): void {
    inMemoryRefreshToken = token;
  },

  /**
   * Set both access and refresh tokens simultaneously.
   */
  setTokens(accessToken: string | null, refreshToken?: string | null): void {
    inMemoryAccessToken = accessToken;
    if (refreshToken !== undefined) {
      inMemoryRefreshToken = refreshToken;
    }
    listeners.forEach((listener) => {
      try {
        listener(accessToken);
      } catch (err) {
        console.error('Error in token listener:', err);
      }
    });
  },

  /**
   * Clear all tokens from memory (logout / revocation).
   */
  clear(): void {
    inMemoryAccessToken = null;
    inMemoryRefreshToken = null;
    listeners.forEach((listener) => {
      try {
        listener(null);
      } catch (err) {
        console.error('Error in token listener:', err);
      }
    });
  },

  /**
   * Subscribe to token change events.
   */
  subscribe(listener: TokenListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
