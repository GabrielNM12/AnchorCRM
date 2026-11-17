import { connection } from "next/server";
import { mutate, readDb } from "@/lib/db";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { sanitizeCampaign } from "@/lib/services";
import type { CampaignDetail } from "@/lib/types";

export async function GET(_req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    const db = await readDb();
    const campaign = db.campaigns.find((c) => c.id === id);
    if (!campaign) throw new HttpError("Campanha não encontrada.", 404);
    const contacts = new Map(db.contacts.map((c) => [c.id, c]));
    const messages = db.messages
      .filter((m) => m.campaignId === id && contacts.has(m.contactId))
      .map((m) => ({ ...m, contact: contacts.get(m.contactId)! }))
      .sort((a, b) => a.contact.name.localeCompare(b.contact.name, "pt-BR"));
    const detail: CampaignDetail = { campaign, messages };
    return json(detail);
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    const campaign = await mutate((db) => {
      const i = db.campaigns.findIndex((c) => c.id === id);
      if (i < 0) throw new HttpError("Campanha não encontrada.", 404);
      db.campaigns[i] = sanitizeCampaign(body, db, db.campaigns[i]);
      return db.campaigns[i];
    });
    return json(campaign);
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await mutate((db) => {
      if (!db.campaigns.some((c) => c.id === id)) throw new HttpError("Campanha não encontrada.", 404);
      db.campaigns = db.campaigns.filter((c) => c.id !== id);
      db.messages = db.messages.filter((m) => m.campaignId !== id);
    });
    return json({ ok: true });
  });
}
