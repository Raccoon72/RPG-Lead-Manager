import { NextRequest, NextResponse } from "next/server";
import { TelemetryBatchSchema } from "@/schemas/upyourleads-config";

/**
 * POST /api/telemetry/batch
 * Accepte un lot d'événements de télémétrie.
 * Mode fallback localStorage : retourne 200 + count sans persister en base.
 * Production : upsert Drizzle (database.url requis).
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const result = TelemetryBatchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ error: "Validation failed", issues: result.error.issues }, { status: 422 });
  }

  const { events } = result.data;
  const eventIds = events.map((e) => e.eventId);

  /* Mode production : upsert Drizzle ici quand DATABASE_URL est disponible.
     Pour l'instant, le mode fallback accepte et acquitte sans persister. */

  return NextResponse.json({ acknowledged: eventIds.length, eventIds }, { status: 200 });
}
