import type { DefaultSession } from "next-auth";
import "next-auth/jwt";
import type { UserRole } from "@/lib/auth/roles";

declare module "next-auth" {
  interface User {
    id: string;
    role: UserRole;
    identifier: string;
    mustChangePassword: boolean;
    activeSessionId: string;
  }

  interface Session {
    user: {
      id: string;
      role: UserRole;
      identifier: string;
      mustChangePassword: boolean;
      activeSessionId: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
    identifier: string;
    mustChangePassword: boolean;
    activeSessionId: string;
  }
}
