import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/http/api-error";
import {
  getSchoolSettings,
  schoolSettingsSchema,
  updateSchoolSettings,
} from "@/server/services/settings.service";

export async function GET() {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const settings = await getSchoolSettings();
    return NextResponse.json(settings);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const authResult = await requireApiAuth(["ADMIN"]);
    if ("response" in authResult) return authResult.response;

    const body = schoolSettingsSchema.parse(await request.json());
    const updated = await updateSchoolSettings(body, authResult.user.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
