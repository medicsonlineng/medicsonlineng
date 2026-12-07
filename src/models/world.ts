import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Country = createKiviModel(
  "Country",
  "countries",
  {
    "id": { type: Number, default: null },
    "code": { type: String, default: null },
    "name": { type: String, default: null },
    "dial_code": { type: Number, default: null },
    "currency_name": { type: String, default: null },
    "symbol": { type: String, default: null },
    "currency_code": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const State = createKiviModel(
  "State",
  "states",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "country_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"country_id":1}}]
);

export const City = createKiviModel(
  "City",
  "cities",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "state_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"state_id":1}},{"fields":{"name":1}}]
);

export const Language = createKiviModel(
  "Language",
  "languages",
  {
    "id": { type: Number, default: null },
    "key": { type: String, default: null },
    "value": { type: String, default: null },
    "language": { type: String, default: null },
    "file": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);
