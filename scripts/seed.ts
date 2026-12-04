import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";

const envLocalPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}
dotenv.config();
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { connectDB } from "../src/lib/db/mongoose";
import {
  Admin,
  AdminRole,
  AdminRolePermission,
  AppOnboardScreen,
  AppSettings,
  BasicSettings,
  Blog,
  BlogCategory,
  Branch,
  Currency,
  Department,
  Doctor,
  DoctorSchedule,
  Extension,
  HealthPackage,
  Hospital,
  HospitalOfflineWallet,
  HospitalWallet,
  Investigation,
  InvestigationCategory,
  Language,
  PaymentGateway,
  PaymentGatewayCurrency,
  SetupKyc,
  SetupPage,
  SetupSeo,
  SiteSection,
  SystemMaintenance,
  TransactionSetting,
  Translation,
  UsefulLink,
  User,
} from "../src/lib/models";
import {
  DEFAULT_BASIC_SETTINGS,
  DEFAULT_LANGUAGES,
  DEFAULT_SETUP_PAGES,
  DEFAULT_SITE_SECTIONS,
} from "../src/lib/data/defaults";
import {
  ADMIN_PERMISSION_ROUTES,
  AdminRoleConst,
  ExtensionConst,
  GlobalConst,
  PaymentGatewayConst,
} from "../src/lib/constants";
import { isR2Configured, uploadFileToStorage, StorageCategory } from "../src/lib/storage/r2";

async function syncSeededFilesToR2() {
  if (!isR2Configured()) {
    console.log("[seed] R2 not configured — seeded media will be served from public/ fallback.");
    return;
  }
  const uploads: Array<{ dir: string; category: StorageCategory }> = [
    { dir: "public/backend/images/web-settings/image-assets", category: "image-assets" },
    { dir: "public/backend/images/app", category: "app-images" },
    { dir: "public/backend/images/currency-flag", category: "currency-flag" },
    { dir: "public/backend/images/payment-gateways", category: "payment-gateways" },
    { dir: "public/frontend/images/site-section", category: "site-section" },
    { dir: "public/frontend/images/doctor", category: "doctor" },
    { dir: "public/backend/images/extensions", category: "extensions" },
  ];
  let uploaded = 0;
  for (const item of uploads) {
    const abs = path.join(process.cwd(), item.dir);
    if (!fs.existsSync(abs)) continue;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const buf = fs.readFileSync(path.join(abs, entry.name));
      const ext = path.extname(entry.name).toLowerCase();
      const mime =
        ext === ".webp"
          ? "image/webp"
          : ext === ".png"
          ? "image/png"
          : ext === ".gif"
          ? "image/gif"
          : "image/jpeg";
      await uploadFileToStorage({
        buffer: buf,
        originalName: entry.name,
        mimeType: mime,
        category: item.category,
      }).catch(() => {});
      uploaded++;
    }
  }
  console.log(`[seed] Uploaded ${uploaded} seeded media files to Cloudflare R2.`);
}

async function seed() {
  const modeArg = process.argv.find((a) => a.startsWith("--mode=")) || "--mode=demo";
  const isDemo = modeArg.includes("demo");
  console.log(`[seed] Connecting to MongoDB (mode=${isDemo ? "demo" : "fresh"})...`);
  await connectDB();

  const hashedAppdevs = await bcrypt.hash("appdevs", 10);

  // 1. Roles
  const roleNames = [
    AdminRoleConst.SUPER_ADMIN,
    "Sub Admin",
    "Support Member",
    "Editor",
    "Moderator",
  ];
  const roles = [];
  for (const name of roleNames) {
    const role = await AdminRole.findOneAndUpdate(
      { name },
      { name, status: true },
      { upsert: true, new: true }
    );
    roles.push(role);
  }

  // 2. Admins (5 seeded admins assigned cleanly 1:1 to 5 roles)
  const adminSpecs = [
    { firstname: "Super", lastname: "Admin", username: "superadmin", email: "superadmin@appdevs.net", roleIdx: 0 },
    { firstname: "Sub", lastname: "Admin", username: "subadmin", email: "subadmin@appdevs.net", roleIdx: 1 },
    { firstname: "Support", lastname: "Admin", username: "supportadmin", email: "supportadmin@appdevs.net", roleIdx: 2 },
    { firstname: "Editor", lastname: "Admin", username: "editoradmin", email: "editoradmin@appdevs.net", roleIdx: 3 },
    { firstname: "Moderator", lastname: "Admin", username: "moderatoradmin", email: "moderatoradmin@appdevs.net", roleIdx: 4 },
  ];
  let superAdminDoc = null;
  for (const spec of adminSpecs) {
    const doc = await Admin.findOneAndUpdate(
      { email: spec.email },
      {
        firstname: spec.firstname,
        lastname: spec.lastname,
        username: spec.username,
        email: spec.email,
        password: hashedAppdevs,
        user_type: "ADMIN",
        status: true,
        role_ids: [roles[spec.roleIdx]._id],
      },
      { upsert: true, new: true }
    );
    if (spec.roleIdx === 0) superAdminDoc = doc;
  }

  // Default role permission sets for Sub Admin
  for (let i = 1; i < roles.length; i++) {
    const slug = roles[i].name.toLowerCase().replace(/\s+/g, "-");
    await AdminRolePermission.findOneAndUpdate(
      { slug },
      {
        admin_role_id: roles[i]._id,
        admin_id: superAdminDoc?._id,
        name: `${roles[i].name} Permissions`,
        slug,
        status: true,
        permissions: ADMIN_PERMISSION_ROUTES.map((r) => ({
          route: r.route,
          title: r.title,
          last_edit_by: superAdminDoc?._id,
        })),
      },
      { upsert: true }
    );
  }

  // 3. Currency (NGN Default + USD Secondary)
  await Currency.updateMany({}, { default: false });
  const ngn = await Currency.findOneAndUpdate(
    { code: "NGN" },
    {
      admin_id: superAdminDoc?._id,
      country: "Nigeria",
      name: "Nigerian Naira",
      code: "NGN",
      symbol: "₦",
      type: "FIAT",
      flag: "1e4551f9-2216-4fcc-83b3-3a9b85c5c379.webp",
      rate: 1,
      sender: true,
      receiver: true,
      default: true,
      status: true,
    },
    { upsert: true, new: true }
  );
  const usd = await Currency.findOneAndUpdate(
    { code: "USD" },
    {
      admin_id: superAdminDoc?._id,
      country: "United States",
      name: "United States dollar",
      code: "USD",
      symbol: "$",
      type: "FIAT",
      flag: "1e4551f9-2216-4fcc-83b3-3a9b85c5c379.webp",
      rate: 0.000625,
      sender: true,
      receiver: true,
      default: false,
      status: true,
    },
    { upsert: true, new: true }
  );

  // 4. Transaction Setting ('doctor')
  await TransactionSetting.findOneAndUpdate(
    { slug: "doctor" },
    {
      admin_id: superAdminDoc?._id,
      slug: "doctor",
      title: "Doctor Booking Charges",
      fixed_charge: 500,
      percent_charge: 1,
      status: true,
    },
    { upsert: true }
  );

  // 5. Basic Settings (preserve live mail_config if already saved)
  const existingBasic = await BasicSettings.findOne().lean();
  const { mail_config: _ignoredMail, ...restDefaults } = DEFAULT_BASIC_SETTINGS;
  await BasicSettings.findOneAndUpdate(
    {},
    {
      ...restDefaults,
      ...(existingBasic?.mail_config ? { mail_config: existingBasic.mail_config } : { mail_config: _ignoredMail }),
      secure_password: !isDemo,
      agree_policy: !isDemo,
      hospital_agree_policy: !isDemo,
      hospital_kyc_verification: !isDemo,
      kyc_verification: !isDemo,
    },
    { upsert: true }
  );

  // 6. SEO, App Settings, System Maintenance, Extension, Setup KYC
  await SetupSeo.findOneAndUpdate(
    { slug: "default" },
    {
      slug: "default",
      title: "MedicsOnline - Hospital, Doctor & Patient Booking Platform",
      desc: "Book verified doctors, diagnostic investigations, health packages, and home healthcare services online.",
      tags: ["MedicsOnline", "Hospital", "Doctor Booking", "Healthcare"],
      last_edit_by: superAdminDoc?._id,
    },
    { upsert: true }
  );

  await AppSettings.findOneAndUpdate(
    {},
    {
      version: "1.0.1",
      splash_screen_image: "7b0eff43-748b-4a8e-9607-056520f2de1f.webp",
      hospital_version: "1.0.1",
      hospital_splash_screen_image: "fa7b19e9-eebf-42eb-8064-cfbf7e1351f7.webp",
      android_url: "https://play.google.com",
      iso_url: "https://apps.apple.com",
    },
    { upsert: true }
  );

  await SystemMaintenance.findOneAndUpdate(
    { slug: GlobalConst.SYSTEM_MAINTENANCE },
    {
      slug: GlobalConst.SYSTEM_MAINTENANCE,
      title: "Enhancing Your Experience - Site Under Maintenance",
      details:
        "<p>Our website is down for scheduled upgrades. Need urgent help? Reach us at support@medicsonline.com or +1 (234) 567-8900.</p>",
      status: false,
    },
    { upsert: true }
  );

  await Extension.findOneAndUpdate(
    { slug: ExtensionConst.TAWK_TO_SLUG },
    {
      name: ExtensionConst.TAWK_TO,
      slug: ExtensionConst.TAWK_TO_SLUG,
      description: "Tawk.to live support chat widget",
      image: "logo-tawk-to.png",
      support_image: "instruction-tawk-to.png",
      shortcode: {
        property_id: { title: "Property ID", value: "6263cb787b967b11798c1faf" },
        widget_id: { title: "Widget ID", value: "1g1at5k98" },
      },
      status: 1,
    },
    { upsert: true }
  );

  await SetupKyc.findOneAndUpdate(
    { slug: "hospital" },
    {
      slug: "hospital",
      user_type: "VENDOR",
      status: true,
      last_edit_by: superAdminDoc?._id,
      fields: [
        {
          type: "file",
          label: "Front",
          name: "front",
          required: true,
          validation: { max: "2", mimes: ["jpg", "png", "webp", "jpeg"], min: 0, options: [], required: true },
        },
        {
          type: "file",
          label: "Back",
          name: "back",
          required: true,
          validation: { max: "2", mimes: ["jpg", "png", "webp", "jpeg"], min: 0, options: [], required: true },
        },
        {
          type: "select",
          label: "ID Type",
          name: "id_type",
          required: true,
          validation: { max: 0, min: 0, mimes: [], options: ["NID", "Driving License", "Passport"], required: true },
        },
      ],
    },
    { upsert: true }
  );

  // 7. Setup Pages (6 nav pages)
  for (const page of DEFAULT_SETUP_PAGES) {
    await SetupPage.findOneAndUpdate(
      { slug: page.slug },
      { ...page, last_edit_by: superAdminDoc?._id },
      { upsert: true }
    );
  }

  // 8. Languages & Translations (from data/lang/*.json)
  for (const lang of DEFAULT_LANGUAGES) {
    await Language.findOneAndUpdate(
      { code: lang.code },
      { ...lang, last_edit_by: superAdminDoc?._id },
      { upsert: true }
    );
    const jsonPath = path.join(process.cwd(), "data", "lang", `${lang.code}.json`);
    if (fs.existsSync(jsonPath)) {
      const messages = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
      await Translation.findOneAndUpdate(
        { code: lang.code },
        { code: lang.code, messages },
        { upsert: true }
      );
    }
  }

  // 9. Site Sections (all 15 keys)
  for (const [key, value] of Object.entries(DEFAULT_SITE_SECTIONS)) {
    await SiteSection.findOneAndUpdate(
      { key },
      { key, value, status: true },
      { upsert: true }
    );
  }

  // 10. Useful Links
  const links = [
    {
      type: GlobalConst.USEFUL_LINK_PRIVACY_POLICY,
      slug: "privacy-policy",
      url: "privacy-policy",
      editable: false,
      title: { language: { en: { title: "Privacy Policy" } } },
      content: {
        language: {
          en: {
            content:
              "<h3>Privacy Policy</h3><p>MedicsOnline respects patient and hospital confidentiality. Uploaded KYC files and medical booking data are encrypted and stored securely.</p>",
          },
        },
      },
    },
    {
      type: GlobalConst.UNKNOWN,
      slug: "refund-policy",
      url: "refund-policy",
      editable: true,
      title: { language: { en: { title: "Refund Policy" } } },
      content: {
        language: {
          en: {
            content:
              "<h3>Refund Policy</h3><p>Canceled appointments are reviewed by the assigned hospital and refunded in accordance with booking terms.</p>",
          },
        },
      },
    },
  ];
  for (const l of links) {
    await UsefulLink.findOneAndUpdate({ slug: l.slug }, { ...l, status: true }, { upsert: true });
  }

  // 11. Blog Categories & Blogs
  const cat1 = await BlogCategory.findOneAndUpdate(
    { slug: "doctor-details" },
    { slug: "doctor-details", name: { language: { en: { name: "Doctor Details" } } }, status: true },
    { upsert: true, new: true }
  );
  const cat2 = await BlogCategory.findOneAndUpdate(
    { slug: "service-list" },
    { slug: "service-list", name: { language: { en: { name: "Service List" } } }, status: true },
    { upsert: true, new: true }
  );
  const blogs = [
    {
      category_id: cat1._id,
      slug: "why-digital-healthcare-platforms-are-the-future-of-patient-care",
      image: "10063a33-7031-4e52-b792-f381d02e744c.webp",
      title: "Why Digital Healthcare Platforms Are the Future of Patient Care",
      description: "<p>Digital booking systems cut waiting room bottlenecks and connect patients with verified specialists in seconds.</p>",
      tags: ["doctor", "digital-health"],
    },
    {
      category_id: cat2._id,
      slug: "how-branch-wise-hospital-management-improves-service-quality",
      image: "09454aaa-44f6-456f-9f72-4506eba09bfc.webp",
      title: "How Branch-Wise Hospital Management Improves Service Quality",
      description: "<p>Coordinating departments and schedules across multiple city branches ensures higher slot utilization and smoother patient journeys.</p>",
      tags: ["hospital", "management"],
    },
    {
      category_id: cat2._id,
      slug: "why-home-healthcare-services-are-in-high-demand",
      image: "55556bdf-5551-4c3f-a357-156d36570973.webp",
      title: "Why Home Healthcare Services Are in High Demand",
      description: "<p>Home sample collection and diagnostic testing bring hospital-grade convenience directly to elderly and busy patients.</p>",
      tags: ["home-service", "diagnostics"],
    },
    {
      category_id: cat2._id,
      slug: "the-importance-of-multiple-payment-gateways-in-healthcare-apps",
      image: "88fbaf87-08d1-435a-b0f7-94a04272b429.webp",
      title: "The Importance of Multiple Payment Gateways in Healthcare Apps",
      description: "<p>Supporting Stripe, PayPal, Flutterwave, Paystack, Razorpay, and cash-at-clinic removes friction for every patient.</p>",
      tags: ["payments", "healthcare"],
    },
  ];
  for (const b of blogs) {
    await Blog.findOneAndUpdate(
      { slug: b.slug },
      {
        category_id: b.category_id,
        slug: b.slug,
        status: true,
        data: {
          image: b.image,
          language: { en: { title: b.title, description: b.description, tags: b.tags } },
        },
      },
      { upsert: true }
    );
  }

  // 12. Payment Gateways (8 Automatic + 9 Manual Money Out)
  const autoGateways = [
    {
      code: 105, name: "Paypal", alias: "paypal", crypto: false,
      image: "0bb65be8-a0cf-4d63-b9d7-5f5d7d76ce35.webp", currency: "USD", symbol: "$", rate: 0.000625,
      credentials: [
        { label: "Client ID", placeholder: "Client ID", name: "client_id", value: "" },
        { label: "Secret Key", placeholder: "Secret Key", name: "client_secret", value: "" },
      ],
    },
    {
      code: 120, name: "CoinGate", alias: "coingate", crypto: true,
      image: "5f5ceacd-bd60-40ba-a8f2-438a90a47388.webp", currency: "USD", symbol: "$", rate: 0.000625,
      credentials: [
        { label: "Sandbox URL", placeholder: "https://api-sandbox.coingate.com/v2", name: "sandbox_url", value: "https://api-sandbox.coingate.com/v2" },
        { label: "Sandbox App Token", placeholder: "App Token", name: "sandbox_app_token", value: "" },
        { label: "Production URL", placeholder: "https://api.coingate.com/v2", name: "production_url", value: "https://api.coingate.com/v2" },
        { label: "Production App Token", placeholder: "App Token", name: "production_app_token", value: "" },
      ],
    },
    {
      code: 125, name: "QRPay", alias: "qrpay", crypto: false,
      image: "cd57993a-397b-49cd-bb66-5a630ea787af.webp", currency: "USD", symbol: "$", rate: 0.000625,
      credentials: [
        { label: "Sandbox URL", placeholder: "Sandbox URL", name: "sandbox_url", value: "" },
        { label: "Production URL", placeholder: "Production URL", name: "production_url", value: "" },
        { label: "Client ID", placeholder: "Client ID", name: "client_id", value: "" },
        { label: "Secret ID", placeholder: "Secret ID", name: "secret_id", value: "" },
      ],
    },
    {
      code: 10010, name: "Stripe", alias: "stripe", crypto: false,
      image: "357e631f-ee53-47cb-b603-71ee46b038c9.webp", currency: "USD", symbol: "$", rate: 0.000625,
      credentials: [
        { label: "Publishable Key", placeholder: "pk_test_...", name: "publishable_key", value: "" },
        { label: "Secret Key", placeholder: "sk_test_...", name: "secret_key", value: "" },
      ],
    },
    {
      code: 10015, name: "Flutterwave", alias: "flutterwave", crypto: false,
      image: "56069c39-b494-48e4-a938-98dc00561580.webp", currency: "NGN", symbol: "₦", rate: 1,
      credentials: [
        { label: "Public Key", placeholder: "FLWPUBK_TEST-...", name: "public_key", value: "" },
        { label: "Secret Key", placeholder: "FLWSECK_TEST-...", name: "secret_key", value: "" },
        { label: "Encryption Key", placeholder: "FLWSECK_TEST...", name: "encryption_key", value: "" },
      ],
    },
    {
      code: 10020, name: "SSLCOMMERZ", alias: "sslcommerz", crypto: false,
      image: "9ce51bcf-a572-4c23-b433-a1f03ca5e99f.webp", currency: "USD", symbol: "$", rate: 0.000625,
      credentials: [
        { label: "Store ID", placeholder: "Store ID", name: "store_id", value: "" },
        { label: "Store Password", placeholder: "Store Password", name: "secret_key", value: "" },
      ],
    },
    {
      code: 10025, name: "Razorpay", alias: "razorpay", crypto: false,
      image: "147f7e97-d293-4f1d-8563-73630f2ce42c.webp", currency: "USD", symbol: "$", rate: 0.000625,
      credentials: [
        { label: "Key ID", placeholder: "rzp_test_...", name: "key_id", value: "" },
        { label: "Secret Key", placeholder: "Secret Key", name: "secret_key", value: "" },
      ],
    },
    {
      code: 20005, name: "Paystack", alias: "paystack", crypto: false,
      image: "paystack.webp", currency: "NGN", symbol: "₦", rate: 1,
      credentials: [
        { label: "Secret Key", placeholder: "sk_test_...", name: "secret_key", value: "" },
        { label: "Email", placeholder: "merchant@example.com", name: "email", value: "" },
      ],
    },
  ];

  for (const gw of autoGateways) {
    const doc = await PaymentGateway.findOneAndUpdate(
      { code: gw.code },
      {
        slug: PaymentGatewayConst.PAYMENTMETHOD,
        code: gw.code,
        type: PaymentGatewayConst.AUTOMATIC,
        name: gw.name,
        title: `${gw.name} Payment`,
        alias: gw.alias,
        image: gw.image,
        credentials: gw.credentials,
        supported_currencies: [gw.currency],
        crypto: gw.crypto,
        env: PaymentGatewayConst.ENV_SANDBOX,
        status: true,
        last_edit_by: superAdminDoc?._id,
      },
      { upsert: true, new: true }
    );
    const curAlias = `payment-method-${gw.alias}-${gw.currency.toLowerCase()}-automatic`;
    await PaymentGatewayCurrency.findOneAndUpdate(
      { alias: curAlias },
      {
        payment_gateway_id: doc._id,
        name: `${gw.name} ${gw.currency}`,
        alias: curAlias,
        currency_code: gw.currency,
        currency_symbol: gw.symbol,
        image: gw.image,
        min_limit: gw.currency === "NGN" ? 500 : 1,
        max_limit: gw.currency === "NGN" ? 5000000 : 10000,
        percent_charge: 3,
        fixed_charge: gw.currency === "NGN" ? 100 : 1,
        rate: gw.rate,
      },
      { upsert: true }
    );
  }

  const manualMoneyOut = [
    { code: 170, name: "PayPal", alias: "paypal-usd-manual", currency: "USD", symbol: "$", rate: 0.000625 },
    { code: 175, name: "WISE", alias: "wise-usd-manual", currency: "USD", symbol: "$", rate: 0.000625 },
    { code: 180, name: "UPI", alias: "upi-inr-manual", currency: "INR", symbol: "₹", rate: 0.05185 },
    { code: 185, name: "PayTM", alias: "paytm-inr-manual", currency: "INR", symbol: "₹", rate: 0.05185 },
    { code: 190, name: "PhonePe", alias: "phonepe-inr-manual", currency: "INR", symbol: "₹", rate: 0.05185 },
    { code: 195, name: "Khalti", alias: "khalti-npr-manual", currency: "NPR", symbol: "₨", rate: 0.08305 },
    { code: 200, name: "PayStack", alias: "paystack-ngn-manual", currency: "NGN", symbol: "₦", rate: 1 },
    {
      code: 201,
      name: "Bank Transfer (NGN)",
      alias: "bank-transfer-ngn-manual",
      currency: "NGN",
      symbol: "₦",
      rate: 1,
      inputFields: [
        {
          type: "text" as const,
          label: "Bank Name",
          name: "bank_name",
          required: true,
          validation: { min: 2, max: 100, mimes: [], options: [], required: true },
        },
        {
          type: "text" as const,
          label: "Account Number",
          name: "account_number",
          required: true,
          validation: { min: 8, max: 20, mimes: [], options: [], required: true },
        },
        {
          type: "text" as const,
          label: "Account Name",
          name: "account_name",
          required: true,
          validation: { min: 2, max: 120, mimes: [], options: [], required: true },
        },
      ],
    },
    { code: 205, name: "JazzCash", alias: "jazzcash-pkr-manual", currency: "PKR", symbol: "₨", rate: 0.18086 },
    { code: 210, name: "EasyPaisa", alias: "easypaisa-pkr-manual", currency: "PKR", symbol: "₨", rate: 0.18086 },
  ];
  const defaultManualInputs = [
    {
      type: "text" as const,
      label: "Account / Transaction Details",
      name: "transaction_id",
      required: true,
      validation: { min: 1, max: 60, mimes: [], options: [], required: true },
    },
    {
      type: "file" as const,
      label: "Screenshot / Proof",
      name: "screenshot",
      required: false,
      validation: { min: 0, max: 10, mimes: ["jpg", "png", "webp", "svg"], options: [], required: false },
    },
  ];
  for (const gw of manualMoneyOut) {
    const doc = await PaymentGateway.findOneAndUpdate(
      { code: gw.code },
      {
        slug: PaymentGatewayConst.MONEYOUT_SLUG,
        code: gw.code,
        type: PaymentGatewayConst.MANUAL,
        name: gw.name,
        title: `${gw.name} Payout`,
        alias: gw.alias,
        desc: `<p>Please provide your ${gw.name} receiving account details to process your hospital withdrawal.</p>`,
        input_fields: ("inputFields" in gw && gw.inputFields) ? gw.inputFields : defaultManualInputs,
        supported_currencies: [gw.currency],
        status: true,
        last_edit_by: superAdminDoc?._id,
      },
      { upsert: true, new: true }
    );
    const curAlias = `money-out-${gw.alias}`;
    await PaymentGatewayCurrency.findOneAndUpdate(
      { alias: curAlias },
      {
        payment_gateway_id: doc._id,
        name: `${gw.name} ${gw.currency}`,
        alias: curAlias,
        currency_code: gw.currency,
        currency_symbol: gw.symbol,
        min_limit: gw.currency === "NGN" ? 500 : 1,
        max_limit: gw.currency === "NGN" ? 5000000 : 10000,
        percent_charge: 3,
        fixed_charge: gw.currency === "NGN" ? 100 : 1,
        rate: gw.rate,
      },
      { upsert: true }
    );
  }

  // 13. Investigation Categories (Required for Home Service & Investigation)
  const catHome = await InvestigationCategory.findOneAndUpdate(
    { numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID },
    {
      numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID,
      name: "Home Service",
      slug: "home-service",
      uuid: uuidv4(),
      remark: "home-service",
      status: true,
    },
    { upsert: true, new: true }
  );
  const catInv = await InvestigationCategory.findOneAndUpdate(
    { numeric_id: GlobalConst.INVESTIGATION_CATEGORY_ID },
    {
      numeric_id: GlobalConst.INVESTIGATION_CATEGORY_ID,
      name: "Investigation",
      slug: "investigation",
      uuid: uuidv4(),
      remark: "investigation",
      status: true,
    },
    { upsert: true, new: true }
  );

  // 14. Demo Operational Data
  if (isDemo) {
    const demoUsers = [
      { firstname: "Test", lastname: "User", username: "testuser", email: "user@appdevs.net", kyc: 1 },
      { firstname: "Test", lastname: "User 2", username: "testuser2", email: "user2@appdevs.net", kyc: 1 },
      { firstname: "Test", lastname: "User 3", username: "testuser3", email: "user3@appdevs.net", kyc: 0 },
    ];
    for (const u of demoUsers) {
      await User.findOneAndUpdate(
        { email: u.email },
        {
          firstname: u.firstname,
          lastname: u.lastname,
          username: u.username,
          email: u.email,
          password: hashedAppdevs,
          mobile_code: "+234",
          address: { country: "Nigeria", state: "Lagos", city: "Ikeja", zip: "100001", address: "Lagos, Nigeria" },
          status: true,
          email_verified: true,
          sms_verified: true,
          kyc_verified: u.kyc,
        },
        { upsert: true }
      );
    }

    const h1 = await Hospital.findOneAndUpdate(
      { email: "hospital@appdevs.net" },
      {
        hospital_name: "Delta Medical",
        username: "deltamedical",
        email: "hospital@appdevs.net",
        password: hashedAppdevs,
        mobile_code: "+234",
        address: { country: "Nigeria", state: "Lagos", city: "Victoria Island", zip: "101241", address: "Victoria Island, Lagos" },
        status: true,
        email_verified: true,
        sms_verified: true,
        kyc_verified: 1,
      },
      { upsert: true, new: true }
    );
    const h2 = await Hospital.findOneAndUpdate(
      { email: "hospital2@appdevs.net" },
      {
        hospital_name: "Square Limited",
        username: "squarelimited",
        email: "hospital2@appdevs.net",
        password: hashedAppdevs,
        mobile_code: "+234",
        address: { country: "Nigeria", state: "Abuja FCT", city: "Abuja", zip: "900001", address: "Wuse II, Abuja" },
        status: true,
        email_verified: true,
        sms_verified: true,
        kyc_verified: 1,
      },
      { upsert: true, new: true }
    );

    await HospitalWallet.findOneAndUpdate(
      { hospital_id: h1._id, currency_id: ngn._id },
      { hospital_id: h1._id, currency_id: ngn._id, balance: 150000, status: true },
      { upsert: true }
    );
    await HospitalWallet.findOneAndUpdate(
      { hospital_id: h1._id, currency_id: usd._id },
      { hospital_id: h1._id, currency_id: usd._id, balance: 0, status: true },
      { upsert: true }
    );
    await HospitalOfflineWallet.findOneAndUpdate(
      { hospital_id: h1._id },
      { hospital_id: h1._id, balance: 150000, status: true },
      { upsert: true }
    );
    await HospitalWallet.findOneAndUpdate(
      { hospital_id: h2._id, currency_id: ngn._id },
      { hospital_id: h2._id, currency_id: ngn._id, balance: 0, status: true },
      { upsert: true }
    );
    await HospitalWallet.findOneAndUpdate(
      { hospital_id: h2._id, currency_id: usd._id },
      { hospital_id: h2._id, currency_id: usd._id, balance: 0, status: true },
      { upsert: true }
    );
    await HospitalOfflineWallet.findOneAndUpdate(
      { hospital_id: h2._id },
      { hospital_id: h2._id, balance: 0, status: true },
      { upsert: true }
    );

    // Onboard Screens
    const screens = [
      { type: "USER" as const, title: "Find the Doctor Fast", sub_title: "Search and connect with doctors by specialty and availability in seconds.", image: "f4d49cdd-a5c5-4a31-b7b2-177a395889d8.webp" },
      { type: "USER" as const, title: "Book Care in a Click", sub_title: "Easily schedule appointments with your preferred doctor or hospital at your convenience", image: "d9bec22f-ce76-4ebd-b3cc-70720ab6e032.webp" },
      { type: "USER" as const, title: "Fast & Secure Payments", sub_title: "Securely complete payments for appointments, services, or bills right from your device.", image: "0488bdfb-ce40-482a-81e5-57cb11a08a92.webp" },
      { type: "HOSPITAL" as const, title: "Manage Doctors & Bookings", sub_title: "Efficiently manage doctor profiles and patient bookings everything in one organized space.", image: "27cb9774-4a74-44bb-ad60-041ee74db5c3.webp" },
    ];
    for (const s of screens) {
      await AppOnboardScreen.findOneAndUpdate(
        { image: s.image },
        { ...s, status: true, last_edit_by: superAdminDoc?._id },
        { upsert: true }
      );
    }

    // Departments
    const deptNames = ["Dental", "Ophthalmology", "Pediatric & Pulmonology", "Pediatric Surgery", "Nephrology"];
    const depts = [];
    for (const name of deptNames) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const d = await Department.findOneAndUpdate(
        { hospital_id: h1._id, slug },
        { hospital_id: h1._id, name, description: `${name} specialized clinical unit`, slug, uuid: uuidv4(), status: true },
        { upsert: true, new: true }
      );
      depts.push(d);
    }

    // Branches
    const branchNames = ["Mirpur", "Kushtia", "Uttora", "Dhanmondi"];
    const branches = [];
    for (const name of branchNames) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const br = await Branch.findOneAndUpdate(
        { hospital_id: h1._id, slug },
        { hospital_id: h1._id, name, slug, uuid: uuidv4(), status: true, department_ids: depts.map((d) => d._id) },
        { upsert: true, new: true }
      );
      branches.push(br);
    }

    // Doctors & Schedules
    const dr1 = await Doctor.findOneAndUpdate(
      { slug: "dr-patrick-soon" },
      {
        hospital_id: h1._id,
        branch_id: branches[3]._id,
        department_id: depts[0]._id,
        name: "Dr. Patrick Soon",
        image: "doctor-1.webp",
        title: "Senior Consultant",
        qualification: "MBBS, FCPS, MD",
        specialty: "Dental & Oral Surgery",
        language: "English,French",
        designation: "Chief Consultant",
        contact: "+1 234 567 8901",
        off_days: "0,6",
        floor_number: 3,
        room_number: 304,
        address: "Dhanmondi Branch, Delta Medical",
        fees: 500,
        slug: "dr-patrick-soon",
        status: 1,
      },
      { upsert: true, new: true }
    );
    const dr2 = await Doctor.findOneAndUpdate(
      { slug: "dr-arthur-reese" },
      {
        hospital_id: h1._id,
        branch_id: branches[3]._id,
        department_id: depts[3]._id,
        name: "Dr. Arthur Reese",
        image: "doctor-2.webp",
        title: "Associate Professor",
        qualification: "MBBS, MS (Pediatric Surgery)",
        specialty: "Pediatric Surgery",
        language: "English,Spanish",
        designation: "Senior Surgeon",
        contact: "+1 234 567 8902",
        off_days: "0,5",
        floor_number: 4,
        room_number: 412,
        address: "Dhanmondi Branch, Delta Medical",
        fees: 100,
        slug: "dr-arthur-reese",
        status: 1,
      },
      { upsert: true, new: true }
    );

    const scheduleSeeds = [
      { doctor_id: dr1._id, day: 1, from_time: "09:00", to_time: "13:00", max_client: 20 },
      { doctor_id: dr1._id, day: 3, from_time: "10:00", to_time: "16:00", max_client: 30 },
      { doctor_id: dr1._id, day: 5, from_time: "14:00", to_time: "18:00", max_client: 25 },
      { doctor_id: dr2._id, day: 2, from_time: "09:30", to_time: "14:00", max_client: 15 },
      { doctor_id: dr2._id, day: 4, from_time: "10:00", to_time: "15:00", max_client: 15 },
      { doctor_id: dr2._id, day: 6, from_time: "11:00", to_time: "16:00", max_client: 10 },
    ];
    for (const sc of scheduleSeeds) {
      await DoctorSchedule.findOneAndUpdate(
        { doctor_id: sc.doctor_id, day: sc.day },
        { ...sc, status: true },
        { upsert: true }
      );
    }

    // Investigations
    const invs = [
      { name: "Angiography", slug: "angiography", regular_price: 30, offer_price: 20, cats: [catInv._id] },
      { name: "Blood Test (CBC)", slug: "blood-test", regular_price: 25, offer_price: 15, cats: [catHome._id, catInv._id] },
      { name: "Blood Pressure & ECG Check", slug: "pressure-test", regular_price: 20, offer_price: 12, cats: [catHome._id] },
    ];
    for (const inv of invs) {
      await Investigation.findOneAndUpdate(
        { hospital_id: h1._id, slug: inv.slug },
        {
          hospital_id: h1._id,
          name: inv.name,
          slug: inv.slug,
          uuid: uuidv4(),
          regular_price: inv.regular_price,
          offer_price: inv.offer_price,
          category_ids: inv.cats,
          status: true,
        },
        { upsert: true }
      );
    }

    // Health Packages
    const pkgs = [
      { name: "Executive Heart Checkup (HCP08)", slug: "hcp08", title: "Complete Cardiac Screening + ECG + Lipid Profile", description: "Comprehensive heart health package", regular_price: 150, offer_price: 110 },
      { name: "Annual Family Wellness (HCP07)", slug: "hcp07", title: "Full Blood Panel, Liver, Kidney & Diabetes Screening", description: "Annual preventive care bundle", regular_price: 200, offer_price: 165 },
      { name: "Senior Citizen Care (HCP05)", slug: "hcp05", title: "Comprehensive Geriatric Diagnostics & Specialist Review", description: "Tailored checkup for seniors", regular_price: 250, offer_price: 195 },
    ];
    for (const p of pkgs) {
      await HealthPackage.findOneAndUpdate(
        { hospital_id: h1._id, slug: p.slug },
        { ...p, hospital_id: h1._id, uuid: uuidv4(), status: true },
        { upsert: true }
      );
    }
  }

  await syncSeededFilesToR2();
  console.log("[seed] Completed successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
