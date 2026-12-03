import { IDynamicInputField, IDynamicFieldSubmission } from "@/lib/models";
import { uploadFileToStorage, StorageCategory } from "@/lib/storage/r2";

/**
 * Replicates Laravel's ControlDynamicInputFields trait for Hospital KYC & Manual Payment Gateways.
 */
export async function processDynamicFormSubmission(params: {
  fields: IDynamicInputField[];
  formData: FormData;
  fileCategory: StorageCategory;
  subFolder?: string;
}): Promise<{ data: IDynamicFieldSubmission[]; errors: string[] }> {
  const results: IDynamicFieldSubmission[] = [];
  const errors: string[] = [];

  for (const field of params.fields) {
    const raw = params.formData.get(field.name);
    const isRequired = Boolean(field.required || field.validation?.required);

    if (field.type === "file") {
      if (raw instanceof File && raw.size > 0) {
        const ext = raw.name.split(".").pop()?.toLowerCase() || "";
        const allowedMimes = (field.validation?.mimes || []).map((m) =>
          m.trim().toLowerCase()
        );
        if (allowedMimes.length > 0 && !allowedMimes.includes(ext)) {
          errors.push(
            `${field.label} must be one of: ${allowedMimes.join(", ")}`
          );
          continue;
        }
        const maxMb = Number(field.validation?.max || 10);
        if (maxMb > 0 && raw.size > maxMb * 1024 * 1024) {
          errors.push(`${field.label} must not exceed ${maxMb}MB.`);
          continue;
        }
        const arrayBuffer = await raw.arrayBuffer();
        const uploaded = await uploadFileToStorage({
          buffer: Buffer.from(arrayBuffer),
          originalName: raw.name,
          mimeType: raw.type || "application/octet-stream",
          category: params.fileCategory,
          subFolder: params.subFolder,
        });
        results.push({ ...field, value: uploaded.key });
      } else if (isRequired) {
        errors.push(`${field.label} is required.`);
      } else {
        results.push({ ...field, value: null });
      }
    } else {
      const val = typeof raw === "string" ? raw.trim() : "";
      if (isRequired && !val) {
        errors.push(`${field.label} is required.`);
        continue;
      }
      const minLen = Number(field.validation?.min || 0);
      const maxLen = Number(field.validation?.max || 0);
      if (val && minLen > 0 && val.length < minLen) {
        errors.push(`${field.label} must be at least ${minLen} characters.`);
        continue;
      }
      if (val && maxLen > 0 && val.length > maxLen) {
        errors.push(`${field.label} must not exceed ${maxLen} characters.`);
        continue;
      }
      if (field.type === "select" && val && field.validation?.options?.length) {
        const cleanOpts = field.validation.options.map((o) => o.trim());
        if (!cleanOpts.includes(val)) {
          errors.push(`Invalid option selected for ${field.label}.`);
          continue;
        }
      }
      results.push({ ...field, value: val });
    }
  }

  return { data: results, errors };
}
