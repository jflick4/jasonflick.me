declare module "web-push" {
  export interface PushSubscription { endpoint: string; keys: { p256dh: string; auth: string } }
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
  export function sendNotification(
    subscription: PushSubscription,
    payload?: string | Buffer | null,
    options?: { TTL?: number; urgency?: "very-low" | "low" | "normal" | "high"; topic?: string; vapidDetails?: { subject: string; publicKey: string; privateKey: string } },
  ): Promise<{ statusCode: number }>;
}
