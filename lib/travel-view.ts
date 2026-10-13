import { z } from "zod";

const place = z.string().trim().min(1).max(160);
const transport = z.enum(["flight", "train", "bus"]);
const scope = z.enum(["domestic", "international"]);

/** Only travel context is accepted. Account identity and timestamps come from the server. */
export const travelViewSchema = z.object({
  kind: z.enum(["tour", "hotel", "ticket"]),
  itemId: z.string().regex(/^[a-f0-9]{32}$/).optional(),
  transport: transport.optional(),
  origin: z.string().trim().max(160).optional(),
  destination: place.optional(),
  scope: scope.optional(),
}).strict().refine(value => Boolean(value.itemId) ||
  (value.kind === "ticket" && Boolean(value.transport) && Boolean(value.destination)),
{ message: "A published item or a ticket destination is required." });

export type TravelView = z.infer<typeof travelViewSchema>;
