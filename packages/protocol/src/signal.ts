import { z } from "zod";

const sessionDescriptionSchema = z
  .object({
    type: z.enum(["offer", "answer", "pranswer", "rollback"]),
    sdp: z.string().optional(),
  })
  .readonly();

const iceCandidateSchema = z
  .object({
    candidate: z.string(),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().int().nonnegative().nullable().optional(),
    usernameFragment: z.string().nullable().optional(),
  })
  .readonly();

/** WebRTC negotiation payload relayed between two peers. A null candidate marks end-of-candidates. */
export const signalDataSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("description"), description: sessionDescriptionSchema }).readonly(),
  z.object({ kind: z.literal("candidate"), candidate: iceCandidateSchema.nullable() }).readonly(),
]);
export type SignalData = z.infer<typeof signalDataSchema>;
