/** Browser-safe fallback for the native-only MSG91 OTP widget. */

export function normalizeMsg91Phone(phoneNumber: string): string {
  let cleaned = phoneNumber.trim().replace(/[\s\-()]/g, "");
  if (/^0[6-9]\d{9}$/.test(cleaned)) cleaned = cleaned.slice(1);
  if (/^[6-9]\d{9}$/.test(cleaned)) return "+91" + cleaned;
  if (/^91[6-9]\d{9}$/.test(cleaned)) return "+" + cleaned;
  if (cleaned.startsWith("+")) return cleaned;
  return "+91" + cleaned;
}

export function toMsg91MobileIdentifier(phoneNumber: string): string {
  return normalizeMsg91Phone(phoneNumber).replace(/\D/g, "");
}

export async function initMsg91Widget(): Promise<void> {}

export async function sendMsg91Otp(_phoneNumber: string): Promise<{
  delivered: boolean;
  message: string;
  invisibleVerified?: boolean;
  accessToken?: string;
}> {
  throw new Error("Vendor OTP sign-in requires the Goocart Vendor Android or iOS app.");
}

export async function retryMsg91Otp(): Promise<void> {
  throw new Error("Vendor OTP sign-in requires the Goocart Vendor Android or iOS app.");
}

export async function confirmMsg91Otp(_code: string): Promise<{ accessToken: string; phone: string }> {
  throw new Error("Vendor OTP sign-in requires the Goocart Vendor Android or iOS app.");
}

export function getPendingMsg91ReqId(): string | null { return null; }
export function getPendingMsg91Phone(): string | null { return null; }
export function getPendingMsg91AccessToken(): string | null { return null; }
export function clearPendingMsg91Otp(): void {}
