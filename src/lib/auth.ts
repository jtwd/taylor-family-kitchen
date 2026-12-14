import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { account, allowlist, rateLimit, session, signInLinks, user, verification } from "@/db/schema";

function previewEnabled() {
  return process.env.MAGIC_LINK_DEV_PREVIEW === "true";
}

async function allowlisted(email: string) {
  const rows = await db
    .select()
    .from(allowlist)
    .where(eq(allowlist.email, email.trim().toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification, rateLimit },
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://*.vercel.app",
  ],
  emailAndPassword: { enabled: false },
  rateLimit: { storage: "database" },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "child",
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (created) => {
          const row = await allowlisted(created.email);
          if (!row) {
            throw new APIError("FORBIDDEN", {
              message: "That email isn't on the family list.",
            });
          }
          return { data: { ...created, name: row.name, role: row.role } };
        },
      },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 60 * 15,
      storeToken: "hashed",
      sendMagicLink: async ({ email, url }) => {
        const row = await allowlisted(email);
        if (!row) {
          throw new APIError("FORBIDDEN", {
            message: "That email isn't on the family list.",
          });
        }
        if (process.env.RESEND_API_KEY && process.env.RESEND_FROM) {
          let response: Response;
          try {
            response = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({
                from: process.env.RESEND_FROM,
                to: email,
                subject: "Your Taylor Family Kitchen sign-in link",
                text: `Hello ${row.name},\n\nSign in to Taylor Family Kitchen\n${url}\n\nThis link expires in 15 minutes. If you didn't ask for it, you can ignore this email.`,
              }),
            });
          } catch {
            throw new APIError("INTERNAL_SERVER_ERROR", {
              message: "The sign-in email could not be sent. Resend did not respond.",
            });
          }
          if (!response.ok) {
            const detail = await resendError(response);
            throw new APIError("BAD_REQUEST", {
              message: `The sign-in email could not be sent. ${detail}`,
            });
          }
          return;
        }
        if (previewEnabled()) {
          await db.insert(signInLinks).values({ email: email.toLowerCase(), url });
          console.info(`Sign-in link for ${email}: ${url}`);
          return;
        }
        throw new APIError("INTERNAL_SERVER_ERROR", {
          message:
            "Sign-in email isn't set up yet. Add RESEND_API_KEY and RESEND_FROM, or MAGIC_LINK_DEV_PREVIEW=true for local use.",
        });
      },
    }),
    nextCookies(),
  ],
});

async function resendError(response: Response) {
  try {
    const body = (await response.json()) as { message?: string };
    if (body.message) return body.message;
  } catch {
    /* The body was not JSON. */
  }
  return `Resend returned ${response.status}. With Taylor Family Kitchen <onboarding@resend.dev>, mail is only delivered to the Resend account owner until a domain is verified.`;
}

export async function devSignInLink(email: string) {
  if (!previewEnabled()) return null;
  const rows = await db
    .select()
    .from(signInLinks)
    .where(eq(signInLinks.email, email.trim().toLowerCase()))
    .orderBy(desc(signInLinks.createdAt))
    .limit(1);
  return rows[0]?.url ?? null;
}
