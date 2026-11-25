import { v } from "convex/values";
import { internalAction, internalMutation, mutation, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { getStaffUser } from "./lib/permissions";
import { ConvexError } from "convex/values";

// Images are kept in Convex file storage. An image's publicId is "convex:<storageId>".
// (The module keeps its historical name; no Cloudinary account is used.)
const PREFIX = "convex:";
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/x-icon", "image/gif"];
const MAX_BYTES = 10 * 1024 * 1024;

/** Copies a remote image into storage (product import). */
export async function uploadFromUrl(ctx: ActionCtx, url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Image ${res.status}`);
  const blob = await res.blob();
  if (!TYPES.includes(blob.type) || blob.size > MAX_BYTES) throw new Error(`Image refusée (${blob.type}, ${blob.size} octets)`);
  const id = await ctx.storage.store(blob);
  const stored = await ctx.storage.getUrl(id);
  if (!stored) throw new Error("Image introuvable après envoi");
  return { publicId: `${PREFIX}${id}`, url: stored };
}

/** One-time upload address for a staff member. */
export const uploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    if (!(await getStaffUser(ctx))) throw new ConvexError({ code: "FORBIDDEN", message: "Accès refusé." });
    return ctx.storage.generateUploadUrl();
  },
});

/** Checks the uploaded file and returns the image to save. Refused files are deleted. */
export const finishUpload = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    if (!(await getStaffUser(ctx))) throw new ConvexError({ code: "FORBIDDEN", message: "Accès refusé." });
    const meta = await ctx.db.system.get(storageId);
    const url = await ctx.storage.getUrl(storageId);
    if (!meta || !url || !TYPES.includes(meta.contentType ?? "") || meta.size > MAX_BYTES) {
      if (meta) await ctx.storage.delete(storageId);
      throw new ConvexError({ code: "INVALID", message: "Image refusée (format ou taille)." });
    }
    return { publicId: `${PREFIX}${storageId}`, url };
  },
});

export const _delete = internalMutation({
  args: { storageId: v.string() },
  handler: async (ctx, { storageId }) => {
    const id = ctx.db.system.normalizeId("_storage", storageId);
    if (id && (await ctx.db.system.get(id))) await ctx.storage.delete(id as Id<"_storage">);
  },
});

export const destroyMany = internalAction({
  args: { publicIds: v.array(v.string()) },
  handler: async (ctx, { publicIds }) => {
    for (const id of publicIds) {
      if (id.startsWith(PREFIX)) await ctx.runMutation(internal.cloudinary._delete, { storageId: id.slice(PREFIX.length) });
    }
  },
});
