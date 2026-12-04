"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import { SiteSectionConst } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";
import RichTextEditor from "@/components/admin/RichTextEditor";
import TagInput from "@/components/admin/TagInput";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface FieldDef {
  key: string;
  label: string;
  multiline?: boolean;
}

interface ItemConfig {
  hasImage?: boolean;
  hasIcon?: boolean;
  hasLink?: boolean;
  hasStar?: boolean;
  hasDetailsItems?: boolean;
  langFields: FieldDef[];
}

interface SectionSchema {
  label: string;
  images?: Array<{ key: string; label: string }>;
  extraTopFields?: Array<{ key: string; label: string; nested?: string }>;
  langFields: FieldDef[];
  isFooter?: boolean;
  itemConfig?: ItemConfig;
}

const SECTION_SCHEMAS: Record<string, SectionSchema> = {
  [SiteSectionConst.BANNER_SECTION]: {
    label: "Banner Section",
    images: [
      { key: "image", label: "Banner Image" },
      { key: "secondary_image", label: "Secondary Image" },
    ],
    langFields: [
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
      { key: "left_button", label: "Left Button" },
      { key: "right_button", label: "Right Button" },
    ],
    itemConfig: {
      hasImage: true,
      langFields: [
        { key: "title", label: "Title" },
        { key: "description", label: "Description", multiline: true },
      ],
    },
  },
  [SiteSectionConst.FEATURES_SECTION]: {
    label: "Features Section",
    langFields: [
      { key: "section_title", label: "Section Title" },
      { key: "heading", label: "Heading" },
    ],
    itemConfig: {
      langFields: [
        { key: "title", label: "Title" },
        { key: "details", label: "Details", multiline: true },
      ],
    },
  },
  [SiteSectionConst.SERVICES_SECTION]: {
    label: "Services Section",
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
    ],
    itemConfig: {
      hasImage: true,
      langFields: [
        { key: "title", label: "Service Title" },
        { key: "description", label: "Description", multiline: true },
      ],
    },
  },
  [SiteSectionConst.HOW_ITS_WORK_SECTION]: {
    label: "How Its Work Section",
    langFields: [
      { key: "section_title", label: "Section Title" },
      { key: "heading", label: "Heading" },
    ],
    itemConfig: {
      langFields: [
        { key: "title", label: "Step Title" },
        { key: "description", label: "Description", multiline: true },
      ],
    },
  },
  [SiteSectionConst.STATISTICS]: {
    label: "Statistics Section",
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
    ],
    itemConfig: {
      langFields: [
        { key: "item_counter_value", label: "Counter Value (e.g. 200+)" },
        { key: "item_title", label: "Title" },
        { key: "item_description", label: "Description" },
      ],
    },
  },
  [SiteSectionConst.DOWNLOAD_APP_SECTION]: {
    label: "Download App Section",
    images: [{ key: "image", label: "Section Image" }],
    langFields: [
      { key: "section_title", label: "Section Title" },
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
    ],
    itemConfig: {
      hasImage: true,
      hasIcon: true,
      hasLink: true,
      langFields: [
        { key: "item_title", label: "Badge Subtitle" },
        { key: "item_heading", label: "Store Title (e.g. Google Play)" },
      ],
    },
  },
  [SiteSectionConst.ABOUT_US_SECTION]: {
    label: "About Us Section",
    images: [{ key: "image", label: "About Us Image" }],
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
    ],
    itemConfig: {
      langFields: [{ key: "title", label: "Bullet Point" }],
    },
  },
  [SiteSectionConst.FAQ_SECTION]: {
    label: "FAQ Section",
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
    ],
    itemConfig: {
      langFields: [
        { key: "question", label: "Question" },
        { key: "answer", label: "Answer", multiline: true },
      ],
    },
  },
  [SiteSectionConst.CONTACT_SECTION]: {
    label: "Contact Section",
    extraTopFields: [
      { key: "phone", label: "Phone" },
      { key: "email", label: "Support Email" },
      { key: "address", label: "Address" },
      { key: "map_url", label: "Google Map Embed URL / Location" },
    ],
    langFields: [
      { key: "title", label: "Heading" },
      { key: "description", label: "Description", multiline: true },
    ],
  },
  [SiteSectionConst.BLOG_SECTION]: {
    label: "Blog Section",
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
    ],
  },
  [SiteSectionConst.CLIENT_FEEDBACK_SECTION]: {
    label: "Clients Feedback Section",
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
    ],
    itemConfig: {
      hasImage: true,
      hasStar: true,
      langFields: [
        { key: "name", label: "Client Name" },
        { key: "designation", label: "Role / Designation" },
        { key: "comment", label: "Testimonial", multiline: true },
      ],
    },
  },
  [SiteSectionConst.FOOTER_SECTION]: {
    label: "Footer Section",
    isFooter: true,
    langFields: [{ key: "contact_desc", label: "Footer Description", multiline: true }],
  },
  [SiteSectionConst.VENDOR_BANNER_SECTION]: {
    label: "Hospital Banner Section",
    images: [{ key: "image", label: "Hospital Banner Image" }],
    langFields: [
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
      { key: "button", label: "CTA Button" },
    ],
  },
  [SiteSectionConst.VENDOR_FEATURES_SECTION]: {
    label: "Hospital Features Section",
    langFields: [
      { key: "section_title", label: "Section Title" },
      { key: "heading", label: "Heading" },
      { key: "description", label: "Description", multiline: true },
    ],
    itemConfig: {
      hasDetailsItems: true,
      langFields: [{ key: "title", label: "Feature Title" }],
    },
  },
  [SiteSectionConst.VENDOR_REQUIREMENTS_SECTION]: {
    label: "Hospital Requirements Section",
    langFields: [
      { key: "title", label: "Section Title" },
      { key: "heading", label: "Heading" },
      { key: "sub_heading", label: "Sub Heading", multiline: true },
    ],
    itemConfig: {
      hasIcon: true,
      langFields: [
        { key: "item_title", label: "Requirement Title" },
        { key: "item_description", label: "Description", multiline: true },
      ],
    },
  },
};

const SECTION_KEYS = Object.keys(SECTION_SCHEMAS);

interface KycField {
  label: string;
  name: string;
  type: "text" | "textarea" | "file" | "select";
  required: boolean;
  validation?: {
    min?: number;
    max?: number;
    mimes?: string[];
    options?: string[];
  };
}

interface LangItem {
  code: string;
  name: string;
}

type JsonMap = Record<string, unknown>;

function resolveSectionImage(val: unknown): string {
  const s = String(val || "").trim();
  if (!s) return "/backend/images/default/default.webp";
  if (s.startsWith("http") || s.startsWith("/") || s.startsWith("data:")) return s;
  const r2Base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "");
  if (r2Base && (s.startsWith("site-sections/") || s.startsWith("blogs/"))) {
    return `${r2Base}/${s}`;
  }
  const clean = s.replace(/^(site-sections|blogs)\//, "");
  return `/frontend/images/site-section/${clean}`;
}

function AdminSetupSectionsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const urlSection = searchParams.get("section");

  const resolvedTab: "sections" | "blogs" | "pages" | "links" | "extensions" | "kyc" =
    urlTab === "blogs" ||
    urlTab === "pages" ||
    urlTab === "links" ||
    urlTab === "extensions" ||
    urlTab === "kyc"
      ? urlTab
      : "sections";

  const [tab, setTab] = useState<"sections" | "blogs" | "pages" | "links" | "extensions" | "kyc">(resolvedTab);
  const [activeKey, setActiveKey] = useState<string>(
    urlSection && SECTION_SCHEMAS[urlSection] ? urlSection : SiteSectionConst.BANNER_SECTION
  );
  const [langs, setLangs] = useState<LangItem[]>([{ code: "en", name: "English" }]);
  const [langTab, setLangTab] = useState("en");
  const [sectionData, setSectionData] = useState<JsonMap>({});
  const [rawMode, setRawMode] = useState(false);
  const [rawJson, setRawJson] = useState("{}");
  const [loadingSection, setLoadingSection] = useState(true);
  const [savingSection, setSavingSection] = useState(false);

  // CMS Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemDraft, setItemDraft] = useState<JsonMap>({});
  const [itemLangTab, setItemLangTab] = useState("en");
  const [itemQrPreview, setItemQrPreview] = useState("");
  const [uploadedPreviewUrls, setUploadedPreviewUrls] = useState<Record<string, string>>({});

  // Meta collections
  const [pages, setPages] = useState<Array<{ _id: string; slug: string; title: string; url: string; status: boolean }>>([]);
  const [usefulLinks, setUsefulLinks] = useState<Array<{ _id: string; slug: string; status: boolean; editable?: boolean; title: { language?: Record<string, { title?: string }> }; content?: { language?: Record<string, { content?: string }> } }>>([]);
  const [blogs, setBlogs] = useState<Array<{ _id: string; slug: string; status: boolean; category_id?: { _id?: string; slug?: string; name?: { language?: Record<string, { name?: string }> } }; data: { image?: string; language?: Record<string, { title?: string; description?: string; tags?: string[] }> } }>>([]);
  const [blogCategories, setBlogCategories] = useState<Array<{ _id: string; slug: string; status?: boolean; name: { language?: Record<string, { name?: string }> } }>>([]);
  const [extensions, setExtensions] = useState<Array<{ _id: string; name: string; slug: string; status: number; shortcode?: Record<string, { title: string; value: string }> }>>([]);
  const [kycFields, setKycFields] = useState<KycField[]>([]);

  // Blog create/edit full PHP card state
  const [blogEditorOpen, setBlogEditorOpen] = useState(false);
  const [editBlogId, setEditBlogId] = useState<string | null>(null);
  const [blogLangTab, setBlogLangTab] = useState("en");
  const [blogLangData, setBlogLangData] = useState<Record<string, { title: string; description: string; tags: string[] }>>({
    en: { title: "", description: "", tags: [] },
  });
  const [blogCatId, setBlogCatId] = useState("");
  const [blogImage, setBlogImage] = useState("");
  const [savingBlog, setSavingBlog] = useState(false);

  // Blog Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catLangTab, setCatLangTab] = useState("en");
  const [editCatId, setEditCatId] = useState<string | null>(null);
  const [catLangData, setCatLangData] = useState<Record<string, { name: string }>>({ en: { name: "" } });

  // Useful Link modal state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkLangTab, setLinkLangTab] = useState("en");
  const [editLinkId, setEditLinkId] = useState<string | null>(null);
  const [linkTitleLang, setLinkTitleLang] = useState<Record<string, { title: string }>>({ en: { title: "" } });
  const [linkContentLang, setLinkContentLang] = useState<Record<string, { content: string }>>({ en: { content: "" } });

  // Extension modal state
  const [editExt, setEditExt] = useState<{ _id: string; name: string; slug: string; shortcode?: Record<string, { title: string; value: string }> } | null>(null);

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState<{ title: string; message: string; onConfirm: () => Promise<void> } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // KYC field builder state
  const [kycStatus, setKycStatus] = useState(true);
  const [editKycIdx, setEditKycIdx] = useState<number | null>(null);
  const [kycLabel, setKycLabel] = useState("");
  const [kycType, setKycType] = useState<KycField["type"]>("text");
  const [kycReq, setKycReq] = useState(true);
  const [kycOptions, setKycOptions] = useState("");
  const [kycMimes, setKycMimes] = useState("jpg,png,jpeg,webp,pdf");
  const [kycMin, setKycMin] = useState("");
  const [kycMax, setKycMax] = useState("");

  useEffect(() => {
    setTab(resolvedTab);
  }, [resolvedTab]);

  useEffect(() => {
    if (urlSection && SECTION_SCHEMAS[urlSection]) {
      setActiveKey(urlSection);
      setTab("sections");
    }
  }, [urlSection]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingSection(true);
    fetch(`/api/admin/sections?key=${encodeURIComponent(activeKey)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((j) => {
        const val = (j?.data?.section?.value || {}) as JsonMap;
        setSectionData(val);
        setRawJson(JSON.stringify(val, null, 2));
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSection(false);
      });
    return () => controller.abort();
  }, [activeKey]);

  const loadMeta = () => {
    Promise.all([
      fetch("/api/admin/setup-pages", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/useful-links", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/blogs", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/extensions", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/setup-kyc", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/languages", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([p, u, b, e, k, l]) => {
      setPages(p?.data?.pages || []);
      setUsefulLinks(u?.data?.links || []);
      setBlogs(b?.data?.blogs || []);
      const cats = b?.data?.categories || [];
      setBlogCategories(cats);
      if (cats[0] && !blogCatId) setBlogCatId(cats[0]._id);
      setExtensions(e?.data?.extensions || []);
      const hospKyc = (k?.data?.kycs || []).find((x: { slug: string }) => x.slug === "hospital") || (k?.data?.kycs || [])[0];
      setKycFields(hospKyc?.fields || []);
      setKycStatus(hospKyc?.status !== false);
      const langList: LangItem[] = l?.data?.languages || [];
      if (langList.length > 0) setLangs(langList);
    });
  };

  useEffect(() => {
    loadMeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistSection = async (nextVal: JsonMap, successMsg?: string) => {
    setSavingSection(true);
    try {
      const res = await fetch("/api/admin/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: activeKey, value: nextVal }),
      });
      if (res.ok) {
        setSectionData(nextVal);
        setRawJson(JSON.stringify(nextVal, null, 2));
        toast.success(successMsg || `${SECTION_SCHEMAS[activeKey]?.label || activeKey} updated!`);
        router.refresh();
      } else toast.error("Failed to save section.");
    } finally {
      setSavingSection(false);
    }
  };

  useEffect(() => {
    if (activeKey !== SiteSectionConst.DOWNLOAD_APP_SECTION) {
      setItemQrPreview("");
      return;
    }
    const linkStr = String(itemDraft.link || "").trim();
    if (linkStr.startsWith("http")) {
      QRCode.toDataURL(linkStr, { width: 180, margin: 1 })
        .then(setItemQrPreview)
        .catch(() => setItemQrPreview(""));
    } else {
      setItemQrPreview("");
    }
  }, [activeKey, itemDraft.link]);

  const uploadSectionImg = async (
    file: File | undefined,
    onDone: (key: string) => void,
    oldKey?: string
  ) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", "site-section");
    if (oldKey) fd.append("oldKey", oldKey);
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (res.ok && json?.data?.key) {
      if (json.data.url) {
        setUploadedPreviewUrls((prev) => ({ ...prev, [json.data.key]: json.data.url }));
      }
      onDone(json.data.key);
      toast.success("Image uploaded!");
    } else toast.error(json?.message?.error?.[0] || "Image upload failed.");
  };

  const schema = SECTION_SCHEMAS[activeKey];

  const getLangField = (source: JsonMap, lCode: string, fKey: string, isFooter = false): string => {
    const langRoot = isFooter
      ? ((source.contact as JsonMap)?.language as JsonMap) || {}
      : (source.language as JsonMap) || {};
    return String(((langRoot[lCode] as JsonMap) || {})[fKey] || "");
  };

  const setLangField = (source: JsonMap, lCode: string, fKey: string, val: string, isFooter = false): JsonMap => {
    if (isFooter) {
      const contact = (source.contact as JsonMap) || {};
      const langRoot = (contact.language as JsonMap) || {};
      const entry = (langRoot[lCode] as JsonMap) || {};
      return {
        ...source,
        contact: {
          ...contact,
          language: { ...langRoot, [lCode]: { ...entry, [fKey]: val } },
        },
      };
    }
    const langRoot = (source.language as JsonMap) || {};
    const entry = (langRoot[lCode] as JsonMap) || {};
    return {
      ...source,
      language: { ...langRoot, [lCode]: { ...entry, [fKey]: val } },
    };
  };

  const itemsObj = (sectionData.items as Record<string, JsonMap>) || {};
  const itemEntries = Object.entries(itemsObj);

  const openAddItem = () => {
    setEditingItemId(null);
    setItemDraft({ star: 5, language: {} });
    setItemLangTab(langs[0]?.code || "en");
    setItemModalOpen(true);
  };

  const openEditItem = (id: string, item: JsonMap) => {
    setEditingItemId(id);
    setItemDraft(JSON.parse(JSON.stringify(item)));
    setItemLangTab(langs[0]?.code || "en");
    setItemModalOpen(true);
  };

  const saveItemModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = editingItemId || `item_${Date.now()}`;
    const nextItem: JsonMap = { ...itemDraft, id };
    const nextSection: JsonMap = {
      ...sectionData,
      items: { ...itemsObj, [id]: nextItem },
    };
    await persistSection(nextSection, editingItemId ? "Item updated!" : "Item added!");
    setItemModalOpen(false);
  };

  const deleteSectionItem = async (id: string) => {
    const nextItems = { ...itemsObj };
    delete nextItems[id];
    await persistSection({ ...sectionData, items: nextItems }, "Item removed.");
  };

  const socialLinks: Array<{ icon: string; link: string }> = Array.isArray(
    (sectionData.contact as JsonMap)?.social_links
  )
    ? ((sectionData.contact as JsonMap).social_links as Array<{ icon: string; link: string }>)
    : [];

  const openAddBlog = () => {
    setEditBlogId(null);
    setBlogLangTab(langs[0]?.code || "en");
    const init: Record<string, { title: string; description: string; tags: string[] }> = {};
    langs.forEach((l) => {
      init[l.code] = { title: "", description: "", tags: [] };
    });
    setBlogLangData(init);
    setBlogCatId(blogCategories[0]?._id || "");
    setBlogImage("");
    setBlogEditorOpen(true);
  };

  const openEditBlog = (b: typeof blogs[number]) => {
    setEditBlogId(b._id);
    setBlogLangTab(langs[0]?.code || "en");
    const init: Record<string, { title: string; description: string; tags: string[] }> = {};
    const srcLang = b.data?.language || {};
    langs.forEach((l) => {
      const entry = srcLang[l.code] || {};
      init[l.code] = {
        title: entry.title || "",
        description: entry.description || "",
        tags: Array.isArray(entry.tags) ? entry.tags : [],
      };
    });
    setBlogLangData(init);
    setBlogCatId(b.category_id?._id || blogCategories[0]?._id || "");
    setBlogImage(b.data?.image || "");
    setBlogEditorOpen(true);
  };

  const saveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    const enTitle = blogLangData.en?.title?.trim() || Object.values(blogLangData).find((v) => v.title.trim())?.title?.trim();
    if (!enTitle) {
      toast.error("Please enter a blog title.");
      return;
    }
    setSavingBlog(true);
    try {
      const res = await fetch("/api/admin/blogs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: editBlogId ? "update" : "create",
          id: editBlogId || undefined,
          category_id: blogCatId || blogCategories[0]?._id,
          image: blogImage || undefined,
          language: blogLangData,
        }),
      });
      if (res.ok) {
        toast.success(editBlogId ? "Blog updated successfully!" : "Blog published successfully!");
        setBlogEditorOpen(false);
        setEditBlogId(null);
        loadMeta();
        router.refresh();
      } else {
        toast.error("Failed to save blog.");
      }
    } finally {
      setSavingBlog(false);
    }
  };

  const openAddCategory = () => {
    setEditCatId(null);
    setCatLangTab(langs[0]?.code || "en");
    const init: Record<string, { name: string }> = {};
    langs.forEach((l) => {
      init[l.code] = { name: "" };
    });
    setCatLangData(init);
    setCatModalOpen(true);
  };

  const openEditCategory = (c: typeof blogCategories[number]) => {
    setEditCatId(c._id);
    setCatLangTab(langs[0]?.code || "en");
    const init: Record<string, { name: string }> = {};
    const src = c.name?.language || {};
    langs.forEach((l) => {
      init[l.code] = { name: src[l.code]?.name || "" };
    });
    setCatLangData(init);
    setCatModalOpen(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/blogs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editCatId
          ? { op: "category-update", id: editCatId, language: catLangData }
          : { op: "category-create", language: catLangData }
      ),
    });
    if (res.ok) {
      toast.success(editCatId ? "Category updated!" : "Category created!");
      setCatModalOpen(false);
      setEditCatId(null);
      loadMeta();
    } else {
      toast.error("Failed to save category.");
    }
  };

  const openAddUsefulLink = () => {
    setEditLinkId(null);
    setLinkLangTab(langs[0]?.code || "en");
    const tInit: Record<string, { title: string }> = {};
    const cInit: Record<string, { content: string }> = {};
    langs.forEach((l) => {
      tInit[l.code] = { title: "" };
      cInit[l.code] = { content: "" };
    });
    setLinkTitleLang(tInit);
    setLinkContentLang(cInit);
    setLinkModalOpen(true);
  };

  const openEditUsefulLink = (u: typeof usefulLinks[number]) => {
    setEditLinkId(u._id);
    setLinkLangTab(langs[0]?.code || "en");
    const tInit: Record<string, { title: string }> = {};
    const cInit: Record<string, { content: string }> = {};
    langs.forEach((l) => {
      tInit[l.code] = { title: u.title?.language?.[l.code]?.title || "" };
      cInit[l.code] = { content: u.content?.language?.[l.code]?.content || "" };
    });
    setLinkTitleLang(tInit);
    setLinkContentLang(cInit);
    setLinkModalOpen(true);
  };

  const saveUsefulLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/useful-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: editLinkId ? "update" : "create",
        id: editLinkId || undefined,
        title_language: linkTitleLang,
        content_language: linkContentLang,
      }),
    });
    if (res.ok) {
      toast.success(editLinkId ? "Useful link updated!" : "Useful link added!");
      setLinkModalOpen(false);
      setEditLinkId(null);
      loadMeta();
      router.refresh();
    } else {
      toast.error("Failed to save useful link.");
    }
  };

  const saveExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExt) return;
    const res = await fetch("/api/admin/extensions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editExt._id, shortcode: editExt.shortcode }),
    });
    if (res.ok) {
      toast.success("Extension credentials saved!");
      setEditExt(null);
      loadMeta();
      router.refresh();
    } else {
      toast.error("Failed to save extension.");
    }
  };

  const saveKycFields = async (updatedFields: KycField[], nextStatus?: boolean) => {
    const res = await fetch("/api/admin/setup-kyc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: updatedFields,
        ...(typeof nextStatus === "boolean" ? { status: nextStatus } : {}),
      }),
    });
    if (res.ok) {
      toast.success("Hospital KYC configuration updated!");
      setKycFields(updatedFields);
      if (typeof nextStatus === "boolean") setKycStatus(nextStatus);
    } else {
      toast.error("Failed to save KYC configuration.");
    }
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <h5 className="title mb-0">Setup Web Content &amp; CMS</h5>
        <div className="btn-group flex-wrap">
          {([
            ["sections", "SECTIONS"],
            ["blogs", "BLOGS"],
            ["pages", "SETUP PAGES"],
            ["links", "USEFUL LINKS"],
            ["extensions", "EXTENSIONS"],
            ["kyc", "SETUP KYC"],
          ] as const).map(([key, label]) => (
            <button key={key} type="button" className={`btn btn-sm ${tab === key ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "sections" && schema && (
        <div className="row g-3">
          <div className="col-lg-3 col-md-4">
            <label className="small fw-bold mb-2">CMS Section</label>
            <div className="list-group">
              {SECTION_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`list-group-item list-group-item-action small ${activeKey === k ? "active" : ""}`}
                  style={activeKey === k ? { background: "#5a5278", borderColor: "#5a5278" } : undefined}
                  onClick={() => {
                    setActiveKey(k);
                    setItemModalOpen(false);
                  }}
                >
                  {SECTION_SCHEMAS[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="col-lg-9 col-md-8">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="mb-0">{schema.label}</h6>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setRawMode((v) => !v)}>
                {rawMode ? "Visual Editor" : "Raw JSON"}
              </button>
            </div>

            {loadingSection ? (
              <div className="p-5 border rounded text-center text-muted small">
                Loading {schema.label}...
              </div>
            ) : rawMode ? (
              <div>
                <textarea
                  className="form--control font-monospace"
                  style={{ minHeight: "420px" }}
                  value={rawJson}
                  onChange={(e) => setRawJson(e.target.value)}
                />
                <button
                  type="button"
                  className="btn--base mt-3"
                  disabled={savingSection}
                  onClick={() => {
                    try {
                      persistSection(JSON.parse(rawJson));
                    } catch {
                      toast.error("Invalid JSON syntax.");
                    }
                  }}
                >
                  {savingSection ? "Saving..." : "Save Raw JSON"}
                </button>
              </div>
            ) : (
              <div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    persistSection(sectionData);
                  }}
                  className="p-3 border rounded mb-4"
                >
                  {schema.images && schema.images.length > 0 && (
                    <div className="row g-3 mb-4">
                      {schema.images.map((imgDef) => (
                        <div key={imgDef.key} className="col-md-6">
                          <label className="small fw-bold d-block mb-1">{imgDef.label}</label>
                          <img
                            src={resolveSectionImage(sectionData[imgDef.key])}
                            alt={imgDef.label}
                            className="mb-2 rounded border"
                            style={{ width: "100%", maxHeight: "140px", objectFit: "cover" }}
                          />
                          <input
                            type="file"
                            accept="image/*"
                            className="form--control"
                            style={{ height: "auto" }}
                            onChange={(e) =>
                              uploadSectionImg(e.target.files?.[0], (uploadedKey) =>
                                setSectionData((prev) => ({ ...prev, [imgDef.key]: uploadedKey }))
                              )
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {schema.extraTopFields && (
                    <div className="row g-3 mb-4">
                      {schema.extraTopFields.map((ef) => {
                        const val = ef.nested
                          ? String(((sectionData[ef.nested] as JsonMap) || {})[ef.key] || "")
                          : String(sectionData[ef.key] || "");
                        return (
                          <div key={ef.key} className={ef.key === "map_url" ? "col-12" : "col-md-6"}>
                            <label className="small fw-bold">{ef.label}</label>
                            <input
                              className="form--control"
                              placeholder={
                                ef.key === "map_url"
                                  ? "Paste Google Maps embed URL, <iframe> tag, or city/address (e.g. Victoria Island, Lagos)"
                                  : ""
                              }
                              value={val}
                              onChange={(e) => {
                                let v = e.target.value;
                                if (ef.key === "map_url" && v.includes("<iframe")) {
                                  const match = v.match(/src=["']([^"']+)["']/i);
                                  if (match?.[1]) v = match[1];
                                }
                                if (ef.nested) {
                                  const sub = (sectionData[ef.nested] as JsonMap) || {};
                                  setSectionData({
                                    ...sectionData,
                                    [ef.nested]: { ...sub, [ef.key]: v },
                                  });
                                } else {
                                  setSectionData({ ...sectionData, [ef.key]: v });
                                }
                              }}
                            />
                            {ef.key === "map_url" && (
                              <div className="mt-2">
                                <small className="text-muted d-block mb-2">
                                  Accepts a Google Maps Embed URL, pasted &lt;iframe&gt; snippet, or plain street/city address.
                                  {val ? "" : " Leave blank to auto-locate from the Address field."}
                                </small>
                                {(val || String(sectionData.address || "").trim()) && (
                                  <div className="border rounded overflow-hidden" style={{ height: "200px" }}>
                                    <iframe
                                      title="Map Preview"
                                      width="100%"
                                      height="200"
                                      style={{ border: 0 }}
                                      src={(() => {
                                        const raw = (val || String(sectionData.address || "")).trim();
                                        if (/^https?:\/\//i.test(raw)) {
                                          return raw.includes("output=embed") || raw.includes("/maps/embed")
                                            ? raw
                                            : `https://maps.google.com/maps?q=${encodeURIComponent(raw)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
                                        }
                                        return `https://maps.google.com/maps?q=${encodeURIComponent(raw)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
                                      })()}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeKey === SiteSectionConst.CONTACT_SECTION && (() => {
                    const rawScheds = sectionData.schedules;
                    const scheduleList: Array<{ schedule: string }> = Array.isArray(rawScheds)
                      ? rawScheds.map((s) =>
                          typeof s === "string"
                            ? { schedule: s }
                            : { schedule: String((s as Record<string, unknown>)?.schedule || "") }
                        )
                      : rawScheds && typeof rawScheds === "object"
                      ? Object.values(rawScheds as Record<string, unknown>)
                          .map((v) =>
                            typeof v === "string"
                              ? { schedule: v }
                              : { schedule: String((v as Record<string, unknown>)?.schedule || "") }
                          )
                          .filter((x) => x.schedule)
                      : [{ schedule: "" }];
                    const safeRows = scheduleList.length > 0 ? scheduleList : [{ schedule: "" }];

                    return (
                      <div className="p-3 mb-4 border rounded bg-light">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <label className="small fw-bold mb-0">Office Hours / Schedules</label>
                          <button
                            type="button"
                            className="btn btn-sm btn--base"
                            onClick={() =>
                              setSectionData({
                                ...sectionData,
                                schedules: [...safeRows, { schedule: "" }],
                              })
                            }
                          >
                            <i className="las la-plus me-1" /> Add Schedule Row
                          </button>
                        </div>
                        <div className="d-flex flex-column gap-2">
                          {safeRows.map((row, idx) => (
                            <div key={idx} className="d-flex gap-2 align-items-center">
                              <input
                                className="form--control"
                                placeholder="e.g. Monday - Friday: 9:00 AM - 6:00 PM"
                                value={row.schedule}
                                onChange={(e) => {
                                  const next = safeRows.map((r, i) =>
                                    i === idx ? { schedule: e.target.value } : r
                                  );
                                  setSectionData({ ...sectionData, schedules: next });
                                }}
                              />
                              <button
                                type="button"
                                className="btn btn-sm btn--danger"
                                title="Remove schedule row"
                                onClick={() => {
                                  const next = safeRows.filter((_, i) => i !== idx);
                                  setSectionData({
                                    ...sectionData,
                                    schedules: next.length > 0 ? next : [{ schedule: "" }],
                                  });
                                }}
                              >
                                <i className="las la-times" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <ul className="nav nav-tabs mb-3">
                    {langs.map((l) => (
                      <li key={l.code} className="nav-item">
                        <button
                          type="button"
                          className={`nav-link small ${langTab === l.code ? "active fw-bold" : ""}`}
                          onClick={() => setLangTab(l.code)}
                        >
                          {l.name}
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div className="row g-3 mb-3">
                    {schema.langFields.map((lf) => (
                      <div key={lf.key} className="col-12">
                        <label className="small fw-bold">
                          {lf.label} ({langTab.toUpperCase()})
                        </label>
                        {lf.multiline ? (
                          <textarea
                            className="form--control"
                            rows={3}
                            value={getLangField(sectionData, langTab, lf.key, schema.isFooter)}
                            onChange={(e) =>
                              setSectionData((prev) =>
                                setLangField(prev, langTab, lf.key, e.target.value, schema.isFooter)
                              )
                            }
                          />
                        ) : (
                          <input
                            className="form--control"
                            value={getLangField(sectionData, langTab, lf.key, schema.isFooter)}
                            onChange={(e) =>
                              setSectionData((prev) =>
                                setLangField(prev, langTab, lf.key, e.target.value, schema.isFooter)
                              )
                            }
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  {schema.isFooter && (
                    <div className="border-top pt-3 mb-3">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <strong className="small">Social Links</strong>
                        <button
                          type="button"
                          className="btn btn-sm btn--base"
                          onClick={() => {
                            const contact = (sectionData.contact as JsonMap) || {};
                            setSectionData({
                              ...sectionData,
                              contact: {
                                ...contact,
                                social_links: [...socialLinks, { icon: "fab fa-facebook-f", link: "https://" }],
                              },
                            });
                          }}
                        >
                          + Add Social Link
                        </button>
                      </div>
                      {socialLinks.map((sl, idx) => (
                        <div key={idx} className="row g-2 mb-2 align-items-center">
                          <div className="col-md-4">
                            <input
                              className="form--control py-1"
                              placeholder="Icon class (e.g. fab fa-facebook-f)"
                              value={sl.icon}
                              onChange={(e) => {
                                const next = [...socialLinks];
                                next[idx] = { ...sl, icon: e.target.value };
                                const contact = (sectionData.contact as JsonMap) || {};
                                setSectionData({ ...sectionData, contact: { ...contact, social_links: next } });
                              }}
                            />
                          </div>
                          <div className="col-md-7">
                            <input
                              className="form--control py-1"
                              placeholder="https://..."
                              value={sl.link}
                              onChange={(e) => {
                                const next = [...socialLinks];
                                next[idx] = { ...sl, link: e.target.value };
                                const contact = (sectionData.contact as JsonMap) || {};
                                setSectionData({ ...sectionData, contact: { ...contact, social_links: next } });
                              }}
                            />
                          </div>
                          <div className="col-md-1">
                            <button
                              type="button"
                              className="btn btn-sm btn--danger w-100"
                              onClick={() => {
                                const next = socialLinks.filter((_, i) => i !== idx);
                                const contact = (sectionData.contact as JsonMap) || {};
                                setSectionData({ ...sectionData, contact: { ...contact, social_links: next } });
                              }}
                            >
                              <i className="las la-times" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION && (
                    <div className="border-top pt-3 mb-3">
                      <label
                        className="d-flex align-items-center gap-2 small fw-semibold mb-1"
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="checkbox"
                          checked={sectionData.show_qr === true}
                          onChange={(e) =>
                            setSectionData({
                              ...sectionData,
                              show_qr: e.target.checked,
                            })
                          }
                        />
                        Show QR Code on Home Download Buttons
                      </label>
                      <small className="text-muted d-block">
                        When unchecked, Google Play and App Store download buttons display without QR icons or hover popups.
                      </small>
                    </div>
                  )}

                  <button type="submit" className="btn--base w-100" disabled={savingSection}>
                    {savingSection ? "Saving..." : `Update ${schema.label}`}
                  </button>
                </form>

                {activeKey === SiteSectionConst.BLOG_SECTION && (
                  <div className="p-3 border rounded bg-light d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
                    <div>
                      <strong className="d-block">Web Blog Dashboard ({blogs.length} Blogs / {blogCategories.length} Categories)</strong>
                      <small className="text-muted">Create, edit, tag, and publish blog articles &amp; categories.</small>
                    </div>
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-sm btn--base" onClick={() => { setTab("blogs"); openAddCategory(); }}>
                        + Add Category
                      </button>
                      <button type="button" className="btn btn-sm btn--base" onClick={() => { setTab("blogs"); openAddBlog(); }}>
                        + Add New Blog
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setTab("blogs")}>
                        Manage All Blogs
                      </button>
                    </div>
                  </div>
                )}

                {schema.itemConfig && (
                  <div className="border rounded p-3">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h6 className="mb-0">Section Items ({itemEntries.length})</h6>
                      <button type="button" className="btn btn-sm btn--base" onClick={openAddItem}>
                        + Add Item
                      </button>
                    </div>

                    <AdminModal
                      open={itemModalOpen}
                      onClose={() => setItemModalOpen(false)}
                      title={editingItemId ? `Edit ${schema.label} Item` : `Add ${schema.label} Item`}
                      size="lg"
                    >
                      <form onSubmit={saveItemModal}>
                        <div className="row g-3 mb-3">
                          {schema.itemConfig.hasImage && (
                            <div className="col-md-6">
                              <label className="small fw-bold d-block mb-1">
                                {activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION
                                  ? "QR Code Image (Custom Upload or Auto-QR)"
                                  : "Item Image"}
                              </label>
                              {activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION ? (
                                <div className="p-2 border rounded bg-light mb-2">
                                  <label
                                    className="d-flex align-items-center gap-2 small fw-semibold mb-2"
                                    style={{ cursor: "pointer" }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(itemDraft.auto_qr || !itemDraft.image)}
                                      onChange={(e) =>
                                        setItemDraft((prev) => ({
                                          ...prev,
                                          auto_qr: e.target.checked,
                                          ...(e.target.checked ? { image: "" } : {}),
                                        }))
                                      }
                                    />
                                    Auto-generate QR Code from Link URL
                                  </label>
                                  <div className="d-flex align-items-center gap-3">
                                    {itemDraft.auto_qr || !itemDraft.image ? (
                                      itemQrPreview ? (
                                        <img
                                          src={itemQrPreview}
                                          alt="Auto QR Preview"
                                          className="rounded border bg-white p-1"
                                          style={{ width: "84px", height: "84px" }}
                                        />
                                      ) : (
                                        <div className="small text-muted">
                                          Enter a valid https:// Link URL to preview the live QR code.
                                        </div>
                                      )
                                    ) : (
                                      <img
                                        src={
                                          uploadedPreviewUrls[String(itemDraft.image)] ||
                                          resolveSectionImage(String(itemDraft.image))
                                        }
                                        alt="Custom QR Preview"
                                        className="rounded border bg-white p-1"
                                        style={{ width: "84px", height: "84px", objectFit: "contain" }}
                                      />
                                    )}
                                    {!itemDraft.auto_qr && Boolean(itemDraft.image) && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-secondary"
                                        onClick={() =>
                                          setItemDraft((prev) => ({ ...prev, image: "", auto_qr: true }))
                                        }
                                      >
                                        Switch to Auto-QR
                                      </button>
                                    )}
                                  </div>
                                  <div className="mt-2">
                                    <small className="text-muted d-block mb-1">
                                      Or upload your own custom QR image:
                                    </small>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="form--control"
                                      style={{ height: "auto" }}
                                      onChange={(e) =>
                                        uploadSectionImg(
                                          e.target.files?.[0],
                                          (k) =>
                                            setItemDraft((prev) => ({
                                              ...prev,
                                              image: k,
                                              auto_qr: false,
                                            })),
                                          String(itemDraft.image || "")
                                        )
                                      }
                                    />
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {Boolean(itemDraft.image) && (
                                    <img
                                      src={
                                        uploadedPreviewUrls[String(itemDraft.image)] ||
                                        resolveSectionImage(String(itemDraft.image))
                                      }
                                      alt="Item Preview"
                                      className="mb-2 rounded border d-block"
                                      style={{ width: "96px", height: "72px", objectFit: "cover" }}
                                    />
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="form--control"
                                    style={{ height: "auto" }}
                                    onChange={(e) =>
                                      uploadSectionImg(
                                        e.target.files?.[0],
                                        (k) => setItemDraft((prev) => ({ ...prev, image: k })),
                                        String(itemDraft.image || "")
                                      )
                                    }
                                  />
                                </>
                              )}
                            </div>
                          )}
                          {schema.itemConfig.hasIcon && (
                            <div className="col-md-6">
                              <label className="small fw-bold">Icon Class (FontAwesome / LineAwesome)</label>
                              <input
                                className="form--control"
                                required={activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION}
                                placeholder="fab fa-google-play"
                                value={String(itemDraft.icon || "")}
                                onChange={(e) => setItemDraft({ ...itemDraft, icon: e.target.value })}
                              />
                              {activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION && (
                                <div className="d-flex gap-2 mt-1">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    onClick={() =>
                                      setItemDraft((prev) => ({ ...prev, icon: "fab fa-google-play" }))
                                    }
                                  >
                                    <i className="fab fa-google-play me-1" /> Google Play
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    onClick={() =>
                                      setItemDraft((prev) => ({ ...prev, icon: "fab fa-apple" }))
                                    }
                                  >
                                    <i className="fab fa-apple me-1" /> App Store
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                          {schema.itemConfig.hasLink && (
                            <div className="col-md-6">
                              <label className="small fw-bold">Link URL *</label>
                              <input
                                type="url"
                                required={activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION}
                                className="form--control"
                                placeholder="https://play.google.com/store/apps/..."
                                value={String(itemDraft.link || "")}
                                onChange={(e) => setItemDraft({ ...itemDraft, link: e.target.value })}
                              />
                            </div>
                          )}
                          {schema.itemConfig.hasStar && (
                            <div className="col-md-3">
                              <label className="small fw-bold">Rating (1-5)</label>
                              <input
                                type="number"
                                min={1}
                                max={5}
                                className="form--control"
                                value={Number(itemDraft.star || 5)}
                                onChange={(e) => setItemDraft({ ...itemDraft, star: Number(e.target.value) })}
                              />
                            </div>
                          )}
                        </div>

                        <ul className="nav nav-tabs mb-3">
                          {langs.map((l) => (
                            <li key={l.code} className="nav-item">
                              <button
                                type="button"
                                className={`nav-link small ${itemLangTab === l.code ? "active fw-bold" : ""}`}
                                onClick={() => setItemLangTab(l.code)}
                              >
                                {l.name}
                              </button>
                            </li>
                          ))}
                        </ul>

                        <div className="row g-3 mb-3">
                          {schema.itemConfig.langFields.map((lf) => (
                            <div key={lf.key} className="col-12">
                              <label className="small fw-semibold mb-1">
                                {lf.label} ({itemLangTab.toUpperCase()})
                              </label>
                              {lf.multiline ? (
                                <textarea
                                  className="form--control"
                                  rows={3}
                                  value={getLangField(itemDraft, itemLangTab, lf.key)}
                                  onChange={(e) =>
                                    setItemDraft((prev) => setLangField(prev, itemLangTab, lf.key, e.target.value))
                                  }
                                />
                              ) : (
                                <input
                                  className="form--control"
                                  value={getLangField(itemDraft, itemLangTab, lf.key)}
                                  onChange={(e) =>
                                    setItemDraft((prev) => setLangField(prev, itemLangTab, lf.key, e.target.value))
                                  }
                                />
                              )}
                            </div>
                          ))}
                        </div>
                        {schema.itemConfig.hasDetailsItems && (
                          <div className="border-top pt-3 mt-2 mb-3">
                            <div className="d-flex justify-content-between align-items-center mb-2">
                              <strong className="small">Feature Bullet Points ({itemLangTab.toUpperCase()})</strong>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={() => {
                                  const dObj = (itemDraft.detailsItem as Record<string, JsonMap>) || {};
                                  const newKey = `d_${Date.now()}`;
                                  setItemDraft({
                                    ...itemDraft,
                                    detailsItem: { ...dObj, [newKey]: { id: newKey, language: { [itemLangTab]: { details: "" } } } },
                                  });
                                }}
                              >
                                + Add Bullet
                              </button>
                            </div>
                            {Object.entries((itemDraft.detailsItem as Record<string, JsonMap>) || {}).map(([dKey, dObj]) => {
                              const dText = getLangField(dObj, itemLangTab, "details");
                              return (
                                <div key={dKey} className="d-flex gap-2 mb-2">
                                  <input
                                    className="form--control py-1"
                                    placeholder="Bullet point details..."
                                    value={dText}
                                    onChange={(e) => {
                                      const prevDetails = (itemDraft.detailsItem as Record<string, JsonMap>) || {};
                                      setItemDraft({
                                        ...itemDraft,
                                        detailsItem: {
                                          ...prevDetails,
                                          [dKey]: setLangField(dObj, itemLangTab, "details", e.target.value),
                                        },
                                      });
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-sm btn--danger"
                                    onClick={() => {
                                      const nextDetails = { ...((itemDraft.detailsItem as Record<string, JsonMap>) || {}) };
                                      delete nextDetails[dKey];
                                      setItemDraft({ ...itemDraft, detailsItem: nextDetails });
                                    }}
                                  >
                                    <i className="las la-times" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div className="d-flex justify-content-end gap-2 mt-3 pt-3 border-top">
                          <button type="button" className="btn btn--secondary" onClick={() => setItemModalOpen(false)}>
                            Cancel
                          </button>
                          <button type="submit" className="btn--base">
                            {editingItemId ? "Update Item" : "Add Item"}
                          </button>
                        </div>
                      </form>
                    </AdminModal>

                    <div className="table-responsive">
                      <table className="custom-table">
                        <thead>
                          <tr>
                            {schema.itemConfig.hasImage && <th>Image</th>}
                            <th>Preview</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {itemEntries.length === 0 ? (
                            <tr>
                              <td colSpan={schema.itemConfig.hasImage ? 3 : 2} className="text-center py-3 text-muted">
                                No items yet.
                              </td>
                            </tr>
                          ) : (
                            itemEntries.map(([id, item]) => {
                              const enObj = ((item.language as JsonMap)?.en as JsonMap) || {};
                              const firstText = schema.itemConfig!.langFields
                                .map((f) => String(enObj[f.key] || ""))
                                .filter(Boolean)
                                .slice(0, 2)
                                .join(" — ");
                              return (
                                <tr key={id}>
                                  {schema.itemConfig!.hasImage && (
                                    <td>
                                      {activeKey === SiteSectionConst.DOWNLOAD_APP_SECTION &&
                                      (item.auto_qr || !item.image) ? (
                                        <span className="badge badge--success">
                                          <i className="las la-qrcode me-1" /> Auto QR
                                        </span>
                                      ) : (
                                        <img
                                          src={
                                            uploadedPreviewUrls[String(item.image)] ||
                                            resolveSectionImage(item.image)
                                          }
                                          alt=""
                                          style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "6px" }}
                                        />
                                      )}
                                    </td>
                                  )}
                                  <td className="small">
                                    <div>{firstText || id}</div>
                                    {Boolean(item.link) && (
                                      <div className="text-muted" style={{ fontSize: "11px" }}>
                                        {String(item.link)}
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    <div className="d-flex gap-1">
                                      <button type="button" className="btn btn-sm btn--base" onClick={() => openEditItem(id, item)}>
                                        <i className="las la-pencil-alt" />
                                      </button>
                                      <button type="button" className="btn btn-sm btn--danger" onClick={() => deleteSectionItem(id)}>
                                        <i className="las la-trash" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "blogs" && (
        <div>
          {blogEditorOpen ? (
            <div className="custom-card border rounded mb-4">
              <div className="card-header d-flex justify-content-between align-items-center p-3 border-bottom">
                <h6 className="title mb-0">
                  {editBlogId ? "Blog Edit Page" : "New Blog Create"}
                </h6>
                <button
                  type="button"
                  className="btn btn-sm btn--secondary"
                  onClick={() => {
                    setBlogEditorOpen(false);
                    setEditBlogId(null);
                  }}
                >
                  <i className="las la-arrow-left me-1" /> Back to Blogs
                </button>
              </div>
              <div className="card-body p-4">
                <form className="card-form" onSubmit={saveBlog}>
                  <div className="row g-4">
                    <div className="col-xl-4 col-lg-4">
                      <label className="small fw-bold d-block mb-2">Image</label>
                      <div
                        className="border rounded p-3 text-center bg-light d-flex flex-column align-items-center justify-content-center"
                        style={{ minHeight: "320px" }}
                      >
                        <img
                          src={resolveSectionImage(blogImage)}
                          alt="Blog Preview"
                          className="rounded mb-3 border"
                          style={{ width: "100%", maxHeight: "230px", objectFit: "cover" }}
                        />
                        <input
                          type="file"
                          accept="image/*"
                          className="form--control"
                          style={{ height: "auto" }}
                          onChange={(e) => uploadSectionImg(e.target.files?.[0], setBlogImage)}
                        />
                      </div>
                    </div>

                    <div className="col-xl-8 col-lg-8">
                      <div className="product-tab">
                        <ul className="nav nav-tabs mb-3" role="tablist">
                          {langs.map((l) => (
                            <li key={l.code} className="nav-item">
                              <button
                                type="button"
                                className={`nav-link ${blogLangTab === l.code ? "active fw-bold" : ""}`}
                                onClick={() => setBlogLangTab(l.code)}
                              >
                                {l.name}
                              </button>
                            </li>
                          ))}
                        </ul>

                        <div className="form-group mb-3">
                          <label className="small fw-bold mb-1">
                            Title ({blogLangTab.toUpperCase()}) <span className="text-danger">*</span>
                          </label>
                          <input
                            className="form--control"
                            required={blogLangTab === "en"}
                            placeholder="Write Title..."
                            value={blogLangData[blogLangTab]?.title || ""}
                            onChange={(e) =>
                              setBlogLangData((prev) => ({
                                ...prev,
                                [blogLangTab]: {
                                  ...(prev[blogLangTab] || { title: "", description: "", tags: [] }),
                                  title: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>

                        <div className="form-group mb-3">
                          <label className="small fw-bold mb-1">
                            Description ({blogLangTab.toUpperCase()}) <span className="text-danger">*</span>
                          </label>
                          <RichTextEditor
                            value={blogLangData[blogLangTab]?.description || ""}
                            onChange={(html) =>
                              setBlogLangData((prev) => ({
                                ...prev,
                                [blogLangTab]: {
                                  ...(prev[blogLangTab] || { title: "", description: "", tags: [] }),
                                  description: html,
                                },
                              }))
                            }
                            placeholder="Write blog article content..."
                            minHeight={220}
                          />
                        </div>

                        <div className="form-group mb-3">
                          <label className="small fw-bold mb-1">
                            Tags ({blogLangTab.toUpperCase()}) <span className="text-danger">*</span>
                          </label>
                          <TagInput
                            tags={blogLangData[blogLangTab]?.tags || []}
                            onChange={(nextTags) =>
                              setBlogLangData((prev) => ({
                                ...prev,
                                [blogLangTab]: {
                                  ...(prev[blogLangTab] || { title: "", description: "", tags: [] }),
                                  tags: nextTags,
                                },
                              }))
                            }
                            placeholder="Add Tags (press Enter or comma)..."
                          />
                        </div>

                        <div className="form-group mb-3">
                          <label className="small fw-bold mb-1">
                            Select Category <span className="text-danger">*</span>
                          </label>
                          <select
                            className="form--control"
                            required
                            value={blogCatId}
                            onChange={(e) => setBlogCatId(e.target.value)}
                          >
                            <option value="" disabled>
                              Select Category
                            </option>
                            {blogCategories.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.name?.language?.en?.name || c.slug}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="col-12">
                      <button type="submit" className="btn--base w-100" disabled={savingBlog}>
                        {savingBlog ? "Saving..." : editBlogId ? "Update" : "Submit"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <>
              {/* Web Blog Dashboard (5 PHP KPI Cards + Action Header) */}
              <div className="custom-card border rounded mb-4">
                <div className="card-header d-flex flex-wrap justify-content-between align-items-center p-3 border-bottom gap-2">
                  <h6 className="title mb-0">Web Blog Dashboard</h6>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn--base" onClick={openAddCategory}>
                      <i className="las la-plus me-1" /> Add Category
                    </button>
                    <button type="button" className="btn btn-sm btn--base" onClick={openAddBlog}>
                      <i className="las la-plus me-1" /> Add New Blog
                    </button>
                  </div>
                </div>
                <div className="card-body p-3">
                  <div className="row g-3">
                    {[
                      { label: "Total Category", val: blogCategories.length },
                      { label: "Active Category", val: blogCategories.filter((c) => c.status !== false).length },
                      { label: "Total Blogs", val: blogs.length },
                      { label: "Active Blogs", val: blogs.filter((b) => b.status).length },
                      { label: "Deactive Blogs", val: blogs.filter((b) => !b.status).length },
                    ].map((stat) => (
                      <div key={stat.label} className="col-xxl col-xl-4 col-md-4 col-sm-6">
                        <div className="dashbord-item border rounded p-3 h-100">
                          <div className="dashboard-content">
                            <div className="left">
                              <h6 className="title mb-1">{stat.label}</h6>
                              <div className="user-info">
                                <h2 className="user-count mb-0">{stat.val}</h2>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Blog Posts Table */}
              <div className="table-responsive mb-4">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Image</th>
                      <th>Title</th>
                      <th>Description</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-muted">
                          No blog posts found.
                        </td>
                      </tr>
                    ) : (
                      blogs.map((b) => {
                        const rawDesc = (b.data?.language?.en?.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
                        const excerpt = rawDesc.length > 70 ? `${rawDesc.slice(0, 70)}...` : rawDesc || "-";
                        return (
                          <tr key={b._id}>
                            <td>
                              <ul className="user-list mb-0">
                                <li>
                                  <img
                                    src={resolveSectionImage(b.data?.image)}
                                    alt={b.data?.language?.en?.title || "Blog"}
                                    style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "50%" }}
                                  />
                                </li>
                              </ul>
                            </td>
                            <td className="fw-semibold">{b.data?.language?.en?.title || b.slug}</td>
                            <td className="small text-muted">{excerpt}</td>
                            <td>
                              <SlidingSwitch
                                checked={b.status}
                                activeLabel="Active"
                                inactiveLabel="Deactive"
                                onChange={async () => {
                                  await fetch("/api/admin/blogs", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ op: "status", id: b._id }),
                                  });
                                  loadMeta();
                                }}
                              />
                            </td>
                            <td>
                              <div className="d-flex gap-1">
                                <button
                                  type="button"
                                  className="btn btn-sm btn--base"
                                  title="Edit Blog"
                                  onClick={() => openEditBlog(b)}
                                >
                                  <i className="las la-pencil-alt" />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn--danger"
                                  title="Delete Blog"
                                  onClick={() =>
                                    setDeleteTarget({
                                      title: "Delete Blog Post?",
                                      message: `Are you sure you want to delete "${b.data?.language?.en?.title || b.slug}"?`,
                                      onConfirm: async () => {
                                        await fetch("/api/admin/blogs", {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ op: "delete", id: b._id }),
                                        });
                                        toast.success("Blog post deleted.");
                                        loadMeta();
                                      },
                                    })
                                  }
                                >
                                  <i className="las la-trash-alt" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Blog Categories Table */}
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="mb-0">Blog Categories</h6>
                <button type="button" className="btn btn-sm btn--base" onClick={openAddCategory}>
                  + Add Category
                </button>
              </div>
              <div className="table-responsive">
                <table className="custom-table">
                  <thead><tr><th>Name</th><th>Slug</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {blogCategories.map((c) => (
                      <tr key={c._id}>
                        <td>{c.name?.language?.en?.name || c.slug}</td>
                        <td>{c.slug}</td>
                        <td>
                          <SlidingSwitch
                            checked={c.status !== false}
                            activeLabel="Active"
                            inactiveLabel="Deactive"
                            onChange={async () => {
                              await fetch("/api/admin/blogs", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ op: "category-status", id: c._id }),
                              });
                              loadMeta();
                            }}
                          />
                        </td>
                        <td>
                          <div className="d-flex gap-1">
                            <button type="button" className="btn btn-sm btn--base" onClick={() => openEditCategory(c)}>
                              <i className="las la-pencil-alt" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn--danger"
                              onClick={() =>
                                setDeleteTarget({
                                  title: "Delete Blog Category?",
                                  message: `Are you sure you want to delete category "${c.name?.language?.en?.name || c.slug}"?`,
                                  onConfirm: async () => {
                                    await fetch("/api/admin/blogs", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ op: "category-delete", id: c._id }),
                                    });
                                    toast.success("Category deleted.");
                                    loadMeta();
                                  },
                                })
                              }
                            >
                              <i className="las la-trash-alt" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* PHP Blog Category Add/Edit Modal */}
          <AdminModal
            open={catModalOpen}
            onClose={() => setCatModalOpen(false)}
            title={editCatId ? "Edit Blog Category" : "Add Blog Category"}
            size="md"
          >
            <form onSubmit={saveCategory}>
              <ul className="nav nav-tabs mb-3">
                {langs.map((l) => (
                  <li key={l.code} className="nav-item">
                    <button
                      type="button"
                      className={`nav-link small ${catLangTab === l.code ? "active fw-bold" : ""}`}
                      onClick={() => setCatLangTab(l.code)}
                    >
                      {l.name}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="form-group mb-3">
                <label className="small fw-bold mb-1">
                  Category Name ({catLangTab.toUpperCase()}) <span className="text-danger">*</span>
                </label>
                <input
                  className="form--control"
                  required={catLangTab === "en"}
                  placeholder="Write Category Name..."
                  value={catLangData[catLangTab]?.name || ""}
                  onChange={(e) =>
                    setCatLangData((prev) => ({
                      ...prev,
                      [catLangTab]: { name: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                <button type="button" className="btn btn--secondary" onClick={() => setCatModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn--base">
                  {editCatId ? "Update" : "Add"}
                </button>
              </div>
            </form>
          </AdminModal>
        </div>
      )}

      {tab === "pages" && (
        <div>
          <h6 className="mb-3">Navbar Setup Pages</h6>
          <table className="custom-table">
            <thead><tr><th>Title</th><th>URL</th><th>Visible</th></tr></thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p._id}>
                  <td>{p.title}</td>
                  <td>{p.url}</td>
                  <td>
                    <SlidingSwitch
                      checked={p.status}
                      activeLabel="On"
                      inactiveLabel="Off"
                      onChange={async () => {
                        await fetch("/api/admin/setup-pages", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ slug: p.slug }),
                        });
                        loadMeta();
                        router.refresh();
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "links" && (
        <div>
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="mb-0">Useful Links &amp; Legal Pages</h6>
            <button type="button" className="btn btn-sm btn--base" onClick={openAddUsefulLink}>
              + Add Page
            </button>
          </div>
          <div className="table-responsive">
            <table className="custom-table">
              <thead><tr><th>Page</th><th>URL Path</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {usefulLinks.map((u) => (
                  <tr key={u._id}>
                    <td>{u.title?.language?.en?.title || u.slug}</td>
                    <td>/link/{u.slug}</td>
                    <td>
                      <SlidingSwitch
                        checked={u.status}
                        activeLabel="Active"
                        inactiveLabel="Deactive"
                        onChange={async () => {
                          await fetch("/api/admin/useful-links", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ op: "status", id: u._id }),
                          });
                          loadMeta();
                        }}
                      />
                    </td>
                    <td>
                      <div className="d-flex gap-1">
                        <button
                          type="button"
                          className="btn btn-sm btn--base"
                          onClick={() => openEditUsefulLink(u)}
                        >
                          <i className="las la-pencil-alt" />
                        </button>
                        {u.editable !== false && (
                          <button
                            type="button"
                            className="btn btn-sm btn--danger"
                            onClick={() =>
                              setDeleteTarget({
                                title: "Delete Useful Link?",
                                message: `Are you sure you want to delete "${u.title?.language?.en?.title || u.slug}"?`,
                                onConfirm: async () => {
                                  await fetch("/api/admin/useful-links", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ op: "delete", id: u._id }),
                                  });
                                  toast.success("Useful link deleted.");
                                  loadMeta();
                                },
                              })
                            }
                          >
                            <i className="las la-trash-alt" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminModal
            open={linkModalOpen}
            onClose={() => setLinkModalOpen(false)}
            title={editLinkId ? "Edit Useful Link" : "Add Useful Link"}
            size="lg"
          >
            <form onSubmit={saveUsefulLink}>
              <ul className="nav nav-tabs mb-3">
                {langs.map((l) => (
                  <li key={l.code} className="nav-item">
                    <button
                      type="button"
                      className={`nav-link small ${linkLangTab === l.code ? "active fw-bold" : ""}`}
                      onClick={() => setLinkLangTab(l.code)}
                    >
                      {l.name}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="form-group mb-3">
                <label className="small fw-bold mb-1">
                  Page Name ({linkLangTab.toUpperCase()}) <span className="text-danger">*</span>
                </label>
                <input
                  className="form--control"
                  required={linkLangTab === "en"}
                  placeholder="Write Page Title..."
                  value={linkTitleLang[linkLangTab]?.title || ""}
                  onChange={(e) =>
                    setLinkTitleLang((prev) => ({
                      ...prev,
                      [linkLangTab]: { title: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="form-group mb-3">
                <label className="small fw-bold mb-1">
                  Details ({linkLangTab.toUpperCase()}) <span className="text-danger">*</span>
                </label>
                <RichTextEditor
                  value={linkContentLang[linkLangTab]?.content || ""}
                  onChange={(html) =>
                    setLinkContentLang((prev) => ({
                      ...prev,
                      [linkLangTab]: { content: html },
                    }))
                  }
                  placeholder="Write page content..."
                  minHeight={220}
                />
              </div>
              <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                <button type="button" className="btn btn--secondary" onClick={() => setLinkModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn--base">
                  {editLinkId ? "Update" : "Add"}
                </button>
              </div>
            </form>
          </AdminModal>
        </div>
      )}

      {tab === "extensions" && (
        <div>
          <h6 className="mb-3">Extensions (Tawk.to Live Chat &amp; Google reCAPTCHA)</h6>
          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Extension</th>
                  <th>Slug</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {extensions.map((ext) => (
                  <tr key={ext._id}>
                    <td className="fw-semibold">{ext.name}</td>
                    <td>{ext.slug}</td>
                    <td>
                      <SlidingSwitch
                        checked={ext.status === 1}
                        activeLabel="Active"
                        inactiveLabel="Deactive"
                        onChange={async () => {
                          await fetch("/api/admin/extensions", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ op: "status", id: ext._id }),
                          });
                          loadMeta();
                        }}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn--base"
                        onClick={() => setEditExt(JSON.parse(JSON.stringify(ext)))}
                      >
                        <i className="las la-pencil-alt" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminModal
            open={Boolean(editExt)}
            onClose={() => setEditExt(null)}
            title={editExt ? `Configure Extension — ${editExt.name}` : "Configure Extension"}
            size="md"
          >
            {editExt && (
              <form onSubmit={saveExtension}>
                {editExt.shortcode &&
                  Object.entries(editExt.shortcode).map(([scKey, scVal]) => (
                    <div key={scKey} className="form-group mb-3">
                      <label className="small fw-bold mb-1">{scVal.title || scKey} *</label>
                      <input
                        className="form--control"
                        required
                        value={scVal.value || ""}
                        onChange={(e) =>
                          setEditExt((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  shortcode: {
                                    ...prev.shortcode,
                                    [scKey]: { ...scVal, value: e.target.value },
                                  },
                                }
                              : null
                          )
                        }
                      />
                    </div>
                  ))}
                <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                  <button type="button" className="btn btn--secondary" onClick={() => setEditExt(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn--base">
                    Update
                  </button>
                </div>
              </form>
            )}
          </AdminModal>
        </div>
      )}

      {tab === "kyc" && (
        <div>
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="mb-0">Hospital Setup KYC Dynamic Fields</h6>
            <div className="d-flex align-items-center gap-2">
              <span className="small fw-semibold">KYC Form Status:</span>
              <SlidingSwitch
                checked={kycStatus}
                activeLabel="Active"
                inactiveLabel="Deactive"
                onChange={() => saveKycFields(kycFields, !kycStatus)}
              />
            </div>
          </div>

          <div className="row g-2 p-3 mb-3 bg-light border rounded align-items-end">
            <div className="col-md-4">
              <label className="small fw-semibold">Field Label *</label>
              <input
                className="form--control"
                placeholder="e.g. Medical License Document"
                value={kycLabel}
                onChange={(e) => setKycLabel(e.target.value)}
              />
            </div>
            <div className="col-md-3">
              <label className="small fw-semibold">Type</label>
              <select
                className="form--control"
                value={kycType}
                onChange={(e) => setKycType(e.target.value as KycField["type"])}
              >
                <option value="text">Text Input</option>
                <option value="textarea">Textarea</option>
                <option value="file">File Upload</option>
                <option value="select">Select</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="small fw-semibold d-block">Required</label>
              <input
                type="checkbox"
                checked={kycReq}
                onChange={(e) => setKycReq(e.target.checked)}
                style={{ width: "20px", height: "20px" }}
              />
            </div>

            {kycType === "select" && (
              <div className="col-md-6">
                <label className="small fw-semibold">Options (comma-separated) *</label>
                <input
                  className="form--control"
                  placeholder="e.g. Private Hospital, Teaching Hospital, Clinic"
                  value={kycOptions}
                  onChange={(e) => setKycOptions(e.target.value)}
                />
              </div>
            )}

            {kycType === "file" && (
              <>
                <div className="col-md-4">
                  <label className="small fw-semibold">Allowed Extensions (CSV)</label>
                  <input
                    className="form--control"
                    placeholder="jpg,png,jpeg,webp,pdf"
                    value={kycMimes}
                    onChange={(e) => setKycMimes(e.target.value)}
                  />
                </div>
                <div className="col-md-2">
                  <label className="small fw-semibold">Max Size (MB)</label>
                  <input
                    type="number"
                    min={1}
                    className="form--control"
                    placeholder="10"
                    value={kycMax}
                    onChange={(e) => setKycMax(e.target.value)}
                  />
                </div>
              </>
            )}

            {(kycType === "text" || kycType === "textarea") && (
              <>
                <div className="col-md-3">
                  <label className="small fw-semibold">Min Chars</label>
                  <input
                    type="number"
                    min={0}
                    className="form--control"
                    placeholder="0"
                    value={kycMin}
                    onChange={(e) => setKycMin(e.target.value)}
                  />
                </div>
                <div className="col-md-3">
                  <label className="small fw-semibold">Max Chars</label>
                  <input
                    type="number"
                    min={1}
                    className="form--control"
                    placeholder="255"
                    value={kycMax}
                    onChange={(e) => setKycMax(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="col-md-3 d-flex gap-2">
              <button
                type="button"
                className="btn--base w-100"
                onClick={() => {
                  if (!kycLabel.trim()) {
                    toast.error("Field label is required.");
                    return;
                  }
                  const validation: KycField["validation"] = {};
                  if (kycType === "select") {
                    const opts = kycOptions
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (opts.length === 0) {
                      toast.error("Please enter at least one select option.");
                      return;
                    }
                    validation.options = opts;
                  } else if (kycType === "file") {
                    validation.mimes = kycMimes
                      .split(",")
                      .map((s) => s.trim().replace(/^\./, ""))
                      .filter(Boolean);
                    if (kycMax) validation.max = Number(kycMax);
                  } else {
                    if (kycMin) validation.min = Number(kycMin);
                    if (kycMax) validation.max = Number(kycMax);
                  }

                  const built: KycField = {
                    label: kycLabel.trim(),
                    name: kycLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"),
                    type: kycType,
                    required: kycReq,
                    validation,
                  };
                  const next =
                    editKycIdx !== null
                      ? kycFields.map((item, idx) => (idx === editKycIdx ? built : item))
                      : [...kycFields, built];
                  setEditKycIdx(null);
                  setKycLabel("");
                  setKycOptions("");
                  setKycMin("");
                  setKycMax("");
                  saveKycFields(next);
                }}
              >
                {editKycIdx !== null ? "Update Field" : "+ Add KYC Field"}
              </button>
              {editKycIdx !== null && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => {
                    setEditKycIdx(null);
                    setKycLabel("");
                    setKycOptions("");
                    setKycMin("");
                    setKycMax("");
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <table className="custom-table">
            <thead>
              <tr>
                <th>Label</th>
                <th>Field Name</th>
                <th>Type</th>
                <th>Validation / Options</th>
                <th>Required</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {kycFields.map((f, idx) => (
                <tr key={`${f.name}-${idx}`}>
                  <td>{f.label}</td>
                  <td>{f.name}</td>
                  <td className="text-uppercase">{f.type}</td>
                  <td className="small text-muted">
                    {f.type === "select"
                      ? (f.validation?.options || []).join(", ") || "-"
                      : f.type === "file"
                      ? `${(f.validation?.mimes || []).join(",") || "any"}${f.validation?.max ? ` (max ${f.validation.max}MB)` : ""}`
                      : f.validation?.min || f.validation?.max
                      ? `min: ${f.validation?.min ?? 0}, max: ${f.validation?.max ?? "∞"}`
                      : "-"}
                  </td>
                  <td>{f.required ? "Yes" : "Optional"}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn--base me-1"
                      onClick={() => {
                        setEditKycIdx(idx);
                        setKycLabel(f.label);
                        setKycType(f.type);
                        setKycReq(f.required);
                        setKycOptions((f.validation?.options || []).join(", "));
                        setKycMimes((f.validation?.mimes || ["jpg", "png", "jpeg", "webp", "pdf"]).join(","));
                        setKycMin(f.validation?.min != null ? String(f.validation.min) : "");
                        setKycMax(f.validation?.max != null ? String(f.validation.max) : "");
                      }}
                    >
                      <i className="las la-edit" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn--danger"
                      onClick={() => saveKycFields(kycFields.filter((_, i) => i !== idx))}
                    >
                      <i className="las la-trash" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={deleteTarget?.title || "Confirm Delete"}
        description={deleteTarget?.message || "Are you sure you want to delete this item?"}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await deleteTarget.onConfirm();
          } finally {
            setDeleting(false);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}

export default function AdminSetupSectionsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading CMS setup sections...</div>}>
      <AdminSetupSectionsInner />
    </Suspense>
  );
}
