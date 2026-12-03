import mongoose, { Schema, Document, Model, Types } from "mongoose";
import { IDynamicInputField } from "./payment.model";

export interface IBasicSettings extends Document {
  site_name: string;
  site_title: string;
  base_color: string;
  secondary_color: string;
  site_logo_dark?: string | null;
  site_logo?: string | null;
  site_fav_dark?: string | null;
  site_fav?: string | null;
  preloader_image?: string | null;
  hospital_site_name: string;
  hospital_site_title: string;
  hospital_base_color: string;
  hospital_secondary_color: string;
  hospital_site_logo_dark?: string | null;
  hospital_site_logo?: string | null;
  hospital_site_fav_dark?: string | null;
  hospital_site_fav?: string | null;
  otp_exp_seconds: number;
  timezone: string;
  web_version: string;
  admin_version: string;
  user_registration: boolean;
  secure_password: boolean;
  agree_policy: boolean;
  force_ssl: boolean;
  email_verification: boolean;
  sms_verification: boolean;
  email_notification: boolean;
  push_notification: boolean;
  kyc_verification: boolean;
  hospital_registration: boolean;
  hospital_secure_password: boolean;
  hospital_agree_policy: boolean;
  hospital_email_verification: boolean;
  hospital_sms_verification: boolean;
  hospital_email_notification: boolean;
  hospital_push_notification: boolean;
  hospital_kyc_verification: boolean;
  mail_config?: {
    method?: string;
    host?: string;
    port?: string | number;
    encryption?: string;
    username?: string;
    password?: string;
    from?: string;
    mail_address?: string;
    app_name?: string;
  } | null;
  push_notification_config?: {
    method?: string;
    instance_id?: string;
    primary_key?: string;
  } | null;
  broadcast_config?: {
    method?: string;
    app_id?: string;
    primary_key?: string;
    secret_key?: string;
    cluster?: string;
  } | null;
  sms_config?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

const BasicSettingsSchema = new Schema<IBasicSettings>(
  {
    site_name: { type: String, default: "MedicsOnline" },
    site_title: { type: String, default: "Hospital, Doctor & Patient Booking Web + App" },
    base_color: { type: String, default: "#637DFE" },
    secondary_color: { type: String, default: "#203499" },
    site_logo_dark: { type: String, default: null },
    site_logo: { type: String, default: null },
    site_fav_dark: { type: String, default: null },
    site_fav: { type: String, default: null },
    preloader_image: { type: String, default: null },
    hospital_site_name: { type: String, default: "MedicsOnline Hospital" },
    hospital_site_title: { type: String, default: "Manage Hospital Branches, Doctors & Services" },
    hospital_base_color: { type: String, default: "#7A5FFF" },
    hospital_secondary_color: { type: String, default: "#552DD3" },
    hospital_site_logo_dark: { type: String, default: null },
    hospital_site_logo: { type: String, default: null },
    hospital_site_fav_dark: { type: String, default: null },
    hospital_site_fav: { type: String, default: null },
    otp_exp_seconds: { type: Number, default: 3600 },
    timezone: { type: String, default: "Africa/Lagos" },
    web_version: { type: String, default: "1.0.0" },
    admin_version: { type: String, default: "2.5.0" },
    user_registration: { type: Boolean, default: true },
    secure_password: { type: Boolean, default: false },
    agree_policy: { type: Boolean, default: false },
    force_ssl: { type: Boolean, default: false },
    email_verification: { type: Boolean, default: false },
    sms_verification: { type: Boolean, default: false },
    email_notification: { type: Boolean, default: false },
    push_notification: { type: Boolean, default: true },
    kyc_verification: { type: Boolean, default: false },
    hospital_registration: { type: Boolean, default: true },
    hospital_secure_password: { type: Boolean, default: false },
    hospital_agree_policy: { type: Boolean, default: false },
    hospital_email_verification: { type: Boolean, default: false },
    hospital_sms_verification: { type: Boolean, default: false },
    hospital_email_notification: { type: Boolean, default: false },
    hospital_push_notification: { type: Boolean, default: true },
    hospital_kyc_verification: { type: Boolean, default: false },
    mail_config: { type: Schema.Types.Mixed, default: null },
    push_notification_config: { type: Schema.Types.Mixed, default: null },
    broadcast_config: { type: Schema.Types.Mixed, default: null },
    sms_config: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

export const BasicSettings: Model<IBasicSettings> =
  mongoose.models.BasicSettings ||
  mongoose.model<IBasicSettings>("BasicSettings", BasicSettingsSchema);

export interface IAppSettings extends Document {
  version?: string | null;
  splash_screen_image?: string | null;
  hospital_version?: string | null;
  hospital_splash_screen_image?: string | null;
  url_title?: string | null;
  android_url?: string | null;
  iso_url?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AppSettingsSchema = new Schema<IAppSettings>(
  {
    version: { type: String, default: "1.0.1" },
    splash_screen_image: { type: String, default: null },
    hospital_version: { type: String, default: "1.0.1" },
    hospital_splash_screen_image: { type: String, default: null },
    url_title: { type: String, default: null },
    android_url: { type: String, default: null },
    iso_url: { type: String, default: null },
  },
  { timestamps: true }
);

export const AppSettings: Model<IAppSettings> =
  mongoose.models.AppSettings ||
  mongoose.model<IAppSettings>("AppSettings", AppSettingsSchema);

export interface IAppOnboardScreen extends Document {
  title: string | Record<string, unknown>;
  sub_title: string | Record<string, unknown>;
  image: string;
  status: boolean;
  type: "USER" | "HOSPITAL";
  last_edit_by?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const AppOnboardScreenSchema = new Schema<IAppOnboardScreen>(
  {
    title: { type: Schema.Types.Mixed, required: true },
    sub_title: { type: Schema.Types.Mixed, required: true },
    image: { type: String, required: true },
    status: { type: Boolean, default: true },
    type: { type: String, enum: ["USER", "HOSPITAL"], default: "USER", index: true },
    last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const AppOnboardScreen: Model<IAppOnboardScreen> =
  mongoose.models.AppOnboardScreen ||
  mongoose.model<IAppOnboardScreen>("AppOnboardScreen", AppOnboardScreenSchema);

export interface ISetupSeo extends Document {
  slug: string;
  title: string;
  desc: string;
  tags: string[];
  image?: string | null;
  last_edit_by?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const SetupSeoSchema = new Schema<ISetupSeo>(
  {
    slug: { type: String, default: "default" },
    title: { type: String, default: "MedicsOnline" },
    desc: { type: String, default: "" },
    tags: { type: [String], default: [] },
    image: { type: String, default: null },
    last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const SetupSeo: Model<ISetupSeo> =
  mongoose.models.SetupSeo ||
  mongoose.model<ISetupSeo>("SetupSeo", SetupSeoSchema);

export interface ISetupPage extends Document {
  slug: string;
  title: string;
  url: string;
  status: boolean;
  last_edit_by?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const SetupPageSchema = new Schema<ISetupPage>(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    url: { type: String, required: true },
    status: { type: Boolean, default: true },
    last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const SetupPage: Model<ISetupPage> =
  mongoose.models.SetupPage ||
  mongoose.model<ISetupPage>("SetupPage", SetupPageSchema);

export interface ISetupKyc extends Document {
  slug: string;
  user_type: string;
  fields: IDynamicInputField[];
  status: boolean;
  last_edit_by?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const SetupKycSchema = new Schema<ISetupKyc>(
  {
    slug: { type: String, required: true, unique: true },
    user_type: { type: String, default: "VENDOR" },
    fields: { type: Schema.Types.Mixed, default: [] },
    status: { type: Boolean, default: true },
    last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const SetupKyc: Model<ISetupKyc> =
  mongoose.models.SetupKyc ||
  mongoose.model<ISetupKyc>("SetupKyc", SetupKycSchema);

export interface ISiteSection extends Document {
  key: string;
  value: Record<string, unknown>;
  status: boolean;
  serialize?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const SiteSectionSchema = new Schema<ISiteSection>(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: Schema.Types.Mixed, default: {} },
    status: { type: Boolean, default: true },
    serialize: { type: Number, default: null },
  },
  { timestamps: true }
);

export const SiteSection: Model<ISiteSection> =
  mongoose.models.SiteSection ||
  mongoose.model<ISiteSection>("SiteSection", SiteSectionSchema);

export interface IBlogCategory extends Document {
  _id: Types.ObjectId;
  slug: string;
  name: { language: Record<string, { name: string }> };
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BlogCategorySchema = new Schema<IBlogCategory>(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: Schema.Types.Mixed, required: true },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const BlogCategory: Model<IBlogCategory> =
  mongoose.models.BlogCategory ||
  mongoose.model<IBlogCategory>("BlogCategory", BlogCategorySchema);

export interface IBlog extends Document {
  _id: Types.ObjectId;
  category_id: Types.ObjectId;
  slug: string;
  data: {
    language: Record<
      string,
      { title: string; description: string; tags?: string[] }
    >;
    image?: string | null;
  };
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BlogSchema = new Schema<IBlog>(
  {
    category_id: { type: Schema.Types.ObjectId, ref: "BlogCategory", required: true, index: true },
    slug: { type: String, required: true, unique: true, index: true },
    data: { type: Schema.Types.Mixed, required: true },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Blog: Model<IBlog> =
  mongoose.models.Blog || mongoose.model<IBlog>("Blog", BlogSchema);

export interface IUsefulLink extends Document {
  type: string;
  title: { language: Record<string, { title: string }> };
  slug: string;
  url: string;
  content: { language: Record<string, { content: string }> };
  status: boolean;
  editable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UsefulLinkSchema = new Schema<IUsefulLink>(
  {
    type: { type: String, default: "UNKNOWN" },
    title: { type: Schema.Types.Mixed, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    url: { type: String, required: true },
    content: { type: Schema.Types.Mixed, required: true },
    status: { type: Boolean, default: true },
    editable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const UsefulLink: Model<IUsefulLink> =
  mongoose.models.UsefulLink ||
  mongoose.model<IUsefulLink>("UsefulLink", UsefulLinkSchema);

export interface ILanguage extends Document {
  name: string;
  code: string;
  status: boolean;
  dir: "ltr" | "rtl";
  last_edit_by?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const LanguageSchema = new Schema<ILanguage>(
  {
    name: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true, lowercase: true },
    status: { type: Boolean, default: false },
    dir: { type: String, enum: ["ltr", "rtl"], default: "ltr" },
    last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const Language: Model<ILanguage> =
  mongoose.models.Language ||
  mongoose.model<ILanguage>("Language", LanguageSchema);

export interface ITranslation extends Document {
  code: string;
  messages: Record<string, string>;
  updatedAt: Date;
}

const TranslationSchema = new Schema<ITranslation>(
  {
    code: { type: String, required: true, unique: true, lowercase: true },
    messages: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const Translation: Model<ITranslation> =
  mongoose.models.Translation ||
  mongoose.model<ITranslation>("Translation", TranslationSchema);

export interface IExtension extends Document {
  name: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  script?: string | null;
  shortcode?: Record<string, { title: string; value: string }> | null;
  support_image?: string | null;
  status: number; // 1=enable, 2=disable
  createdAt: Date;
  updatedAt: Date;
}

const ExtensionSchema = new Schema<IExtension>(
  {
    name: { type: String, required: true, unique: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, default: null },
    image: { type: String, default: null },
    script: { type: String, default: null },
    shortcode: { type: Schema.Types.Mixed, default: null },
    support_image: { type: String, default: null },
    status: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const Extension: Model<IExtension> =
  mongoose.models.Extension ||
  mongoose.model<IExtension>("Extension", ExtensionSchema);

export interface ISystemMaintenance extends Document {
  slug: string;
  title?: string | null;
  details?: string | null;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SystemMaintenanceSchema = new Schema<ISystemMaintenance>(
  {
    slug: { type: String, required: true, unique: true, default: "system-maintenance" },
    title: { type: String, default: "Site Under Maintenance" },
    details: { type: String, default: "" },
    status: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const SystemMaintenance: Model<ISystemMaintenance> =
  mongoose.models.SystemMaintenance ||
  mongoose.model<ISystemMaintenance>(
    "SystemMaintenance",
    SystemMaintenanceSchema
  );

export interface ISubscribe extends Document {
  email: string;
  createdAt: Date;
}

const SubscribeSchema = new Schema<ISubscribe>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  },
  { timestamps: true }
);

export const Subscribe: Model<ISubscribe> =
  mongoose.models.Subscribe ||
  mongoose.model<ISubscribe>("Subscribe", SubscribeSchema);

export interface IContactRequest extends Document {
  name: string;
  email: string;
  message: string;
  reply: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ContactRequestSchema = new Schema<IContactRequest>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    message: { type: String, required: true },
    reply: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const ContactRequest: Model<IContactRequest> =
  mongoose.models.ContactRequest ||
  mongoose.model<IContactRequest>("ContactRequest", ContactRequestSchema);
