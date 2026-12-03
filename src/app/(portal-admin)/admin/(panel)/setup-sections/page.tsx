"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { SiteSectionConst } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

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
      { key: "schedule", label: "Schedule Hours", nested: "schedules" },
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
}

interface LangItem {
  code: string;
  name: string;
}

type JsonMap = Record<string, unknown>;

function resolveSectionImage(val: unknown): string {
  const s = String(val || "");
  if (!s) return "/backend/images/default/default.webp";
  if (s.startsWith("http") || s.startsWith("/")) return s;
  return `/frontend/images/site-section/${s}`;
}

function AdminSetupSectionsInner() {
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
  const [savingSection, setSavingSection] = useState(false);

  // CMS Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemDraft, setItemDraft] = useState<JsonMap>({});
  const [itemLangTab, setItemLangTab] = useState("en");

  // Meta collections
  const [pages, setPages] = useState<Array<{ _id: string; slug: string; title: string; url: string; status: boolean }>>([]);
  const [usefulLinks, setUsefulLinks] = useState<Array<{ _id: string; slug: string; status: boolean; editable?: boolean; title: { language?: { en?: { title?: string } } }; content?: { language?: { en?: { content?: string } } } }>>([]);
  const [blogs, setBlogs] = useState<Array<{ _id: string; slug: string; status: boolean; category_id?: { _id?: string }; data: { image?: string; language?: { en?: { title?: string; description?: string; tags?: string[] } } } }>>([]);
  const [blogCategories, setBlogCategories] = useState<Array<{ _id: string; slug: string; status?: boolean; name: { language?: { en?: { name?: string } } } }>>([]);
  const [extensions, setExtensions] = useState<Array<{ _id: string; name: string; slug: string; status: number; shortcode?: Record<string, { title: string; value: string }> }>>([]);
  const [kycFields, setKycFields] = useState<KycField[]>([]);

  // Blog & category create/edit state
  const [editBlogId, setEditBlogId] = useState<string | null>(null);
  const [blogTitle, setBlogTitle] = useState("");
  const [blogCatId, setBlogCatId] = useState("");
  const [blogDesc, setBlogDesc] = useState("");
  const [blogImage, setBlogImage] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [editCat, setEditCat] = useState<{ id: string; name: string } | null>(null);

  // Useful Link create/edit state
  const [editLinkId, setEditLinkId] = useState<string | null>(null);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkContent, setLinkContent] = useState("");

  // KYC new field
  const [kycLabel, setKycLabel] = useState("");
  const [kycType, setKycType] = useState<KycField["type"]>("text");
  const [kycReq, setKycReq] = useState(true);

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
    fetch(`/api/admin/sections?key=${activeKey}`)
      .then((r) => r.json())
      .then((j) => {
        const val = (j?.data?.section?.value || {}) as JsonMap;
        setSectionData(val);
        setRawJson(JSON.stringify(val, null, 2));
      });
  }, [activeKey]);

  const loadMeta = () => {
    Promise.all([
      fetch("/api/admin/setup-pages").then((r) => r.json()),
      fetch("/api/admin/useful-links").then((r) => r.json()),
      fetch("/api/admin/blogs").then((r) => r.json()),
      fetch("/api/admin/extensions").then((r) => r.json()),
      fetch("/api/admin/setup-kyc").then((r) => r.json()),
      fetch("/api/admin/languages").then((r) => r.json()),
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
      } else toast.error("Failed to save section.");
    } finally {
      setSavingSection(false);
    }
  };

  const uploadSectionImg = async (file: File | undefined, onDone: (key: string) => void) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", "site-section");
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (res.ok && json?.data?.key) {
      onDone(json.data.key);
      toast.success("Image uploaded!");
    } else toast.error("Image upload failed.");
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

  const saveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/blogs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: editBlogId ? "update" : "create",
        id: editBlogId || undefined,
        title: blogTitle,
        category_id: blogCatId,
        description: blogDesc.startsWith("<") ? blogDesc : `<p>${blogDesc}</p>`,
        image: blogImage || undefined,
      }),
    });
    if (res.ok) {
      toast.success(editBlogId ? "Blog updated!" : "Blog published!");
      setEditBlogId(null);
      setBlogTitle("");
      setBlogDesc("");
      setBlogImage("");
      loadMeta();
    }
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/blogs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editCat
          ? { op: "category-update", id: editCat.id, name: editCat.name }
          : { op: "category-create", name: newCatName }
      ),
    });
    if (res.ok) {
      toast.success(editCat ? "Category updated!" : "Category created!");
      setEditCat(null);
      setNewCatName("");
      loadMeta();
    }
  };

  const saveUsefulLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/useful-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: editLinkId ? "update" : "create",
        id: editLinkId || undefined,
        title: linkTitle,
        content: linkContent,
      }),
    });
    if (res.ok) {
      toast.success(editLinkId ? "Useful link updated!" : "Useful link added!");
      setEditLinkId(null);
      setLinkTitle("");
      setLinkContent("");
      loadMeta();
    }
  };

  const saveExtension = async (ext: { _id: string; shortcode?: Record<string, { title: string; value: string }> }) => {
    const res = await fetch("/api/admin/extensions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ext._id, shortcode: ext.shortcode }),
    });
    if (res.ok) {
      toast.success("Extension credentials saved!");
      loadMeta();
    }
  };

  const saveKycFields = async (updatedFields: KycField[]) => {
    const res = await fetch("/api/admin/setup-kyc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: updatedFields }),
    });
    if (res.ok) {
      toast.success("Hospital KYC fields updated!");
      setKycFields(updatedFields);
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

            {rawMode ? (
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
                          <div key={ef.key} className="col-md-6">
                            <label className="small fw-bold">{ef.label}</label>
                            <input
                              className="form--control"
                              value={val}
                              onChange={(e) => {
                                const v = e.target.value;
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
                          </div>
                        );
                      })}
                    </div>
                  )}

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

                  <button type="submit" className="btn--base w-100" disabled={savingSection}>
                    {savingSection ? "Saving..." : `Update ${schema.label}`}
                  </button>
                </form>

                {schema.itemConfig && (
                  <div className="border rounded p-3">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h6 className="mb-0">Section Items ({itemEntries.length})</h6>
                      <button type="button" className="btn btn-sm btn--base" onClick={openAddItem}>
                        + Add Item
                      </button>
                    </div>

                    {itemModalOpen && (
                      <form onSubmit={saveItemModal} className="p-3 mb-3 bg-light border rounded">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <strong className="small">{editingItemId ? "Edit Item" : "Add Section Item"}</strong>
                          <button type="button" className="btn btn-sm btn--secondary" onClick={() => setItemModalOpen(false)}>Close</button>
                        </div>
                        <div className="row g-2 mb-3">
                          {schema.itemConfig.hasImage && (
                            <div className="col-md-6">
                              <label className="small fw-bold">Item Image</label>
                              <input
                                type="file"
                                accept="image/*"
                                className="form--control"
                                style={{ height: "auto" }}
                                onChange={(e) =>
                                  uploadSectionImg(e.target.files?.[0], (k) =>
                                    setItemDraft((prev) => ({ ...prev, image: k }))
                                  )
                                }
                              />
                            </div>
                          )}
                          {schema.itemConfig.hasIcon && (
                            <div className="col-md-6">
                              <label className="small fw-bold">Icon Class (FontAwesome)</label>
                              <input
                                className="form--control"
                                placeholder="fas fa-hospital"
                                value={String(itemDraft.icon || "")}
                                onChange={(e) => setItemDraft({ ...itemDraft, icon: e.target.value })}
                              />
                            </div>
                          )}
                          {schema.itemConfig.hasLink && (
                            <div className="col-md-6">
                              <label className="small fw-bold">Link URL</label>
                              <input
                                className="form--control"
                                placeholder="https://..."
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

                        <ul className="nav nav-tabs mb-2">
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

                        <div className="row g-2 mb-3">
                          {schema.itemConfig.langFields.map((lf) => (
                            <div key={lf.key} className="col-12">
                              <label className="small fw-semibold">
                                {lf.label} ({itemLangTab.toUpperCase()})
                              </label>
                              {lf.multiline ? (
                                <textarea
                                  className="form--control"
                                  rows={2}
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
                          <div className="border-top pt-2 mt-2 mb-3">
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
                        <button type="submit" className="btn--base btn-sm">
                          {editingItemId ? "Save Item Changes" : "Add Item"}
                        </button>
                      </form>
                    )}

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
                                      <img
                                        src={resolveSectionImage(item.image)}
                                        alt=""
                                        style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "6px" }}
                                      />
                                    </td>
                                  )}
                                  <td className="small">{firstText || id}</td>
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
          <form onSubmit={saveCategory} className="row g-2 p-3 mb-3 bg-light border rounded align-items-center">
            <div className="col-md-8">
              <input
                className="form--control"
                required
                placeholder={editCat ? "Edit Category Name..." : "New Blog Category Name..."}
                value={editCat ? editCat.name : newCatName}
                onChange={(e) => (editCat ? setEditCat({ ...editCat, name: e.target.value }) : setNewCatName(e.target.value))}
              />
            </div>
            <div className="col-md-2">
              <button type="submit" className="btn--base w-100">{editCat ? "Update Cat" : "+ Add Category"}</button>
            </div>
            {editCat && (
              <div className="col-md-2">
                <button type="button" className="btn btn-sm btn--secondary w-100" onClick={() => setEditCat(null)}>Cancel</button>
              </div>
            )}
          </form>

          <form onSubmit={saveBlog} className="row g-2 p-3 mb-4 bg-light border rounded">
            <div className="col-12 d-flex justify-content-between align-items-center mb-1">
              <strong className="small">{editBlogId ? "Edit Blog Post" : "Create Blog Post"}</strong>
              {editBlogId && (
                <button
                  type="button"
                  className="btn btn-sm btn--secondary"
                  onClick={() => {
                    setEditBlogId(null);
                    setBlogTitle("");
                    setBlogDesc("");
                    setBlogImage("");
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="col-md-4"><input className="form--control" required placeholder="Blog Post Title" value={blogTitle} onChange={(e) => setBlogTitle(e.target.value)} /></div>
            <div className="col-md-4">
              <select className="form--control" value={blogCatId} onChange={(e) => setBlogCatId(e.target.value)}>
                {blogCategories.map((c) => <option key={c._id} value={c._id}>{c.name?.language?.en?.name || c.slug}</option>)}
              </select>
            </div>
            <div className="col-md-4"><input type="file" accept="image/*" className="form--control" style={{ height: "auto" }} onChange={(e) => uploadSectionImg(e.target.files?.[0], setBlogImage)} /></div>
            <div className="col-12"><textarea className="form--control" rows={3} required placeholder="Content / HTML..." value={blogDesc} onChange={(e) => setBlogDesc(e.target.value)} /></div>
            <div className="col-12"><button type="submit" className="btn--base">{editBlogId ? "Update Blog Post" : "Publish Blog Post"}</button></div>
          </form>

          <table className="custom-table mb-4">
            <thead><tr><th>Title</th><th>Slug</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {blogs.map((b) => (
                <tr key={b._id}>
                  <td>{b.data?.language?.en?.title || b.slug}</td>
                  <td>{b.slug}</td>
                  <td>
                    <SlidingSwitch
                      checked={b.status}
                      activeLabel="Active"
                      inactiveLabel="Hidden"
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
                        onClick={() => {
                          setEditBlogId(b._id);
                          setBlogTitle(b.data?.language?.en?.title || "");
                          setBlogDesc(b.data?.language?.en?.description || "");
                          setBlogCatId(b.category_id?._id || blogCategories[0]?._id || "");
                          setBlogImage(b.data?.image || "");
                        }}
                      >
                        <i className="las la-pencil-alt" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn--danger"
                        onClick={async () => {
                          await fetch("/api/admin/blogs", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ op: "delete", id: b._id }),
                          });
                          loadMeta();
                        }}
                      >
                        <i className="las la-trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h6>Blog Categories</h6>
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
                      inactiveLabel="Hidden"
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
                      <button type="button" className="btn btn-sm btn--base" onClick={() => setEditCat({ id: c._id, name: c.name?.language?.en?.name || "" })}>
                        <i className="las la-pencil-alt" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn--danger"
                        onClick={async () => {
                          await fetch("/api/admin/blogs", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ op: "category-delete", id: c._id }),
                          });
                          loadMeta();
                        }}
                      >
                        <i className="las la-trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
          <h6 className="mb-3">Useful Links &amp; Legal Pages</h6>
          <form onSubmit={saveUsefulLink} className="row g-2 p-3 mb-3 bg-light border rounded">
            <div className="col-12 d-flex justify-content-between align-items-center mb-1">
              <strong className="small">{editLinkId ? "Edit Useful Link" : "Create Useful Link"}</strong>
              {editLinkId && (
                <button
                  type="button"
                  className="btn btn-sm btn--secondary"
                  onClick={() => {
                    setEditLinkId(null);
                    setLinkTitle("");
                    setLinkContent("");
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="col-md-4"><input className="form--control" required placeholder="Page Title" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} /></div>
            <div className="col-md-6"><textarea className="form--control" rows={2} required placeholder="HTML Content..." value={linkContent} onChange={(e) => setLinkContent(e.target.value)} /></div>
            <div className="col-md-2 d-flex align-items-end"><button type="submit" className="btn--base w-100">{editLinkId ? "Update Link" : "+ Add Link"}</button></div>
          </form>
          <table className="custom-table">
            <thead><tr><th>Title</th><th>URL Path</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {usefulLinks.map((u) => (
                <tr key={u._id}>
                  <td>{u.title?.language?.en?.title || u.slug}</td>
                  <td>/link/{u.slug}</td>
                  <td>
                    <SlidingSwitch
                      checked={u.status}
                      activeLabel="On"
                      inactiveLabel="Off"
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
                        onClick={() => {
                          setEditLinkId(u._id);
                          setLinkTitle(u.title?.language?.en?.title || "");
                          setLinkContent(u.content?.language?.en?.content || "");
                        }}
                      >
                        <i className="las la-pencil-alt" />
                      </button>
                      {u.editable !== false && (
                        <button
                          type="button"
                          className="btn btn-sm btn--danger"
                          onClick={async () => {
                            await fetch("/api/admin/useful-links", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ op: "delete", id: u._id }),
                            });
                            loadMeta();
                          }}
                        >
                          <i className="las la-trash" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "extensions" && (
        <div>
          <h6 className="mb-3">Extensions (Tawk.to Live Chat &amp; Google reCAPTCHA)</h6>
          {extensions.map((ext, idx) => (
            <div key={ext._id} className="p-3 border rounded mb-3">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <div>
                  <strong>{ext.name}</strong> <small className="text-muted">({ext.slug})</small>
                </div>
                <SlidingSwitch
                  checked={ext.status === 1}
                  activeLabel="Enabled"
                  inactiveLabel="Disabled"
                  onChange={async () => {
                    await fetch("/api/admin/extensions", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ op: "status", id: ext._id }),
                    });
                    loadMeta();
                  }}
                />
              </div>
              {ext.shortcode && (
                <div className="row g-2 align-items-end pt-2 border-top">
                  {Object.entries(ext.shortcode).map(([scKey, scVal]) => (
                    <div key={scKey} className="col-md-4">
                      <label className="small fw-semibold">{scVal.title || scKey}</label>
                      <input
                        className="form--control py-1"
                        value={scVal.value || ""}
                        onChange={(e) => {
                          const next = [...extensions];
                          next[idx] = {
                            ...ext,
                            shortcode: {
                              ...ext.shortcode,
                              [scKey]: { ...scVal, value: e.target.value },
                            },
                          };
                          setExtensions(next);
                        }}
                      />
                    </div>
                  ))}
                  <div className="col-md-2">
                    <button type="button" className="btn--base btn-sm w-100" onClick={() => saveExtension(ext)}>
                      Save Keys
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "kyc" && (
        <div>
          <h6 className="mb-3">Hospital Setup KYC Dynamic Fields</h6>
          <div className="row g-2 p-3 mb-3 bg-light border rounded align-items-end">
            <div className="col-md-4">
              <label className="small fw-semibold">Field Label</label>
              <input className="form--control" placeholder="e.g. Medical License Document" value={kycLabel} onChange={(e) => setKycLabel(e.target.value)} />
            </div>
            <div className="col-md-3">
              <label className="small fw-semibold">Type</label>
              <select className="form--control" value={kycType} onChange={(e) => setKycType(e.target.value as KycField["type"])}>
                <option value="text">Text Input</option>
                <option value="textarea">Textarea</option>
                <option value="file">File Upload</option>
                <option value="select">Select</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="small fw-semibold d-block">Required</label>
              <input type="checkbox" checked={kycReq} onChange={(e) => setKycReq(e.target.checked)} style={{ width: "20px", height: "20px" }} />
            </div>
            <div className="col-md-3">
              <button
                type="button"
                className="btn--base w-100"
                onClick={() => {
                  if (!kycLabel.trim()) return;
                  const next: KycField[] = [
                    ...kycFields,
                    {
                      label: kycLabel.trim(),
                      name: kycLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"),
                      type: kycType,
                      required: kycReq,
                    },
                  ];
                  setKycLabel("");
                  saveKycFields(next);
                }}
              >
                + Add KYC Field
              </button>
            </div>
          </div>

          <table className="custom-table">
            <thead><tr><th>Label</th><th>Field Name</th><th>Type</th><th>Required</th><th>Action</th></tr></thead>
            <tbody>
              {kycFields.map((f, idx) => (
                <tr key={`${f.name}-${idx}`}>
                  <td>{f.label}</td>
                  <td>{f.name}</td>
                  <td className="text-uppercase">{f.type}</td>
                  <td>{f.required ? "Yes" : "Optional"}</td>
                  <td>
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
