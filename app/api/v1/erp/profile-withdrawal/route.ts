import { forwardDelivery } from "../avina-proxy";

export function POST(request: Request) {
  return forwardDelivery(request, "profile-withdrawal", 8_192, 8_000);
}
