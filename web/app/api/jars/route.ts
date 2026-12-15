// GET /api/jars: the promise_jar program on devnet, read-only. Open jars (decoded) plus the program's
// recent transactions. Reads plain devnet JSON-RPC; needs no wallet and no API key.
import "server-only";
import { NextResponse } from "next/server";
import { readProgram } from "@/lib/onchain";
import { SOLANA_ADDRESS } from "@/lib/address";

export const dynamic = "force-dynamic";

export async function GET() {
  const programId = process.env.NEXT_PUBLIC_PROGRAM_ID?.trim() ?? "";
  if (!SOLANA_ADDRESS.test(programId)) {
    return NextResponse.json({ error: "No program id configured (NEXT_PUBLIC_PROGRAM_ID)." }, { status: 503 });
  }
  try {
    return NextResponse.json(await readProgram(programId));
  } catch (e) {
    return NextResponse.json({ error: `Couldn't read devnet: ${(e as Error).message}` }, { status: 502 });
  }
}
