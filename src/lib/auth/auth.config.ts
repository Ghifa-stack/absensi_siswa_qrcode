import type { NextAuthConfig } from "next-auth";
import type { UserRole } from "@/lib/auth/roles";

/** Edge-safe Auth.js configuration shared with Next.js middleware. */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 12,
  },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.identifier = user.identifier;
        token.mustChangePassword = user.mustChangePassword;
        token.activeSessionId = user.activeSessionId;
      }
      if (trigger === "update" && session && typeof session === "object") {
        const payload = session as { mustChangePassword?: boolean };
        if (typeof payload.mustChangePassword === "boolean") {
          token.mustChangePassword = payload.mustChangePassword;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as UserRole;
        session.user.identifier = token.identifier as string;
        session.user.mustChangePassword = Boolean(token.mustChangePassword);
        session.user.activeSessionId = token.activeSessionId as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
