import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ITicketAttachment {
  key: string;
  attachment: string;
  original_name: string;
  mime_type?: string;
  extension?: string;
  size?: number;
}

export interface IUserSupportTicket extends Document {
  _id: Types.ObjectId;
  user_id?: Types.ObjectId | null;
  hospital_id?: Types.ObjectId | null;
  token: string;
  name: string;
  email: string;
  desc?: string | null;
  subject: string;
  status: number; // 0=Default, 1=Solved, 2=Active, 3=Pending
  attachments: ITicketAttachment[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSupportTicketSchema = new Schema<IUserSupportTicket>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", default: null, index: true },
    token: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    desc: { type: String, default: null },
    subject: { type: String, required: true },
    status: { type: Number, default: 3, index: true },
    attachments: [
      {
        key: { type: String, required: true },
        attachment: { type: String, required: true },
        original_name: { type: String, required: true },
        mime_type: { type: String, default: "" },
        extension: { type: String, default: "" },
        size: { type: Number, default: 0 },
      },
    ],
  },
  { timestamps: true }
);

export const UserSupportTicket: Model<IUserSupportTicket> =
  mongoose.models.UserSupportTicket ||
  mongoose.model<IUserSupportTicket>(
    "UserSupportTicket",
    UserSupportTicketSchema
  );

export interface IUserSupportChat extends Document {
  _id: Types.ObjectId;
  user_support_ticket_id: Types.ObjectId;
  sender: Types.ObjectId;
  sender_type: "USER" | "VENDOR" | "ADMIN";
  receiver?: Types.ObjectId | null;
  receiver_type?: string | null;
  message: string;
  seen: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSupportChatSchema = new Schema<IUserSupportChat>(
  {
    user_support_ticket_id: {
      type: Schema.Types.ObjectId,
      ref: "UserSupportTicket",
      required: true,
      index: true,
    },
    sender: { type: Schema.Types.ObjectId, required: true },
    sender_type: { type: String, enum: ["USER", "VENDOR", "ADMIN"], required: true },
    receiver: { type: Schema.Types.ObjectId, default: null },
    receiver_type: { type: String, default: null },
    message: { type: String, required: true },
    seen: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const UserSupportChat: Model<IUserSupportChat> =
  mongoose.models.UserSupportChat ||
  mongoose.model<IUserSupportChat>("UserSupportChat", UserSupportChatSchema);
