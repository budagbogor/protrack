import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Globe } from "lucide-react";
import { translateUiText } from "./enDictionary";

export type AppLanguage = "id" | "en";

export const LANGUAGE_STORAGE_KEY = "launchtrack_lang_v1";

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  t: (idText: string, enText: string) => string;
}

const DEFAULT_VALUE: LanguageContextValue = {
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: (_idText, enText) => enText,
};

const LanguageContext = createContext<LanguageContextValue>(DEFAULT_VALUE);

function readInitialLanguage(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "id" ? "id" : "en";
  } catch {
    return "en";
  }
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"]);
const TRANSLATABLE_ATTRS = ["placeholder", "title", "aria-label"] as const;

interface TrackedText {
  original: string;
  applied: string;
}

interface TrackedAttrs {
  [attr: string]: { original: string; applied: string };
}

function isSkippedElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.namespaceURI === "http://www.w3.org/2000/svg") return true;
  if (el.closest("[data-no-translate='true']")) return true;
  return false;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() =>
    typeof window !== "undefined" ? readInitialLanguage() : "en"
  );

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: AppLanguage = prev === "id" ? "en" : "id";
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const t = useCallback(
    (idText: string, enText: string) => (lang === "en" ? enText : idText),
    [lang]
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang;
  }, [lang]);

  // Reversible DOM phrase translator for all sub-views, modals, tables, and guides
  useEffect(() => {
    if (typeof document === "undefined" || lang !== "en") return;

    const trackedTextMap = new WeakMap<Text, TrackedText>();
    const trackedTextNodes = new Set<Text>();
    const trackedAttrMap = new WeakMap<Element, TrackedAttrs>();
    const trackedAttrElements = new Set<Element>();

    const applyToTextNode = (node: Text) => {
      const parent = node.parentElement;
      if (isSkippedElement(parent)) return;
      const current = node.nodeValue ?? "";
      if (!current.trim()) return;

      const prev = trackedTextMap.get(node);
      if (prev && current === prev.applied) return;

      const translated = translateUiText(current);
      if (translated !== current) {
        trackedTextMap.set(node, { original: current, applied: translated });
        trackedTextNodes.add(node);
        node.nodeValue = translated;
      }
    };

    const applyToElementAttrs = (el: Element) => {
      if (el.namespaceURI === "http://www.w3.org/2000/svg") return;
      if (el.closest("[data-no-translate='true']")) return;
      if (SKIP_TAGS.has(el.tagName) && el.tagName !== "TEXTAREA") return;

      for (const attr of TRANSLATABLE_ATTRS) {
        const val = el.getAttribute(attr);
        if (!val || !val.trim()) continue;
        const map = trackedAttrMap.get(el) || {};
        const prev = map[attr];
        if (prev && val === prev.applied) continue;

        const translated = translateUiText(val);
        if (translated !== val) {
          map[attr] = { original: val, applied: translated };
          trackedAttrMap.set(el, map);
          trackedAttrElements.add(el);
          el.setAttribute(attr, translated);
        }
      }
    };

    const walk = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        applyToTextNode(root as Text);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const el = root as Element;
      if (el.getAttribute("data-no-translate") === "true") return;
      if (el.namespaceURI === "http://www.w3.org/2000/svg") return;
      applyToElementAttrs(el);
      if (SKIP_TAGS.has(el.tagName)) return;

      const walker = document.createTreeWalker(
        el,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
          acceptNode(candidate) {
            if (candidate.nodeType === Node.ELEMENT_NODE) {
              const candEl = candidate as Element;
              if (
                candEl.namespaceURI === "http://www.w3.org/2000/svg" ||
                candEl.getAttribute("data-no-translate") === "true" ||
                SKIP_TAGS.has(candEl.tagName)
              ) {
                return NodeFilter.FILTER_REJECT;
              }
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );
      let node: Node | null = walker.nextNode();
      while (node) {
        if (node.nodeType === Node.TEXT_NODE) {
          applyToTextNode(node as Text);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          applyToElementAttrs(node as Element);
        }
        node = walker.nextNode();
      }
    };

    walk(document.body);

    const pendingNodes = new Set<Node>();
    let flushScheduled = false;
    let observerRef: MutationObserver | null = null;

    const flushPending = () => {
      flushScheduled = false;
      if (pendingNodes.size === 0) return;
      const batch = Array.from(pendingNodes);
      pendingNodes.clear();
      for (const n of batch) {
        if (!n.isConnected) continue;
        if (n.nodeType === Node.TEXT_NODE) {
          applyToTextNode(n as Text);
        } else if (n.nodeType === Node.ELEMENT_NODE) {
          walk(n);
        }
      }
      // Drop mutations caused by our own text/attribute writes to avoid re-entrancy
      observerRef?.takeRecords();
    };

    const scheduleNode = (node: Node) => {
      pendingNodes.add(node);
      if (!flushScheduled) {
        flushScheduled = true;
        queueMicrotask(flushPending);
      }
    };

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
          scheduleNode(m.target);
        } else if (m.type === "attributes" && m.target.nodeType === Node.ELEMENT_NODE) {
          applyToElementAttrs(m.target as Element);
        } else if (m.type === "childList") {
          m.addedNodes.forEach((n) => scheduleNode(n));
        }
      }
      observer.takeRecords();
    });
    observerRef = observer;

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });

    return () => {
      observer.disconnect();
      trackedTextNodes.forEach((node) => {
        const entry = trackedTextMap.get(node);
        if (entry && node.nodeValue === entry.applied) {
          node.nodeValue = entry.original;
        }
      });
      trackedTextNodes.clear();

      trackedAttrElements.forEach((el) => {
        const map = trackedAttrMap.get(el);
        if (!map) return;
        for (const attr of TRANSLATABLE_ATTRS) {
          const entry = map[attr];
          if (entry && el.getAttribute(attr) === entry.applied) {
            el.setAttribute(attr, entry.original);
          }
        }
      });
      trackedAttrElements.clear();
    };
  }, [lang]);

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t }),
    [lang, setLang, toggleLang, t]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

interface LanguageSwitchProps {
  compact?: boolean;
  className?: string;
}

export function LanguageSwitch({ compact = false, className = "" }: LanguageSwitchProps) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label={lang === "en" ? "Switch Language" : "Ubah Bahasa"}
      data-no-translate="true"
      className={`inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-lg shrink-0 ${className}`}
    >
      {!compact && (
        <Globe
          className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5 shrink-0 hidden sm:inline"
          aria-hidden="true"
        />
      )}
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        title="English"
        className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          lang === "en"
            ? "bg-blue-600 text-white shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("id")}
        aria-pressed={lang === "id"}
        title="Bahasa Indonesia"
        className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          lang === "id"
            ? "bg-blue-600 text-white shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        ID
      </button>
    </div>
  );
}
