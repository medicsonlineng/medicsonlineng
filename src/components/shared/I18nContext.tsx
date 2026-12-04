"use client";

import { createContext, useContext, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface I18nState {
  locale: string;
  dir: "ltr" | "rtl";
  messages: Record<string, string>;
}

interface I18nContextValue extends I18nState {
  t: (key: string) => string;
  switching: boolean;
  switchLanguage: (code: string) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  dir: "ltr",
  messages: {},
  t: (key: string) => key,
  switching: false,
  switchLanguage: async () => {},
});

export function I18nProvider({
  locale,
  dir,
  messages,
  children,
}: {
  locale: string;
  dir: "ltr" | "rtl";
  messages: Record<string, string>;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [state, setState] = useState<I18nState>({ locale, dir, messages });

  // Sync when server props genuinely change after RSC refresh or navigation
  useEffect(() => {
    setState((prev) => {
      const prevKeys = Object.keys(prev.messages);
      const nextKeys = Object.keys(messages);
      const sameMsgs =
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => prev.messages[k] === messages[k]);
      if (prev.locale === locale && prev.dir === dir && sameMsgs) {
        return prev;
      }
      return { locale, dir, messages };
    });
    if (typeof document !== "undefined") {
      if (document.documentElement.lang !== locale) document.documentElement.lang = locale;
      if (document.documentElement.dir !== dir) document.documentElement.dir = dir;
      document.body.classList.toggle("rtl", dir === "rtl");
    }
  }, [locale, dir, messages]);

  const switchLanguage = async (code: string) => {
    const targetCode = code.toLowerCase().trim();
    if (!targetCode || targetCode === state.locale) return;

    const optimisticDir: "ltr" | "rtl" = targetCode === "ar" ? "rtl" : "ltr";
    setState((prev) => ({
      ...prev,
      locale: targetCode,
      dir: optimisticDir,
    }));

    try {
      const res = await fetch("/api/global", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        credentials: "same-origin",
        body: JSON.stringify({ action: "language-switch", code: targetCode }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data) {
        setState({ locale, dir, messages });
        toast.error(json?.message?.error?.[0] || t("Oops! Language Not Found!"));
        return;
      }

      const nextCode = String(json.data.code || targetCode);
      const nextDir: "ltr" | "rtl" = json.data.dir === "rtl" ? "rtl" : "ltr";
      const nextMessages: Record<string, string> = json.data.messages || {};

      setState({ locale: nextCode, dir: nextDir, messages: nextMessages });

      if (typeof document !== "undefined") {
        document.documentElement.lang = nextCode;
        document.documentElement.dir = nextDir;
        document.body.classList.toggle("rtl", nextDir === "rtl");
      }

      if (json?.message?.success?.[0]) {
        toast.success(json.message.success[0]);
      }

      startTransition(() => {
        router.refresh();
      });
    } catch {
      setState({ locale, dir, messages });
      toast.error("Could not switch language. Please try again.");
    }
  };

  const t = (key: string) => {
    const val = state.messages[key];
    return val && val.trim().length > 0 ? val : key;
  };

  return (
    <I18nContext.Provider
      value={{
        ...state,
        t,
        switching: isPending,
        switchLanguage,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
