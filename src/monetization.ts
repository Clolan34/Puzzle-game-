// No commercial SDK or checkout is initialized in this edition.
export type Product = "cosmetic" | "boosters" | "ad-free" | "adventure-pass";
export interface Billing {
  verifyAndFulfill(receipt: {
    platform: "android" | "ios";
    sku: Product;
    token: string;
  }): Promise<{ receiptId: string; entitlements: Product[] }>;
}
export interface RewardedAds {
  show(
    placement: "camp" | "post-level",
  ): Promise<{ verificationNonce: string }>;
}
export const monetization: {
  ads: RewardedAds | null;
  billing: Billing | null;
} = { ads: null, billing: null };
