import { connection } from "next/server";
import { mutate, readDb } from "@/lib/db";
import { handle, json, readBody } from "@/lib/http";
import { campaignStats, sanitizeCampaign } from "@/lib/services";

export async function GET() {
  await connection();
  return handle(async () => {
    const db = await readDb();
    const list = [...db.campaigns]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => ({ ...c, stats: campaignStats(db, c.id) }));
    return json(list);
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody(req);
    const campaign = await mutate((db) => {
      const c = sanitizeCampaign(body, db);
      db.campaigns.push(c);
      return c;
    });
    return json(campaign, 201);
  });
}
