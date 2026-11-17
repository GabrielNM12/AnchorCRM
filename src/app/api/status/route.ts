import { connection } from "next/server";
import { aiStatus } from "@/lib/ai";

export async function GET() {
  await connection();
  return Response.json(aiStatus());
}
