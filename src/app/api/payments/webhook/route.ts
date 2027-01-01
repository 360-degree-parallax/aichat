import { protectedRoute } from "../../../../lib/security";
import { throttle } from "../../../../lib/history";
import { z } from "zod";
import { syncPayment } from "../../../../lib/payments";
import { status } from "../../../../lib/studio";
const event = z.object({
  eventType: z.literal("PAYMENT_STATUS_CHANGED"),
  data: z.object({
    orderId: z.uuid(),
    paymentKey: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
  }),
});
async function handlePOST(req: Request) {
  const denied = await throttle(req, undefined, true);
  if (denied) return denied;
  if (Number(req.headers.get("content-length")) > 65536) return status(413);
  const input = event.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  try {
    return await syncPayment(
      input.data.data.orderId,
      input.data.data.paymentKey,
    );
  } catch {
    return status(502);
  }
}

export const POST = protectedRoute(handlePOST);
