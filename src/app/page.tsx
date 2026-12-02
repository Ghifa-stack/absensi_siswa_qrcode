import { redirect } from "next/navigation";
import { getRoleHomePath } from "@/lib/auth/authorization";
import { verifyServerSession } from "@/lib/auth/session";

export default async function HomePage() {
  const result = await verifyServerSession();
  if (result.status !== "ok") {
    redirect("/login");
  }
  if (result.user.mustChangePassword) {
    redirect("/ganti-kata-sandi");
  }
  redirect(getRoleHomePath(result.user.role));
}
