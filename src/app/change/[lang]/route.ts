import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db/mongoose";
import { Language } from "@/lib/models";
import { DEFAULT_LANGUAGES } from "@/lib/data/defaults";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ lang: string }> }
) {
  const { lang } = await context.params;
  const code = String(lang || "en").toLowerCase().trim();

  let matched: { code: string; dir: "ltr" | "rtl" } | undefined;
  try {
    await connectDB();
    const doc = await Language.findOne({ code }).lean();
    if (doc) matched = { code: doc.code, dir: doc.dir };
  } catch {
    // Fallback
  }

  if (!matched) {
    const def = DEFAULT_LANGUAGES.find((l) => l.code === code);
    if (def) matched = { code: def.code, dir: def.dir };
  }

  const referer = req.headers.get("referer");
  let redirectTarget = new URL("/", req.url);
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (refUrl.origin === new URL(req.url).origin) {
        redirectTarget = refUrl;
      }
    } catch {
      // ignore invalid referer
    }
  }

  const res = NextResponse.redirect(redirectTarget);
  if (matched) {
    res.cookies.set("dh_locale", matched.code, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    res.cookies.set("dh_dir", matched.dir, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    revalidatePath("/", "layout");
  }
  return res;
}
