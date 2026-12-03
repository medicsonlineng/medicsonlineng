import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("lang") || "en").toLowerCase().trim();
  const url = new URL(`/change/${encodeURIComponent(code)}`, req.url);
  revalidatePath("/", "layout");
  return NextResponse.redirect(url);
}
