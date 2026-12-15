import type { Model } from "mongoose";
import { User, UserProfile, UserProvider, Address, Role, Permission, RoleHasPermission, ModelHasRole, ModelHasPermission, PersonalAccessToken, PasswordReset } from "./auth";
import { Clinic, ClinicGallery, ClinicSession, ClinicHour, Holiday, ClinicsCategory, ClinicsService, ClinicServiceMapping, SystemService, SystemServiceCategory, RequestService, ServiceProvider, ServiceProviderService, Service, ServiceCategory, ServiceEmployee, ServiceGallery, ServicePackage, PackageServiceMapping } from "./clinic";
import { Doctor, DoctorClinicMapping, DoctorServiceMapping, DoctorSession, DoctorHoliday, DoctorDocument, DoctorRating, Receptionist, MultiVendor } from "./staff";
import { OtherPatient, PatientInfo, Vital } from "./patient";
import { Appointment, ClinicAppointment, AppointmentTransaction, BillingRecord, BillingItem } from "./appointment";
import { PatientEncounter, EncounterMedicalHistory, EncounterMedicalReport, EncounterOtherDetail, EncounterPrescription, EncounterPrescriptionBillingDetail, EncounterTemplate, TemplateMedicalHistory, TemplateOtherDetail, TemplatePrescription, AppointmentPatientRecord, AppointmentPatientBodychart, BodychartSetting } from "./encounter";
import { BedType, BedMaster, BedAllocation } from "./bed";
import { Medicine, MedicineCategory, MedicineForm, MedicineHistory, Manufacturer, Supplier, SupplierType, PurchasedOrder, StockLog } from "./pharma";
import { Tax, Commission, CommissionEarning, EmployeeCommission, VendorCommission, Earning, EmployeeEarning, TipEarning, Wallet, WalletHistory, Currency, PayoutRequest } from "./finance";
import { FrontendSetting, Page, Blog, Faq, Slider, Incidence, AppOnboardScreen } from "./cms";
import { Notification, NotificationTemplate, NotificationTemplateContentMapping, WebhookCall } from "./notification";
import { CustomForm, CustomFormData, CustomFieldGroup, CustomField, CustomFieldData } from "./customForm";
import { Country, State, City, Language } from "./world";
import { Setting, Constant, Media, ActivityLog, Plugin, ModuleRecord, MigrationRecord, JobRecord, FailedJob } from "./system";
import { Product, ProductCategory, ProductCategoryBrand, ProductCategoryMapping, ProductGallery, ProductReview, ProductTag, ProductTax, ProductTaxMapping, ProductVariation, ProductVariationCombination, ProductVariationStock, ProductVariationValue, Variation, VariationValue, Brand, Unit, Tag, ReviewGallery, Cart, Wishlist, Order, OrderGroup, OrderItem, OrderUpdate, Location, Logistic, LogisticZone, LogisticZoneCity, Promotion, PromotionCoupon, UserCouponRedeem, Plan, PlanLimitation, PlanLimitationMapping, Subscription, SubscriptionTransaction } from "./commerce";

export { User } from "./auth";
export { UserProfile } from "./auth";
export { UserProvider } from "./auth";
export { Address } from "./auth";
export { Role } from "./auth";
export { Permission } from "./auth";
export { RoleHasPermission } from "./auth";
export { ModelHasRole } from "./auth";
export { ModelHasPermission } from "./auth";
export { PersonalAccessToken } from "./auth";
export { PasswordReset } from "./auth";
export { Clinic } from "./clinic";
export { ClinicGallery } from "./clinic";
export { ClinicSession } from "./clinic";
export { ClinicHour } from "./clinic";
export { Holiday } from "./clinic";
export { ClinicsCategory } from "./clinic";
export { ClinicsService } from "./clinic";
export { ClinicServiceMapping } from "./clinic";
export { SystemService } from "./clinic";
export { SystemServiceCategory } from "./clinic";
export { RequestService } from "./clinic";
export { ServiceProvider } from "./clinic";
export { ServiceProviderService } from "./clinic";
export { Service } from "./clinic";
export { ServiceCategory } from "./clinic";
export { ServiceEmployee } from "./clinic";
export { ServiceGallery } from "./clinic";
export { ServicePackage } from "./clinic";
export { PackageServiceMapping } from "./clinic";
export { Doctor } from "./staff";
export { DoctorClinicMapping } from "./staff";
export { DoctorServiceMapping } from "./staff";
export { DoctorSession } from "./staff";
export { DoctorHoliday } from "./staff";
export { DoctorDocument } from "./staff";
export { DoctorRating } from "./staff";
export { Receptionist } from "./staff";
export { MultiVendor } from "./staff";
export { OtherPatient } from "./patient";
export { PatientInfo } from "./patient";
export { Vital } from "./patient";
export { Appointment } from "./appointment";
export { ClinicAppointment } from "./appointment";
export { AppointmentTransaction } from "./appointment";
export { BillingRecord } from "./appointment";
export { BillingItem } from "./appointment";
export { PatientEncounter } from "./encounter";
export { EncounterMedicalHistory } from "./encounter";
export { EncounterMedicalReport } from "./encounter";
export { EncounterOtherDetail } from "./encounter";
export { EncounterPrescription } from "./encounter";
export { EncounterPrescriptionBillingDetail } from "./encounter";
export { EncounterTemplate } from "./encounter";
export { TemplateMedicalHistory } from "./encounter";
export { TemplateOtherDetail } from "./encounter";
export { TemplatePrescription } from "./encounter";
export { AppointmentPatientRecord } from "./encounter";
export { AppointmentPatientBodychart } from "./encounter";
export { BodychartSetting } from "./encounter";
export { BedType } from "./bed";
export { BedMaster } from "./bed";
export { BedAllocation } from "./bed";
export { Medicine } from "./pharma";
export { MedicineCategory } from "./pharma";
export { MedicineForm } from "./pharma";
export { MedicineHistory } from "./pharma";
export { Manufacturer } from "./pharma";
export { Supplier } from "./pharma";
export { SupplierType } from "./pharma";
export { PurchasedOrder } from "./pharma";
export { StockLog } from "./pharma";
export { Tax } from "./finance";
export { Commission } from "./finance";
export { CommissionEarning } from "./finance";
export { EmployeeCommission } from "./finance";
export { VendorCommission } from "./finance";
export { Earning } from "./finance";
export { EmployeeEarning } from "./finance";
export { TipEarning } from "./finance";
export { Wallet } from "./finance";
export { WalletHistory } from "./finance";
export { Currency } from "./finance";
export { PayoutRequest } from "./finance";
export { FrontendSetting } from "./cms";
export { Page } from "./cms";
export { Blog } from "./cms";
export { Faq } from "./cms";
export { Slider } from "./cms";
export { Incidence } from "./cms";
export { AppOnboardScreen } from "./cms";
export { Notification } from "./notification";
export { NotificationTemplate } from "./notification";
export { NotificationTemplateContentMapping } from "./notification";
export { WebhookCall } from "./notification";
export { CustomForm } from "./customForm";
export { CustomFormData } from "./customForm";
export { CustomFieldGroup } from "./customForm";
export { CustomField } from "./customForm";
export { CustomFieldData } from "./customForm";
export { Country } from "./world";
export { State } from "./world";
export { City } from "./world";
export { Language } from "./world";
export { Setting } from "./system";
export { Constant } from "./system";
export { Media } from "./system";
export { ActivityLog } from "./system";
export { Plugin } from "./system";
export { ModuleRecord } from "./system";
export { MigrationRecord } from "./system";
export { JobRecord } from "./system";
export { FailedJob } from "./system";
export { Product } from "./commerce";
export { ProductCategory } from "./commerce";
export { ProductCategoryBrand } from "./commerce";
export { ProductCategoryMapping } from "./commerce";
export { ProductGallery } from "./commerce";
export { ProductReview } from "./commerce";
export { ProductTag } from "./commerce";
export { ProductTax } from "./commerce";
export { ProductTaxMapping } from "./commerce";
export { ProductVariation } from "./commerce";
export { ProductVariationCombination } from "./commerce";
export { ProductVariationStock } from "./commerce";
export { ProductVariationValue } from "./commerce";
export { Variation } from "./commerce";
export { VariationValue } from "./commerce";
export { Brand } from "./commerce";
export { Unit } from "./commerce";
export { Tag } from "./commerce";
export { ReviewGallery } from "./commerce";
export { Cart } from "./commerce";
export { Wishlist } from "./commerce";
export { Order } from "./commerce";
export { OrderGroup } from "./commerce";
export { OrderItem } from "./commerce";
export { OrderUpdate } from "./commerce";
export { Location } from "./commerce";
export { Logistic } from "./commerce";
export { LogisticZone } from "./commerce";
export { LogisticZoneCity } from "./commerce";
export { Promotion } from "./commerce";
export { PromotionCoupon } from "./commerce";
export { UserCouponRedeem } from "./commerce";
export { Plan } from "./commerce";
export { PlanLimitation } from "./commerce";
export { PlanLimitationMapping } from "./commerce";
export { Subscription } from "./commerce";
export { SubscriptionTransaction } from "./commerce";
export { createKiviModel, createWithAutoId } from "./factory";

// Complete 148-table registry mapping exact SQL table names to Mongoose Models
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MODELS_BY_TABLE: Record<string, Model<any>> = {
  "users": User,
  "user_profiles": UserProfile,
  "user_providers": UserProvider,
  "addresses": Address,
  "roles": Role,
  "permissions": Permission,
  "role_has_permissions": RoleHasPermission,
  "model_has_roles": ModelHasRole,
  "model_has_permissions": ModelHasPermission,
  "personal_access_tokens": PersonalAccessToken,
  "password_resets": PasswordReset,
  "clinic": Clinic,
  "clinic_gallery": ClinicGallery,
  "clinic_session": ClinicSession,
  "clinichours": ClinicHour,
  "holidays": Holiday,
  "clinics_categories": ClinicsCategory,
  "clinics_services": ClinicsService,
  "clinic_service_mapping": ClinicServiceMapping,
  "system_service": SystemService,
  "system_service_category": SystemServiceCategory,
  "requestservices": RequestService,
  "service_providers": ServiceProvider,
  "service_provider_services": ServiceProviderService,
  "services": Service,
  "service_categories": ServiceCategory,
  "service_employees": ServiceEmployee,
  "service_galleries": ServiceGallery,
  "service_packages": ServicePackage,
  "package_service_mappings": PackageServiceMapping,
  "doctors": Doctor,
  "doctor_clinic_mapping": DoctorClinicMapping,
  "doctor_service_mappings": DoctorServiceMapping,
  "doctor_session": DoctorSession,
  "doctor_holidays": DoctorHoliday,
  "doctor_documents": DoctorDocument,
  "doctor_ratings": DoctorRating,
  "receptionist": Receptionist,
  "multivendors": MultiVendor,
  "other_patients": OtherPatient,
  "patient_info": PatientInfo,
  "vitals": Vital,
  "appointments": Appointment,
  "clinic_appointments": ClinicAppointment,
  "appointment_transactions": AppointmentTransaction,
  "billing_record": BillingRecord,
  "billing_item": BillingItem,
  "patient_encounters": PatientEncounter,
  "encounter_medical_history": EncounterMedicalHistory,
  "encounter_medical_report": EncounterMedicalReport,
  "encounter_other_details": EncounterOtherDetail,
  "encounter_prescription": EncounterPrescription,
  "encounter_prescription_billing_details": EncounterPrescriptionBillingDetail,
  "encounter_templates": EncounterTemplate,
  "template_medical_history": TemplateMedicalHistory,
  "template_other_details": TemplateOtherDetail,
  "template_prescription": TemplatePrescription,
  "appointment_patient_records": AppointmentPatientRecord,
  "appointment_patient_bodychart": AppointmentPatientBodychart,
  "bodychart_setting": BodychartSetting,
  "bed_type": BedType,
  "bed_master": BedMaster,
  "bed_allocations": BedAllocation,
  "medicines": Medicine,
  "medicine_categories": MedicineCategory,
  "medicine_forms": MedicineForm,
  "medicine_history": MedicineHistory,
  "manufacturers": Manufacturer,
  "suppliers": Supplier,
  "supplier_types": SupplierType,
  "purchased_orders": PurchasedOrder,
  "stock_logs": StockLog,
  "taxes": Tax,
  "commissions": Commission,
  "commission_earnings": CommissionEarning,
  "employee_commissions": EmployeeCommission,
  "vendor_commissions": VendorCommission,
  "earnings": Earning,
  "employee_earnings": EmployeeEarning,
  "tip_earnings": TipEarning,
  "wallets": Wallet,
  "wallet_histories": WalletHistory,
  "currencies": Currency,
  "payout_requests": PayoutRequest,
  "frontend_settings": FrontendSetting,
  "pages": Page,
  "blogs": Blog,
  "faqs": Faq,
  "sliders": Slider,
  "incidences": Incidence,
  "app_onboard_screens": AppOnboardScreen,
  "notifications": Notification,
  "notification_templates": NotificationTemplate,
  "notification_template_content_mapping": NotificationTemplateContentMapping,
  "webhook_calls": WebhookCall,
  "customforms": CustomForm,
  "customformdata": CustomFormData,
  "custom_field_groups": CustomFieldGroup,
  "custom_fields": CustomField,
  "custom_fields_data": CustomFieldData,
  "countries": Country,
  "states": State,
  "cities": City,
  "languages": Language,
  "settings": Setting,
  "constants": Constant,
  "media": Media,
  "activity_log": ActivityLog,
  "plugins": Plugin,
  "modules": ModuleRecord,
  "migrations": MigrationRecord,
  "jobs": JobRecord,
  "failed_jobs": FailedJob,
  "products": Product,
  "product_categories": ProductCategory,
  "product_category_brands": ProductCategoryBrand,
  "product_category_mappings": ProductCategoryMapping,
  "product_galleries": ProductGallery,
  "product_review": ProductReview,
  "product_tags": ProductTag,
  "product_tax": ProductTax,
  "product_tax_mappings": ProductTaxMapping,
  "product_variations": ProductVariation,
  "product_variation_combinations": ProductVariationCombination,
  "product_variation_stocks": ProductVariationStock,
  "product_variations_values": ProductVariationValue,
  "variations": Variation,
  "variation_values": VariationValue,
  "brands": Brand,
  "units": Unit,
  "tags": Tag,
  "review_galleries": ReviewGallery,
  "carts": Cart,
  "wishlist": Wishlist,
  "orders": Order,
  "order_groups": OrderGroup,
  "order_items": OrderItem,
  "order_updates": OrderUpdate,
  "locations": Location,
  "logistics": Logistic,
  "logistic_zones": LogisticZone,
  "logistic_zone_city": LogisticZoneCity,
  "promotions": Promotion,
  "promotions_coupon": PromotionCoupon,
  "user_coupon_redeem": UserCouponRedeem,
  "plan": Plan,
  "planlimitation": PlanLimitation,
  "planlimitation_mapping": PlanLimitationMapping,
  "subscriptions": Subscription,
  "subscriptions_transactions": SubscriptionTransaction,
};
