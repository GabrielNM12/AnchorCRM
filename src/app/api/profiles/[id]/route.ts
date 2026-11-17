import { mutate } from "@/lib/db";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { sanitizeProfile } from "@/lib/services";

export async function PATCH(req: Request, ctx: RouteContext<"/api/profiles/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    const profile = await mutate((db) => {
      const i = db.profiles.findIndex((p) => p.id === id);
      if (i < 0) throw new HttpError("Perfil não encontrado.", 404);
      db.profiles[i] = sanitizeProfile(body, db.profiles[i]);
      return db.profiles[i];
    });
    return json(profile);
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/profiles/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await mutate((db) => {
      if (!db.profiles.some((p) => p.id === id)) throw new HttpError("Perfil não encontrado.", 404);
      db.profiles = db.profiles.filter((p) => p.id !== id);
      for (const c of db.campaigns) if (c.defaultProfileId === id) c.defaultProfileId = null;
      for (const m of db.messages) if (m.profileId === id) m.profileId = null;
    });
    return json({ ok: true });
  });
}
