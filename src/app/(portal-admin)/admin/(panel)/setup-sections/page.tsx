"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { SiteSectionConst } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

const SECTION_KEYS = [
  SiteSectionConst.BANNER_SECTION,
  SiteSectionConst.FEATURES_SECTION,
  SiteSectionConst.SERVICES_SECTION,
  SiteSectionConst.HOW_ITS_WORK_SECTION,
  SiteSectionConst.STATISTICS,
  SiteSectionConst.DOWNLOAD_APP_SECTION,
  SiteSectionConst.ABOUT_US_SECTION,
  SiteSectionConst.FAQ_SECTION,
  SiteSectionConst.CONTACT_SECTION,
  SiteSectionConst.BLOG_SECTION,
  SiteSectionConst.CLIENT_FEEDBACK_SECTION,
  SiteSectionConst.FOOTER_SECTION,
  SiteSectionConst.VENDOR_BANNER_SECTION,
  SiteSectionConst.VENDOR_FEATURES_SECTION,
  SiteSectionConst.VENDOR_REQUIREMENTS_SECTION,
];

interface KycField {
  label: string;
  name: string;
  type: "text" | "textarea" | "file" | "select";
  required: boolean;
}

export default function AdminSetupSectionsPage() {
  const [tab, setTab] = useState<"sections" | "blogs" | "pages" | "extensions" | "kyc">("sections");
  const [activeKey, setActiveKey] = useState<string>(SiteSectionConst.BANNER_SECTION);
  const [sectionJson, setSectionJson] = useState("{}");

  const [pages, setPages] = useState<Array<{ _id: string; slug: string; title: string; url: string; status: boolean }>>([]);
  const [usefulLinks, setUsefulLinks] = useState<Array<{ _id: string; slug: string; status: boolean; editable?: boolean; title: { language?: { en?: { title?: string } } }; content?: { language?: { en?: { content?: string } } } }>>([]);
  const [blogs, setBlogs] = useState<Array<{ _id: string; slug: string; status: boolean; category_id?: { _id?: string }; data: { image?: string; language?: { en?: { title?: string; description?: string; tags?: string[] } } } }>>([]);
  const [blogCategories, setBlogCategories] = useState<Array<{ _id: string; slug: string; status?: boolean; name: { language?: { en?: { name?: string } } } }>>([]);
  const [extensions, setExtensions] = useState<Array<{ _id: string; name: string; slug: string; status: number; shortcode?: Record<string, { title: string; value: string }> }>>([]);
  const [kycFields, setKycFields] = useState<KycField[]>([]);

  // Blog & category state
  const [blogTitle, setBlogTitle] = useState("");
  const [blogCatId, setBlogCatId] = useState("");
  const [blogDesc, setBlogDesc] = useState("");
  const [blogImage, setBlogImage] = useState("");
  const [newCatName, setNewCatName] = useState("");

  // Useful Link create state
  const [linkTitle, setLinkTitle] = useState("");
  const [linkContent, setLinkContent] = useState("");

  // KYC new field
  const [kycLabel, setKycLabel] = useState("");
  const [kycType, setKycType] = useState<KycField["type"]>("text");
  const [kycReq, setKycReq] = useState(true);

  useEffect(() => {
    fetch(`/api/admin/sections?key=${activeKey}`)
      .then((r) => r.json())
      .then((j) => setSectionJson(JSON.stringify(j?.data?.section?.value || {}, null, 2)));
  }, [activeKey]);

  const loadMeta = () => {
    Promise.all([
      fetch("/api/admin/setup-pages").then((r) => r.json()),
      fetch("/api/admin/useful-links").then((r) => r.json()),
      fetch("/api/admin/blogs").then((r) => r.json()),
      fetch("/api/admin/extensions").then((r) => r.json()),
      fetch("/api/admin/setup-kyc").then((r) => r.json()),
    ]).then(([p, u, b, e, k]) => {
      setPages(p?.data?.pages || []);
      setUsefulLinks(u?.data?.links || []);
      setBlogs(b?.data?.blogs || []);
      const cats = b?.data?.categories || [];
      setBlogCategories(cats);
      if (cats[0] && !blogCatId) setBlogCatId(cats[0]._id);
      setExtensions(e?.data?.extensions || []);
      const hospKyc = (k?.data?.kycs || []).find((x: { slug: string }) => x.slug === "hospital") || (k?.data?.kycs || [])[0];
      setKycFields(hospKyc?.fields || []);
    });
  };

  useEffect(() => {
    loadMeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveSection = async () => {
    try {
      const value = JSON.parse(sectionJson);
      const res = await fetch("/api/admin/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: activeKey, value }),
      });
      if (res.ok) toast.success(`Section "${activeKey}" updated!`);
      else toast.error("Failed to save section.");
    } catch {
      toast.error("Invalid JSON syntax.");
    }
  };

  const handleBlogImageUpload = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", "site-section");
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (res.ok && json?.data?.key) {
      setBlogImage(json.data.key);
      toast.success("Image uploaded!");
    } else {
      toast.error("Image upload failed.");
    }
  };

  const publishBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/blogs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "create",
        title: blogTitle,
        category_id: blogCatId,
        description: `<p>${blogDesc}</p>`,
        image: blogImage || undefined,
      }),
    });
    if (res.ok) {
      toast.success("Blog published!");
      setBlogTitle("");
      setBlogDesc("");
      setBlogImage("");
      loadMeta();
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/blogs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "category-create", name: newCatName }),
    });
    if (res.ok) {
      toast.success("Category created!");
      setNewCatName("");
      loadMeta();
    }
  };

  const createUsefulLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/useful-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "create", title: linkTitle, content: linkContent }),
    });
    if (res.ok) {
      toast.success("Useful link added!");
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
          {(["sections", "blogs", "pages", "extensions", "kyc"] as const).map((t) => (
            <button key={t} type="button" className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(t)}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {tab === "sections" && (
        <div className="row g-3">
          <div className="col-md-4">
            <label className="small fw-bold mb-2">CMS Section</label>
            <div className="list-group">
              {SECTION_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`list-group-item list-group-item-action small ${activeKey === k ? "active" : ""}`}
                  style={activeKey === k ? { background: "#5a5278", borderColor: "#5a5278" } : undefined}
                  onClick={() => setActiveKey(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <div className="col-md-8">
            <label className="small fw-bold mb-2">Multilingual Section JSON ({activeKey})</label>
            <textarea
              className="form--control font-monospace"
              style={{ minHeight: "420px" }}
              value={sectionJson}
              onChange={(e) => setSectionJson(e.target.value)}
            />
            <button type="button" className="btn--base mt-3" onClick={saveSection}>
              Save Section Content
            </button>
          </div>
        </div>
      )}

      {tab === "blogs" && (
        <div>
          <form onSubmit={addCategory} className="row g-2 p-3 mb-3 bg-light border rounded">
            <div className="col-md-9"><input className="form--control" required placeholder="New Blog Category Name..." value={newCatName} onChange={(e) => setNewCatName(e.target.value)} /></div>
            <div className="col-md-3"><button type="submit" className="btn--base w-100">+ Add Category</button></div>
          </form>

          <form onSubmit={publishBlog} className="row g-2 p-3 mb-4 bg-light border rounded">
            <div className="col-md-3"><input className="form--control" required placeholder="Blog Post Title" value={blogTitle} onChange={(e) => setBlogTitle(e.target.value)} /></div>
            <div className="col-md-3">
              <select className="form--control" value={blogCatId} onChange={(e) => setBlogCatId(e.target.value)}>
                {blogCategories.map((c) => <option key={c._id} value={c._id}>{c.name?.language?.en?.name || c.slug}</option>)}
              </select>
            </div>
            <div className="col-md-3"><input className="form--control" required placeholder="Content summary..." value={blogDesc} onChange={(e) => setBlogDesc(e.target.value)} /></div>
            <div className="col-md-3"><input type="file" accept="image/*" className="form--control" style={{ height: "auto" }} onChange={(e) => handleBlogImageUpload(e.target.files?.[0])} /></div>
            <div className="col-12"><button type="submit" className="btn--base">Publish Blog Post</button></div>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h6>Blog Categories</h6>
          <table className="custom-table">
            <thead><tr><th>Name</th><th>Slug</th><th>Action</th></tr></thead>
            <tbody>
              {blogCategories.map((c) => (
                <tr key={c._id}>
                  <td>{c.name?.language?.en?.name || c.slug}</td>
                  <td>{c.slug}</td>
                  <td>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "pages" && (
        <div className="row g-4">
          <div className="col-md-5">
            <h6>Navbar Setup Pages</h6>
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
          <div className="col-md-7">
            <h6>Useful Links</h6>
            <form onSubmit={createUsefulLink} className="row g-2 p-3 mb-3 bg-light border rounded">
              <div className="col-md-4"><input className="form--control" required placeholder="Page Title" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} /></div>
              <div className="col-md-5"><input className="form--control" required placeholder="HTML Content..." value={linkContent} onChange={(e) => setLinkContent(e.target.value)} /></div>
              <div className="col-md-3"><button type="submit" className="btn--base w-100">+ Add Link</button></div>
            </form>
            <table className="custom-table">
              <thead><tr><th>Title</th><th>Slug</th><th>Status</th><th>Action</th></tr></thead>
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "extensions" && (
        <div>
          <h6>Extensions (Tawk.to Live Chat &amp; Google reCAPTCHA)</h6>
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
