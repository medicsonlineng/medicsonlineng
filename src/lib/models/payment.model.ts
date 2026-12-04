import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ICurrency extends Document {
  _id: Types.ObjectId;
  admin_id?: Types.ObjectId | null;
  country: string;
  name: string;
  code: string;
  symbol: string;
  type: "FIAT" | "CRYPTO";
  flag?: string | null;
  rate: number;
  sender: boolean;
  receiver: boolean;
  default: boolean;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CurrencySchema = new Schema<ICurrency>(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    country: { type: String, required: true, index: true },
    name: { type: String, required: true, index: true },
    code: { type: String, required: true, unique: true, uppercase: true, index: true },
    symbol: { type: String, required: true },
    type: { type: String, enum: ["FIAT", "CRYPTO"], default: "FIAT" },
    flag: { type: String, default: null },
    rate: { type: Number, default: 1 },
    sender: { type: Boolean, default: false },
    receiver: { type: Boolean, default: false },
    default: { type: Boolean, default: false },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

CurrencySchema.index({ default: 1, status: 1 });

export const Currency: Model<ICurrency> =
  mongoose.models.Currency ||
  mongoose.model<ICurrency>("Currency", CurrencySchema);

export interface ITransactionSetting extends Document {
  _id: Types.ObjectId;
  admin_id?: Types.ObjectId | null;
  slug: string;
  title?: string | null;
  fixed_charge: number;
  percent_charge: number;
  min_limit: number;
  max_limit: number;
  monthly_limit: number;
  daily_limit: number;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSettingSchema = new Schema<ITransactionSetting>(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    slug: { type: String, required: true, unique: true },
    title: { type: String, default: null },
    fixed_charge: { type: Number, default: 0 },
    percent_charge: { type: Number, default: 0 },
    min_limit: { type: Number, default: 0 },
    max_limit: { type: Number, default: 0 },
    monthly_limit: { type: Number, default: 0 },
    daily_limit: { type: Number, default: 0 },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const TransactionSetting: Model<ITransactionSetting> =
  mongoose.models.TransactionSetting ||
  mongoose.model<ITransactionSetting>(
    "TransactionSetting",
    TransactionSettingSchema
  );

export interface IGatewayCredentialField {
  label: string;
  placeholder: string;
  name: string;
  value: string;
}

export interface IDynamicInputField {
  type: "text" | "textarea" | "file" | "select";
  label: string;
  name: string;
  required: boolean;
  validation: {
    max?: number | string;
    min?: number | string;
    mimes?: string[];
    options?: string[];
    required?: boolean;
  };
}

export interface IPaymentGateway extends Document {
  _id: Types.ObjectId;
  slug: string; // "payment-method" | "money-out"
  code: number;
  type: "AUTOMATIC" | "MANUAL";
  name: string;
  title?: string | null;
  alias: string;
  image?: string | null;
  credentials?: IGatewayCredentialField[] | null;
  supported_currencies?: string[] | null;
  crypto: boolean;
  desc?: string | null;
  input_fields?: IDynamicInputField[] | null;
  env?: "SANDBOX" | "PRODUCTION" | null;
  status: boolean;
  last_edit_by?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentGatewaySchema = new Schema<IPaymentGateway>(
  {
    slug: { type: String, required: true, index: true },
    code: { type: Number, required: true, unique: true },
    type: { type: String, enum: ["AUTOMATIC", "MANUAL"], required: true, index: true },
    name: { type: String, required: true },
    title: { type: String, default: null },
    alias: { type: String, required: true, index: true },
    image: { type: String, default: null },
    credentials: { type: Schema.Types.Mixed, default: [] },
    supported_currencies: { type: [String], default: [] },
    crypto: { type: Boolean, default: false },
    desc: { type: String, default: null },
    input_fields: { type: Schema.Types.Mixed, default: [] },
    env: { type: String, enum: ["SANDBOX", "PRODUCTION", null], default: "SANDBOX" },
    status: { type: Boolean, default: true },
    last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const PaymentGateway: Model<IPaymentGateway> =
  mongoose.models.PaymentGateway ||
  mongoose.model<IPaymentGateway>("PaymentGateway", PaymentGatewaySchema);

export interface IPaymentGatewayCurrency extends Document {
  _id: Types.ObjectId;
  payment_gateway_id: Types.ObjectId;
  name: string;
  alias: string;
  currency_code: string;
  currency_symbol?: string | null;
  image?: string | null;
  min_limit: number;
  max_limit: number;
  percent_charge: number;
  fixed_charge: number;
  rate: number;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentGatewayCurrencySchema = new Schema<IPaymentGatewayCurrency>(
  {
    payment_gateway_id: {
      type: Schema.Types.ObjectId,
      ref: "PaymentGateway",
      required: true,
      index: true,
    },
    name: { type: String, required: true },
    alias: { type: String, required: true, unique: true, index: true },
    currency_code: { type: String, required: true, uppercase: true },
    currency_symbol: { type: String, default: null },
    image: { type: String, default: null },
    min_limit: { type: Number, default: 0 },
    max_limit: { type: Number, default: 0 },
    percent_charge: { type: Number, default: 0 },
    fixed_charge: { type: Number, default: 0 },
    rate: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const PaymentGatewayCurrency: Model<IPaymentGatewayCurrency> =
  mongoose.models.PaymentGatewayCurrency ||
  mongoose.model<IPaymentGatewayCurrency>(
    "PaymentGatewayCurrency",
    PaymentGatewayCurrencySchema
  );

export interface ICryptoAsset extends Document {
  _id: Types.ObjectId;
  payment_gateway_id: Types.ObjectId;
  type: string;
  chain: string;
  coin: string;
  credentials?: Record<string, unknown> | null;
  assets?: string | null;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CryptoAssetSchema = new Schema<ICryptoAsset>(
  {
    payment_gateway_id: {
      type: Schema.Types.ObjectId,
      ref: "PaymentGateway",
      required: true,
      index: true,
    },
    type: { type: String, required: true },
    chain: { type: String, required: true },
    coin: { type: String, required: true },
    credentials: { type: Schema.Types.Mixed, default: null },
    assets: { type: String, default: null },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const CryptoAsset: Model<ICryptoAsset> =
  mongoose.models.CryptoAsset ||
  mongoose.model<ICryptoAsset>("CryptoAsset", CryptoAssetSchema);

export interface ICryptoTransaction extends Document {
  internal_trx_type?: string | null;
  internal_trx_ref_id?: string | null;
  transaction_type?: string | null;
  sender_address?: string | null;
  receiver_address?: string | null;
  amount?: string | null;
  asset?: string | null;
  block_number?: string | null;
  txn_hash?: string | null;
  chain?: string | null;
  callback_response?: string | null;
  status: string;
  createdAt: Date;
}

const CryptoTransactionSchema = new Schema<ICryptoTransaction>(
  {
    internal_trx_type: { type: String, default: null },
    internal_trx_ref_id: { type: String, default: null },
    transaction_type: { type: String, default: null },
    sender_address: { type: String, default: null },
    receiver_address: { type: String, default: null, index: true },
    amount: { type: String, default: null },
    asset: { type: String, default: null },
    block_number: { type: String, default: null },
    txn_hash: { type: String, default: null, index: true },
    chain: { type: String, default: null },
    callback_response: { type: String, default: null },
    status: { type: String, default: "NOT-USED" },
  },
  { timestamps: true }
);

export const CryptoTransaction: Model<ICryptoTransaction> =
  mongoose.models.CryptoTransaction ||
  mongoose.model<ICryptoTransaction>(
    "CryptoTransaction",
    CryptoTransactionSchema
  );
