import { NextResponse } from "next/server";
import { getWCOdds } from "@/lib/apis/odds";

export async function GET() {
  const map = await getWCOdds();
  return NextResponse.json(map);
}
