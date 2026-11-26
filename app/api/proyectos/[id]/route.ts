import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Separación de sistemas (26/11/2026): las OT y PI se editan solo en el Maestro de Gestión.
export async function PUT() {
  return NextResponse.json({ error: "Las OT y PI se editan en el Maestro de Gestión." }, { status: 403 });
}
