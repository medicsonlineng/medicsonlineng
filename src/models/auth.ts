import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const User = createKiviModel(
  "User",
  "users",
  {
    "id": { type: Number, default: null },
    "username": { type: String, default: null },
    "first_name": { type: String, default: null },
    "last_name": { type: String, default: null },
    "email": { type: String, default: null },
    "mobile": { type: String, default: null },
    "login_type": { type: String, default: null },
    "player_id": { type: String, default: null },
    "web_player_id": { type: String, default: null },
    "gender": { type: String, default: null },
    "date_of_birth": { type: Schema.Types.Mixed, default: null },
    "is_manager": { type: Number, default: null },
    "show_in_calender": { type: Number, default: null },
    "email_verified_at": { type: Schema.Types.Mixed, default: null },
    "password": { type: String, default: null },
    "avatar": { type: String, default: null },
    "is_banned": { type: Number, default: null },
    "is_subscribe": { type: Number, default: null },
    "status": { type: Number, default: null },
    "last_notification_seen": { type: Schema.Types.Mixed, default: null },
    "user_setting": { type: String, default: null },
    "address": { type: String, default: null },
    "city": { type: Number, default: null },
    "state": { type: Number, default: null },
    "country": { type: Number, default: null },
    "pincode": { type: String, default: null },
    "latitude": { type: String, default: null },
    "longitude": { type: String, default: null },
    "user_type": { type: String, default: null },
    "clinic_id": { type: Number, default: null },
    "google_access_token": { type: String, default: null },
    "google_meet_invite_email": { type: String, default: null },
    "is_telmet": { type: Number, default: null },
    "remember_token": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "google2fa_secret": { type: String, default: null },
    "otp": { type: Number, default: null },
    "is_google_authentication": { type: Number, default: null },
    "google_authentication_type": { type: String, default: null },
    "payout_method": { type: String, default: null },
    "bank_name": { type: String, default: null },
    "account_number": { type: String, default: null },
    "account_name": { type: String, default: null },
    "bank_code": { type: String, default: null },
    "payout_notes": { type: String, default: null },
  },
  [{"fields":{"email":1}},{"fields":{"user_type":1,"status":1}}]
);

export const UserProfile = createKiviModel(
  "UserProfile",
  "user_profiles",
  {
    "id": { type: Number, default: null },
    "about_self": { type: String, default: null },
    "expert": { type: String, default: null },
    "facebook_link": { type: String, default: null },
    "instagram_link": { type: String, default: null },
    "twitter_link": { type: String, default: null },
    "dribbble_link": { type: String, default: null },
    "user_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const UserProvider = createKiviModel(
  "UserProvider",
  "user_providers",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "provider": { type: String, default: null },
    "provider_id": { type: String, default: null },
    "avatar": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Address = createKiviModel(
  "Address",
  "addresses",
  {
    "id": { type: Number, default: null },
    "address_line_1": { type: String, default: null },
    "address_line_2": { type: String, default: null },
    "postal_code": { type: String, default: null },
    "city": { type: String, default: null },
    "state": { type: String, default: null },
    "country": { type: String, default: null },
    "latitude": { type: Number, default: null },
    "longitude": { type: Number, default: null },
    "is_primary": { type: Number, default: null },
    "addressable_type": { type: String, default: null },
    "addressable_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
    "first_name": { type: String, default: null },
    "last_name": { type: String, default: null },
  },
  []
);

export const Role = createKiviModel(
  "Role",
  "roles",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "title": { type: String, default: null },
    "guard_name": { type: String, default: null },
    "is_fixed": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Permission = createKiviModel(
  "Permission",
  "permissions",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "guard_name": { type: String, default: null },
    "is_fixed": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const RoleHasPermission = createKiviModel(
  "RoleHasPermission",
  "role_has_permissions",
  {
    "permission_id": { type: Number, default: null },
    "role_id": { type: Number, default: null },
  },
  [{"fields":{"role_id":1,"permission_id":1}}]
);

export const ModelHasRole = createKiviModel(
  "ModelHasRole",
  "model_has_roles",
  {
    "role_id": { type: Number, default: null },
    "model_type": { type: String, default: null },
    "model_id": { type: Number, default: null },
  },
  [{"fields":{"model_id":1,"role_id":1}}]
);

export const ModelHasPermission = createKiviModel(
  "ModelHasPermission",
  "model_has_permissions",
  {
    "permission_id": { type: Number, default: null },
    "model_type": { type: String, default: null },
    "model_id": { type: Number, default: null },
  },
  []
);

export const PersonalAccessToken = createKiviModel(
  "PersonalAccessToken",
  "personal_access_tokens",
  {
    "id": { type: Number, default: null },
    "tokenable_type": { type: String, default: null },
    "tokenable_id": { type: Number, default: null },
    "name": { type: String, default: null },
    "token": { type: String, default: null },
    "abilities": { type: String, default: null },
    "last_used_at": { type: Schema.Types.Mixed, default: null },
    "expires_at": { type: Schema.Types.Mixed, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"token":1}},{"fields":{"tokenable_id":1}}]
);

export const PasswordReset = createKiviModel(
  "PasswordReset",
  "password_resets",
  {
    "email": { type: String, default: null },
    "token": { type: String, default: null },
    "created_at": { type: Date, default: null },
  },
  []
);
