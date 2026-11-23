import { publishProfile } from "../avina-proxy";

export function POST(request: Request) {
  return publishProfile(request, "geography-profile");
}
