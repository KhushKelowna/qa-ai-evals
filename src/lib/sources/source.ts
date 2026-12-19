import { z } from "zod";

/** Where a pinned source comes from (REQ-SRC-001). */
export const SourceSchema = z.strictObject({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, "repo must be owner/name"),
  commit: z.string().regex(/^[0-9a-f]{40}$/, "commit must be a full 40-character lower-case SHA"),
  path: z
    .string()
    .regex(/^[\w-]+(\/[\w-]+)*$/, "path must be a folder inside the repo, without .. or a leading /"),
  files: z
    .array(z.string().regex(/^[\w-][\w.-]*\.(md|ya?ml)$/, "must be a .md or .yaml file name without a folder"))
    .min(1, "list at least one file"),
});

export type Source = z.infer<typeof SourceSchema>;

export function parseSource(input: unknown): Source {
  const result = SourceSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid source: ${details}`);
  }
  return result.data;
}

export function rawFileUrl(source: Source, file: string): string {
  return `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${source.path}/${file}`;
}
